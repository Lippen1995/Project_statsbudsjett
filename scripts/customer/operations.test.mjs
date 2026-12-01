import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { customerDatabase } from './test-support.mjs'
import { customerRequestKey } from '../../server/customer/storage.mjs'
import { previewRequests } from '../../server/sven/preview-requests.mjs'

test('driftsstopp virker mellom reservasjon og leverandørstart, uten å miste lagret arbeid eller restsaldo',async t=>{
  const db=await customerDatabase();t.after(()=>db.engine.close())
  const user=(await db.register('operations@example.test')).user
  const q=db.service.quota,ops=db.service.operations
  const ticket=await q.reserve({userId:user.id,requestId:'a'.repeat(64),phase:'answer',model:'claude-sonnet-5-5',params:{meterInputTokens:100,maxTokens:1024}})
  await ops.setPaused(true,'incident')
  let called=false
  await assert.rejects(q.execute(ticket,{},async()=>{called=true}),error=>error.workPaused&&error.notBilled)
  assert.equal(called,false)
  assert.equal((await q.summary(user)).held,0)
  assert.equal((await q.summary(user)).blocked,true)
  await assert.rejects(q.reserve({userId:user.id,requestId:'b'.repeat(64),phase:'answer',model:'claude-sonnet-5-5',params:{meterInputTokens:100,maxTokens:1024}}),error=>error.workPaused)
  await db.pool.query("UPDATE ft_customer_quota_global SET blocked=true,blocked_reason='reservation-overrun'")
  await ops.setPaused(false,'release')
  assert.equal((await q.summary(user)).blocked,true,'Gjenåpning skal ikke fjerne et separat kostnadsstopp')
})

test('jobbdiagnostikk bruker bare metadata; gamle og dupliserte køpulser kan ikke skjule et avvik',async t=>{
  const db=await customerDatabase();t.after(()=>db.engine.close())
  const user=(await db.register('job-operations@example.test')).user
  const talk=await db.service.resources.create(user,'conversations',{title:'Hemmelig samtaletittel'})
  const id=randomBytes(32).toString('hex')
  await db.service.storage.claimJob(user,id,{conversationId:talk.id,title:'Hemmelig jobb'})
  const jobs=previewRequests(db.service.storage.jobCache)
  await jobs.enqueue(customerRequestKey(user.id,id),{question:'Privat spørsmål som aldri skal vises i drift'},async()=>{})
  const ops=db.service.operations
  await db.pool.query("UPDATE ft_customer_job SET updated_at=now()-interval '20 minutes'")
  const report=await ops.snapshot(),inspection=await ops.inspectJob(id)
  assert.equal(report.stalled.length,1);assert.equal(report.jobs.queued,1)
  assert(!JSON.stringify({report,inspection}).includes('Hemmelig'));assert(!JSON.stringify({report,inspection}).includes('Privat spørsmål'))
  assert.equal(await ops.receivePing('f'.repeat(64)),false)
  const ping=await ops.beginPing();assert(ping)
  assert.equal(await ops.receivePing(ping.id),true)
  const before=(await ops.control()).ping_received_at
  assert.equal(await ops.receivePing(ping.id),false)
  assert.equal(new Date((await ops.control()).ping_received_at).getTime(),new Date(before).getTime())
})

test('driftskontrollen avstemmer utløpt arbeid og varsler om manglende beredskap uten modellkall',async t=>{
  const db=await customerDatabase();t.after(()=>db.engine.close())
  const user=(await db.register('stale-operations@example.test')).user
  const ticket=await db.service.quota.reserve({userId:user.id,requestId:'c'.repeat(64),phase:'answer',model:'claude-sonnet-5-5',params:{meterInputTokens:100,maxTokens:1024}})
  await db.pool.query("UPDATE ft_customer_meter SET created_at=now()-interval '1 hour',lease_until=now()-interval '1 hour' WHERE id=$1",[ticket.id])
  const health=await db.service.operations.health({enabled:true,modelReady:true,emailReady:true,production:true,publishPing:async()=>{throw Error('Privat leverandørfeil')}})
  assert.equal(health.status,'outage');assert(health.issues.includes('unknown-usage'));assert(health.issues.includes('queue-send'));assert(health.issues.includes('backup-stale'))
  assert(!JSON.stringify(health).includes('Privat leverandørfeil'))
  assert.equal((await db.service.quota.summary(user)).held>0,true,'Ukjent forbruk skal ikke frigis')
})

test('parallelle backupforsøk lager bare én kopi; retensjon rydder avregnet historikk og bevarer ukjent forbruk',async t=>{
  const db=await customerDatabase();t.after(()=>db.engine.close())
  const user=(await db.register('retention@example.test')).user,q=db.service.quota,ops=db.service.operations
  const args={userId:user.id,phase:'answer',model:'claude-sonnet-5-5',params:{meterInputTokens:100,maxTokens:1024}}
  const settled=await q.reserve({...args,requestId:'1'.repeat(64)}),unknown=await q.reserve({...args,requestId:'2'.repeat(64)})
  await q.record(settled,{input:10,output:10,cacheRead:0,cacheWrite:0,searches:0})
  await db.pool.query("UPDATE ft_customer_meter SET state='unknown' WHERE id=$1",[unknown.id])
  await db.pool.query("UPDATE ft_customer_meter SET updated_at=now()-interval '92 days'")
  await db.pool.query("INSERT INTO ft_customer_erasure(owner_hash,kind,id,erased_at) VALUES('synthetic','preferences','old',now()-interval '92 days'),('synthetic','preferences','recent',now()-interval '10 days')")
  await ops.maintain()
  assert.deepEqual((await db.pool.query('SELECT id,state FROM ft_customer_meter')).rows,[{id:unknown.id,state:'unknown'}])
  assert.equal((await db.pool.query('SELECT id FROM ft_customer_erasure')).rows[0].id,'recent')
  let release,started;const gate=new Promise(resolve=>release=resolve),began=new Promise(resolve=>started=resolve)
  let calls=0
  const store={ready:true,create:async()=>{calls++;started();await gate;return {sha256:'synthetic'}}}
  const first=ops.runBackup(store);await began
  assert.deepEqual(await ops.runBackup(store,{force:true}),{skipped:true})
  release();assert.equal((await first).verified,true);assert.equal(calls,1)
})
