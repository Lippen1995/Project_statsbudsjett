import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { customerDatabase } from './test-support.mjs'
import { quotaConfig, quotaPeriod, usageCost } from '../../server/customer/quota-config.mjs'
import { offeringQuotas } from '../../server/customer/offering.mjs'

const model='claude-sonnet-5-5',opus='claude-opus-5-5',id=()=>randomBytes(32).toString('hex')
const settings=()=>quotaConfig({FELLESTALL_SVEN_QUOTAS:offeringQuotas({globalMonthlyNano:null,adminUnlimited:true})})
const measured=()=>({input:100,output:10,cacheRead:0,cacheWrite:0,searches:0,requestId:'synthetic-'+id()})
const reserve=(db,user,changes={})=>db.service.quota.reserve({userId:user.id,requestId:id(),phase:'answer',model,params:{meterInputTokens:100,maxTokens:1024},...changes})

test('ingen global månedsgrense er et eksplisitt null-valg; ugyldig og manglende oppsett åpner ikke modellen',()=>{
  assert.equal(settings().globalMonthlyNano,null)
  for(const globalMonthlyNano of [undefined,0,-1,'null','unlimited',Infinity,NaN]) {
    assert.throws(()=>quotaConfig({FELLESTALL_SVEN_QUOTAS:{...offeringQuotas({globalMonthlyNano:null}),globalMonthlyNano}}))
  }
  assert.throws(()=>offeringQuotas({globalMonthlyNano:null,adminUnlimited:'true'}))
  assert.equal(quotaConfig({}).ready,false)
  const output=spawnSync(process.execPath,['scripts/customer/offer.mjs','quota','--no-global-limit','--admin-unlimited'],{encoding:'utf8'})
  assert.equal(output.status,0,output.stderr)
  assert.deepEqual(JSON.parse(output.stdout),offeringQuotas({globalMonthlyNano:null,adminUnlimited:true}))
  assert.notEqual(spawnSync(process.execPath,['scripts/customer/offer.mjs','quota','--global-usd','1','--no-global-limit']).status,0)
  assert.notEqual(spawnSync(process.execPath,['scripts/customer/offer.mjs','quota','unknown','--no-global-limit']).status,0)
})

test('uten globalt tak kan flere kunder bruke kjøpt kapasitet; gratisramme og atomisk reservasjon håndheves fortsatt',async t=>{
  const db=await customerDatabase({quotaSettings:settings()});t.after(()=>db.engine.close())
  const a=(await db.register('uncapped-a@example.test')).user,b=(await db.register('uncapped-b@example.test')).user
  const q=db.service.quota,period=quotaPeriod().key
  await db.pool.query('INSERT INTO ft_customer_quota_global(period,spent) VALUES($1,$2)',[period,900e9])
  assert.equal((await q.summary(a)).blocked,false)
  await db.pool.query('INSERT INTO ft_customer_quota_period(owner_id,period,spent) VALUES($1,$2,$3)',[a.id,period,1e9])
  await assert.rejects(reserve(db,a),{status:402})
  await assert.rejects(q.allowed({...a,role:'admin',unlimited:true},opus),{status:403})
  await q.credit(a,{source:'synthetic-unlimited-credit',amount:15_000_000})
  const attempts=await Promise.allSettled([reserve(db,a),reserve(db,a)])
  assert.equal(attempts.filter(result=>result.status==='fulfilled').length,1)
  assert.equal(attempts.find(result=>result.status==='rejected').reason.status,402)
  const ticket=attempts.find(result=>result.status==='fulfilled').value
  await q.record(ticket,measured())
  await q.record(await reserve(db,b),measured())
  assert.equal((await q.summary(b)).blocked,false)
  const report=await db.service.operations.snapshot()
  assert.equal(report.usage.configured,true);assert.equal(report.usage.limitNano,null);assert(report.usage.spentNano>900e9)
})

