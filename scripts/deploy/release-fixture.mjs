// Local-only package verification. No test route or transport is included in
// the release functions. Accounts and job storage use isolated PostgreSQL.
import { createServer } from 'node:http'
import { readFile, realpath, stat } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'
import { customerDatabase } from '../customer/test-support.mjs'
import { customerNodeHandler } from '../../server/customer/vercel.mjs'
import { resolveSvenSources } from '../../server/sven/sources.mjs'
import { verifySvenRelease } from './sven-release.mjs'
import { claudeTransport, countClaudeTokens } from '../../server/sven/provider.mjs'
import { quotaConfig } from '../../server/customer/quota-config.mjs'

const directory=resolve(process.argv[2]),port=Number(process.argv[3]||4186),origin='http://127.0.0.1:'+port
const live=process.argv.includes('--live')
let providerKey
if(live) {
  if(!process.stdin.isTTY)throw Error('Liveprøven krever skjult, interaktiv stdin for utviklingsnøkkelen.')
  execFileSync('stty',['-echo'],{stdio:['inherit','ignore','inherit']})
  console.log('Awaiting test credential JSON on hidden stdin.')
  const input=await new Promise(resolve=>{let value='';const read=chunk=>{value+=chunk;if(value.includes('\n')){process.stdin.off('data',read);process.stdin.pause();resolve(value.slice(0,value.indexOf('\n')))}};process.stdin.setEncoding('utf8');process.stdin.on('data',read)})
  providerKey=JSON.parse(input).key
  if(typeof providerKey!=='string'||providerKey.length<20)throw Error('Prøvenøkkelen mangler.')
}
await verifySvenRelease(directory,{allowDirty:process.argv.includes('--allow-dirty')})
const config=JSON.parse(await readFile(resolve(directory,'config.json'),'utf8'))
const {createSvenApplication}=await import(pathToFileURL(resolve(directory,'functions/customer-sven.func/index.mjs')).href)
const redirect=(await import(pathToFileURL(resolve(directory,'functions/mobile-entry.func/index.mjs')).href)).default
const liveQuota=live?quotaConfig({FELLESTALL_SVEN_QUOTAS:{version:1,globalMonthlyNano:2_000_000_000,maxOutputTokens:4096,
  plans:{free:{monthlyNano:2_000_000_000,models:['claude-sonnet-5-5']},paid:{monthlyNano:2_000_000_000,models:['claude-sonnet-5-5']}}}}):null
