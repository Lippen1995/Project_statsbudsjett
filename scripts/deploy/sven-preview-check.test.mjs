import test from 'node:test'
import assert from 'node:assert/strict'
import { inspectPreviewEnvironment,probePreview } from './sven-preview-check.mjs'
import { projectId } from '../admin/provision.mjs'

const deployment={projectId,target:'preview',id:'dpl_Test123',readyState:'READY',url:'https://sven-test.example.vercel.app'}
const keys=['DATABASE_URL','FELLESTALL_CUSTOMER_AUTH_SECRET','SVEN_ANTHROPIC_API_KEY','FELLESTALL_SVEN_QUOTAS','RESEND_API_KEY','FELLESTALL_CUSTOMER_EMAIL_FROM']
test('Production-variabler og en annen gren åpner ikke Preview; rapporten tar ikke med verdier',()=>{
  const secret='aldri-i-kontrollrapporten'
  const production=keys.map(key=>({key,target:['production'],value:secret}))
  assert.equal(inspectPreviewEnvironment(production).configurationComplete,false)
  assert.equal(inspectPreviewEnvironment(keys.map(key=>({key,target:['preview'],gitBranch:'annen-gren'}))).configurationComplete,false)
  const complete=inspectPreviewEnvironment(keys.map(key=>({key,target:['preview'],value:secret})))
  assert.equal(complete.configurationComplete,true);assert(!JSON.stringify(complete).includes(secret))
  assert.equal(inspectPreviewEnvironment(keys.map(key=>({key:key==='FELLESTALL_CUSTOMER_AUTH_SECRET'?'BETTER_AUTH_SECRET':key==='FELLESTALL_CUSTOMER_EMAIL_FROM'?'FELLESTALL_EMAIL_FROM':key,target:['preview']}))).configurationComplete,true)
})
test('produksjon, feil prosjekt og utrygge adresser avvises før HTTP og mulig migrering',async()=>{
  for(const changed of [{target:'production'},{projectId:'annet'},{readyState:'BUILDING'},{url:'https://fellestall.no'},{url:'https://secret@a.vercel.app'},{url:'https://a.vercel.app/?secret=1'}]) {
    await assert.rejects(probePreview({...deployment,...changed},{fetcher:()=>assert.fail('Ingen HTTP skal utføres')}))
  }
})
test('plattformbeskyttelse stopper videre kontroll; bypass og feilinnhold kommer ikke i rapporten',async()=>{
  let calls=0
  const report=await probePreview(deployment,{bypass:'skjult-bypass',fetcher:async(_url,options)=>{
    calls++;assert.equal(options.headers['x-vercel-protection-bypass'],'skjult-bypass');throw Error('skjult-databasepassord')
  }})
  assert(!JSON.stringify(report).includes('skjult-'));assert.equal(report.httpChecksPassed,false)
  const blocked=await probePreview(deployment,{fetcher:async()=>{calls++;return new Response('Vercel Authentication',{status:401})}})
  assert.equal(blocked.checks.length,1);assert.equal(blocked.protectionBlocked,true)
})
