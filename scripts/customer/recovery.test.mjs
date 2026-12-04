import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { customerDatabase } from './test-support.mjs'
import { backupCustomerContent,backupErasureLedger,restoreCustomerContent,verifyCustomerBackup } from '../../server/customer/backup.mjs'
import { customerEncryption } from '../../server/customer/storage.mjs'
import { customerBackupStore } from '../../server/customer/backup-store.mjs'
import { createCustomerService } from '../../server/customer/service.mjs'
import { customerPolicyVersion } from '../../server/customer/policy.mjs'
const consentChoice=accepted=>({accepted,version:customerPolicyVersion})

test('privat backup krever automatisk utløp og riktig tilbakelesing; gjenoppretting bevarer konto og kostnadsvern',async t=>{
  const source=await customerDatabase(),target=await customerDatabase();t.after(()=>source.engine.close());t.after(()=>target.engine.close())
  const alice=await source.register('recovery-alice@example.test'),bob=await source.register('recovery-bob@example.test')
  const storage=source.service.storage,ops=source.service.operations
  await storage.write(alice.user,[{kind:'preferences',id:'politicalConsent',version:0,value:consentChoice(true)},{kind:'preferences',id:'affiliation',version:0,value:'Syntetisk parti'}])
  await source.service.quota.reserve({userId:alice.user.id,requestId:'d'.repeat(64),phase:'answer',model:'claude-sonnet-5-5',params:{meterInputTokens:100,maxTokens:1024}})
  let object,expiry=new Date(Date.now()+29*86400000),corrupt=false
  const url='https://example.private.blob.vercel-storage.com/sven-backups/test-recovery/archive.json'
  const adapter={
    put:async(_path,bytes,options)=>{assert.equal(options.access,'private');assert.equal(options.ttlDays,29);object=Buffer.from(bytes);return {url}},
    head:async()=>({expiresAt:expiry}),
    get:async()=>({statusCode:200,blob:{size:object.length},stream:new Response(corrupt?Buffer.from('corrupt'):object).body}),
    del:async()=>{},
  }
  const store=customerBackupStore({token:'synthetic-only',prefix:'sven-backups/test-recovery/',adapter})
  const result=await ops.runBackup(store)
  assert.equal(result.verified,true);assert.equal(result.manifest.verified.recoveryState,true)
  assert.equal((await ops.runBackup(store)).skipped,true)
  const envelope=await store.read(url,result.manifest.sha256)
  assert(!object.includes(Buffer.from(alice.user.email)),'Ingen autentiseringsadresse i klartekst i lagringen')
  await source.service.storage.write(alice.user,[{kind:'preferences',id:'politicalConsent',version:1,value:consentChoice(false)}])
  await storage.deleteAccount(bob.user)
  const ledger=await backupErasureLedger(source.pool,source.secret)
  await restoreCustomerContent(target.pool,source.secret,envelope.backup,{isolated:true,erasureLedger:ledger,recoverAccounts:true})
  const restored=createCustomerService({pool:target.pool,secret:source.secret,origin:source.service.origin,mail:target.mail})
  const rows=(await target.pool.query('SELECT id,email FROM ft_customer_user')).rows
  assert.deepEqual(rows,[{id:alice.user.id,email:alice.user.email}])
  const docs=(await restored.storage.list(alice.user)).items
  assert.equal(docs.find(row=>row.id==='affiliation').value,null)
  assert.equal(docs.find(row=>row.id==='politicalConsent').value,null)
  assert.equal((await restored.operations.control()).paused,true)
  assert.equal((await target.pool.query('SELECT count(*)::int AS n FROM ft_customer_session')).rows[0].n,0)
  assert.equal((await target.pool.query('SELECT state FROM ft_customer_meter')).rows[0].state,'unknown')
  assert.equal((await target.pool.query('SELECT blocked_reason FROM ft_customer_quota_global')).rows[0].blocked_reason,'recovery-review')
  assert((await target.pool.query('SELECT password FROM ft_customer_account')).rows[0].password,'Sikker passordhash er gjenopprettet')
  corrupt=true
  await assert.rejects(store.read(url,result.manifest.sha256),/kontrollsum/)
  await assert.rejects(ops.runBackup(store,{force:true}),/kunne ikke bekreftes/)
  assert.equal((await ops.control()).backup_error,true)
  corrupt=false;expiry=new Date(Date.now()+40*86400000)
  await assert.rejects(ops.runBackup(store,{force:true}),/kunne ikke bekreftes/)
  assert.equal((await ops.control()).backup_lease_owner,null)
  await assert.rejects(store.read('https://example.com/private',result.manifest.sha256),/private område/)
})

