// Optional local probe against release-fixture --live with a supplied test key.
// One public question; no automatic resubmission and no live email/payment.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE_PATH||'playwright')
const base=process.argv[2]||'http://127.0.0.1:4187',artifacts=resolve(process.argv[3]||'/tmp/sven-release-live')
await mkdir(artifacts,{recursive:true})
const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'})
ctx.setDefaultTimeout(25000)
const page=await ctx.newPage()
const question='Bruk kun Fellestalls regnskapsdata: Hva var netto driftsutgifter per innbygger i Stavanger i 2025? Vis tallet og SSB-kilden, gjerne i en liten tabell. Ikke søk på nettet og ikke kjør kode. Jeg ber bare om regnskapstallet, ikke en vurdering.'
let report
try {
  assert.equal((await(await ctx.request.get(base+'/__test/state')).json()).live,true)
  const email='live-'+Date.now()+'@example.test',password='Et langt isolert livepassord 123!'
  await page.goto(base+'/mobil/#konto/registrer')
  await page.locator('[name=name]').fill('Isolert liveprøve');await page.locator('[name=email]').fill(email);await page.locator('[name=password]').fill(password)
  await page.locator('#login-form [type=submit]').click();await page.waitForURL('**/mobil/#konto/bekreft')
  const messages=await(await ctx.request.get(base+'/__test/mail?email='+encodeURIComponent(email))).json()
  await page.goto(messages.findLast(m=>m.purpose==='verify').url);await page.waitForURL('**/mobil/#konto')
  await page.locator('[name=email]').fill(email);await page.locator('[name=password]').fill(password)
  await page.locator('#login-form [type=submit]').click();await page.waitForURL('**/mobil/#sven')
  const started=Date.now()
  await page.locator('#message').fill(question);await page.getByRole('button',{name:'Send melding',exact:true}).click()
  try{await page.waitForFunction('saved.talks[0]?.messages[0]?.liveAnswer===true',null,{timeout:150000})}
  finally {
    const state=await(await ctx.request.get(base+'/__test/state')).json()
    const quota=await(await ctx.request.get(base+'/api/customer/usage')).json()
    const item=await page.evaluate('saved.talks[0]?.messages[0]')
    report={question,elapsedMs:Date.now()-started,modelCalls:state.modelCalls,providerUsage:state.providerUsage,
      costNanoUSD:quota.spent,heldNanoUSD:quota.held,blocked:quota.blocked,answer:item?.answer??null,sources:item?.sources??[],complete:item?.liveAnswer===true}
    await writeFile(resolve(artifacts,'live-result.json'),JSON.stringify(report,null,2)+'\n')
    await page.screenshot({path:resolve(artifacts,'live-answer.png')})
  }
  assert.equal(report.complete,true)
  assert(report.modelCalls>0&&report.modelCalls<=4)
  assert(report.providerUsage.length>0)
  assert(report.costNanoUSD>0);assert.equal(report.heldNanoUSD,0);assert.equal(report.blocked,false)
  assert(report.sources.some(source=>source.id==='kostra-net-expenses-1103'))
  assert.match(await page.locator('#main').innerText(),/80[ \u00a0\u202f]?909/)
  assert(report.providerUsage.every(usage=>usage.complete&&Number.isInteger(usage.input)&&Number.isInteger(usage.output)))
  console.log(JSON.stringify({passed:true,modelCalls:report.modelCalls,elapsedMs:report.elapsedMs,costUSD:report.costNanoUSD/1e9,heldNanoUSD:report.heldNanoUSD,providerModels:[...new Set(report.providerUsage.map(usage=>usage.model))]}))
} finally {await ctx.close();await browser.close()}
