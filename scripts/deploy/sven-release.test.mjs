import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { packageSven } from '../sven/package.mjs'
import { createSvenApplication } from '../../server/sven/vercel.mjs'
import { svenEnabled } from '../../server/sven/deployment.mjs'
import { queuedSven } from '../sven/queued-preview.mjs'
import { previewJobCodec } from '../../server/sven/preview-requests.mjs'

async function serve(t,handler) {
  const server=createServer(handler);server.listen(0,'127.0.0.1');await once(server,'listening')
  t.after(()=>new Promise(resolve=>server.close(resolve)))
  return 'http://127.0.0.1:'+server.address().port
}
test('produksjonsaktivering åpner ingen Sven-rute uten kundeøkt',async t=>{
  assert.equal(svenEnabled('production',false),false)
  assert.equal(svenEnabled('production','true'),false)
  assert.equal(svenEnabled('development',true),false)
  assert.equal(svenEnabled('preview',false),true)
  let checks=0
  for(const enabled of [false,true]) {
    const app=createSvenApplication({environment:'production',productionEnabled:enabled,access:{authorize:async()=>{checks++;throw Object.assign(Error('Logg inn.'),{status:401})}}})
    const base=await serve(t,app.api)
    for(const path of ['chat','file','watch']) {
      const result=await fetch(base+'/api/sven/'+path,{method:path==='chat'?'GET':'POST',headers:{'content-type':'application/json'},...(path!=='chat'?{body:'{}'}:{})})
      assert.equal(result.status,enabled?401:404)
      assert.equal(result.headers.get('cache-control'),'no-store')
    }
  }
  assert.equal(checks,3)
})
test('Node-inngangen avviser ugyldig eller for stor JSON uten modellarbeid',async t=>{
  let calls=0
  const app=createSvenApplication({environment:'preview',access:{authorize:async()=>{calls++;throw Error('Skal ikke kalles')}}})
  const base=await serve(t,app.api)
  for(const body of ['{','null','[]','"strengtatt"'])assert.equal((await fetch(base+'/api/sven/chat',{method:'POST',body})).status,400)
  assert.equal((await fetch(base+'/api/sven/chat',{method:'POST',body:' '.repeat(3_100_001)})).status,413)
  assert.equal((await fetch(base+'/api/sven/chat',{method:'PUT',body:'{}'})).status,405)
  assert.equal(calls,0)
})
test('køpublisering krypterer innhold og binder idempotens til jobbrevisjon; deaktivert arbeider kvitterer ikke',async()=>{
  const packets=[];let callbacks=0
  const queue={send:async(...args)=>packets.push(args),handleNodeCallback:()=>()=>{callbacks++}}
  const disabled=queuedSven({queue,environment:'production',productionEnabled:false,apiKey:'test-only'})
  let code
  disabled.worker({}, {writeHead:status=>code=status,end(){}})
  assert.equal(code,503);assert.equal(callbacks,0)
  await assert.rejects(disabled.publishJob('a'.repeat(64),{revision:0}))
  const active=queuedSven({queue,environment:'production',productionEnabled:true,apiKey:'test-only'})
  const id='a'.repeat(64),state={revision:0,brief:{question:'Privat spørsmål i testen'}}
  await active.publishJob(id,state);await active.publishJob(id,state);await active.publishJob(id,{...state,revision:1})
  assert(!JSON.stringify(packets).includes(state.brief.question))
  assert.equal(packets[0][2].idempotencyKey,packets[1][2].idempotencyKey)
  assert.notEqual(packets[0][2].idempotencyKey,packets[2][2].idempotencyKey)
  assert.equal(packets[0][2].retentionSeconds,86400)
  assert.deepEqual(previewJobCodec('test-only').unpack(packets[0][1].checkpoint).state.brief,state.brief)
})
test('selvstendig Sven-pakke kan importeres utenfor repoet og eksportere alle seks formater',async t=>{
  const output=await mkdtemp(resolve(tmpdir(),'sven-package-'));t.after(()=>rm(output,{recursive:true,force:true}))
  await packageSven(output)
  const worker=JSON.parse(await readFile(resolve(output,'functions/customer-sven-worker.func/.vc-config.json'),'utf8'))
  assert.equal(worker.experimentalTriggers[0].topic,'sven-preview-analyses')
  const {createSvenApplication:createPackaged}=await import(pathToFileURL(resolve(output,'functions/customer-sven.func/index.mjs')).href)
  let base
  const app=createPackaged({environment:'production',productionEnabled:true,access:{authorize:async()=>({id:'test-operator',get origin(){return base}}),createFile:async()=>({id:'controlled-file'})}})
  base=await serve(t,app.api)
  const source={id:'ssb',title:'Kontrollert KOSTRA-eksempel',url:'https://www.ssb.no/statbank/table/12137/'}
  const document={summary:'Norsk eksport med æ, ø og å.',sources:[source],findings:[{text:'Kontrollert eksempel.',sourceIds:['ssb']}],uncertainties:[],
    chart:{type:'bar',title:'Utgifter',axis:'Kommune',unit:'kr',series:['2025'],rows:[{label:'Stavanger',values:[100]}],sourceIds:['ssb']},
    deliverables:{title:'Kontrollert eksport',formats:['csv','xlsx','docx','pptx','pdf','svg'],table:{title:'Utgifter',sourceIds:['ssb'],columns:[{label:'Kommune'},{label:'Utgift',unit:'kr'}],rows:[['Stavanger',100]],calculations:[]}}}
  for(const format of ['csv','xlsx','docx','pptx','pdf','svg']) {
    const response=await fetch(base+'/api/sven/file',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({action:'export',format,document})})
    assert.equal(response.status,200,format+' '+await(response.clone().text()).then(text=>response.ok?'':text))
    const bytes=Buffer.from(await response.arrayBuffer())
    assert(bytes.length>(format==='csv'?20:100),format)
    if(format!=='svg') {
      const extracted=await fetch(base+'/api/sven/file',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({action:'extract',name:'test.'+format,data:bytes.toString('base64')})})
      const result=await extracted.json()
      assert.equal(extracted.status,200,format+' '+JSON.stringify(result))
      assert.match(result.text,/Stavanger/,format)
    }
  }
  const redirect=(await import(pathToFileURL(resolve(output,'functions/mobile-entry.func/index.mjs')).href)).default
  const mobile=await serve(t,redirect)
  const redirected=await fetch(mobile+'/?token=test-token&utm_source=test',{redirect:'manual'})
  assert.equal(redirected.status,307)
  assert.equal(redirected.headers.get('location'),'/mobil/?token=test-token&utm_source=test')
  assert.match(redirected.headers.get('cache-control'),/no-store/)
})
