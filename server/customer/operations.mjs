import { randomBytes } from 'node:crypto'
import { customerError } from './resources.mjs'
import { quotaPeriod } from './quota-config.mjs'
import { operationsPolicy } from './policy.mjs'

export { operationsPolicy } from './policy.mjs'
const reasons=new Set(['maintenance','incident','cost-review','release','restore'])

export function customerOperations({pool,quota,secret,now=()=>new Date()}) {
  const db=async(...args)=>(await pool.query(...args)).rows
  const cutoff=ms=>new Date(now().getTime()-ms)
  async function control() {
    const [row]=await db('SELECT * FROM ft_customer_operations WHERE id=1')
    if(!row)throw Error('Sven mangler driftskontroll.')
    return row
  }
  async function setPaused(paused,reason) {
    if(typeof paused!=='boolean'||!reasons.has(reason))throw customerError('Velg en gyldig driftsendring.')
    await db('UPDATE ft_customer_operations SET paused=$1,pause_reason=$2,changed_at=$3 WHERE id=1',[paused,reason,now()])
    return {paused,reason,changedAt:now().toISOString(),inFlightMayFinish:true}
  }
  async function beginPing() {
    const id=randomBytes(32).toString('hex')
    const rows=await db(`UPDATE ft_customer_operations SET ping_id=$1,ping_sent_at=$2
      WHERE id=1 AND (ping_sent_at IS NULL OR ping_sent_at<$3) RETURNING ping_id,ping_sent_at`,[id,now(),cutoff(5*60000)])
    return rows[0]?{id:rows[0].ping_id,sentAt:new Date(rows[0].ping_sent_at).toISOString()}:null
  }
  async function receivePing(id) {
    if(!/^[a-f0-9]{64}$/.test(id||''))return false
    const rows=await db(`UPDATE ft_customer_operations SET ping_received_at=$2 WHERE id=1 AND ping_id=$1
      AND ping_sent_at>=$3 AND (ping_received_at IS NULL OR ping_received_at<ping_sent_at) RETURNING id`,[id,now(),cutoff(15*60000)])
    return Boolean(rows.length)
  }
  async function snapshot() {
    const [state,jobs,meters,global,stalled,recent]=await Promise.all([
      control(),
      db('SELECT job_status,count(*)::int AS count FROM ft_customer_job GROUP BY job_status'),
      db(`SELECT state,count(*)::int AS count,coalesce(sum(cost),0)::text AS cost FROM ft_customer_meter
        WHERE updated_at>=$1 OR state IN ('reserved','running','unknown') GROUP BY state`,[cutoff(86400000)]),
      db('SELECT spent::text,held::text,blocked,blocked_reason FROM ft_customer_quota_global WHERE period=$1',[quotaPeriod(now()).key]),
      db(`SELECT storage_key,request_id,job_status,job_phase,result_status,updated_at FROM ft_customer_job
        WHERE job_status IN ('queued','running') AND updated_at<$1 ORDER BY updated_at LIMIT 50`,[cutoff(operationsPolicy.stalledMinutes*60000)]),
      db('SELECT job_status,count(*)::int AS count FROM ft_customer_job WHERE updated_at>=$1 GROUP BY job_status',[cutoff(86400000)]),
    ])
    return {checkedAt:now().toISOString(),paused:state.paused,pauseReason:state.pause_reason,changedAt:state.changed_at,
      queue:{sentAt:state.ping_sent_at,receivedAt:state.ping_received_at},
      maintenanceAt:state.maintenance_at,backup:{at:state.backup_at,verifiedAt:state.backup_verified_at,failed:state.backup_error,manifest:state.backup_manifest},
      jobs:Object.fromEntries(jobs.map(row=>[row.job_status,row.count])),recentJobs:Object.fromEntries(recent.map(row=>[row.job_status,row.count])),stalled,
      usage:{period:quotaPeriod(now()).key,configured:quota.config.ready,limitNano:quota.config.globalMonthlyNano??null,spentNano:Number(global[0]?.spent??0),heldNano:Number(global[0]?.held??0),
        blocked:Boolean(global[0]?.blocked),reason:global[0]?.blocked_reason??null,meters},
      policy:operationsPolicy}
  }
  async function inspectJob(requestId) {
    if(!/^[a-f0-9]{64}$/.test(requestId||''))throw customerError('Oppgi en gyldig jobb-ID.')
    // Never select titles, names, email, files, prompts, checkpoint data or responses.
    const jobs=await db('SELECT storage_key,request_id,job_status,job_phase,result_status,lease_until,updated_at FROM ft_customer_job WHERE request_id=$1 OR storage_key=$2',[requestId,'request-v2:'+requestId])
    const ids=[...new Set([requestId,...jobs.map(job=>job.request_id)])]
    const meters=await db('SELECT id,request_id,phase,model,state,reserved::text,cost::text,provider_request_id,usage,created_at,updated_at FROM ft_customer_meter WHERE request_id=ANY($1::text[]) ORDER BY created_at LIMIT 100',[ids])
    return {requestId,jobs,meters}
  }
  async function maintain() {
    const meter=await quota.maintain(quotaPeriod(now()).key)
    await db('DELETE FROM ft_customer_session WHERE "expiresAt"<$1',[now()])
    await db('DELETE FROM ft_customer_verification WHERE "expiresAt"<$1',[now()])
    await db('DELETE FROM ft_customer_rate_limit WHERE "lastRequest"<$1',[cutoff(86400000).getTime()])
    await db("DELETE FROM ft_customer_meter WHERE state IN ('settled','rejected') AND updated_at<$1",[cutoff(operationsPolicy.meterDays*86400000)])
    await db('DELETE FROM ft_customer_erasure WHERE erased_at<$1',[cutoff(operationsPolicy.erasureDays*86400000)])
    await db('UPDATE ft_customer_operations SET maintenance_at=$1 WHERE id=1',[now()])
    return {checkedAt:now().toISOString(),meter}
  }
  async function backupResult(manifest,error=false) {
    if(error){await db('UPDATE ft_customer_operations SET backup_error=true WHERE id=1');return}
    await db('UPDATE ft_customer_operations SET backup_at=$1,backup_verified_at=$1,backup_error=false,backup_manifest=$2 WHERE id=1',[now(),JSON.stringify(manifest)])
  }
  async function runBackup(store,{force=false}={}) {
    const owner=randomBytes(32).toString('hex')
    const rows=await db(`UPDATE ft_customer_operations SET backup_lease_owner=$1,backup_lease_until=$2
      WHERE id=1 AND (backup_lease_until IS NULL OR backup_lease_until<$3)
      AND ($4 OR backup_error OR backup_verified_at IS NULL OR backup_verified_at<$5) RETURNING id`,
    [owner,new Date(now().getTime()+600000),now(),Boolean(force),cutoff(23*3600000)])
    if(!rows.length)return {skipped:true}
    try {
      if(!store?.ready)throw Error('Backupmål mangler.')
      const manifest=await store.create({pool,secret})
      const saved=await db(`UPDATE ft_customer_operations SET backup_at=$2,backup_verified_at=$2,backup_error=false,backup_manifest=$3
        WHERE id=1 AND backup_lease_owner=$1 AND backup_lease_until>$2 RETURNING id`,[owner,now(),JSON.stringify(manifest)])
      if(!saved.length)throw Error('Backupkontrollen har mistet driftslåsen.')
      return {verified:true,manifest}
    }catch{
      await db('UPDATE ft_customer_operations SET backup_error=true WHERE id=1 AND backup_lease_owner=$1',[owner])
      throw Error('Kundebackup kunne ikke bekreftes. Se driftskontrollen; ingen privat feiltekst er logget.')
    }finally{await db('UPDATE ft_customer_operations SET backup_lease_owner=NULL,backup_lease_until=NULL WHERE id=1 AND backup_lease_owner=$1',[owner])}
  }
  async function health({enabled,modelReady,emailReady,production=false,publishPing}={}) {
    if(!enabled)return {status:'degraded',message:'Sven er ikke aktivert for kunder.',issues:['disabled']}
    await quota.maintain(quotaPeriod(now()).key)
    let queueSendFailed=false
    if(publishPing) {
      const ping=await beginPing()
      if(ping)try{await publishPing(ping)}catch{queueSendFailed=true}
    }
    const report=await snapshot(),issues=[],critical=[]
    if(!modelReady)critical.push('model-key')
    if(!quota.config.ready)critical.push('quota-config')
    if(!emailReady)critical.push('account-email')
    if(queueSendFailed)critical.push('queue-send')
    if(!report.queue.receivedAt||Date.parse(report.queue.receivedAt)<cutoff(12*60000).getTime())issues.push('queue-heartbeat')
    if(report.stalled.length)critical.push('stalled-jobs')
    if(report.recentJobs.failed>=3&&report.recentJobs.failed/((report.recentJobs.complete??0)+report.recentJobs.failed)>=.2)issues.push('model-errors')
    if(report.jobs.unclassified)issues.push('unclassified-jobs')
    if(report.usage.meters.some(row=>row.state==='unknown'&&row.count))issues.push('unknown-usage')
    if(report.usage.meters.some(row=>['running','reserved'].includes(row.state)&&row.count)&&report.usage.blocked)issues.push('held-usage')
    if(report.paused)issues.push('operator-pause')
    if(report.usage.blocked)issues.push('cost-stop')
    if(report.usage.limitNano&&(report.usage.spentNano+report.usage.heldNano)/report.usage.limitNano>=.9)issues.push('cost-limit')
    if(production&&(!report.maintenanceAt||Date.parse(report.maintenanceAt)<cutoff(26*3600000).getTime()))issues.push('maintenance-stale')
    if(production&&(report.backup.failed||!report.backup.verifiedAt||Date.parse(report.backup.verifiedAt)<cutoff(26*3600000).getTime()))critical.push('backup-stale')
    return {status:critical.length?'outage':issues.length?'degraded':'operational',
      message:critical.length?'Svens chat eller driftsberedskap har et avvik.':issues.length?'Sven har en driftsbegrensning.':'Svens kundetjeneste og køkontroll svarer normalt.',issues:[...critical,...issues],report}
  }
  return {control,snapshot,setPaused,beginPing,receivePing,inspectJob,maintain,backupResult,runBackup,health}
}
