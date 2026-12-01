import test from 'node:test'
import assert from 'node:assert/strict'
import { publicationPlan,assertPrivateMobileRepository } from './publication-plan.mjs'

const mobile={mobile:'5'.repeat(40),customer:'a'.repeat(40),customerDirty:false}
const live=async()=>Response.json(mobile)
test('senere datapublisering kan ikke bytte ut mobil/Sven med statisk pakke',async()=>{
  await assert.rejects(publicationPlan({fetcher:live}),/ville fjernet/)
  assert.deepEqual(await publicationPlan({enabled:true,fetcher:live}),{mode:'sven',productionMobile:true})
  assert.deepEqual(await publicationPlan({fetcher:async()=>new Response(null,{status:404})}),{mode:'static',productionMobile:false})
  assert.deepEqual(await publicationPlan({target:'preview',fetcher:()=>assert.fail('Preview skal ikke lese produksjonsstatus')}),{mode:'sven',productionMobile:null})
  await assert.rejects(publicationPlan({target:'annet',fetcher:()=>assert.fail('Ukjent miljø skal avvises før HTTP')}))
})
test('ukjent mobilstatus og feil stopper publisering uten å eksponere leverandørfeil',async()=>{
  for(const fetcher of [async()=>new Response(null,{status:503}),async()=>new Response(null,{status:401}),async()=>Response.json({}),async()=>Response.json({...mobile,customerDirty:true}),async()=>{throw Error('skjult-tilgangsverdi')}]) {
    await assert.rejects(publicationPlan({enabled:true,fetcher}),error=>!error.message.includes('skjult-'))
  }
})
test('privat kilde krever kjent repo og dedikert lesetilgang; offentlig repo avvises',async()=>{
  await assert.rejects(assertPrivateMobileRepository({repository:'https://token@github.com/a/b',token:'skjult',fetcher:()=>assert.fail('Ingen forespørsel')}))
  await assert.rejects(assertPrivateMobileRepository({repository:'owner/mobile',fetcher:()=>assert.fail('Ingen forespørsel')}))
  await assert.rejects(assertPrivateMobileRepository({repository:'owner/mobile',token:'skjult',fetcher:async()=>Response.json({full_name:'owner/mobile',private:false})}),/private repoet/)
  await assert.rejects(assertPrivateMobileRepository({repository:'owner/mobile',token:'skjult',fetcher:async()=>new Response('skjult-leverandørinnhold')}),error=>!error.message.includes('skjult-'))
  assert.deepEqual(await assertPrivateMobileRepository({repository:'owner/mobile',token:'skjult',fetcher:async(url,options)=>{
    assert.equal(url,'https://api.github.com/repos/owner/mobile');assert.equal(options.headers.Authorization,'Bearer skjult')
    assert.equal(options.redirect,'error');return Response.json({full_name:'owner/mobile',private:true})
  }}),{private:true})
})
