import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {randomUUID as uuid,randomBytes,createHash,scrypt} from 'node:crypto'
import {promisify} from 'node:util'
import {config as c} from './config.js'
import * as db from './store.js'

const secret=()=>randomBytes(24).toString('hex')
const hash=value=>createHash('sha256').update(value).digest('hex')
const password=async (value,salt)=>(await promisify(scrypt)(value,salt,64)).toString('hex')
const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
const all=d=>d.files.flatMap(f=>f.history)
const usage=d=>[...new Map(all(d).map(v=>[v.path,v.size])).values()].reduce((a,b)=>a+b,0)
async function body(req,max){
  let size=0
  const parts=[]
  for await(const part of req){
    if((size+=part.length)>max) fail(413,'Request too large. Limit '+max+' bytes')
    parts.push(part)
  }
  return Buffer.concat(parts)
}
function valid(ext,b){
  const signatures={pdf:'255044462d',jpg:'ffd8ff',png:'89504e470d0a1a0a',docx:'504b0304'}
  return Object.hasOwn(c.types,ext) && b.toString('hex',0,8).startsWith(signatures[ext])
    && (ext!=='docx'||(b.includes('word/document.xml')&&b.includes('[Content_Types].xml')))
}
async function handle(req,res){
  const url=new URL(req.url,'http://localhost')
  const p=url.pathname, route=req.method+' '+p
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Content-Type','application/json')
  if(process.env.FRONTEND_URL) res.setHeader('Access-Control-Allow-Origin',process.env.FRONTEND_URL)
  res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type')
  res.setHeader('Access-Control-Allow-Methods','GET, POST, DELETE, OPTIONS')
  if(req.method==='OPTIONS') return res.end()
  const send=x=>res.end(JSON.stringify(x))
  if(route==='GET /health') return send({roll_no:c.roll_no,problem:c.problem,commit:process.env.RENDER_GIT_COMMIT?.slice(0,7)||'local'})
  if(['GET /','GET /app.js','GET /style.css'].includes(route)){
    res.setHeader('Content-Type',p==='/'?'text/html; charset=utf-8':p.endsWith('js')?'text/javascript':'text/css')
    return res.end(await readFile('public'+(p==='/'?'/index.html':p)))
  }
  const auth=['POST /api/create','POST /api/join','POST /api/login'].includes(route)
  const shared=route.startsWith('GET /s/')
  let input={}
  if(auth){
    try{input=JSON.parse(await body(req,4096))}catch{fail(400,'Invalid form')}
    if(!/^[a-zA-Z0-9_-]{2,32}$/.test(input?.user||'')||typeof input.user!=='string'||typeof input.password!=='string'||input.password.length<8)
      fail(400,'Use a 2–32 character username (letters, numbers, _ or -) and 8+ character password')
  }
  const creating=route==='POST /api/create'
  const credential=shared?p.slice(3):auth?String(input.code):req.headers.authorization?.replace(/^Bearer /,'')||''
  const [id,key]=creating?[uuid()]:credential.split('.')
  if(!/^[a-f0-9-]{36}$/.test(id)) fail(401,'Check workspace ID or invite code')
  const row=creating?{id,data:{name:String(input.name||'').trim().slice(0,50),invite:secret(),users:[],files:[],links:[],events:[]}}:await db.read(id)
  if(!row) fail(404,'Workspace unavailable')
  const d=row.data
  const commit=async()=>{if(!await db.save(row)) fail(409,'Workspace changed. Refresh and retry.')}
  if(auth){
    if(!d.name) fail(400,'Enter a workspace name')
    let user=d.users.find(u=>u.name===input.user)
    if(route==='POST /api/login'){
      if(!user||await password(input.password,user.salt)!==user.digest) fail(401,'Check login details')
    }else{
      if(!creating&&key!==d.invite) fail(403,'Invalid invitation')
      if(user) fail(409,'Username already taken')
      user={name:input.user,role:creating?'owner':'member',salt:secret()}
      user.digest=await password(input.password,user.salt)
      d.users.push(user)
    }
    const token=secret()
    user.session=hash(token)
    user.until=Date.now()+86400000
    await commit()
    return send({token:id+'.'+token,id})
  }
  const user=d.users.find(u=>u.session===hash(key||'')&&u.until>Date.now())
  if(!shared&&!user) fail(401,'Sign in again')
  const meter=()=>({used:usage(d),remaining:c.quota-usage(d),quota:c.quota})
  if(route==='GET /api/tenants/'+id+'/usage') return send(meter())
  if(route==='GET /api/files') return send({...meter(),id,name:d.name,user:user.name,role:user.role,
    invite:user.role==='owner'?id+'.'+d.invite:undefined,events:d.events,demo:db.demo,minutes:c.minutes,
    files:d.files.map(f=>({...f,history:f.history.map(({id,size,time})=>({id,size,time}))}))})
  if(route==='POST /api/logout'){delete user.session;await commit();return send({})}
  const link=shared&&d.links.find(l=>l.digest===hash(key||''))
  if(shared&&(!link||Date.now()>=link.expires)) fail(410,'Share link expired or removed')
  d.links=d.links.filter(l=>l.expires>Date.now())
  const match=p.match(/^\/api\/files\/([\w-]+)(?:\/(share|restore|download|preview))?$/)
  let file=d.files.find(f=>f.id===(shared?link.file:match?.[1]))
  const log=action=>d.events.unshift({action,name:file.name,user:shared?'Guest':user.name,time:Date.now(),used:usage(d)})
  const before=new Set(all(d).map(v=>v.path))
  let pending
  async function finish(action){
    const keep=new Set(all(d).map(v=>v.path))
    d.links=d.links.filter(l=>all(d).some(v=>v.id===l.version))
    log(action)
    try{await commit()}catch(error){
      if(pending&&error.status===409) await db.remove([pending])
      throw error
    }
    await db.remove([...before].filter(path=>!keep.has(path)))
    send(meter())
  }
  if(route==='POST /api/files'){
    const name=url.searchParams.get('name')?.trim()||''
    const ext=name.split('.').pop().toLowerCase()
    const bytes=await body(req,c.quota+1000000)
    if(!name.includes('.')||name.length>160||/[\/\\\x00-\x1f]/.test(name)||!valid(ext,bytes)) fail(415,'Choose a valid PDF, PNG, JPG or DOCX')
    const digest=hash(bytes)
    const duplicate=all(d).find(v=>v.digest===digest)
    file=d.files.find(f=>f.name===name)
    if(!file){file={name,id:uuid(),ext,history:[]};d.files.unshift(file)}
    const v={id:uuid(),time:Date.now(),size:bytes.length,digest,path:duplicate?.path||'pending'}
    const old=meter()
    file.history.unshift(v)
    file.history.splice(c.versions)
    if(usage(d)>c.quota) fail(413,old.used+' bytes used, '+old.remaining+' remaining, upload '+bytes.length+', projected '+usage(d)+', limit '+c.quota)
    if(!duplicate) pending=v.path=await db.put(id,bytes)
    return finish('Upload')
  }
  if(!file) fail(404,'File unavailable')
  const version=shared?link.version:url.searchParams.get('version')
  const v=version?file.history.find(x=>x.id===version):file.history[0]
  if(!v) fail(404,'Version unavailable')
  const action=match?.[2]
  if(req.method==='DELETE'&&!action){
    d.files=d.files.filter(f=>f!==file)
    return finish('Delete')
  }
  if(req.method==='POST'&&action==='restore'){
    file.history=[v,...file.history.filter(x=>x!==v)]
    return finish('Restore')
  }
  if(req.method==='POST'&&action==='share'){
    const token=secret(),expires=Date.now()+60000*c.minutes
    d.links.push({digest:hash(token),expires,file:file.id,version:v.id})
    log('Share');await commit()
    return send({path:'/s/'+id+'.'+token,expires})
  }
  if(shared||req.method==='GET'&&['preview','download'].includes(action)){
    const preview=action==='preview'&&file.ext!=='docx'
    const bytes=await db.get(v.path)
    log(preview?'Preview':'Download');await commit()
    res.setHeader('Content-Type',c.types[file.ext])
    res.setHeader('Content-Disposition',(preview?'inline':'attachment')+"; filename*=UTF-8''"+encodeURIComponent(file.name))
    return res.end(bytes)
  }
  fail(405,'Unsupported operation')
}
createServer((req,res)=>handle(req,res).catch(e=>{
  res.statusCode=e.status||500
  res.end(JSON.stringify({error:e.status?e.message:'Storage request failed. Refresh and check the workspace.'}))
})).listen(process.env.PORT||3000,db.demo?'127.0.0.1':'0.0.0.0')
