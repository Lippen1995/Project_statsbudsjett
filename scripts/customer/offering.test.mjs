import test from 'node:test'
import assert from 'node:assert/strict'
import { launchOffering,publicOffering,offeringQuotas,topupQuote } from '../../server/customer/offering.mjs'
import { reservationQuote } from '../../server/customer/quota-config.mjs'
import { customerDatabase } from './test-support.mjs'
import { customerQuota } from '../../server/customer/quota.mjs'

const configuration=globalMonthlyNano=>offeringQuotas({globalMonthlyNano,allowDraft:true})
test('tilbudet har én kilde, skjuler interne kostnadsbeløp og krever eksplisitt valg av global grense',()=>{
  const publicOffer=publicOffering()
  assert.equal(publicOffer.paid.priceExVat,314)
  assert.equal(publicOffer.confirmed,true)
  assert.equal(publicOffer.paid.capacityMultiple,launchOffering.paid.monthlyNano/launchOffering.free.monthlyNano)
  assert.equal(publicOffer.topup.capacityMultiple,launchOffering.topup.amountNano/launchOffering.free.monthlyNano)
  assert.doesNotMatch(JSON.stringify(publicOffer),/monthlyNano|amountNano|USD/)
  const draft={...launchOffering,approval:null}
  assert.throws(()=>offeringQuotas({offer:draft,globalMonthlyNano:10e9}),/bekreftes/)
  assert.throws(()=>offeringQuotas({offer:draft,allowDraft:true}),/global grense/)
  assert.throws(()=>offeringQuotas({offer:draft,globalMonthlyNano:0,allowDraft:true}),/global grense/)
  const config=configuration(10e9)
  assert.deepEqual(config.plans.free.models,launchOffering.free.models)
  assert.equal(config.plans.paid.monthlyNano,launchOffering.paid.monthlyNano)
  const uncapped=offeringQuotas({globalMonthlyNano:null,adminUnlimited:true})
  assert.equal(uncapped.globalMonthlyNano,null);assert.equal(uncapped.adminUnlimited,true)
})

test('flere påfyllsrammer får serverberegnet total og kreditt; ugyldig antall kan ikke gi et tilbud',()=>{
  const quote=topupQuote(3)
  assert.deepEqual(quote,{offerVersion:launchOffering.version,currency:'NOK',quantity:3,unitPriceExVatOre:4900,totalExVatOre:14700,amountNano:3e9,expiresAt:null})
  assert.equal(topupQuote(10).totalExVatOre,49000)
  assert.equal(topupQuote(launchOffering.topup.maxQuantity).amountNano,launchOffering.topup.maxQuantity*1e9)
  for(const invalid of [0,-1,1.5,'3',NaN,Infinity,launchOffering.topup.maxQuantity+1,Number.MAX_SAFE_INTEGER,{quantity:3,totalExVatOre:1}]) {
    assert.throws(()=>topupQuote(invalid),error=>error.status===400)
  }
  assert.throws(()=>topupQuote(3,{offer:{...launchOffering,approval:null}}),error=>error.status===503)
})

test('ett internt bekreftet påfyll med flere rammer krediteres én gang og beholdes uten utløp',async t=>{
  const db=await customerDatabase();t.after(()=>db.engine.close())
  const {user}=await db.register('multi-frame@example.test'),quote=topupQuote(3)
  // Internal synthetic receipt, not a browser checkout or actual payment.
  const input={source:'synthetic-multi-frame-receipt',amount:quote.amountNano,expiresAt:quote.expiresAt}
  await db.service.quota.credit(user,input);await db.service.quota.credit(user,input)
  const state=await db.service.quota.summary(user)
  assert.equal(state.extra,3e9)
  const {rows}=await db.pool.query('SELECT amount,expires_at FROM ft_customer_quota_credit WHERE owner_id=$1',[user.id])
  assert.equal(rows.length,1);assert.equal(Number(rows[0].amount),3e9);assert.equal(rows[0].expires_at,null)
})

test('en gratis månedsramme kan reservere kildearbeid uten å fjerne valgte verktøy eller svekke kostnadsgrensen',()=>{
  const config={...configuration(10e9),maxOutputTokens:128000,minOutputTokens:1024,toolInputReserveTokens:16000}
  const params={meterInputTokens:20000,maxTokens:4096,tools:[{type:'web_search_20250305',name:'web_search',max_uses:3},{type:'web_fetch_20250910',name:'web_fetch',max_uses:2,max_content_tokens:4000,citations:{enabled:true}}]}
  const original=structuredClone(params)
  const free=reservationQuote('claude-sonnet-5-5',params,config,launchOffering.free.monthlyNano)
  assert(free.reservedNano<=launchOffering.free.monthlyNano)
  assert(free.tools.some((tool,index)=>tool.max_uses<params.tools[index].max_uses))
  for(const [index,tool] of free.tools.entries()){assert(tool.max_uses>=1);assert.equal(tool.type,params.tools[index].type)}
  assert.deepEqual(free.tools[1].citations,{enabled:true});assert.equal(free.tools[1].max_content_tokens,4000)
  assert.deepEqual(params,original)
  const paid=reservationQuote('claude-opus-5-5',params,config,launchOffering.paid.monthlyNano)
  assert.deepEqual(paid.tools,params.tools)
  assert.throws(()=>reservationQuote('claude-sonnet-5-5',params,config,1),{status:402})
})

test('tilpassede verktøygrenser når leverandørtransporten, avregnes og frigir restsaldo på samme konto',async t=>{
  const db=await customerDatabase();t.after(()=>db.engine.close())
  const {user}=await db.register('offering@example.test')
  const raw=configuration(10e9),{quotaConfig}=await import('../../server/customer/quota-config.mjs')
  const quota=customerQuota({pool:db.pool,secret:db.secret,config:quotaConfig({FELLESTALL_SVEN_QUOTAS:raw})})
  const params={meterInputTokens:20000,maxTokens:4096,tools:[{type:'web_search_20250305',name:'web_search',max_uses:3},{type:'web_fetch_20250910',name:'web_fetch',max_uses:2}]}
  const ticket=await quota.reserve({userId:user.id,requestId:'4'.repeat(64),phase:'research',model:'claude-sonnet-5-5',params})
  assert(ticket.tools.some((tool,index)=>tool.max_uses<params.tools[index].max_uses))
  await quota.execute(ticket,params,async(approved)=>{
    assert.deepEqual(approved.tools,ticket.tools)
    assert.equal(approved.maxTokens,ticket.maxTokens)
    return {id:'synthetic-provider-offering',usage:{input_tokens:20000,output_tokens:300,server_tool_use:{web_search_requests:1}}}
  })
  const summary=await quota.summary(user)
  assert.equal(summary.held,0);assert.equal(summary.spent,53000000);assert(summary.remaining>0)
  const [meter]=(await db.pool.query('SELECT funding FROM ft_customer_meter WHERE id=$1',[ticket.id])).rows
  assert.deepEqual(meter.funding.toolLimits,ticket.tools.map(({type,max_uses})=>({type,max_uses})))
})
