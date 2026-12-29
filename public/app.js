const base=location.origin==='https://dhananjay09x.github.io' ? 'https://campusdrive-2500321530064.onrender.com' : ''
const $=id=>document.getElementById(id)
let token=sessionStorage.token||'', state, activity=false, timer, preview
function notify(message){
  $('toast').textContent=message
  $('toast').hidden=false
  clearTimeout(timer)
  timer=setTimeout(()=>$('toast').hidden=true,6500)
}
async function run(fn){
  try{await fn()}catch(e){$('modal').close();notify(e.message)}
}
async function api(path,method='GET',body,binary=false){
  const r=await fetch(base+'/api/'+path,{method,body,headers:token?{Authorization:'Bearer '+token}:{}})
  if(!r.ok){
    if(r.status===401&&token){sessionStorage.removeItem('token');location.reload()}
    throw Error((await r.json()).error)
  }
  return binary?r.blob():r.json()
}
function add(parent,tag,text='',action){
  const el=document.createElement(tag)
  el.textContent=text
  if(action){el.className='light';el.onclick=()=>run(action)}
  parent.append(el)
  return el
}
const time=t=>new Date(t).toLocaleString()
const size=n=>n.toLocaleString()+' bytes'
const copy=text=>run(async()=>{await navigator.clipboard.writeText(text);notify('Copied')})
$('mode').onchange=()=>{
  const m=$('mode').value
  $('promptText').textContent={create:'Workspace name',join:'Invite code',login:'Workspace ID'}[m]
  $('workspace').value=m==='login'?localStorage.lastId||'':''
  $('workspace').placeholder=''
}
$('auth').onsubmit=e=>{
  e.preventDefault()
  run(async()=>{
    const name=$('workspace').value.trim()
    const data=await api($('mode').value,'POST',JSON.stringify({name,code:name,user:$('username').value,password:$('password').value}))
    token=sessionStorage.token=data.token
    localStorage.lastId=data.id
    $('password').value=''
    await refresh()
  })
}
$('logout').onclick=()=>run(async()=>{await api('logout','POST');sessionStorage.removeItem('token');location.reload()})
$('invite').onclick=()=>copy(state.invite)
$('copyId').onclick=()=>copy(state.id)
$('choose').onclick=()=>$('pick').click()
$('pick').onchange=()=>run(async()=>{
  const file=$('pick').files[0]
  $('pick').value=''
  if(!file)return
  notify('Uploading…')
  await api('files?name='+encodeURIComponent(file.name),'POST',file)
  notify('File saved')
  await refresh()
})
$('closeModal').onclick=()=>$('modal').close()
$('modal').onclose=()=>{if(preview)URL.revokeObjectURL(preview);$('content').replaceChildren()}
function dialog(title){
  const el=$('content')
  el.replaceChildren()
  add(el,'h2',title)
  $('modal').showModal()
  return el
}
async function openFile(f,view=false,v=''){
  const blob=await api('files/'+f.id+(view?'/preview':'/download')+'?version='+v,'GET',undefined,true)
  const src=URL.createObjectURL(blob)
  if(view){
    preview=src
    add(dialog(f.name),f.ext==='pdf'?'iframe':'img').src=src
  }else{
    const a=document.createElement('a')
    a.href=src;a.download=f.name;a.click()
    setTimeout(()=>URL.revokeObjectURL(src),30000)
  }
  await refresh()
}
function draw(){
  const list=$('list')
  list.replaceChildren()
  $('upload').hidden=activity
  $('eventsTab').className=activity?'':'light'
  $('filesTab').className=activity?'light':''
  if(activity){
    for(const e of state.events) add(list,'div',e.action+' · '+e.name+' — '+e.user+' · '+time(e.time))
  }else for(const f of state.files){
    const row=add(list,'div'),path='files/'+f.id
    add(row,'b',f.name)
    add(row,'p',size(f.history[0].size)+' · '+time(f.history[0].time))
    if(f.ext!=='docx')add(row,'button','Preview',()=>openFile(f,true))
    add(row,'button','Download',()=>openFile(f))
    add(row,'button','Versions ('+f.history.length+')',()=>{
      const el=dialog(f.name)
      f.history.forEach((v,i)=>{
        add(el,'p',(i?'':'Current · ')+time(v.time)+' · '+size(v.size))
        add(el,'button','Download',()=>openFile(f,false,v.id))
        if(i)add(el,'button','Restore',async()=>{
          await api(path+'/restore?version='+v.id,'POST')
          $('modal').close();await refresh()
        })
      })
    })
    add(row,'button','Share',async()=>{
      const link=await api(path+'/share','POST')
      const el=dialog('Anyone with this link can download')
      add(el,'p','Expires '+time(link.expires))
      const input=add(el,'input')
      input.readOnly=true;input.value=(base||location.origin)+link.path
      add(el,'button','Copy link',async()=>{await navigator.clipboard.writeText(input.value);$('modal').close();notify('Link copied')})
      await refresh()
    })
    add(row,'button','Delete',async()=>{
      if(confirm('Delete all versions of '+f.name+'?')){await api(path,'DELETE');await refresh()}
    })
  }
  if(!list.children.length)add(list,'p',activity?'No activity yet.':'Your vault is empty. Upload a file to get started.')
}
async function refresh(){
  state=await api('files')
  $('welcome').hidden=true;$('vault').hidden=false
  $('heading').textContent=state.name
  $('identity').textContent=state.user+' · '+state.role
  $('notice').textContent=(state.demo?'Local demo · All data clears on restart. ':'')+'Share links expire in '+state.minutes+' minutes.'
  $('wid').value=state.id
  $('invite').hidden=!state.invite
  $('usage').textContent=(state.used/1e6).toFixed(2)+' / '+state.quota/1e6+' MB'
  $('remaining').textContent=size(state.used)+' used · '+size(state.remaining)+' free'
  $('meter').max=state.quota;$('meter').value=state.used
  const pts=state.events.slice(0,30).reverse().map((e,i,a)=>((i+1)*206/a.length)+','+(62-58*e.used/state.quota))
  $('chart').innerHTML='<polyline points="0,62 '+pts.join(' ')+'" stroke="#079274" stroke-width="3" fill="none"/>'
  draw()
}
$('refresh').onclick=()=>run(refresh)
$('eventsTab').onclick=()=>{activity=true;run(refresh)}
$('filesTab').onclick=()=>{activity=false;draw()}
if(token)run(refresh)
