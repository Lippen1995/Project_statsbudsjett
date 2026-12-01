import { timingSafeEqual } from 'node:crypto'
import { svenNodeHandler } from './node-handler.mjs'
import { svenOperationsHealth,svenMaintenance } from './operations-runtime.mjs'

export function svenOperationsHandler({health=svenOperationsHealth,maintain=svenMaintenance,
  environment=process.env.VERCEL_ENV,cronSecret=process.env.CRON_SECRET}={}) {
  return svenNodeHandler(async(req,res)=>{
    if(req.method!=='GET')return res.status(405).json({error:'Metoden støttes ikke.'})
    const path=new URL(req.url,'https://fellestall.no').pathname
    if(path==='/api/sven/health') {
      const report=await health()
      return res.status(report.status==='operational'?200:503).json({status:report.status,checkedAt:new Date().toISOString(),message:report.message,issues:report.issues})
    }
    if(path!=='/api/sven/maintenance')return res.status(404).json({error:'Ruten finnes ikke.'})
    const supplied=Buffer.from(typeof req.headers.authorization==='string'?req.headers.authorization:'')
    const expected=Buffer.from('Bearer '+(cronSecret||''))
    if(environment!=='production'||!cronSecret||supplied.length!==expected.length||!timingSafeEqual(supplied,expected))return res.status(401).json({error:'Ugyldig tilgang.'})
    try {return res.status(200).json(await maintain())}
    catch {return res.status(503).json({error:'Driftsvedlikehold kunne ikke bekreftes.'})}
  })
}
export default svenOperationsHandler()
