import {pathToFileURL} from 'node:url'
const caps={'15m':150,'24h':600,'30d':3000}
function number(header,key,field){
  const entries=(header||'').split(',').filter(x=>x.trim().startsWith('"'+key+'"'))
  if(entries.length!==1)return null
  const m=entries[0].match(new RegExp('; *'+field+'=([0-9]+)(?:;| *$)'))
  return m?Number(m[1]):null
}
export async function check(env,send=fetch){
  let calls=0, quota=null
  const result=status=>({status,calls,quota})
  if(!env.BUFFER_TOKEN||env.BUFFER_FRESH_FREE_CHECK!=='true')return result('setup_required')
  async function read(query){
    calls++
    const response=await send('https://api.buffer.com',{method:'POST',redirect:'error',
      headers:{Authorization:'Bearer '+env.BUFFER_TOKEN,'Content-Type':'application/json'},
      body:JSON.stringify({query}),signal:AbortSignal.timeout(12000)})
    quota=Object.entries(caps).map(([window,cap])=>{
      const limit=number(response.headers.get('ratelimit-policy'),window,'q')
      const remaining=number(response.headers.get('ratelimit'),window,'r')
      const used=limit===cap&&remaining!==null&&remaining<=cap?limit-remaining:null
      return {window,limit,remaining,used,warning:used===null?null:used>=cap*.8,stop:used===null||used+1>=cap*.95}
    })
    if([401,403].includes(response.status))throw 'auth'
    if(response.status===429||quota.some(x=>x.stop))throw 'quota_stop'
    if(!response.ok)throw 'http'
    const data=await response.json()
    if(data.errors?.length||!data.data)throw 'graphql'
    return data.data
  }
  try{
    const orgs=(await read('query {account {organizations {id}}}')).account.organizations
    if(orgs.length!==1||!orgs[0].id||env.BUFFER_ORG&&env.BUFFER_ORG!==orgs[0].id)return result('organization_mismatch')
    const {channels}=await read('query {channels(input:{organizationId:'+JSON.stringify(orgs[0].id)+'}){id name service}}')
    const targets={MEAL_X_ID:'twitter:aktkondate',LANG_X_ID:'twitter:aktlanguages',MEAL_THREADS_ID:'threads:aktkondate'}
    if(channels.length!==3||new Set(channels.map(c=>c.id)).size!==3)return result('channel_mismatch')
    for(const [key,target] of Object.entries(targets)){
      const row=channels.find(c=>c.service+':'+c.name.replace(/^@/,'').toLowerCase()===target)
      if(!row?.id||env[key]&&row.id!==env[key])return result('channel_mismatch')
    }
    return result('verified')
  }catch(e){return result(['auth','quota_stop','http','graphql'].includes(e)?e:'unconfirmed')}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const report=await check(process.env)
  console.log(JSON.stringify(report))
  if(report.status!=='verified')process.exitCode=1
}
