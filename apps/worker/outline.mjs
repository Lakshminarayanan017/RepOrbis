import {workerData,parentPort} from "node:worker_threads";
import ts from "typescript";

const file=ts.createSourceFile(workerData.path,workerData.text,ts.ScriptTarget.Latest,true);
if(file.parseDiagnostics.length){
  parentPort.postMessage({error:true});
}else{
  const symbols=[],imports=[];
  let limited=false;
  function visit(node){
    const line=file.getLineAndCharacterOfPosition(node.getStart(file)).line+1;
    if((ts.isFunctionDeclaration(node)||ts.isClassDeclaration(node)||ts.isInterfaceDeclaration(node)||ts.isTypeAliasDeclaration(node)||ts.isEnumDeclaration(node)||ts.isMethodDeclaration(node)||ts.isVariableDeclaration(node))&&node.name&&ts.isIdentifier(node.name)){
      if(symbols.length<250)symbols.push({name:node.name.text.slice(0,160),kind:ts.SyntaxKind[node.kind].replace("Declaration",""),line});
      else limited=true;
    }
    if((ts.isImportDeclaration(node)||ts.isExportDeclaration(node))&&node.moduleSpecifier&&ts.isStringLiteral(node.moduleSpecifier)){
      const specifier=node.moduleSpecifier.text;
      if(imports.length<150&&specifier.length<=300)imports.push({specifier,line});
      else limited=true;
    }
    ts.forEachChild(node,visit);
  }
  visit(file);
  parentPort.postMessage({symbols,imports,limited});
}
