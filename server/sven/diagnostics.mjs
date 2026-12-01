const numeric=['input','output','cacheRead','cacheWrite','searches','elapsedMs','maxTokens']
const names=new Set(['Error','TypeError','SyntaxError','AbortError','TimeoutError'])
export function svenDiagnostic(event,value,{log=console.info,warn=console.warn}={}) {
  const data={event:event==='usage'?'usage':'error'}
  if(/^[a-f0-9]{64}$/.test(value?.jobId||''))data.jobId=value.jobId
  if(typeof value?.phase==='string'&&/^(?:interpret|research|research-followup|direct-fetch|compute-code|answer|review|queued)(?:-\d+)?$/.test(value.phase))data.phase=value.phase
  if(['claude-sonnet-5-5','claude-opus-5-5'].includes(value?.model))data.model=value.model
  for(const name of numeric)if(typeof value?.[name]==='number'&&Number.isFinite(value[name])&&value[name]>=0)data[name]=value[name]
  if(['pause_turn','max_tokens','refusal','end_turn','tool_use','stream_interrupted'].includes(value?.stopReason))data.stopReason=value.stopReason
  if(Number.isInteger(value?.status)&&value.status>=400&&value.status<=599)data.status=value.status
  if(names.has(value?.errorName))data.errorName=value.errorName
  if(data.event==='usage')log('[Sven]',JSON.stringify(data));else warn('[Sven]',JSON.stringify(data))
}
