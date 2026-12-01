import { QueueClient } from '@vercel/queue'
import { customerRuntime } from '../customer/runtime.mjs'
import { customerBackupStore } from '../customer/backup-store.mjs'
import { svenEnabled,svenQueueRegion } from './deployment.mjs'
import { publishQueueHealth } from './queue-health.mjs'

let queue
export async function svenOperationsHealth({fetcher=fetch}={}) {
  const enabled=svenEnabled()
  if(!enabled)return {status:'degraded',message:'Sven er ikke aktivert for kunder.',issues:['disabled']}
  try {
    const service=await customerRuntime()
    const report=await service.operations.health({enabled,modelReady:Boolean(process.env.SVEN_ANTHROPIC_API_KEY),
      emailReady:service.mailReady,production:process.env.VERCEL_ENV==='production',
      publishPing:ping=>publishQueueHealth({queue:queue??=new QueueClient({region:svenQueueRegion}),apiKey:process.env.SVEN_ANTHROPIC_API_KEY,ping})})
    try {
      const response=await fetcher(service.origin+'/api/sven/chat',{redirect:'error',signal:AbortSignal.timeout(4000),cache:'no-store'})
      const body=await response.json()
      if(response.status!==401||typeof body.error!=='string'||!response.headers.get('cache-control')?.includes('no-store'))throw Error()
    }catch{return {...report,status:'outage',message:'Svens chat-API kunne ikke bekreftes.',issues:[...report.issues,'chat-api']}}
    return report
  }catch{return {status:'outage',message:'Svens kundetjeneste kunne ikke kontrolleres.',issues:['runtime']}}
}

export async function svenMaintenance({forceBackup=false}={}) {
  const service=await customerRuntime()
  const maintenance=await service.operations.maintain()
  const backup=await service.operations.runBackup(customerBackupStore(),{force:forceBackup})
  return {maintenance,backup}
}

export const getSvenOperations=async()=>(await customerRuntime()).operations
