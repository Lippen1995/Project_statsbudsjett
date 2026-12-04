import { createHash } from 'node:crypto'
import { QueueClient } from '@vercel/queue'
import { hostedPreview } from './hosted-preview.mjs'
import { previewJobCodec, validRequestId } from '../../server/sven/preview-requests.mjs'
import { svenEnabled, svenQueueTopic, svenQueueRegion } from '../../server/sven/deployment.mjs'
import { runtimeCustomerAccess } from '../../server/customer/runtime.mjs'
export { default as watch } from './preview-watch.mjs'

export function queuedSven({queue=new QueueClient({region:svenQueueRegion}),topic=svenQueueTopic,
  apiKey=process.env.SVEN_ANTHROPIC_API_KEY,environment=process.env.VERCEL_ENV,
  productionEnabled=process.env.FELLESTALL_SVEN_ENABLED==='true',...options}={}) {
  const codec=apiKey?previewJobCodec(apiKey):null
  const retryDelivery=new Error('Sven analysis can still progress')
  const retryStorage=new Error('Sven checkpoint temporarily unavailable')
  const available=()=>svenEnabled(environment,productionEnabled)&&Boolean(codec)
  async function publishJob(id,state) {
    if(!available())throw Error('Sven queue is not enabled')
    const idempotencyKey=createHash('sha256').update(`${id}:${state.revision}`).digest('hex')
    await queue.send(topic,{checkpoint:codec.pack(id,{...state,leaseUntil:0})},{idempotencyKey,retentionSeconds:86400})
  }
  const chat=hostedPreview({environment,productionEnabled,apiKey,...options,publishJob})
  async function processPacket(packet) {
    if(!available())throw retryStorage
    if(typeof packet?.checkpoint!=='string')return
    let job
    try{job=codec.unpack(packet.checkpoint)}catch{return}
    if(!validRequestId(job?.id)||!Number.isInteger(job.state?.revision))return
    if(job.state.opsPing===true) {
      if(job.state.revision===0)await (options.access?.operations??runtimeCustomerAccess.operations).receivePing(job.id)
      return
    }
    const result=await chat.work(job.id,job.state)
    if(result.status===202&&!result.body.background)throw retryDelivery
    if(result.status===503&&result.body.recoverable)throw retryStorage
  }
  const callback=queue.handleNodeCallback(processPacket,{
    visibilityTimeoutSeconds:330,
    retry:(error,metadata)=>({afterSeconds:error===retryDelivery?15:Math.min(120,10*metadata.deliveryCount)}),
  })
  const worker=(req,res)=>{
    // Disabling a worker must not acknowledge queued customer work.
    if(!available()){res.writeHead(503,{'Cache-Control':'no-store'});res.end();return}
    return callback(req,res)
  }
  return {chat,worker,publishJob,processPacket}
}
export const {chat,worker}=queuedSven()