test('samtykke håndheves på serveren og kan trekkes tilbake uten at andre profilvalg tapes',async t=>{
  const db=await customerDatabase();t.after(()=>db.engine.close())
  const user=(await db.register('consent@example.test')).user,s=db.service.storage
  await assert.rejects(s.write(user,[{kind:'preferences',id:'offices',version:0,value:'Verv'}]),error=>error.status===403)
  await s.write(user,[{kind:'preferences',id:'politicalConsent',version:0,value:consentChoice(true)},{kind:'preferences',id:'offices',version:0,value:'Verv'},{kind:'preferences',id:'job',version:0,value:'Rådgiver'}])
  await assert.rejects(s.write(user,[{kind:'preferences',id:'politicalConsent',version:1,value:{accepted:true,version:'old-policy'}}]),/Ugyldig profilvalg/)
  const consent=(await s.list(user)).items.find(row=>row.id==='politicalConsent').value
  assert.equal(consent.accepted,true);assert(Number.isFinite(Date.parse(consent.recordedAt)))
  await assert.rejects(s.write(user,[{kind:'preferences',id:'politicalConsent',version:1,value:consent}]),/Ugyldig profilvalg/)
  await s.write(user,[{kind:'preferences',id:'politicalConsent',version:1,value:consentChoice(false)}])
  const items=(await s.list(user)).items
  assert.equal(items.find(row=>row.id==='offices').value,'')
  assert.equal(items.find(row=>row.id==='job').value,'Rådgiver')
  await assert.rejects(s.write(user,[{kind:'preferences',id:'offices',version:2,value:'Verv på nytt'}]),error=>error.status===403)
  await db.pool.query("UPDATE ft_customer_erasure SET erased_at=now()-interval '85 days'")
  await s.write(user,[{kind:'preferences',id:'politicalConsent',version:2,value:consentChoice(true)},{kind:'preferences',id:'offices',version:2,value:'Nytt verv'}])
  await s.write(user,[{kind:'preferences',id:'politicalConsent',version:3,value:consentChoice(false)}])
  assert.equal((await db.pool.query("SELECT count(*)::int AS n FROM ft_customer_erasure WHERE erased_at<now()-interval '1 minute'")).rows[0].n,0,'Ny tilbaketrekking må fornye slettelogg også når samme profilfelt er slettet før')
})

test('utgåtte eller skadde arkiv kan ikke omgå sletteloggens oppbevaringstid',async t=>{
  const db=await customerDatabase();t.after(()=>db.engine.close())
  const backup=await backupCustomerContent(db.pool,db.secret),ledger=await backupErasureLedger(db.pool,db.secret)
  const crypto=customerEncryption(db.secret),purpose='fellestall-customer-content-backup-v1'
  const state=crypto.open(purpose,backup.archive);state.createdAt=new Date(Date.now()-31*86400000).toISOString()
  backup.archive=crypto.seal(purpose,state);backup.sha256=createHash('sha256').update(backup.archive).digest('hex')
  assert.throws(()=>verifyCustomerBackup(db.secret,backup,ledger),/oppbevaringstid/)
})
