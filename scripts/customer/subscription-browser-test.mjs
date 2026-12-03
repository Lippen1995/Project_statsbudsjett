import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE_PATH||'playwright')
const base=process.argv[2]||'http://127.0.0.1:4183',artifacts=resolve(process.argv[3]||'/tmp/fellestall-subscription-browser')
await mkdir(artifacts,{recursive:true})
const browser=await chromium.launch({headless:true})
const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'})
ctx.setDefaultTimeout(20000)
await ctx.route('https://fellestall.no/**',route=>route.abort())
const page=await ctx.newPage(),errors=[]
page.on('pageerror',error=>errors.push(error.message))
const subscription=()=>page.locator('#customer-subscription')
const status=()=>page.locator('#customer-subscription-status')
async function settled() {
  await page.waitForFunction(()=>document.querySelector('#customer-subscription-status')?.getAttribute('aria-busy')==='false')
}
async function refresh() {
  await settled()
  const response=page.waitForResponse(base+'/api/customer/usage')
  await page.getByRole('button',{name:'Oppdater status',exact:true}).click()
  await response;await settled()
}
try {
  await page.goto(base+'/#innstillinger/abonnement')
  await page.getByRole('heading',{name:'Abonnement',exact:true}).waitFor()
  assert.equal(await subscription().getByRole('link',{name:'Opprett gratiskonto'}).count(),1)
  assert.equal(await subscription().getByRole('link',{name:'Logg inn',exact:true}).count(),1)
  assert.equal(await subscription().locator('[data-customer-plan-mark]:visible').count(),0)
  assert.equal(await subscription().getByRole('button',{name:'Kjøp åpner snart'}).isDisabled(),true)
  assert.match(await subscription().textContent(),/8 ganger gratisnivåets kapasitetsramme/)
  assert.match(await subscription().textContent(),/49 kr eks\. mva\. per ramme/)
  assert.match(await subscription().textContent(),/har ikke utløpsdato/)
  assert(!/forslag til lanseringstilbud|fastsettes før kjøp åpner/.test(await subscription().textContent()))
  const quantity=subscription().getByLabel('Antall rammer'),total=subscription().locator('#subscription-topup-total')
  await quantity.fill('3');assert.match(await total.textContent(),/3 rammer · 147 kr eks\. mva\. totalt/)
  await quantity.fill('10');assert.match(await total.textContent(),/10 rammer · 490 kr eks\. mva\. totalt/)
  for(const invalid of ['0','1.5','101']) {
    await quantity.fill(invalid);assert.equal(await quantity.getAttribute('aria-invalid'),'true');assert.match(await total.textContent(),/Velg et helt antall/)
  }
  await quantity.fill('3');assert.equal(await quantity.getAttribute('aria-invalid'),'false')
  await quantity.scrollIntoViewIfNeeded();await page.screenshot({path:resolve(artifacts,'subscription-multiple-frames.png')})
  await page.goto(base+'/#innstillinger');await page.goto(base+'/#innstillinger/abonnement')
  assert.equal(await quantity.inputValue(),'3','Navigasjon skal bevare valgt antall')
  await page.reload();await page.getByRole('heading',{name:'Abonnement',exact:true}).waitFor()
  assert.equal(await quantity.inputValue(),'1','Ny sideoppstart starter uten en gammel handlekurv')
  await subscription().getByRole('link',{name:'Opprett gratiskonto'}).click()
  await page.waitForURL('**/#konto/registrer')
  const email='abonnement-'+Date.now()+'@example.test',password='Et langt abonnementspassord 123!'
  await page.locator('[name=name]').fill('Abonnementstest')
  await page.locator('[name=email]').fill(email);await page.locator('[name=password]').fill(password)
  await page.locator('#login-form [type=submit]').click();await page.waitForURL('**/#konto/bekreft')
  const mail=await(await ctx.request.get(base+'/__test/mail?email='+encodeURIComponent(email))).json()
  await page.goto(mail.findLast(row=>row.purpose==='verify').url);await page.waitForURL('**/#konto')
  await page.locator('[name=email]').fill(email);await page.locator('[name=password]').fill(password)
  await page.locator('#login-form [type=submit]').click();await page.waitForURL('**/#sven')
  await page.locator('#message').fill('Forklar tallene i kommunen')
  await page.getByRole('button',{name:'Send melding',exact:true}).click()
  await page.waitForFunction('saved.talks[0]?.messages[0]?.liveAnswer===true')
  await page.evaluate('window.FellestallCustomer.flush()')
  const account=await(await ctx.request.get(base+'/api/customer/session')).json()
  let usage=await(await ctx.request.get(base+'/api/customer/usage')).json()
  assert(usage.spent>0)
  // A trusted test operator sets a small fixture budget to make the actual
  // metered amount visible. This is not the proposed commercial allowance.
  await ctx.request.post(base+'/__test/quota',{data:{freeMonthlyNano:usage.spent*4}})
  await page.locator('#quota-meter').click()
  await page.getByRole('link',{name:'Se abonnement og kapasitet'}).click()
  await page.waitForURL('**/#innstillinger/abonnement');await settled()
  assert.equal(await page.locator('#sheet').evaluate(el=>el.open),false)
  assert.match(await status().textContent(),/Gratisversjon/)
  assert.match(await status().textContent(),/25 % av kapasiteten er brukt/)
  assert.equal(await status().locator('progress').getAttribute('value'),'25')
  assert.match(await status().textContent(),/Claude Sonnet 5\.5/)
  assert(!/Claude Opus/.test(await status().textContent()))
  assert.equal(await page.locator('[data-customer-plan-mark="free"]').isVisible(),true)
  assert.equal(await page.locator('[data-customer-plan-mark="paid"]').isVisible(),false)
  assert.match(await subscription().textContent(),/314 kr eks\. mva\. \/ måned/)
  assert.match(await subscription().textContent(),/Ubrukt inkludert kapasitet overføres ikke/)
  await quantity.fill('3');await refresh()
  assert.equal(await quantity.inputValue(),'3','Oppdatert kontostatus skal bevare valgt antall')
  await page.screenshot({path:resolve(artifacts,'subscription-free.png')})
  await page.getByRole('heading',{name:'Gratis og betalt'}).evaluate(el=>el.scrollIntoView({block:'start'}))
  await page.screenshot({path:resolve(artifacts,'subscription-options.png')})
  // Local presentation preferences cannot upgrade the actual subscription.
  await page.evaluate(()=>{saved.plan='paid';saved.svenCapacity={extraRemaining:999999999};persist()})
  await refresh();assert.match(await status().textContent(),/Gratisversjon/)
  for(const name of ['Kjøp åpner snart','Kjøp ekstra kapasitet','Administrer abonnement']) {
    assert.equal(await subscription().getByRole('button',{name,exact:true}).isDisabled(),true)
  }
  assert.equal((await(await ctx.request.get(base+'/api/customer/session')).json()).account.plan,'free')
  // A real server-side fixture entitlement is used, never a checkout return.
  await ctx.request.post(base+'/__test/quota',{data:{upgradeUserId:account.user.id}})
  await refresh();assert.match(await status().textContent(),/Betalt versjon/)
  assert.match(await status().textContent(),/Tilgang til/)
  assert.match(await status().textContent(),/Claude Opus 5\.5/)
  assert.equal(await page.locator('[data-customer-plan-mark="paid"]').isVisible(),true)
  assert.equal(await page.locator('[data-customer-plan-mark="free"]').isVisible(),false)
  assert(!/fornyes automatisk/i.test(await status().textContent()))
  await status().scrollIntoViewIfNeeded()
  await page.screenshot({path:resolve(artifacts,'subscription-paid.png')})
  await ctx.request.post(base+'/__test/quota',{data:{expireUserId:account.user.id}})
  await refresh();assert.match(await status().textContent(),/Gratisversjon/)
  assert.equal(await page.locator('[data-customer-plan-mark="free"]').isVisible(),true)
  assert.equal(await page.locator('[data-customer-plan-mark="paid"]').isVisible(),false)
  assert.equal(await page.evaluate('saved.talks.length'),1)
  // A trusted local operator grants the existing database admin role. The
  // deployed customer API has no grant/revoke route and ignores client roles.
  await ctx.request.post(base+'/__test/quota',{data:{administratorUserId:account.user.id}})
  await refresh();assert.match(await status().textContent(),/Administrator uten kvote/)
  assert.match(await status().textContent(),/Claude Opus 5\.5/)
  assert.equal(await status().locator('progress').count(),0)
  assert.equal(await page.locator('[data-customer-plan-mark]:visible').count(),0)
  await page.goto(base+'/#sven')
  await page.waitForFunction(()=>window.FellestallCustomer.usage?.unlimited===true)
  assert.match(await page.locator('#quota-meter').textContent(),/Administrator · uten kvote/)
  assert((await page.evaluate('window.FellestallCustomer.monthlyQuota().remaining'))>0)
  await page.locator('#quota-meter').click()
  await page.getByRole('link',{name:'Se abonnement og kapasitet'}).click()
  await settled();await status().scrollIntoViewIfNeeded()
  await page.screenshot({path:resolve(artifacts,'subscription-administrator.png')})
  await ctx.request.post(base+'/__test/quota',{data:{revokeAdministratorUserId:account.user.id}})
  await refresh();assert.match(await status().textContent(),/Gratisversjon/)
  assert.equal((await(await ctx.request.get(base+'/api/customer/usage')).json()).unlimited,false)
  // Fault and edge-state presentation uses controlled read-only API replies.
  // No credit, provider measurement or payment is created by these replies.
  let override={status:503,body:{error:'Kontrollert nettverksfeil'}}
  await page.route('**/api/customer/usage',route=>route.fulfill({status:override.status,contentType:'application/json',body:JSON.stringify(override.body)}))
  await refresh()
  assert.match(await page.locator('#customer-subscription-feedback').textContent(),/Viser sist bekreftede opplysninger/)
  assert.match(await status().textContent(),/Gratisversjon/)
  usage=await(await ctx.request.get(base+'/api/customer/usage')).json()
  override={status:200,body:{...usage,included:100,spent:50,held:25,extra:100,extraSpent:50,extraHeld:25,extraPercent:25,unresolved:1,blocked:true}}
  await refresh()
  assert.match(await status().textContent(),/50 % av kapasiteten er brukt/)
  assert.match(await status().textContent(),/25 % er reservert/)
  assert.match(await status().textContent(),/25 % igjen/)
  assert.match(await status().textContent(),/avventer bekreftelse/)
  assert.match(await status().textContent(),/Nye analyser er midlertidig stanset/)
  override={status:200,body:{...usage,included:0,spent:0,held:0,extra:0,extraSpent:0,extraHeld:0,remaining:0}}
  await refresh();assert.match(await status().textContent(),/Ingen ledig kapasitet/)
  assert.equal(await status().locator('progress').getAttribute('value'),'0')
  override={status:200,body:{ready:false,plan:'free',models:[],period:usage.period}}
  await refresh();assert.match(await status().textContent(),/Kapasiteten er ikke tilgjengelig/)
  assert.equal(await status().locator('progress').count(),0)
  await page.unroute('**/api/customer/usage')
  await refresh();assert.equal(await page.locator('#customer-subscription-feedback').textContent(),'')
  // Keyboard refresh preserves focus while state updates, without replacing
  // the interactive page shell on each poll.
  const button=page.getByRole('button',{name:'Oppdater status',exact:true})
  await button.focus();const updated=page.waitForResponse(base+'/api/customer/usage')
  await page.keyboard.press('Enter');await updated;await settled()
  assert.equal(await button.evaluate(el=>el===document.activeElement),true)
  for(const theme of ['light','dark'])for(const width of [320,390,760]) {
    await page.setViewportSize({width,height:844})
    await page.evaluate(theme=>{document.documentElement.dataset.theme=theme},theme)
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.getElementById('main').scrollWidth<=document.getElementById('main').clientWidth),true,`${theme} ${width}: ingen horisontal overflyt`)
    if(theme==='dark'&&width===390){await status().scrollIntoViewIfNeeded();await page.screenshot({path:resolve(artifacts,'subscription-dark.png')})}
  }
  assert.deepEqual(errors,[])
  console.log('PASS: abonnementsside for gjest, gratis, betalt og kvotefri administrator; faktisk servermåling, oppdatering, utløpt og tilbakekalt tilgang uten tapt historikk; reservasjon/ekstrasaldo, nettverksfeil, tom/manglende kapasitet, tastatur og 320/390/760 px i lyst/mørkt tema. Betaling er ikke aktivert eller verifisert.')
} finally {await ctx.close();await browser.close()}
