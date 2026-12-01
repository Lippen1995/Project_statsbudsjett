import { appendFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export async function publicationPlan({enabled=false,target='production',fetcher=fetch}={}) {
  if(typeof enabled!=='boolean')throw Error('Ugyldig publiseringsvalg.')
  if(!['production','preview'].includes(target))throw Error('Ugyldig publiseringsmiljø.')
  if(target==='preview')return {mode:'sven',productionMobile:null}
  let response
  try {response=await fetcher('https://fellestall.no/mobil/customer-source.json',{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)})}
  catch {throw Error('Gjeldende mobilstatus kunne ikke kontrolleres. Siste nettsted beholdes.')}
  let productionMobile=false
  if(response.status===200) {
    let source
    try{source=await response.json()}catch{throw Error('Mobilstatusen på produksjonsdomenet er ugyldig.')}
    if(!/^[a-f0-9]{40}$/.test(source.mobile||'')||!/^[a-f0-9]{40}$/.test(source.customer||'')||source.customerDirty!==false)throw Error('Mobilstatusen på produksjonsdomenet er ikke en ren kildeversjon.')
    productionMobile=true
  }else if(response.status!==404)throw Error('Mobilstatusen på produksjonsdomenet kunne ikke avklares.')
  if(productionMobile&&!enabled)throw Error('Mobil er publisert. Statisk publisering ville fjernet mobil og Sven; samlet publisering må brukes.')
  return {mode:enabled?'sven':'static',productionMobile}
}

export async function assertPrivateMobileRepository({repository,token,fetcher=fetch}) {
  if(!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository||'')||!token)throw Error('Privat mobilrepo og separat lesetilgang må konfigureres.')
  let response
  try {response=await fetcher('https://api.github.com/repos/'+repository,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},redirect:'error',signal:AbortSignal.timeout(15000)})}
  catch{throw Error('Det private mobilrepoet kunne ikke kontrolleres.')}
  if(!response.ok)throw Error('Lesetilgang til mobilrepoet kunne ikke bekreftes.')
  let result
  try{result=await response.json()}catch{throw Error('Mobilrepoets metadata kunne ikke leses.')}
  if(result.private!==true||result.full_name?.toLowerCase()!==repository.toLowerCase())throw Error('Mobilkilden må hentes fra det angitte private repoet.')
  return {private:true}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  try {
    if(process.argv[2]==='private-source') {
      await assertPrivateMobileRepository({repository:process.env.FELLESTALL_MOBILE_REPOSITORY,token:process.env.FELLESTALL_MOBILE_READ_TOKEN})
      console.log('Privat mobilrepo og lesetilgang er kontrollert.')
    }else if(process.argv[2]==='plan') {
      const value=process.env.FELLESTALL_SVEN_RELEASE_ENABLED||'false'
      if(!['true','false'].includes(value))throw Error('Publiseringsvalget må være true eller false.')
      const plan=await publicationPlan({enabled:value==='true',target:process.env.FELLESTALL_DEPLOY_TARGET||'production'})
      if(process.env.GITHUB_OUTPUT)await appendFile(process.env.GITHUB_OUTPUT,'mode='+plan.mode+'\n')
      console.log(JSON.stringify(plan))
    }else throw Error('Bruk: node scripts/deploy/publication-plan.mjs plan|private-source')
  }catch(error){console.error(error.message);process.exitCode=1}
}
