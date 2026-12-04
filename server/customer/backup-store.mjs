import { createHash,randomUUID } from 'node:crypto'
import { put,get,head,del } from '@vercel/blob'
import { backupCustomerContent,backupErasureLedger,verifyCustomerBackup } from './backup.mjs'
import { operationsPolicy } from './policy.mjs'

const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
export function customerBackupStore({token=process.env.FELLESTALL_SVEN_BACKUP_BLOB_TOKEN,
  prefix='sven-backups/production/',adapter={put,get,head,del}}={}) {
  if(!/^sven-backups\/(?:production|test-[a-z0-9-]+)\/$/.test(prefix))throw Error('Ugyldig backupområde.')
  const ready=Boolean(token)
  function privatePath(url) {
    let parsed
    try{parsed=new URL(url)}catch{throw Error('Ugyldig privat backupadresse.')}
    if(parsed.protocol!=='https:'||!parsed.hostname.endsWith('.private.blob.vercel-storage.com')||parsed.username||parsed.password||parsed.search||parsed.hash||!parsed.pathname.startsWith('/'+prefix))throw Error('Backup må ligge i riktig private område.')
    return parsed.pathname.slice(1)
  }
  async function read(url,expectedHash) {
    if(!ready)throw Error('Privat backupmål er ikke konfigurert.')
    privatePath(url)
    const result=await adapter.get(url,{access:'private',token,useCache:false})
    if(!result||result.statusCode!==200||result.blob.size>240_000_000)throw Error('Backup kunne ikke leses tilbake.')
    const bytes=Buffer.from(await new Response(result.stream).arrayBuffer())
    if(hash(bytes)!==expectedHash)throw Error('Tilbakelest backup har feil kontrollsum.')
    return JSON.parse(bytes.toString('utf8'))
  }
  async function create({pool,secret}) {
    if(!ready)throw Error('Privat backupmål er ikke konfigurert.')
    const backup=await backupCustomerContent(pool,secret,{includeRecoveryState:true}),erasures=await backupErasureLedger(pool,secret)
    const envelope={version:1,createdAt:new Date().toISOString(),keyFingerprint:hash(secret).slice(0,16),backup,erasures}
    const bytes=Buffer.from(JSON.stringify(envelope)),sha256=hash(bytes)
    const object=await adapter.put(prefix+envelope.createdAt.slice(0,10)+'/'+randomUUID()+'.json',bytes,
      // Blob rounds expiry to a UTC day boundary. Use one fewer TTL day so
      // provider-side deletion stays within our maximum retention period.
      {access:'private',token,addRandomSuffix:false,allowOverwrite:false,contentType:'application/json',cacheControlMaxAge:60,ttlDays:operationsPolicy.backupDays-1})
    const pathname=privatePath(object.url),info=await adapter.head(object.url,{token})
    const expires=Date.parse(info.expiresAt)
    if(!Number.isFinite(expires)||expires<=Date.now()||expires>Date.now()+(operationsPolicy.backupDays*86400000)+300000)throw Error('Backupmålet bekreftet ikke automatisk oppbevaringstid.')
    const stored=await read(object.url,sha256)
    const verified=verifyCustomerBackup(secret,stored.backup,stored.erasures)
    return {pathname,url:object.url,sha256,bytes:bytes.length,expiresAt:new Date(expires).toISOString(),keyFingerprint:envelope.keyFingerprint,verified}
  }
  return {ready,create,read,remove:async url=>{privatePath(url);await adapter.del(url,{token})}}
}
