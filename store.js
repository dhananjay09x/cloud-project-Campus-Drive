import {randomUUID} from 'node:crypto'
const {SUPABASE_URL:url,SUPABASE_SERVICE_ROLE_KEY:key}=process.env
export const demo=process.argv.includes('--demo')
if(!demo && (!url || !key || !process.env.FRONTEND_URL)) throw Error('Configure .env or run npm run demo')
const rows=new Map(), objects=new Map()
async function request(path,method='GET',body){
  const binary=Buffer.isBuffer(body)
  const response=await fetch(url+path,{method,headers:{
    apikey:key,Authorization:'Bearer '+key,
    'Content-Type':binary?'application/octet-stream':'application/json',
    Prefer:'return=representation'
  },body:binary?body:JSON.stringify(body)})
  if(!response.ok) throw Error('Cloud request failed '+response.status)
  return response
}
const table='/rest/v1/vaults'
const bucket='/storage/v1/object/campus'
export async function read(id){
  if(demo) return structuredClone(rows.get(id))
  return (await (await request(table+'?id=eq.'+id)).json())[0]
}
export async function save(row){
  const {id,data,revision}=row
  if(demo){
    if(rows.get(id)?.revision!==revision) return false
    rows.set(id,structuredClone({id,data,revision:(revision??-1)+1}))
    return true
  }
  if(revision===undefined) return (await request(table,'POST',{id,data})).ok
  // A concurrent writer must reload before making another quota decision.
  const result=await request(table+'?id=eq.'+id+'&revision=eq.'+revision,'PATCH',{data,revision:revision+1})
  return (await result.json()).length===1
}
export async function put(id,bytes){
  const path=id+'/'+randomUUID()
  if(demo) objects.set(path,bytes)
  else await request(bucket+'/'+path,'POST',bytes)
  return path
}
export async function get(path){
  return demo?objects.get(path):Buffer.from(await (await request(bucket+'/'+path)).arrayBuffer())
}
export async function remove(paths){
  if(!paths.length) return
  if(demo) paths.forEach(path=>objects.delete(path))
  else await request(bucket,'DELETE',{prefixes:paths})
}
