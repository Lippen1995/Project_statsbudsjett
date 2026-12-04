import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdir, readdir, readFile, writeFile, lstat } from 'node:fs/promises'
import { resolve, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { packageStatic } from './vercel-static.mjs'
import { prepareCustomerMobile, mobileBaseline } from '../customer/prepare-mobile.mjs'
import { packageSven } from '../sven/package.mjs'

const root=fileURLToPath(new URL('../..',import.meta.url))
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
export async function releaseFiles(directory,base=directory) {
  const files={}
  for(const name of (await readdir(directory)).sort()) {
    const file=resolve(directory,name),info=await lstat(file)
    if(info.isSymbolicLink())throw Error('Pakken kan ikke inneholde symbolske lenker.')
    if(info.isDirectory())Object.assign(files,await releaseFiles(file,base))
    else files[relative(base,file).replaceAll('\\','/')]=hash(await readFile(file))
  }
  return files
}
export async function packageSvenRelease({client,publicBuild,output,allowDirty=false}) {
  const destination=resolve(output),source=resolve(publicBuild)
  if(!relative(source,destination).startsWith('..')||!relative(destination,source).startsWith('..'))throw Error('Kilde og output må være separate kataloger.')
  await mkdir(destination,{recursive:true})
  if((await readdir(destination)).length)throw Error('Output må være en tom katalog.')
  const customer=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim()
  const dirty=Boolean(execFileSync('git',['status','--porcelain'],{cwd:root,encoding:'utf8'}).trim())
  if(dirty&&!allowDirty)throw Error('En kandidat krever committet kode. Bruk --allow-dirty kun ved lokal utvikling.')
  const publicFiles=await releaseFiles(source)
  const at=execFileSync('git',['show','-s','--format=%cI','HEAD'],{cwd:root,encoding:'utf8'}).trim()
  await packageStatic(source,destination,{at})
  await prepareCustomerMobile(client,resolve(destination,'static/mobil'))
  const functions=await packageSven(destination)
  const prepared=JSON.parse(await readFile(resolve(destination,'static/mobil/customer-source.json'),'utf8'))
  const finalRef=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim()
  const finalDirty=Boolean(execFileSync('git',['status','--porcelain'],{cwd:root,encoding:'utf8'}).trim())
  if(finalRef!==customer||prepared.customer!==customer||!allowDirty&&(finalDirty||prepared.customerDirty))throw Error('Kilden endret seg under pakkingen. Bygg en ny pakke fra ren kode.')
  if(JSON.stringify(await releaseFiles(source))!==JSON.stringify(publicFiles))throw Error('Det offentlige bygget endret seg under pakkingen. Bygg en ny pakke fra faste innganger.')
  const config=JSON.parse(await readFile(resolve(destination,'config.json'),'utf8'))
  config.routes.unshift(
    {src:'^/$',has:[{type:'header',key:'sec-ch-ua-mobile',value:'\\?1'}],missing:[{type:'header',key:'sec-fetch-dest',value:'iframe'}],dest:'/mobile-entry'},
    {src:'^/$',has:[{type:'header',key:'user-agent',value:'.*(?:iPhone|iPod|Android.*Mobile|Windows Phone|IEMobile|Opera Mini).*'}],missing:[{type:'header',key:'sec-fetch-dest',value:'iframe'}],dest:'/mobile-entry'},
    {src:'^/mobil$',dest:'/mobile-entry'},
    {src:'^/mobil/$',dest:'/mobil/index.html'},
    {src:'^/api/sven/(?:chat|file|watch)$',dest:'/customer-sven'},
    {src:'^/api/sven/worker$',dest:'/customer-sven-worker'},
    {src:'^/api/sven/(?:health|maintenance)$',dest:'/customer-sven-operations'},
    {src:'^/api/sven(?:/.*)?$',status:404},
  )
  config.crons=[...(config.crons??[]),{path:'/api/sven/maintenance',schedule:'22 2 * * *'}]
  await writeFile(resolve(destination,'config.json'),JSON.stringify(config,null,2)+'\n')
  // The inventory stays outside public static files. It contains versions and
  // hashes, never credentials or the path to the private source checkout.
  const files=await releaseFiles(destination)
  const manifest={version:1,mobile:mobileBaseline,customer,customerDirty:dirty,builtAt:at,node:process.versions.node,
    lock:hash(await readFile(resolve(root,'package-lock.json'))),mobilePath:'/mobil/',functions,files,
    digest:hash(JSON.stringify(files))}
  await writeFile(resolve(destination,'release-manifest.json'),JSON.stringify(manifest,null,2)+'\n')
  return {directory:destination,customer,customerDirty:dirty,mobile:mobileBaseline,digest:manifest.digest,files:Object.keys(files).length,functions:functions.map(({name})=>name)}
}
export async function verifySvenRelease(directory,{allowDirty=false,expectedCustomer}={}) {
  const destination=resolve(directory)
  const manifest=JSON.parse(await readFile(resolve(destination,'release-manifest.json'),'utf8'))
  if(manifest.version!==1||manifest.mobile!==mobileBaseline||!allowDirty&&manifest.customerDirty||expectedCustomer&&manifest.customer!==expectedCustomer)throw Error('Pakkens kodeversjon eller kandidatstatus stemmer ikke.')
  const files=await releaseFiles(destination)
  delete files['release-manifest.json']
  if(JSON.stringify(files)!==JSON.stringify(manifest.files)||hash(JSON.stringify(files))!==manifest.digest)throw Error('Pakken har endret innhold siden den ble bygget.')
  const consumer=JSON.parse(await readFile(resolve(destination,'functions/customer-sven-worker.func/.vc-config.json'),'utf8'))
  if(!consumer.experimentalTriggers?.some(trigger=>trigger.type==='queue/v2beta'))throw Error('Køarbeideren mangler plattformtrigger.')
  return {customer:manifest.customer,customerDirty:manifest.customerDirty,digest:manifest.digest,files:Object.keys(files).length}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  if(process.argv[2]==='verify') {
    const [,directory,...flags]=process.argv.slice(2)
    if(!directory||flags.some(flag=>flag!=='--allow-dirty'))throw Error('Bruk: node scripts/deploy/sven-release.mjs verify <pakkemappe> [--allow-dirty]')
    console.log(JSON.stringify(await verifySvenRelease(directory,{allowDirty:flags.includes('--allow-dirty')})))
  } else {
  const [client,publicBuild,output,...flags]=process.argv.slice(2)
  if(!client||!publicBuild||!output||flags.some(flag=>flag!=='--allow-dirty'))throw Error('Bruk: node scripts/deploy/sven-release.mjs <privat-klientrepo> <offentlig-bygg> <tom-output> [--allow-dirty]')
  console.log(JSON.stringify(await packageSvenRelease({client,publicBuild,output,allowDirty:flags.includes('--allow-dirty')})))
  }
}
