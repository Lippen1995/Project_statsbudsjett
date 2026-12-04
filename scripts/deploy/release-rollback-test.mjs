// Local drill against two exact, immutable release packages and one database.
// No deployment, production data, real mail or model transport is used.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { customerDatabase } from '../customer/test-support.mjs'
import { verifySvenRelease } from './sven-release.mjs'

const [previousArg,candidateArg]=process.argv.slice(2)
if(!previousArg||!candidateArg)throw Error('Oppgi tidligere samlet pakke og ny kandidat.')
const previous=resolve(previousArg),candidate=resolve(candidateArg)
const before=await verifySvenRelease(previous),after=await verifySvenRelease(candidate,{allowDirty:process.argv.includes('--allow-dirty')})
const oldFactory=(await import(pathToFileURL(resolve(previous,'functions/customer-sven.func/index.mjs')))).createSvenApplication
const newFactory=(await import(pathToFileURL(resolve(candidate,'functions/customer-sven.func/index.mjs')))).createSvenApplication
const server=createServer((req,res)=>active.api(req,res))
server.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve))
const origin='http://127.0.0.1:'+server.address().port,db=await customerDatabase({site:origin})
let active,modelCalls=0
const queue=()=>({send:async()=>{},handleNodeCallback:()=>()=>{}})
const options={environment:'production',apiKey:'test-only',access:db.service.access,createRequest:()=>{modelCalls++;throw Error('Modelltransport skal være sperret i tilbakeføringsøvelsen')}}
try {
  const customer=await db.register('rollback@example.test')
  await db.service.storage.write(customer.user,[{kind:'preferences',id:'research',version:0,value:'Arbeid som skal bevares'}])
  const talk=await db.service.resources.create(customer.user,'conversations',{title:'Bevart samtale'})
  await db.service.storage.saveFile(customer.user,{name:'bevart.csv',bytes:Buffer.from('år,tall\n2025,42'),meta:{},conversationId:talk.id})
  const ticket=await db.service.quota.reserve({userId:customer.user.id,requestId:'e'.repeat(64),phase:'answer',model:'claude-sonnet-5-5',params:{meterInputTokens:100,maxTokens:1024}})
  await db.pool.query("UPDATE ft_customer_meter SET lease_until=now()-interval '1 hour' WHERE id=$1",[ticket.id])
  await db.service.quota.maintain(ticket.period)
  const usage=await db.service.quota.summary(customer.user),content=await db.service.storage.list(customer.user)
  await db.service.operations.setPaused(true,'release')
  active=oldFactory({...options,queue:queue(),productionEnabled:false})
  const response=await fetch(origin+'/api/sven/chat',{headers:{cookie:customer.cookie}})
  assert.equal(response.status,404,'Gammel kode må rulles tilbake med FELLESTALL_SVEN_ENABLED=false')
  let status
  active.worker({},{writeHead:code=>{status=code},end(){}})
  assert.equal(status,503,'Stengt gammel arbeider kvitterer ikke bort kømeldinger')
  active=newFactory({...options,queue:queue(),productionEnabled:true})
  assert.equal((await db.service.operations.control()).paused,true)
  assert.deepEqual(await db.service.storage.list(customer.user),content)
  const recoveredUsage=await db.service.quota.summary(customer.user)
  assert.equal(recoveredUsage.held,usage.held);assert.equal(recoveredUsage.spent,usage.spent)
  assert.equal(recoveredUsage.unresolved,usage.unresolved)
  assert.equal((await db.service.storage.file(customer.user,(await db.service.resources.list(customer.user,'files'))[0].id)).data,Buffer.from('år,tall\n2025,42').toString('base64'))
  await assert.rejects(db.service.quota.allowed(customer.user,'claude-sonnet-5-5'),error=>error.workPaused)
  assert.equal(modelCalls,0)
  assert.equal((await fetch(origin+'/api/sven/chat',{headers:{cookie:customer.cookie}})).status,200,'Ny API-versjon svarer igjen med bekreftet kundesesjon')
  console.log(JSON.stringify({rollbackVerified:true,previous:before.customer,candidate:after.customer,previousDigest:before.digest,candidateDigest:after.digest,
    privateDataPreserved:true,quotaPreserved:true,unknownUsagePreserved:true,oldWorkerDidNotAcknowledge:true,modelCalls,productionRollback:false}))
}finally{await new Promise(resolve=>server.close(resolve));await db.engine.close()}
