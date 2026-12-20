import type { FastifyInstance } from "fastify";
import { createHash } from "node:crypto";
import { Worker } from "node:worker_threads";
import { posix } from "node:path";

const id = (v:unknown):v is string => typeof v==="string" && /^[a-f0-9]{40}$/.test(v);
const languages = new Map(Object.entries({
  ts:"TypeScript",tsx:"TypeScript",cts:"TypeScript",mts:"TypeScript",
  js:"JavaScript",jsx:"JavaScript",mjs:"JavaScript",cjs:"JavaScript",
  py:"Python",go:"Go",java:"Java",rs:"Rust",rb:"Ruby",cs:"C#",cpp:"C++",c:"C",php:"PHP",swift:"Swift",kt:"Kotlin",vue:"Vue",svelte:"Svelte",sql:"SQL",css:"CSS",html:"HTML"
}));
const markers = new Map(Object.entries({
  "package.json":"npm package", "pnpm-workspace.yaml":"pnpm workspace","nx.json":"Nx","turbo.json":"Turborepo",
  "pyproject.toml":"Python project","go.mod":"Go module","Cargo.toml":"Cargo","pom.xml":"Maven","angular.json":"Angular"
}));
type FileInfo = {path:string, sha:string, size:number, language:string, marker:string, readable:boolean};
export function inventory(tree:any){
  if(!Array.isArray(tree.tree)||typeof tree.truncated!=="boolean") throw Error();
  const files:FileInfo[]=[];
  const seen = new Set<string>();
  const skipped={excluded:0,unsafe:0,limit:0};
  for(const item of tree.tree){
    if(item?.type==="tree")continue;
    const {path,sha,size,mode,type}=item??{};
    if(type!=="blob"||!["100644","100755"].includes(mode)||!id(sha)||!Number.isSafeInteger(size)||size<0||
      typeof path!=="string"||path.length>500||/[\x00-\x1f\x7f\\\u202a-\u202e\u2066-\u2069]/.test(path)||
      path.split("/").some(s=>!s||s==="."||s==="..")||seen.has(path)){
      skipped.unsafe++;continue;
    }
    seen.add(path);
    if(/(^|\/)(node_modules|vendor|dist|build|coverage|generated|\.git|\.next|__pycache__|target|out|\.venv)(\/|$)|(^|\/)\.env($|\.)|\.min\.(js|css)$|\.generated\.|\.map$/i.test(path)){
      skipped.excluded++;continue;
    }
    if(files.length>=5000){skipped.limit++;continue}
    const name=posix.basename(path);
    const language=languages.get(posix.extname(name).slice(1).toLowerCase())??"Other";
    const marker=markers.get(name)??(/^(next|nuxt|vite|svelte)\.config\.[cm]?[jt]s$/.test(name)?name.split(".")[0]+" config":"");
    files.push({path,sha,size,language,marker,readable:size<=65536&&["JavaScript","TypeScript"].includes(language)});
  }
  return {files,skipped,truncated:tree.truncated};
}
async function read(send:typeof fetch, path:string,signal:AbortSignal,limit=512000){
  const response=await send("https://api.github.com/repos/"+path,{redirect:"error",signal,headers:{Accept:"application/vnd.github+json"}});
  if(!response.ok||!response.body){
    await response.body?.cancel();
    throw Error([403,429].includes(response.status)?"quota":"unavailable");
  }
  const reader=response.body.getReader();
  const chunks:Buffer[]=[];
  let bytes=0;
  for(;;){
    const {done,value}=await reader.read();
    if(done) break;
    bytes+=value.length;
    if(bytes>limit){await reader.cancel();throw Error("size")}
    chunks.push(Buffer.from(value));
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
type Outline={symbols:{name:string,kind:string,line:number}[],imports:{specifier:string,line:number}[],limited:boolean};
function parse(path:string,text:string){
  return new Promise<Outline>((resolve,reject)=>{
    const worker=new Worker(new URL("../worker/outline.mjs",import.meta.url),{
      workerData:{path,text},execArgv:[],resourceLimits:{maxOldGenerationSizeMb:128,stackSizeMb:4}
    });
    const timer=setTimeout(()=>{reject(Error("parse"));void worker.terminate()},8000);
    worker.once("message",out=>out.error?reject(Error("parse")):resolve(out));
    worker.once("error",()=>reject(Error("parse")));
    worker.once("exit",()=>{clearTimeout(timer);reject(Error("parse"))});
  })
}
export function registerDiscovery(app:FastifyInstance,origin:string,send:typeof fetch,repositoryName:(url:unknown)=>string|undefined){
  let active=false;
  app.post("/account/discovery",async(req,res)=>{
    if(req.headers.origin!==origin||req.headers["content-type"]?.split(";")[0]!=="application/json")return res.code(403).send();
    const {url,sha,path}=(req.body??{}) as Record<string,unknown>;
    const name=repositoryName(url);
    if(!name||!id(sha)||(path!==undefined&&(typeof path!=="string"||!path.length||path.length>500)))return res.code(400).send();
    if(active)return res.code(429).send();
    active=true;
    const signal=AbortSignal.timeout(30000);
    try{
      const get=(suffix:string,limit?:number)=>read(send,name+suffix,signal,limit);
      const repo=await get("");
      if(repo.private!==false||repo.visibility!=="public"||repo.full_name?.toLowerCase()!==name.toLowerCase())throw Error();
      const commit=await get("/git/commits/"+sha);
      if(commit.sha!==sha||!id(commit.tree?.sha))throw Error();
      const tree=await get("/git/trees/"+commit.tree.sha+"?recursive=1",8000000);
      if(tree.sha!==commit.tree.sha)throw Error();
      const snapshot=inventory(tree);
      if(path===undefined)return {name,sha,...snapshot};
      const file=snapshot.files.find(f=>f.path===path&&f.readable);
      if(!file)return res.code(422).send();
      const blob=await get("/git/blobs/"+file.sha,110000);
      if(blob.sha!==file.sha||blob.size!==file.size||blob.encoding!=="base64"||typeof blob.content!=="string")throw Error();
      const bytes=Buffer.from(blob.content,"base64");
      if(bytes.length!==file.size||createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex")!==file.sha)throw Error();
      if(bytes.includes(0))return res.code(422).send();
      const source=new TextDecoder("utf-8",{fatal:true}).decode(bytes);
      const outline=await parse(path,source);
      const paths=new Set(snapshot.files.map(f=>f.path));
      const imports=outline.imports.map(i=>{
        const base=posix.join(posix.dirname(path),i.specifier);
        const options=/^\.\.?\//.test(i.specifier)?["",".ts",".tsx",".js",".jsx",".mjs",".cjs","/index.ts","/index.tsx","/index.js","/index.jsx"].map(ext=>base+ext).filter(p=>paths.has(p)):[];
        return {...i,candidates:options};
      });
      return {name,sha,path,...outline,imports};
    }catch(e){
      const reason=e instanceof Error?e.message:"";
      return res.code(reason==="quota"?429:reason==="size"?413:reason==="parse"?422:503).send();
    }finally{active=false}
  })
}
