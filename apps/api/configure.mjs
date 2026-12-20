import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { seal, unseal } from "./windows.mjs";

const provider=process.argv[2]??"both";
if(!["both","google","github"].includes(provider))throw Error("Choose github, google or both");
if(!process.stdin.isTTY)throw Error("Run setup in an interactive Windows terminal");
let masked=false;
const output=new Writable({write(chunk,_,done){if(!masked)process.stdout.write(chunk);done()}});
const rl=createInterface({input:process.stdin,output,terminal:true,historySize:0});
function save(name,id,secret){
 if(!id||!secret||secret.length<10)throw Error("Missing or incomplete credentials");
 const encrypted=seal(secret);
 if(unseal(encrypted)!==secret)throw Error("Credential verification failed");
 mkdirSync(".env.local-secrets",{recursive:true});
 writeFileSync(".env.local-secrets/"+name+".oauth.json",JSON.stringify({id,encrypted}));
 console.log(name+" saved for this Windows user.");
}
try{
 if(provider!=="google"){
  process.stdout.write("GitHub client secret (input hidden, paste then press Enter): ");
  masked=true;
  const secret=(await rl.question("")).trim();
  masked=false;
  console.log();
  save("github","Iv23liCHGSKZZ55vJzUg",secret);
 }
 if(provider!=="github"){
  const path=(await rl.question("Google client JSON path: ")).trim().replace(/^"|"$/g,"");
  let client;
  try {client=JSON.parse(readFileSync(path,"utf8")).web} catch {throw Error("Cannot read Google client JSON")}
  if(client?.project_id!=="reporbis"||!client.redirect_uris?.includes("http://127.0.0.1:4317/auth/google/callback"))throw Error("Wrong project or callback");
  save("google",client.client_id,client.client_secret);
 }
 console.log("Restart RepOrbis and open http://127.0.0.1:4317/account");
}finally{rl.close();process.stdin.pause()}
