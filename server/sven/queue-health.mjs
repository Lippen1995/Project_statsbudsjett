import { previewJobCodec } from './preview-requests.mjs'
import { svenQueueTopic } from './deployment.mjs'

export async function publishQueueHealth({queue,apiKey,ping,topic=svenQueueTopic}) {
  if(!apiKey||!/^[a-f0-9]{64}$/.test(ping?.id||''))throw Error('Køkontrollen mangler gyldig oppsett.')
  const checkpoint=previewJobCodec(apiKey).pack(ping.id,{revision:0,opsPing:true})
  await queue.send(topic,{checkpoint},{idempotencyKey:'sven-health:'+ping.id,retentionSeconds:900})
}
