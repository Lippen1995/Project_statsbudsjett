import { queuedSven } from '../../scripts/sven/queued-preview.mjs'
import { previewFiles } from '../../scripts/sven/preview-files.mjs'
import { previewWatch } from '../../scripts/sven/preview-watch.mjs'
import { svenNodeHandler } from './node-handler.mjs'

export function createSvenApplication(options={}) {
  const queued=queuedSven(options)
  const handlers={
    '/api/sven/chat':queued.chat,
    '/api/sven/file':previewFiles(options),
    '/api/sven/watch':previewWatch(options),
  }
  const api=svenNodeHandler((req,res)=>{
    const path=new URL(req.url,'https://fellestall.no').pathname
    return handlers[path]?handlers[path](req,res):res.status(404).json({error:'Ruten finnes ikke.'})
  })
  return {...queued,api}
}
export default createSvenApplication().api
