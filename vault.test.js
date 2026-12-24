import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {config} from './config.js'

test('CampusDrive integration',async t=>{
  const child=spawn(process.execPath,['server.js','--demo'],{env:{...process.env,PORT:'31974'}})
  t.after(()=>child.kill())
  const call=async(path,token='',method='GET',body,status=200)=>{
    const r=await fetch('http://127.0.0.1:31974'+path,{method,body,headers:{Authorization:'Bearer '+token}})
    const text=await r.text()
    assert.equal(r.status,status,text.slice(0,150))
    return text.startsWith('{')?JSON.parse(text):text
  }
  await new Promise(r=>setTimeout(r,600))
  assert.equal((await call('/health')).roll_no,config.roll_no)
  const password=randomUUID()
  const auth=(mode,user,code,status)=>call('/api/'+mode,'','POST',JSON.stringify({user,password,name:'Club',code}),status)
  const {token:a,id}=await auth('create','owner')
  const {token:b}=await auth('create','other')
  const list=(token=a)=>call('/api/files',token)
  const {token:m}=await auth('join','member',(await list()).invite)
  assert.equal((await list(m)).invite,undefined)
  await auth('join','bad',id,403)
  const upload=(name,data,status)=>call('/api/files?name='+name,a,'POST',data,status)
  await upload('bad.png','fake',415)
  for(let i=1;i<=4;i++) await upload('a.pdf','%PDF-'+i)
  const f=(await list(m)).files[0],path='/api/files/'+f.id
  assert.equal(f.history.length,3)
  assert.equal((await list()).used,18)
  await call(path+'/download',b,'GET',undefined,404)
  await call('/api/tenants/'+id+'/usage',b,'GET',undefined,404)
  await call(path+'/restore?version='+f.history[2].id,m,'POST')
  assert.equal(await call(path+'/download',a),'%PDF-2')
  await upload('copy.pdf','%PDF-2')
  assert.equal((await list()).used,18)
  const link=await call(path+'/share',a,'POST')
  assert.ok(Math.abs(link.expires-Date.now()-600000)<5000)
  assert.equal(await call(link.path),'%PDF-2')
  const big=Buffer.alloc(config.quota);big.write('%PDF-')
  const rejection=await upload('big.pdf',big,413)
  assert.match(rejection.error,/15000018/)
  await call(path,a,'DELETE')
  await call(link.path,'','GET',undefined,410)
  assert.equal((await list()).used,6)
  await call('/api/files/'+(await list()).files[0].id,a,'DELETE')
  assert.equal((await upload('big.pdf',big)).remaining,0)
  await call('/api/logout',a,'POST')
  await call('/api/files',a,'GET',undefined,401)
  const login=await auth('login','owner',id)
  assert.equal((await list(login.token)).used,config.quota)
})
