import { cp, readFile, writeFile, mkdir, readdir } from 'node:fs/promises'
import { resolve, relative } from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { publicOffering } from '../../server/customer/offering.mjs'

export const mobileBaseline='55bfa030951d4736a0c06e50eb62e35a387f7640'
function replaceOnce(source,old,replacement) {
  if(source.split(old).length!==2)throw Error('Mobilklientens forventede kilde er endret: '+old.slice(0,70))
  return source.replace(old,replacement)
}
export async function prepareCustomerMobile(sourceArg,outputArg) {
  const source=resolve(sourceArg),output=resolve(outputArg)
  if(!relative(source,output).startsWith('..')||!relative(output,source).startsWith('..'))throw Error('Kilde og output må være separate kataloger.')
  const sha=execFileSync('git',['-C',source,'rev-parse','HEAD'],{encoding:'utf8'}).trim()
  if(sha!==mobileBaseline)throw Error('Bruk den registrerte klientcommiten '+mobileBaseline)
  if(execFileSync('git',['-C',source,'status','--porcelain','--untracked-files=no'],{encoding:'utf8'}).trim())throw Error('Klientkilden har lokale endringer.')
  await mkdir(output,{recursive:true})
  if((await readdir(output)).length)throw Error('Output må være en tom katalog.')
  // Copy tracked blobs from the pinned commit. Untracked files (including
  // local configuration and uploads) must never enter the served artifact.
  const entries=execFileSync('git',['-C',source,'ls-tree','-r','-z',sha,'dist'],{encoding:'utf8'}).split('\0').filter(Boolean)
  for(const entry of entries) {
    const [info,path]=entry.split('\t')
    if(!/^100(?:644|755) blob /.test(info)||!path?.startsWith('dist/')||path.split('/').includes('..'))throw Error('Klientkilden inneholder en uventet filtype.')
    const target=resolve(output,path.slice('dist/'.length))
    await mkdir(resolve(target,'..'),{recursive:true})
    await writeFile(target,execFileSync('git',['-C',source,'show',sha+':'+path],{maxBuffer:16*1024*1024}))
  }
  let html=await readFile(resolve(output,'index.html'),'utf8')
  html=replaceOnce(html,'<head>','<head>\n<meta name="sven-live" content="true">\n<meta name="fellestall-customer-auth" content="true">\n<meta name="referrer" content="no-referrer">')
  html=replaceOnce(html,'<script defer src="./mobile.js"></script>','<script defer src="./customer-storage.js"></script>\n<script defer src="./customer-offer.js"></script>\n<script defer src="./customer-capacity.js"></script>\n<script defer src="./customer-share.js"></script>\n<script defer src="./customer-auth.js"></script>')
  // Styles for the account's subscription page travel with the pinned client.
  html=replaceOnce(html,'</head>','<link rel="stylesheet" href="./customer-subscription.css">\n</head>')
  await writeFile(resolve(output,'index.html'),html)
  await writeFile(resolve(output,'customer-offer.js'),'window.FellestallOffer='+JSON.stringify(publicOffering())+';\n')
  await cp(new URL('../../web/public/customer-subscription.css',import.meta.url),resolve(output,'customer-subscription.css'))
  await cp(new URL('../../web/public/customer-auth.js',import.meta.url),resolve(output,'customer-auth.js'))
  await cp(new URL('../../web/public/customer-storage.js',import.meta.url),resolve(output,'customer-storage.js'))
  await cp(new URL('../../web/public/customer-capacity.js',import.meta.url),resolve(output,'customer-capacity.js'))
  await cp(new URL('../../web/public/customer-share.js',import.meta.url),resolve(output,'customer-share.js'))
  let data=await readFile(resolve(output,'data.js'),'utf8')
  data=replaceOnce(data,"const BASE = 'https://fellestall.no';",'const BASE = location.origin;')
  await writeFile(resolve(output,'data.js'),data)
  let mobile=await readFile(resolve(output,'mobile.js'),'utf8')
  mobile=replaceOnce(mobile,"const key = liveSven?'fellestall-mobil-sven-preview':'fellestall-mobil-1';","const key = window.FellestallCustomer?.storageKey || (liveSven?'fellestall-mobil-sven-preview':'fellestall-mobil-1');")
  mobile=replaceOnce(mobile,'function readSaved() {','function readSaved() {\n  if(window.FellestallCustomer) return window.FellestallCustomer.readSaved();')
  mobile=replaceOnce(mobile,'localStorage.setItem(key, JSON.stringify(saved)); return true;','localStorage.setItem(key, JSON.stringify(saved)); window.FellestallCustomer?.sync(saved); return true;')
  mobile=replaceOnce(mobile,"if(liveSven&&location.hash==='#sven') saved.session=true;", "if(window.FellestallCustomer) { saved.session=Boolean(window.FellestallCustomer.user); if(saved.session) for(const field of ['name','email']) if(!Object.hasOwn(window.FellestallCustomer.initialContent,field)) saved[field]=window.FellestallCustomer.user[field]; } else if(liveSven&&location.hash==='#sven') saved.session=true;")
  mobile=replaceOnce(mobile,"['email','E-post','email','email',254]","['email','Kontakt-e-post','email','email',254]")
  mobile=replaceOnce(mobile,'<small>Lokal testkonto</small>','<small>Fellestall-konto</small>')
  mobile=replaceOnce(mobile,'Profilopplysningene lagres i denne nettleseren.','Profilopplysningene lagres på kontoen din. Kontakt-e-post i profilen endrer ikke adressen du logger inn med.')
  mobile=replaceOnce(mobile,'function accountView(detail) {','function accountView(detail) {\n  if(window.FellestallCustomer) return window.FellestallCustomer.accountView(detail);')
  mobile=replaceOnce(mobile,"  if(section==='municipal') {\n    const custom=", "  if(section==='work'&&window.FellestallCustomer)inputs=window.FellestallCustomer.workFields(inputs);\n  if(section==='municipal') {\n    const custom=")
  mobile=replaceOnce(mobile,'function settingsView(detail) {','function settingsView(detail) {\n  const customerView=window.FellestallCustomer?.settingsView(detail); if(customerView) return customerView;')
  mobile=replaceOnce(mobile,'function downloadLocalData() {','function downloadLocalData() {\n  if(window.FellestallCustomer?.user) return window.FellestallCustomer.exportLocal();')
  mobile=replaceOnce(mobile,'function monthlyQuota(now=new Date()) {','function monthlyQuota(now=new Date()) {\n  if(window.FellestallCustomer?.user) return window.FellestallCustomer.monthlyQuota();')
  mobile=replaceOnce(mobile,'function recordPreviewUsage(message) {','function recordPreviewUsage(message) {\n  if(window.FellestallCustomer?.user) { void window.FellestallCustomer.refreshUsage({force:true}); return; }')
  mobile=replaceOnce(mobile,'function quotaMeter({totalUsedPercent}=monthlyQuota()) {','function quotaMeter({totalUsedPercent}=monthlyQuota()) {\n  if(window.FellestallCustomer?.user) return window.FellestallCustomer.capacityMeter();')
  mobile=replaceOnce(mobile,'function quotaSheet() {','function quotaSheet() {\n  if(window.FellestallCustomer?.user) { void window.FellestallCustomer.capacitySheet(); return; }')
  mobile=replaceOnce(mobile,'function capacityTopupSheet() {','function capacityTopupSheet() {\n  if(window.FellestallCustomer?.user) return window.FellestallCustomer.billingUnavailable();')
  mobile=replaceOnce(mobile,'function confirmCapacityTopup() {','function confirmCapacityTopup() {\n  if(window.FellestallCustomer?.user) return window.FellestallCustomer.billingUnavailable();')
  mobile=replaceOnce(mobile,"'Samtaler i forhåndsvisningen lagres på denne enheten.'","'Samtaler lagres på Fellestall-kontoen din og kan åpnes på andre enheter.'")
  mobile=replaceOnce(mobile,'function talkHistory() {','function talkHistory() {\n  const customerDelete=talk=>window.FellestallCustomer?`<button type="button" class="btn" data-customer-delete="conversations" data-id="${esc(talk.id)}">Slett ${esc(talk.title)}</button>`:``;')
  mobile=replaceOnce(mobile,"'button'))):empty('Samtalene dine vises her når du har stilt ditt første spørsmål.')));","'button')+customerDelete(talk))):empty('Samtalene dine vises her når du har stilt ditt første spørsmål.')));")
  mobile=replaceOnce(mobile,"  const id=event.target.id;\n  const fields=new FormData(event.target);", "  const id=event.target.id;\n  if(window.FellestallCustomer?.handlesForm(id,event.target)) { void window.FellestallCustomer.submitForm(event.target); return; }\n  const fields=new FormData(event.target);")
  mobile=replaceOnce(mobile,"    case 'logout':\n      saved.session=false;", "    case 'logout':\n      if(window.FellestallCustomer) { void window.FellestallCustomer.logout(); break; }\n      saved.session=false;")
  mobile=replaceOnce(mobile,'async function liveReply(item, history, resume) {','async function liveReply(item, history, resume) {\n  const customerTalk=saved.talks.find(talk=>talk.messages.includes(item));\n  if(!resume) await window.FellestallCustomer?.prepareTalk(customerTalk);')
  mobile=replaceOnce(mobile,'  const previous=talk.messages.at(-1)?.subject;','  if(window.FellestallCustomer&&talk.title===\'Ny samtale\'&&!talk.messages.length) talk.title=(attachment?.title||cleaned).slice(0,90);\n  const previous=talk.messages.at(-1)?.subject;')
  mobile=replaceOnce(mobile,'    requestId:item.requestId,question:questionWithAttachment(item.question,item.attachment),history,model:item.model,effort:item.effort,','    requestId:item.requestId,question:questionWithAttachment(item.question,item.attachment),history,model:item.model,effort:item.effort,\n    ...(window.FellestallCustomer?{conversationId:customerTalk.id,...(customerTalk.projectId?{projectId:customerTalk.projectId}:{})}:{}),')
  mobile=replaceOnce(mobile,'  let body=resume?{requestId:item.requestId,resume:true}:{','  let body=item.quotaBlocked?{requestId:item.requestId,resume:true,retryQuota:true}:resume?{requestId:item.requestId,resume:true}:{')
  mobile=replaceOnce(mobile,"recoverable:data.recoverable===true,...usage};","recoverable:data.recoverable===true,quotaBlocked:data.quotaBlocked===true,...usage};")
  mobile=replaceOnce(mobile,"!item.requestId||!item.recoverable||pendingAnswers.has(item)","!item.requestId||!item.recoverable||item.quotaBlocked||pendingAnswers.has(item)")
  mobile=replaceOnce(mobile,'      delete item.background;','      delete item.background;\n      delete item.quotaBlocked;')
  mobile=replaceOnce(mobile,"settingStatus('Lokal testkonto','Passord, totrinnsbekreftelse og aktive økter krever tilkobling til Fellestall-kontoen.')", "(window.FellestallCustomer?settingStatus('Fellestall-konto',saved.session?window.FellestallCustomer.user.email:'Logg inn for å bruke kontoen din.'):settingStatus('Lokal testkonto','Passord, totrinnsbekreftelse og aktive økter krever tilkobling til Fellestall-kontoen.'))")
  mobile=mobile.replaceAll("fetch('/api/sven/chat'","(window.FellestallCustomer?.fetch || fetch)('/api/sven/chat'")
  await writeFile(resolve(output,'mobile.js'),mobile)
  let workspace=await readFile(resolve(output,'sven-workspace.js'),'utf8')
  workspace=replaceOnce(workspace,"indexedDB.open('fellestall-sven-private-assets',1)","indexedDB.open(window.FellestallCustomer?.assetDatabase || 'fellestall-sven-private-assets',1)")
  workspace=replaceOnce(workspace,'async function svenAsset(operation,value) {','async function svenAsset(operation,value) {\n  if(window.FellestallCustomer&&operation===\'get\') return window.FellestallCustomer.asset(value);')
  workspace=replaceOnce(workspace,'{visual=false,project=false}={}','{visual=false,project=false,projectId}={}')
  workspace=replaceOnce(workspace,"{action:'extract',name:file.name,data:await svenFileData(file),", "{action:'extract',name:file.name,data:await svenFileData(file),...(projectId?{projectId}:{}),...(!project&&saved.activeTalk?{conversationId:saved.activeTalk,...(saved.activeProject?{projectId:saved.activeProject}:{})}:{}),")
  workspace=replaceOnce(workspace,'svenPrepareAsset(file,{project:true})','svenPrepareAsset(file,{project:true,projectId})')
  workspace=replaceOnce(workspace,'Prosjekter og filer lagres i denne nettleseren.','Prosjekter og filer lagres på Fellestall-kontoen din.')
  workspace=replaceOnce(workspace,'    ${projectActions}`);','    ${projectActions}${project&&window.FellestallCustomer?`<button type="button" class="btn" data-customer-delete="projects" data-id="${esc(project.id)}">Slett prosjekt med innhold</button>`:``}`);')
  workspace=replaceOnce(workspace,'function svenCreateProject(name) {','async function svenCreateProject(name) {')
  workspace=replaceOnce(workspace,"  const project={id:crypto.randomUUID(),name:title,assets:[]};\n  saved.svenProjects.unshift(project);", "  const project={id:crypto.randomUUID(),name:title,assets:[]};\n  try { await window.FellestallCustomer?.createProject(project); } catch(error) { notify(error.message); return; }\n  saved.svenProjects.unshift(project);")
  workspace=replaceOnce(workspace,'    meta.assetId=crypto.randomUUID();','    meta.assetId=parsed.assetId||crypto.randomUUID();')
  // All extracted attachments retain their server-owned ID, including text files.
  workspace=replaceOnce(workspace,'  return meta;','  if(parsed.assetId) meta.assetId=parsed.assetId;\n  return meta;')
  await writeFile(resolve(output,'sven-workspace.js'),workspace)
  for(const name of ['sven-files.js','sven-insights.js','sven-share.js']) {
    let text=await readFile(resolve(output,name),'utf8')
    text=text.replaceAll("fetch('/api/sven/","(window.FellestallCustomer?.fetch || fetch)('/api/sven/")
    if(name==='sven-files.js')text=replaceOnce(text,'async function svenFileRequest(body) {',"async function svenFileRequest(body) {\n  if(window.FellestallCustomer&&body.action==='extract'&&!body.requestId) body.requestId=[...crypto.getRandomValues(new Uint8Array(32))].map(byte=>byte.toString(16).padStart(2,'0')).join('');")
    if(name==='sven-files.js')text=replaceOnce(text,'async function svenReadFiles(selection) {','async function svenReadFiles(selection) {\n  if(window.FellestallCustomer&&selection.length) { try { await window.FellestallCustomer.prepareUpload(); } catch(error) { notify(error.message); return; } }')
    if(name==='sven-share.js')text=replaceOnce(text,'Alle som har både lenken og tilgang til previewen kan lese kopien.','Alle som har lenken kan lese kopien. Den kan inneholde utdrag fra private vedlegg. Se gjennom innholdet før du deler. Sletting av originalen trekker ikke tilbake kopien.')
    if(name==='sven-share.js') {
      text=replaceOnce(text,"    if(svenSnapshotExcluded.has(tag)) return;","    if(tag==='svg'&&window.FellestallShare) { const safe=window.FellestallShare.cloneSvg(node); if(safe) to.append(safe); return; }\n    if(window.FellestallShare) { const swatch=window.FellestallShare.cloneSwatch(node); if(swatch) { to.append(swatch); return; } }\n    if(svenSnapshotExcluded.has(tag)) return;")
      text=replaceOnce(text,'    const safe=document.createElement(tag);','    const safe=document.createElement(tag);\n    if(window.FellestallShare) safe.className=window.FellestallShare.safeClasses(node);')
      text=replaceOnce(text,'.sven-table-scroll{overflow:auto}</style>','.sven-table-scroll{overflow:auto}${window.FellestallShare?.styles||\'\'}</style>')
      text=replaceOnce(text,'<main><h1>','<main class="sven-shared-copy"><h1>')
    }
    await writeFile(resolve(output,name),text)
  }
  const customerRoot=fileURLToPath(new URL('../..',import.meta.url))
  await writeFile(resolve(output,'customer-source.json'),JSON.stringify({mobile:sha,
    customer:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',cwd:customerRoot}).trim(),
    customerDirty:Boolean(execFileSync('git',['status','--porcelain'],{encoding:'utf8',cwd:customerRoot}).trim())},null,2)+'\n')
  return {directory:output,mobile:sha}
}
if(process.argv[1]===fileURLToPath(import.meta.url)) {
  const [source,output]=process.argv.slice(2)
  if(!source||!output)throw Error('Bruk: node scripts/customer/prepare-mobile.mjs <privat-klientrepo> <output>')
  console.log(JSON.stringify(await prepareCustomerMobile(source,output)))
}
