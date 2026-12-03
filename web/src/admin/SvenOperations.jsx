import { useState } from 'react'
import { api } from './api.js'
import { useLiveResource } from './useLiveResource.js'
import { ActionState, Field, Notice, Panel, Select, Stat, Table, date, fmt, useAction, useAdmin } from './shared.jsx'

const usd = value => value == null ? 'Ikke konfigurert' : `${fmt(value / 1e9, 3)} USD`
const states = { queued: 'I kø', running: 'Pågår', paused: 'Stanset', complete: 'Fullført', failed: 'Feilet', unclassified: 'Eldre jobb' }
function Controls() {
  const resource = useLiveResource('/api/admin/sven-operations', 30000)
  const [password, setPassword] = useState(''), [reason, setReason] = useState('incident')
  const [jobId, setJobId] = useState(''), [job, setJob] = useState(null), [jobError, setJobError] = useState(''), [looking, setLooking] = useState(false)
  const action = useAction(() => { setPassword(''); resource.reload() })
  const data = resource.data
  async function lookup(event) {
    event.preventDefault(); setLooking(true); setJobError(''); setJob(null)
    try { setJob(await api('/api/admin/sven-operations/job?id=' + encodeURIComponent(jobId.trim()))) }
    catch (error) { setJobError(error.message) }
    finally { setLooking(false) }
  }
  return <Panel title="Drift av Sven" extra={<button className="ad-text-button" onClick={resource.reload}>Oppdater</button>}>
    <ActionState action={action} />
    {resource.error && <Notice error>{resource.error} Handlinger er sperret til fersk status kan hentes.</Notice>}
    {!data ? <p role="status">Henter driftskontroll …</p> : <>
      <div className="ad-stat-grid">
        <Stat label="Nye modellkall" value={data.paused ? 'Stanset' : 'Åpne'} note={data.usage.blocked ? 'Separat kostnadsstopp er aktivt.' : `Sist endret ${date(data.changedAt)}`} />
        <Stat label="Global kostnad denne måneden" value={usd(data.usage.spentNano)} note={`${usd(data.usage.heldNano)} reservert · ${data.usage.configured && data.usage.limitNano === null ? 'Ingen global månedsgrense' : 'grense ' + usd(data.usage.limitNano)}`} />
        <Stat label="Køkontroll mottatt" value={<span className="ad-operation-time">{date(data.queue.receivedAt)}</span>} note={`Sendt ${date(data.queue.sentAt)}`} />
        <Stat label="Kontrollert sikkerhetskopi" value={<span className="ad-operation-time">{date(data.backup.verifiedAt)}</span>} note={data.backup.failed ? 'Siste forsøk feilet. Følg gjenopprettingsrutinen.' : `Daglig vedlikehold ${date(data.maintenanceAt)}`} />
      </div>
      <p>Driftsstopp hindrer nye modellkall. Kall som allerede er sendt kan fullføres. Lagret arbeid beholdes. Gjenåpning fjerner ikke et eget kostnadsstopp eller uavklart forbruk.</p>
      <form className="ad-form" onSubmit={event => { event.preventDefault(); action.run('sven-operations/control', { paused: !data.paused, reason, password }, data.paused ? 'Sven er gjenåpnet for nye kall.' : 'Nye modellkall er stanset.') }}>
        <Select label="Årsak" value={reason} onChange={setReason} options={[[ 'incident', 'Driftsavvik' ], ['maintenance', 'Vedlikehold'], ['cost-review', 'Kostnadskontroll'], ['release', 'Publisering'], ['restore', 'Gjenoppretting']]} />
        <Field label="Bekreft med nåværende administratorpassord" type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} />
        <div className="ad-actions">
          <button className="ad-primary" disabled={action.busy || Boolean(resource.error)}>{data.paused ? 'Gjenåpne modellkall' : 'Stans nye modellkall'}</button>
          <button className="ad-secondary" type="button" disabled={action.busy || !password || Boolean(resource.error)} onClick={() => action.run('sven-operations/backup', { password }, 'Sikkerhetskopien er lest tilbake og kontrollert.')}>Ta og kontroller sikkerhetskopi</button>
        </div>
      </form>
      <h3>Jobber som har stått i over {data.policy.stalledMinutes} minutter</h3>
      <Table rows={data.stalled} empty="Ingen langvarig kø eller kjøring registrert." columns={[
        { key: 'request_id', label: 'Jobb-ID', render: row => <button className="ad-text-button" onClick={() => setJobId(row.request_id)}>{row.request_id}</button> },
        { key: 'job_status', label: 'Status', render: row => states[row.job_status] || row.job_status },
        { key: 'job_phase', label: 'Fase' }, { key: 'updated_at', label: 'Sist oppdatert', render: row => date(row.updated_at) },
      ]} />
      <h3>Finn en jobb fra driftsloggen</h3>
      <p>Lim inn jobb-ID fra Sven-loggen. Visningen inneholder status, fase og målt forbruk. Spørsmål, svar, navn, e-post og filer hentes ikke.</p>
      <form className="ad-form" onSubmit={lookup}>
        <Field label="Jobb-ID (64 tegn)" value={jobId} onChange={event => setJobId(event.target.value)} required pattern="[a-f0-9]{64}" maxLength={64} />
        <button className="ad-secondary" disabled={looking}>{looking ? 'Henter …' : 'Finn jobb'}</button>
      </form>
      {jobError && <Notice error>{jobError}</Notice>}
      {job && <div role="status"><Table rows={job.jobs} empty="Ingen jobb med denne ID-en." columns={[
        { key: 'job_status', label: 'Status', render: row => states[row.job_status] || row.job_status }, { key: 'job_phase', label: 'Fase' },
        { key: 'result_status', label: 'Resultatkode' }, { key: 'updated_at', label: 'Oppdatert', render: row => date(row.updated_at) },
      ]} /><Table rows={job.meters} empty="Ingen modellkall registrert for jobben." columns={[
        { key: 'phase', label: 'Fase' }, { key: 'model', label: 'Modell' }, { key: 'state', label: 'Forbrukstilstand' },
        { key: 'reserved', label: 'Reservert', render: row => usd(Number(row.reserved)) }, { key: 'cost', label: 'Målt kostnad', render: row => row.cost == null ? 'Uavklart' : usd(Number(row.cost)) },
      ]} /></div>}
    </>}
  </Panel>
}

export default function SvenOperations() {
  const { user } = useAdmin()
  return user.role === 'admin' ? <Controls /> : <p className="ad-muted">Driftsstopp og privat jobbdiagnostikk er tilgjengelig for administrator.</p>
}
