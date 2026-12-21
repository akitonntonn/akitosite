import {slots,hour,requireOk,route,processPost,checkQuota} from './engine.mjs'
import {provider,request,hash,validateMedia,storage} from './providers.mjs'
import {open} from './db.mjs'
import {readFile} from 'node:fs/promises'
const env=process.env
const now=Date.now()
const day=ms=>new Date(ms+9*hour).toISOString().slice(0,10)

async function stage(db) {
  const entries=JSON.parse(await readFile(process.argv[3],'utf8'))
  for(const row of entries) {
    let key=null
    requireOk(typeof row.scheduled_at==='string' && row.scheduled_at.endsWith('+09:00') &&
      Date.parse(row.scheduled_at)>Date.now() && row.status==='draft','invalid_slot')
    const slot=slots(row.scheduled_at.slice(0,10)).find(p=>p.business_id===row.business_id &&
      p.platform===row.platform && p.account_id===row.account_id && +p.scheduled_at===Date.parse(row.scheduled_at))
    requireOk(slot && (row.file ? row.business_id==='meal'||['instagram','youtube'].includes(row.platform)
      : !['instagram','youtube'].includes(row.platform)),'invalid_slot')
    if (row.file) {
      const bytes=await readFile(row.file)
      if(row.sha256) requireOk(hash(bytes)===row.sha256,'media')
      const ext=row.file.split('.').pop().toLowerCase()
      requireOk(['jpg','png','mp4'].includes(ext),'media')
      key=hash(bytes)+'.'+ext
      validateMedia(bytes,key)
      storage()
      const headers={Authorization:'Bearer '+env.STORAGE_KEY,apikey:env.STORAGE_KEY}
      const bucket=await request(env.STORAGE_ORIGIN+'/storage/v1/bucket/social-private',{headers})
      requireOk(bucket.public===false,'media')
      const existing=await db.query('select 1 from social_posts where media_url=$1 limit 1',[key])
      if(!existing.length) {
        await db.quota('storage',bytes.length)
        await request(storage()+'/social-private/'+key,{method:'POST',headers:{...headers,
          'Content-Type':ext==='mp4'?'video/mp4':ext==='jpg'?'image/jpeg':'image/png'},body:bytes})
      }
    }
    await db.query(`insert into social_posts(business_id,platform,account_id,content,title,media_url,scheduled_at)
      values($1,$2,$3,$4,$5,$6,$7) on conflict do nothing`,
      [row.business_id,row.platform,row.account_id,row.content,row.title,key,row.scheduled_at])
  }
}
async function report(db) {
  const data=await db.query('select * from desk')
  const usage=await db.query(`select metric,sum(amount)::bigint as amount from usage_events
    where at>=now()-interval '30 days' group by metric`)
  const quotas=await db.query(`select s.metric,s.measured_at,
    (s.used+coalesce(sum(e.amount),0))/s.cap::numeric as usage_ratio
    from quota_snapshot s left join usage_events e on s.metric=e.metric and e.at>=s.measured_at group by s.metric`)
  const buffer=usage.find(x=>x.metric==='buffer')
  if(buffer) quotas.push({metric:'buffer',usage_ratio:Number(buffer.amount)/3000})
  for(const business of ['meal','lang']) {
    const metrics=data.find(row=>row.business_id===business)??null
    console.log(JSON.stringify({business,kind:'事実',external_key:'social-cloud-'+business+'-'+day(now),
      title:day(now)+' SNS運用',source:'social_ops・JST・クラウド管理分のみ',
      body:JSON.stringify({metrics,shared_usage_30d:usage,shared_quota:quotas})}))
  }
}
async function main() {
  const mode=process.argv[2]
  if(!mode && env.DRY_RUN!=='false') {
    const plan=[...slots(day(now)),...slots(day(now+24*hour))].filter(p=>+p.scheduled_at>now && +p.scheduled_at<=now+24*hour)
    console.log('DRY_RUN JST',plan.map(p=>[p.business_id,p.platform,route(p),new Date(+p.scheduled_at+9*hour).toISOString().slice(0,16)]))
    return
  }
  requireOk(env.FREE_ONLY_CONFIRMED==='true','config')
  const db=await open()
  try {
    if(mode==='report') return await report(db)
    const [lock]=await db.query('select pg_try_advisory_lock(820451) as acquired')
    requireOk(lock.acquired,'busy')
    const [size]=await db.query('select pg_database_size(current_database()) bytes')
    checkQuota(+size.bytes,500000000,1000000)
    if(mode==='stage') {
      await db.quota('egress',250000)
      requireOk(env.ALLOW_PRIVATE_IMPORT==='true','config')
      return await stage(db)
    }
    const cutover=Date.parse(env.CUTOVER_AT)
    requireOk(!mode && env.LIVE_APPROVAL==='approved' && env.GITHUB_ACTIONS==='true' &&
      env.GITHUB_EVENT_NAME!=='pull_request' && Number.isFinite(cutover) && now>=cutover,'config')
    requireOk(env.GITHUB_REPOSITORY_VISIBILITY==='public','config')
    await db.quota('egress',250000)
    const [stale]=await db.query(`with recovered as (update social_posts set status='unknown',last_error='interrupted'
        where status='processing' returning id) select count(*) n from recovered`)
    if(+stale.n) {console.error('::error::interrupted operation requires reconciliation');process.exitCode=1}
    const rows=await db.query(`select * from social_posts where
      (status='approved' and scheduled_at between $1 and now()+interval '24 hours')
      or (status in ('scheduled','unknown') and external_post_id is not null and scheduled_at<=now())
      order by scheduled_at limit 60`,[new Date(cutover)])
    for(const p of rows) {
      if((await db.query('select 1 from pauses where scope=$1',[route(p)])).length) {
        console.error('::error::provider paused');process.exitCode=1;continue
      }
      await processPost(p,db,provider(db,p),Date.now(),cutover)
    }
  } finally {await db.close()}
}
main().catch(()=>{console.error('::error::social cloud stopped; check configuration, quota and private ledger');process.exitCode=1})
