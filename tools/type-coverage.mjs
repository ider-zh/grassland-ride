import ts from 'typescript'
import {resolve,relative} from 'node:path'
import {readdirSync} from 'node:fs'
const root=process.cwd(),config=ts.readConfigFile('tsconfig.json',ts.sys.readFile)
const parsed=ts.parseJsonConfigFileContent(config.config,ts.sys,root)
const violations=[]
if(!parsed.options.strict||parsed.options.allowJs||parsed.options.noCheck||
   Object.entries(parsed.options).some(([k,v])=>/^(strict|noImplicit)/.test(k)&&v===false))
  violations.push('tsconfig must enable strict TypeScript for every module')
const files=readdirSync('src',{recursive:true}).filter(f=>/\.[cm]?[jt]sx?$/.test(f))
for(const file of files){
  const path=resolve('src',file)
  if(!file.endsWith('.ts')||!parsed.fileNames.includes(path))violations.push(file+' is outside TypeScript')
  const src=ts.createSourceFile(path,ts.sys.readFile(path),ts.ScriptTarget.Latest,true)
  if(/@ts-(nocheck|ignore|expect-error)/.test(src.text))violations.push(file+' suppresses a diagnostic')
  function visit(node){
    if(node.kind===ts.SyntaxKind.AnyKeyword)
      violations.push(relative(root,path)+':'+(src.getLineAndCharacterOfPosition(node.getStart()).line+1)+' uses any')
    ts.forEachChild(node,visit)
  }
  visit(src)
}
if(violations.length)throw new Error(violations.join('\n'))
console.log('Strict TypeScript scope: all '+files.length+' source modules')
