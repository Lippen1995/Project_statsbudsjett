// Preview stays available for development. Production needs an explicit
// operator switch in addition to the normal customer, quota and origin checks.
export function svenEnabled(environment=process.env.VERCEL_ENV,productionEnabled=process.env.FELLESTALL_SVEN_ENABLED==='true') {
  return environment==='preview'||environment==='production'&&productionEnabled===true
}

export const svenQueueTopic='sven-preview-analyses'
export const svenQueueRegion='iad1'