const db=await customerDatabase({site:origin,...(live?{quotaSettings:liveQuota}:{})})
let consumer,draining=false,modelCalls=0,delivered=0,firstPacket
const pending=[],keys=new Set()
const providerUsage=[]
async function drain() {
  if(draining)return
  draining=true
  try {
    while(pending.length) {
      const packet=pending.shift();await consumer(packet);delivered++
    }
  } catch(error){console.error('Fixture worker:',error.message)}
  finally{draining=false}
}
const queue={
  handleNodeCallback:handler=>{consumer=handler;return(_req,res)=>{res.writeHead(403);res.end()}},
  async send(_topic,packet,{idempotencyKey}) {
    if(keys.has(idempotencyKey))return
    keys.add(idempotencyKey);pending.push(packet);firstPacket??=packet
    setTimeout(drain,20)
  },
}
const controlledRequest=({model})=>async({phase,input})=>{
    modelCalls++
    const data=JSON.parse(input),sourceId='kostra-net-expenses-1103'
    let value
    if(phase==='interpret')value={intent:{meaning:'Netto driftsutgifter i Stavanger i 2025',purpose:'Forstå kommunetallene',request:'Kontrollert pakkeprøve'},action:'research',tools:['fellestall','compute'],plan:{scope:'Stavanger',questions:['Hva viser regnskapet?'],searches:['KOSTRA'],counterSearch:'Sammenlignbarhet',missing:[]}}
    else if(phase==='compute-code')value={code:'function analyze(sources) { const source=sources.find(s=>s.id==="kostra-net-expenses-1103"); return {observations:JSON.parse(source.text).data.length}; }',method:'Teller observerte år i kildegrunnlaget i en isolert kodekjøring.'}
    else if(phase.startsWith('answer-')) {
      const source=data.sources.find(source=>source.id===sourceId)
      if(!source)throw Error('KOSTRA-kilden mangler i pakkeprøven')
      const row=JSON.parse(source.text).data.find(row=>row.year===2025),amount=row.netExpenditureNokPerCapita
      value={summary:`Stavanger hadde ${amount} kroner i netto driftsutgifter per innbygger i 2025.`,findings:[{text:'Regnskapstallet er et grunnlag for videre undersøkelse.',sourceIds:[sourceId]}],uncertainties:['Kontrollert modellrespons i lokal pakketest.'],recommendation:null,
        deliverables:{title:'Stavanger 2025',formats:['csv','xlsx','docx','pptx','pdf','svg'],table:{title:'Netto driftsutgifter',sourceIds:[sourceId],columns:[{label:'Kommune'},{label:'2025',unit:'kr per innbygger'}],rows:[['Stavanger',amount]],calculations:[]}},
        chart:{type:'bar',title:'Netto driftsutgifter i 2025',axis:'Kommune',unit:'kr per innbygger',series:['2025'],rows:[{label:'Stavanger',values:[amount]}],sourceIds:[sourceId]}}
    } else if(phase.startsWith('review-'))value={passed:true,issues:[]}
    else throw Error('Uventet modelltrinn: '+phase)
    return {id:'package-provider-'+modelCalls,model,content:[{type:'text',text:JSON.stringify(value)}],usage:{input_tokens:100,output_tokens:100}}
}
const liveRequest=options=>{
  const request=claudeTransport(options)
  return input=>{
    if(modelCalls>=4||input.tools?.length)throw Object.assign(Error('Liveprøvens grense for kall eller nettverktøy er nådd.'),{notBilled:true,code:'live-probe-bound'})
    modelCalls++;return request(input)
  }
}
const app=createSvenApplication({queue,environment:'production',productionEnabled:true,apiKey:providerKey||'test-only',access:db.service.access,
  countTokens:live?countClaudeTokens:async()=>300,onUsage:async usage=>{if(live)providerUsage.push(usage)},
  sources:question=>resolveSvenSources(question,resolve(directory,'static/data')),
  read:async file=>JSON.parse(await readFile(resolve(directory,'static/data',file),'utf8')),
  createRequest:live?liveRequest:controlledRequest,
})
const account=customerNodeHandler(db.service.handle,{origin})
const mime={'.html':'text/html;charset=utf-8','.js':'text/javascript;charset=utf-8','.css':'text/css;charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'}
const server=createServer(async(req,res)=>{
  try {
    req.headers['x-vercel-forwarded-for']='127.0.0.1'
    const url=new URL(req.url,origin)
    if(url.pathname==='/__test/mail'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(db.messages.filter(m=>m.user.email===url.searchParams.get('email')).map(({url,purpose})=>({url,purpose}))));return}
    if(url.pathname==='/__test/state'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({live,modelCalls,delivered,pending:pending.length,draining,providerUsage}));return}
    if(url.pathname==='/__test/redeliver'){await consumer(firstPacket);res.setHeader('Content-Type','application/json');res.end(JSON.stringify({modelCalls}));return}
    let path=url.pathname==='/'?'/index.html':url.pathname
    for(const route of config.routes) {
      if(route.handle==='filesystem')break
      if(!route.src||!new RegExp('^(?:'+route.src+')$').test(url.pathname))continue
      if(route.has&&!route.has.every(rule=>new RegExp(rule.value).test(req.headers[rule.key]||'')))continue
      if(route.missing&&!route.missing.every(rule=>!new RegExp(rule.value).test(req.headers[rule.key]||'')))continue
      if(route.dest==='/mobile-entry')return redirect(req,res)
      if(route.dest==='/customer-sven')return app.api(req,res)
      if(route.dest==='/customer-sven-worker')return app.worker(req,res)
      if(route.dest==='/customer-api')return account(req,res)
      if(route.status===404){res.writeHead(404);res.end();return}
      if(route.headers?.Location){res.writeHead(route.status||307,route.headers);res.end();return}
      for(const [name,value] of Object.entries(route.headers||{}))res.setHeader(name,value)
      if(route.dest){path=route.dest;break}
    }
    if(url.pathname.startsWith('/api/')){res.writeHead(404);res.end();return}
    const file=await realpath(resolve(directory,'static','.'+decodeURIComponent(path)))
    if(!file.startsWith(resolve(directory,'static')+sep)||!(await stat(file)).isFile()){res.writeHead(404);res.end();return}
    res.setHeader('Content-Type',mime[extname(file)]||'application/octet-stream');res.end(await readFile(file))
  }catch(error){if(!res.headersSent)res.writeHead(error.code==='ENOENT'?404:503,{'Content-Type':'application/json'});res.end(JSON.stringify({error:error.message}))}
})
server.listen(port,'127.0.0.1',()=>console.log(JSON.stringify({ready:true,origin,package:directory})))
async function close(){server.close();await db.engine.close();process.exit(0)}
process.on('SIGINT',close);process.on('SIGTERM',close)
