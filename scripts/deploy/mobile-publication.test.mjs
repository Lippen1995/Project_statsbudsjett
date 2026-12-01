import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp,mkdir,writeFile,rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { verifyMobilePublication,verifyStatic } from './vercel-static.mjs'

test('utrullingskontrollen krever videresending, beholdte parametere og riktig mobilinnhold',async t=>{
  const source=await mkdtemp(resolve(tmpdir(),'sven-mobile-check-'));t.after(()=>rm(source,{recursive:true,force:true}))
  await mkdir(resolve(source,'mobil'));await writeFile(resolve(source,'mobil/index.html'),'Registrert mobilklient')
  const valid={status:200,headers:'HTTP/2 307\r\nlocation: /mobil/?sven_routing_check=1\r\nHTTP/2 200\r\n',body:Buffer.from('Registrert mobilklient')}
  const request=mobile=>async path=>path.startsWith('/?')?mobile:{status:401}
  await verifyMobilePublication(source,'https://test.vercel.app',{request:request(valid)})
  for(const changed of [{headers:'HTTP/2 200\r\n'},{headers:'HTTP/2 307\r\nlocation: /mobil/\r\nHTTP/2 200\r\n'},{body:Buffer.from('Dagens forside')}]) {
    await assert.rejects(verifyMobilePublication(source,'https://test.vercel.app',{request:request({...valid,...changed})}),/Telefonvideresendingen/)
  }
})

test('Preview beholder adminsidens vern; Production krever fortsatt fungerende admin-API',async t=>{
  const source=await mkdtemp(resolve(tmpdir(),'sven-admin-check-'));t.after(()=>rm(source,{recursive:true,force:true}))
  const files=['index.html','data/meta.json','data/utgifter.json','data/inntekter.json','analyser/index.html','admin/index.html','sitemap.xml']
  for(const file of files){await mkdir(resolve(source,file,'..'),{recursive:true});await writeFile(resolve(source,file),file)}
  const requested=[]
  const request=async path=>{
    requested.push(path)
    if(path.startsWith('/api/admin/'))return {status:503}
    const file=path==='/'?'index.html':path.endsWith('/')?path.slice(1)+'index.html':path.slice(1)
    return {status:files.includes(file)?200:404,body:Buffer.from(file),headers:path==='/admin/'?'x-robots-tag: noindex\ncache-control: no-store\n':''}
  }
  await verifyStatic(source,'https://preview.vercel.app',{request,verifyAdmin:false})
  assert(!requested.some(path=>path.startsWith('/api/admin/')))
  await assert.rejects(verifyStatic(source,'https://production.vercel.app',{request}),/Admin-API .* svarte 503/)
  await assert.rejects(verifyStatic(source,'https://preview.vercel.app',{verifyAdmin:false,request:async path=>({...await request(path),headers:''})}),/noindex eller no-store/)
})