test('kun serverbekreftet administrator får begge modeller uten kvote; kjøpt saldo og vanlig kundebøtte belastes ikke',async t=>{
  const db=await customerDatabase({quotaSettings:settings()});t.after(()=>db.engine.close())
  const account=await db.register('info@fjordinsight.com'),{user}=account,q=db.service.quota,period=quotaPeriod().key
  await db.pool.query('INSERT INTO ft_customer_quota_period(owner_id,period,spent) VALUES($1,$2,$3)',[user.id,period,1e9])
  await q.credit(user,{source:'synthetic-admin-credit',amount:3e9})
  await q.allowed(user,opus)
  const ticket=await reserve(db,user,{model:opus}),usage=measured()
  await q.execute(ticket,{},async()=>({id:usage.requestId,usage}))
  let state=await q.summary(user)
  assert.equal(state.plan,'admin');assert.equal(state.unlimited,true);assert.equal(state.remaining,null);assert.equal(state.included,null)
  assert.deepEqual(state.models,[model,opus]);assert.equal(state.held,0);assert.equal(state.spent,usageCost(opus,usage))
  assert.equal(state.extraSpent,0);assert.equal(state.extraHeld,0);assert.equal(state.extraRemaining,3e9)
  assert.doesNotMatch(JSON.stringify(state),/Infinity|NaN/)
  assert.equal(Number((await db.pool.query('SELECT spent FROM ft_customer_quota_period WHERE owner_id=$1 AND period=$2',[user.id,period])).rows[0].spent),1e9)
  const response=await db.call('/api/customer/usage',undefined,account.cookie)
  assert.equal((await response.json()).unlimited,true)
  await db.pool.query("UPDATE ft_admin_user SET role='editor' WHERE lower(email)='info@fjordinsight.com'")
  state=await q.summary({...user,role:'admin',unlimited:true})
  assert.equal(state.plan,'free');assert.equal(state.unlimited,false);assert.equal(state.spent,1e9)
  await assert.rejects(q.allowed(user,opus),{status:403})
})

test('sperret admin og ubekreftet kundeadresse får ikke kvotefritak; rolle kontrolleres på nytt før leverandørstart',async t=>{
  const db=await customerDatabase({quotaSettings:settings()});t.after(()=>db.engine.close())
  const {user}=await db.register('info@fjordinsight.com'),q=db.service.quota
  await db.pool.query("UPDATE ft_admin_user SET banned=true WHERE lower(email)='info@fjordinsight.com'")
  assert.equal((await q.summary(user)).unlimited,false)
  await db.pool.query("UPDATE ft_admin_user SET banned=false WHERE lower(email)='info@fjordinsight.com'")
  await db.pool.query('UPDATE ft_customer_user SET "emailVerified"=false WHERE id=$1',[user.id])
  assert.equal((await q.summary(user)).unlimited,false)
  await db.pool.query('UPDATE ft_customer_user SET "emailVerified"=true WHERE id=$1',[user.id])
  const ticket=await reserve(db,user)
  await db.pool.query("UPDATE ft_admin_user SET role='viewer' WHERE lower(email)='info@fjordinsight.com'")
  let calls=0
  await assert.rejects(q.execute(ticket,{},async()=>{calls++}),error=>error.status===403&&error.notBilled&&error.meterFinalized)
  assert.equal(calls,0)
  const [row]=(await db.pool.query('SELECT state,cost FROM ft_customer_meter WHERE id=$1',[ticket.id])).rows
  assert.equal(row.state,'rejected');assert.equal(Number(row.cost),0)
  assert.equal(Number((await db.pool.query('SELECT held FROM ft_customer_quota_global')).rows[0].held),0)
})

test('kvotefri admin avregnes én gang og beholder nødstoppen og vern mot ukjent forbruk',async t=>{
  const db=await customerDatabase({quotaSettings:settings()});t.after(()=>db.engine.close())
  const {user}=await db.register('info@fjordinsight.com'),q=db.service.quota
  const ticket=await reserve(db,user),usage=measured()
  await q.record(ticket,usage);await q.record(ticket,usage)
  assert.equal((await q.summary(user)).spent,usageCost(model,usage))
  const interrupted=await reserve(db,user)
  await q.record(interrupted,{input:10,output:1},{complete:false})
  assert.equal((await q.summary(user)).blocked,true)
  await assert.rejects(reserve(db,user),{status:503})
  await q.record(interrupted,measured())
  assert.equal((await q.summary(user)).blocked,false)
  const paused=await reserve(db,user)
  await db.service.operations.setPaused(true,'incident')
  await assert.rejects(q.execute(paused,{},async()=>assert.fail('Må ikke starte')),error=>error.workPaused&&error.notBilled)
  assert.equal((await q.summary(user)).held,0)
})
