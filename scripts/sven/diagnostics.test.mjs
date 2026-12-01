import test from 'node:test'
import assert from 'node:assert/strict'
import { svenDiagnostic } from '../../server/sven/diagnostics.mjs'

test('driftslogger beholder jobb-ID og måling, men utelater dialog, filnavn, nøkler og private feilkoder',()=>{
  const lines=[],output={log:(...args)=>lines.push(args.join(' ')),warn:(...args)=>lines.push(args.join(' '))}
  svenDiagnostic('usage',{jobId:'a'.repeat(64),phase:'answer-1',model:'claude-sonnet-5-5',input:25,output:10,question:'Privat dialog',file:'Privat fil',key:'Privat nøkkel',requestId:'Privat leverandørfelt'},output)
  svenDiagnostic('error',{jobId:'b'.repeat(64),phase:'Privat fase',errorName:'Privat feilnavn',code:'Privat feilkode',message:'Privat feiltekst',status:503},output)
  assert(!lines.join().includes('Privat'))
  assert(lines[0].includes('"input":25'));assert(lines[0].includes('a'.repeat(64)));assert(lines[1].includes('"status":503'))
})
