import test from 'node:test'
import assert from 'node:assert/strict'
import { testDatabase } from './test-support.mjs'
import { createHandler } from '../../server/admin/handler.mjs'
import { createPlatform } from '../../server/admin/platform.mjs'

test('kundedrift krever administrator og ferskt passord; revisjonslogg inneholder ikke passord',async t=>{
  const db=await testDatabase();t.after(()=>db.engine.close())
  const [owner]=await db.sql.query('SELECT * FROM ft_admin_user'),origin='http://localhost:5173'
  const request=(path,body,cookie)=>new Request(origin+path,{method:body?'POST':'GET',headers:{origin,'Content-Type':'application/json',...(cookie?{cookie}:{})},...(body?{body:JSON.stringify(body)}:{})})
  let changed=0
  const operations={snapshot:async()=>({paused:false}),setPaused:async(paused,reason)=>{changed++;return {paused,reason}}}
  const platform=createPlatform({...db,origin,providers:{svenOperations:async()=>operations}})
  const handler=createHandler({...db,origin,platform})
  const login=await handler(request('/api/auth/sign-in/email',{email:owner.email,password:db.password}))
  assert.equal(login.status,200)
  const cookie=login.headers.getSetCookie().map(value=>value.split(';')[0]).join('; ')
  const call=(path,body)=>handler(request('/api/admin/sven-operations'+path,body,cookie))
  for(const role of ['viewer','editor']) {
    await db.sql.query('UPDATE ft_admin_user SET role=$1 WHERE id=$2',[role,owner.id])
    assert.equal((await call('')).status,403)
    assert.equal((await call('/control',{paused:true,reason:'incident',password:db.password})).status,403)
  }
  await db.sql.query("UPDATE ft_admin_user SET role='admin' WHERE id=$1",[owner.id])
  assert.equal((await call('')).status,200)
  assert.equal((await call('/control',{paused:true,reason:'incident'})).status,403)
  assert.equal((await call('/control',{paused:true,reason:'incident',password:'feil'})).status,403)
  assert.equal(changed,0)
  assert.equal((await call('/control',{paused:true,reason:'incident',password:db.password})).status,200)
  assert.equal(changed,1)
  const audit=await db.sql.query("SELECT after_value FROM ft_admin_audit WHERE action='sven-pause'")
  assert.equal(audit.length,1);assert(!JSON.stringify(audit).includes(db.password));assert.equal(audit[0].after_value.reason,'incident')
})
