import {createHash} from 'node:crypto'
import {requireOk,retry,route,wait,checkQuota} from './engine.mjs'
const env=process.env
const bearer=token=>({Authorization:'Bearer '+token})
const quote=JSON.stringify
export const hash=data=>createHash('sha256').update(data).digest('hex')
export function storage() {
  requireOk(/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(env.STORAGE_ORIGIN),'config')
  return env.STORAGE_ORIGIN+'/storage/v1/object'
}
export async function request(url,options={},binary=false) {
  let response
  try {
    response=await fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(45000)})
  } catch {requireOk(false,'network')}
  requireOk(![401,403].includes(response.status),'auth')
  requireOk(response.status!==429,'rate')
  requireOk(response.status<500,'network')
  if(response.status===400) {
    const error=await response.json().catch(()=>null)
    requireOk(error?.error?.code!==190 && error?.error!=='invalid_grant','auth')
  }
  requireOk(response.ok,'rejected')
  return binary?Buffer.from(await response.arrayBuffer()):response.json()
}
async function requestHead(url) {
  const response=await fetch(url,{method:'HEAD',redirect:'error',signal:AbortSignal.timeout(12000)})
  const n=Number(response.headers.get('content-length'))
  requireOk(response.ok && n>0 && n<=50000000,'media')
  return n
}
export function validateMedia(data,key) {
  requireOk(data.length>8 && data.length<=50000000 && hash(data)===key.split('.')[0],'media')
  const signature=key.endsWith('.mp4')?data.toString('ascii',4,8)==='ftyp':
    key.endsWith('.png')?data.toString('hex',0,8)==='89504e470d0a1a0a':data.toString('hex',0,3)==='ffd8ff'
  requireOk(signature,'media')
}
export function provider(db,p) {
  const service=route(p)
  const prefix=p.business_id.toUpperCase()+'_'+p.platform.toUpperCase()
  const id=env[prefix+'_ID']
  const token=env[prefix+'_TOKEN']
  const read=fn=>retry(fn,wait,n=>db.query('update social_posts set retry_count=greatest(retry_count,$2) where id=$1',[p.id,n]))
  async function buffer(query) {
    await db.quota('buffer',1)
    const result=await request('https://api.buffer.com',{method:'POST',headers:{...bearer(env.BUFFER_TOKEN),'Content-Type':'application/json'},body:quote({query})})
    const codes=result.errors?.map(e=>e.extensions?.code)||[]
    requireOk(!codes.includes('RATE_LIMIT_EXCEEDED'),'rate')
    requireOk(!codes.includes('UNAUTHENTICATED'),'auth')
    requireOk(!result.errors && result.data,'rejected')
    return result.data
  }
  async function posts(status) {
    const data=await read(()=>buffer(`query { posts(first: 50,input:{organizationId:${quote(env.BUFFER_ORG)},filter:{channelIds:[${quote(id)}],status:[${status}]}}){edges{node{id status sentAt externalLink channelId}} pageInfo{hasNextPage}} }`))
    requireOk(!data.posts.pageInfo.hasNextPage,'queue')
    return data.posts.edges.map(e=>e.node)
  }
  async function youtubeToken() {
    const result=await read(()=>request('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({
      client_id:env.YT_CLIENT_ID,client_secret:env.YT_CLIENT_SECRET,refresh_token:token,grant_type:'refresh_token'})}).catch(e=>{
        if(e.code==='rejected') requireOk(false,'auth')
        throw e
      }))
    requireOk(result.access_token,'auth')
    return bearer(result.access_token)
  }
  async function meta(path,body) {
    const origin=service==='threads'?'https://graph.threads.net/v1.0':'https://graph.instagram.com/'+env.IG_VERSION
    return request(origin+'/'+path,{headers:bearer(token),...(body?{method:'POST',body:new URLSearchParams(body)}:{})})
  }
  async function media() {
    const key=p.media_url
    requireOk(/^[a-f0-9]{64}\.(png|jpg|mp4)$/.test(key),'media')
    requireOk((service==='youtube'||p.business_id==='meal')===key.endsWith('.mp4'),'media')
    const signed=await read(()=>request(storage()+'/sign/social-private/'+key,{method:'POST',
      headers:{...bearer(env.STORAGE_KEY),apikey:env.STORAGE_KEY,'Content-Type':'application/json'},body:quote({expiresIn:172800})}))
    requireOk(signed.signedURL?.startsWith('/object/sign/social-private/'+key+'?'),'media')
    const url=env.STORAGE_ORIGIN+'/storage/v1'+signed.signedURL
    const data=await read(async()=>{
      const head=await requestHead(url)
      await db.quota('egress',head)
      return request(url,{},true)
    })
    validateMedia(data,key)
    if(service!=='youtube') await db.quota('egress',data.length*3)
    return {url,data}
  }
  async function verify(row) {
    const ref=row.external_post_id
    requireOk(id && /^[\w-]+$/.test(ref),'identity')
    if(service==='buffer') {
      const item=(await posts('sent, error')).find(x=>x.id===ref && x.channelId===id)
      if(item?.status==='error') return {status:'failed',error:'provider'}
      if(item?.status==='sent' && item.sentAt && item.externalLink) return {status:'published',at:item.sentAt}
    } else if(service==='youtube') {
      const headers=await youtubeToken()
      const result=await read(()=>request('https://www.googleapis.com/youtube/v3/videos?part=snippet,status&id='+ref,{headers}))
      const item=result.items?.[0]
      if(item?.snippet.channelId===id && item.status.privacyStatus==='public' && item.status.uploadStatus==='processed')
        return {status:'published',at:item.snippet.publishedAt}
    } else {
      const item=await read(()=>meta(ref+'?fields=id,permalink,timestamp'))
      if(item.id===ref && item.permalink && item.timestamp) return {status:'published',at:item.timestamp}
    }
  }
  return {writing:false,verify,
    async submit() {
      requireOk(id && /^[\w-]+$/.test(id),'identity')
      const due=p.scheduled_at.toISOString()
      if(service==='buffer') {
        requireOk(env.BUFFER_TOKEN && env.BUFFER_ORG,'auth')
        const {channels}=await read(()=>buffer(`query {channels(input:{organizationId:${quote(env.BUFFER_ORG)}}){id name service}}`))
        requireOk(channels.length===3 && channels.some(c=>c.id===id && c.service===(p.platform==='x'?'twitter':'threads') &&
          c.name.replace(/^@/,'').toLowerCase()===p.account_id),'identity')
        checkQuota((await posts('scheduled')).length,10,1)
        let assets=''
        if(p.media_url) {
          const {url}=await media()
          assets=',assets:[{video:{url:'+quote(url)+'}}]'
        }
        requireOk(+p.scheduled_at>Date.now()+60000,'expired')
        this.writing=true
        const r=await buffer(`mutation {createPost(input:{text:${quote(p.content)},channelId:${quote(id)},schedulingType:automatic,mode:customScheduled,dueAt:${quote(due)}${assets}}){... on PostActionSuccess{post{id status}} ... on MutationError{message}}}`)
        const item=r.createPost.post
        return {status:item?.status==='scheduled'?'scheduled':'unknown',id:item?.id}
      }
      requireOk(token,'auth')
      if(service==='youtube') {
        const headers=await youtubeToken()
        const me=await read(()=>request('https://www.googleapis.com/youtube/v3/channels?part=id&mine=true',{headers}))
        requireOk(me.items?.length===1 && me.items[0].id===id,'identity')
        requireOk(p.title && p.title.length<=100 && env.YT_AUDIT_CONFIRMED==='true','identity')
        const {data}=await media()
        const boundary='akt'+hash(data).slice(0,24)
        const metaData={snippet:{title:p.title,description:p.content},status:{privacyStatus:'private',publishAt:due}}
        const body=Buffer.concat([Buffer.from('--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+quote(metaData)+'\r\n--'+boundary+'\r\nContent-Type: video/mp4\r\n\r\n'),data,Buffer.from('\r\n--'+boundary+'--\r\n')])
        requireOk(+p.scheduled_at>Date.now()+60000,'expired')
        this.writing=true
        const result=await request('https://www.googleapis.com/upload/youtube/v3/videos?part=snippet,status&uploadType=multipart',
          {method:'POST',headers:{...headers,'Content-Type':'multipart/related; boundary='+boundary},body})
        return {id:result.id,status:Date.parse(result.status?.publishAt)===+p.scheduled_at?'scheduled':'unknown'}
      }
      const threads=service==='threads'
      const me=await read(()=>meta('me?fields='+(threads?'id':'user_id')+',username'))
      requireOk(String(me.user_id||me.id)===id && me.username===p.account_id,'identity')
      const params=threads?{media_type:'TEXT',text:p.content}:{caption:p.content}
      if(!threads) {
        const {url}=await media()
        if(p.media_url.endsWith('.mp4')) Object.assign(params,{media_type:'REELS',video_url:url})
        else params.image_url=url
      }
      const container=await meta(id+(threads?'/threads':'/media'),params)
      requireOk(container.id,'rejected')
      const field=threads?'status':'status_code'
      let ready=false
      for(let i=0;i<8;i++) {
        await wait(7000)
        const state=await read(()=>meta(container.id+'?fields='+field))
        if(state[field]==='FINISHED') {ready=true;break}
        requireOk(state[field]==='IN_PROGRESS','media')
      }
      requireOk(ready,'media')
      this.writing=true
      const result=await meta(id+(threads?'/threads_publish':'/media_publish'),{creation_id:container.id})
      requireOk(result.id,'ambiguous')
      return {id:result.id,status:'unknown',...await verify({external_post_id:result.id}).catch(()=>null)}
    }}
}
