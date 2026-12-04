import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { svenOperationsHandler } from '../../server/sven/operations-handler.mjs'
import { publishQueueHealth } from '../../server/sven/queue-health.mjs'
import { queuedSven } from './queued-preview.mjs'
import { customerDatabase } from '../customer/test-support.mjs'

test('offentlig helserute utelater kundedata; vedlikehold krever produksjon og korrekt cron-hemmelighet',async t=>{
  let maintained=0
  const health=async()=>({status:'outage',message:'Sven har et avvik.',issues:['backup-stale'],report:{private:'skal ikke ut',usage:123}})
  const maintain=async()=>{maintained++;return {ok:true}}
  const server=createServer(svenOperationsHandler({environment:'production',cronSecret:'test-cron',health,maintain}))
  server.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)))
  const origin='http://127.0.0.1:'+server.address().port
  const result=await fetch(origin+'/api/sven/health'),body=await result.json()
  assert.equal(result.status,503);assert.equal(result.headers.get('cache-control'),'no-store');assert(!JSON.stringify(body).includes('skal ikke ut'));assert(!('report' in body))
  assert.equal((await fetch(origin+'/api/sven/maintenance')).status,401)
  assert.equal((await fetch(origin+'/api/sven/maintenance',{headers:{Authorization:'Bearer feil'}})).status,401)
  assert.equal(maintained,0)
  assert.equal((await fetch(origin+'/api/sven/maintenance',{headers:{Authorization:'Bearer test-cron'}})).status,200)
  assert.equal(maintained,1)
  const preview=createServer(svenOperationsHandler({environment:'preview',cronSecret:'test-cron',health,maintain}))
  preview.listen(0,'127.0.0.1');await new Promise(resolve=>preview.once('listening',resolve));t.after(()=>new Promise(resolve=>preview.close(resolve)))
  assert.equal((await fetch('http://127.0.0.1:'+preview.address().port+'/api/sven/maintenance',{headers:{Authorization:'Bearer test-cron'}})).status,401)
  assert.equal(maintained,1)
})

test('køpulsen går gjennom samme krypterte køkonsument uten modellkall og tåler gjentatt levering',async t=>{
  const db=await customerDatabase();t.after(()=>db.engine.close())
  const ping=await db.service.operations.beginPing(),packets=[]
  const queue={send:async(topic,packet,options)=>packets.push({topic,packet,options}),handleNodeCallback:()=>()=>{}}
  const key='synthetic-key-'.repeat(4)
  const app=queuedSven({queue,apiKey:key,environment:'production',productionEnabled:true,access:db.service.access,
    createRequest:()=>{throw Error('Køkontroll skal aldri kontakte modellen')}})
  await publishQueueHealth({queue,apiKey:key,ping})
  assert.equal(packets[0].options.retentionSeconds,900)
  assert(!JSON.stringify(packets[0].packet).includes('opsPing'))
  await app.processPacket(packets[0].packet)
  const receipt=(await db.service.operations.control()).ping_received_at
  assert(receipt)
  await app.processPacket(packets[0].packet)
  assert.equal(new Date((await db.service.operations.control()).ping_received_at).getTime(),new Date(receipt).getTime())
  const stopped=queuedSven({queue,apiKey:key,environment:'production',productionEnabled:false,access:db.service.access})
  await assert.rejects(stopped.processPacket(packets[0].packet))
})
