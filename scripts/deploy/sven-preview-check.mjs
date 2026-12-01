import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { projectId } from '../admin/provision.mjs'

const requirements=[
  ['database',['DATABASE_URL']],
  ['customerSecret',['FELLESTALL_CUSTOMER_AUTH_SECRET','BETTER_AUTH_SECRET']],
  ['model',['SVEN_ANTHROPIC_API_KEY']],
  ['quotas',['FELLESTALL_SVEN_QUOTAS']],
  ['emailKey',['RESEND_API_KEY']],
  ['emailSender',['FELLESTALL_CUSTOMER_EMAIL_FROM','FELLESTALL_EMAIL_FROM']],
]

// Metadata only: deliberately never inspect or return environment values.
export function inspectPreviewEnvironment(envs,{branch='feat/sven-grunnmur'}={}) {
  if(!Array.isArray(envs))throw Error('Forventet en liste med miljømetadata.')
  const applicable=envs.filter(row=>row.target?.includes('preview')&&(!row.gitBranch||row.gitBranch===branch))
  const checks=requirements.map(([id,keys])=>({id,configured:keys.some(key=>applicable.some(row=>row.key===key)),variables:keys}))
  return {target:'preview',branch,configurationComplete:checks.every(check=>check.configured),checks,
    missing:checks.filter(check=>!check.configured).map(check=>check.id),
    limits:'Bare variabelnavn og miljøtilordning er kontrollert. Databaseisolasjon, gyldige verdier, levering og modelltilgang må prøves separat.'}
}

function previewOrigin(deployment) {
  if(deployment?.projectId!==projectId||deployment.target!=='preview'||deployment.readyState!=='READY'||!/^dpl_[A-Za-z0-9]+$/.test(deployment.id||'')) {
    throw Error('Kontrollen krever en READY Preview-utrulling i prosjektet fellestall.')
  }
  let url
  try {url=new URL(deployment.url)}catch{throw Error('Ugyldig Preview-adresse.')}
  if(url.protocol!=='https:'||!url.hostname.endsWith('.vercel.app')||url.username||url.password||url.port||url.pathname!=='/'||url.search||url.hash)throw Error('Forventet eksakt HTTPS-origin på vercel.app.')
  return url.origin
}

// Uses an operator-verified descriptor from the Vercel deployment metadata.
// No registration, email, authenticated cookie or model question is submitted.
// The first customer API request can initialize the additive customer schema.
export async function probePreview(deployment,{fetcher=fetch,bypass=process.env.VERCEL_AUTOMATION_BYPASS_SECRET}={}) {
  const origin=previewOrigin(deployment),checks=[]
  const phone='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'
  async function check(id,path,expected,{headers={},method='GET',body,inspect}={}) {
    try {
      const response=await fetcher(origin+path,{method,body,redirect:'manual',signal:AbortSignal.timeout(30000),
        headers:{...headers,...(bypass?{'x-vercel-protection-bypass':bypass}:{})}})
      const passed=response.status===expected&&(!inspect||await inspect(response))
      await response.body?.cancel().catch(()=>{})
      checks.push({id,passed:Boolean(passed),status:response.status,expected})
    } catch {checks.push({id,passed:false,error:'HTTP-kontrollen kunne ikke fullføres.'})}
  }
  await check('desktop','/',200)
  // Do not continue into APIs when platform protection blocks the first page.
  if(checks[0].status===401||checks[0].status===403)return {httpChecksPassed:false,checks,protectionBlocked:true,modelEmailQueueVerified:false}
  await check('phone','/?sven_preview_check=1',307,{headers:{'user-agent':phone},inspect:response=>response.headers.get('location')==='/mobil/?sven_preview_check=1'})
  await check('iframe','/',200,{headers:{'user-agent':phone,'sec-fetch-dest':'iframe'}})
  await check('mobile','/mobil/',200,{inspect:async response=>{
    const html=await response.text();return html.includes('customer-auth.js')&&html.includes('customer-share.js')
  }})
  await check('customerConfig','/api/customer/config',200,{inspect:async response=>{
    const config=await response.json();return config.enabled===true&&config.registrationReady===true&&config.recoveryEmailReady===true
  }})
  await check('guestSession','/api/customer/session',401)
  await check('guestChat','/api/sven/chat',401)
  for(const path of ['file','watch'])await check('guest'+path[0].toUpperCase()+path.slice(1),'/api/sven/'+path,401,{method:'POST',body:'{}',headers:{origin,'content-type':'application/json'}})
  await check('unknownSven','/api/sven/ukjent',404)
  return {deploymentId:deployment.id,url:origin,target:'preview',httpChecksPassed:checks.every(check=>check.passed),checks,modelEmailQueueVerified:false}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  const args=process.argv.slice(2)
  if(args.length!==2||!['metadata','http'].includes(args[0]))throw Error('Bruk: node scripts/deploy/sven-preview-check.mjs metadata <miljømetadata.json> | http <verifisert-preview.json>')
  try {
    const input=JSON.parse(await readFile(resolve(args[1]),'utf8'))
    if(input.projectId!==projectId)throw Error('Feil Vercel-prosjekt.')
    const report=args[0]==='metadata'?inspectPreviewEnvironment(input.envs):await probePreview(input)
    console.log(JSON.stringify(report,null,2))
    if(!(args[0]==='metadata'?report.configurationComplete:report.httpChecksPassed))process.exitCode=1
  }catch{console.error('Preview-kontrollen feilet. Kontroller metadata, mål og tilgang; ingen inngangsverdier skrives ut.');process.exitCode=1}
}
