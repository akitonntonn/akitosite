import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {eligible,slots,checkQuota,processPost,retry,hour} from './engine.mjs'
import {validateMedia,hash,provider} from './providers.mjs'
const day='2027-01-02'
const row={...slots(day)[1],status:'approved',id:'1',content:'example'}
const now=+row.scheduled_at-hour
function mock() {
  const saved=[]
  const db={saved,async claim(){if(this.taken)return false;this.taken=true;return true},
    async save(p,r){saved.push(r)},async pause(){this.paused=true},async query(){},async quota(){}}
  return db
}
test('offline dry run without Mac, network or secrets',()=>{
  const s=execFileSync(process.execPath,['run.mjs'],{env:{},cwd:new URL('.',import.meta.url)}).toString()
  assert.match(s,/DRY_RUN/)
})
test('JST schedule rotation and gate',()=>{
  assert.equal(slots(day).length,15)
  assert.equal(slots('2026-12-23')[13].platform,'x')
  assert.equal(slots('2026-12-24')[13].platform,'threads')
  assert.ok(!eligible({...row,status:'draft'},now,0))
  assert.ok(!eligible(row,now,now+2*hour))
  assert.ok(!eligible(row,now-24*hour,0))
  assert.throws(()=>eligible(row,now+hour,0))
})
test('Buffer booking, concurrent duplicate and confirmation',async t=>{
  t.mock.method(Date,'now',()=>now)
  Object.assign(process.env,{MEAL_X_ID:'chan',BUFFER_ORG:'org',BUFFER_TOKEN:'mock'})
  const db=mock()
  let mutations=0
  t.mock.method(globalThis,'fetch',async(url,{body})=>{
    const q=JSON.parse(body).query
    if(q.startsWith('mutation')) mutations++
    const data=q.includes('channels(')?{channels:[{id:'chan',name:'aktkondate',service:'twitter'},{},{}]}:
      q.startsWith('mutation')?{createPost:{post:{id:'post',status:'scheduled'}}}:
      {posts:{edges:q.includes('sent, error')?[{node:{id:'post',channelId:'chan',status:'sent',sentAt:'2027-01-02T00:00:00Z',externalLink:'url'}}]:[],pageInfo:{hasNextPage:false}}}
    return Response.json({data})
  })
  await Promise.all([1,2].map(()=>processPost(row,db,provider(db,row),now,0)))
  assert.equal(mutations,1)
  assert.equal(db.saved[0].status,'scheduled')
  await processPost({...row,status:'scheduled',external_post_id:'post'},db,provider(db,row),now+hour,0)
  assert.equal(db.saved[1].status,'published')
  assert.equal(mutations,1)
})
for(const code of ['auth','network','rate','ambiguous','quota']) test(code+' and stop',async()=>{
  const db=mock()
  const original=process.exitCode
  try {
    await processPost(row,db,{writing:['network','ambiguous'].includes(code),async submit(){throw {code}}},now,0)
    assert.equal(process.exitCode,1)
    assert.equal(db.saved[0].status,['network','ambiguous'].includes(code)?'unknown':'failed')
    if(code==='auth')assert.ok(db.paused)
    await processPost({...row,status:'unknown'},db,{},now,0)
    assert.equal(db.saved.length,1)
  } finally {process.exitCode=original}
})
test('network retry cap',async()=>{
  const delays=[]
  await assert.rejects(retry(async()=>{throw {code:'network'}},n=>delays.push(n)))
  assert.deepEqual(delays,[1000,2000,4000])
})
test('API downtime and timeout classification', async t=>{
  const {request}=await import('./providers.mjs')
  const f=t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:503}))
  await assert.rejects(request('https://example.invalid'),{code:'network'})
  f.mock.mockImplementation(async()=>{throw new Error('timeout')})
  await assert.rejects(request('https://example.invalid'),{code:'network'})
})
for(const ext of ['png','mp4']) test('reject broken '+ext,()=>{
  const data=Buffer.from('bad file contents')
  assert.throws(()=>validateMedia(data,hash(data)+'.'+ext))
})
test('free thresholds',()=>{
  assert.equal(checkQuota(79,100,1),0.8)
  assert.throws(()=>checkQuota(94,100,1))
  assert.throws(()=>checkQuota(9,10,1))
  assert.throws(()=>checkQuota(NaN,100,0))
})

test('SQL migration, unique slots, interruption, immutability and reporting',async()=>{
  const {PGlite}=await import('@electric-sql/pglite')
  const {readFile}=await import('node:fs/promises')
  const db=new PGlite()
  try {
    await db.exec(await readFile(new URL('./001.sql',import.meta.url),'utf8'))
    const insert="insert into social_ops.social_posts(business_id,platform,account_id,content,scheduled_at) values ('meal','x','aktkondate','demo',now())"
    await db.exec(insert)
    await assert.rejects(db.exec(insert))
    await db.exec("update social_ops.social_posts set status='approved'")
    await assert.rejects(db.exec("update social_ops.social_posts set content='changed'"))
    await db.exec("update social_ops.social_posts set status='processing'")
    await db.exec("update social_ops.social_posts set status='unknown' where status='processing'")
    await assert.rejects(db.exec("update social_ops.social_posts set status='approved'"))
    const {rows}=await db.query('select * from social_ops.desk')
    assert.equal(+rows[0].unresolved,1)
    assert.equal(+rows[0].published,0)
    assert.equal(rows[0].monthly_api_cost,null)
  } finally {await db.close()}
})
test('monthly Actions durations and skipped jobs',async()=>{
  const {minutes}=await import('./minutes.mjs')
  const stats=await minutes(async path=>path.includes('/jobs')?
    {total_count:1,jobs:[{started_at:'2026-12-01T01:00:00Z',completed_at:'2026-12-01T01:01:30Z'}]}:
    {total_count:1,workflow_runs:[{id:1}]})
  assert.equal(stats.minutes,1.5)
})

test('YouTube mock upload is private until publishAt and public readback',async t=>{
  const data=Buffer.from('0000ftypmock-video')
  const p={...slots(day)[3],title:'example',content:'mock',media_url:hash(data)+'.mp4',
    scheduled_at:new Date(Date.now()+hour)}
  const db=mock()
  Object.assign(process.env,{MEAL_YOUTUBE_ID:'yt',MEAL_YOUTUBE_TOKEN:'mock',
    STORAGE_ORIGIN:'https://example.supabase.co',YT_AUDIT_CONFIRMED:'true'})
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    if(url.includes('oauth2'))return Response.json({access_token:'mock'})
    if(url.includes('channels?'))return Response.json({items:[{id:'yt'}]})
    if(url.includes('/sign/') && opts.method==='POST')return Response.json({signedURL:'/object/sign/social-private/'+p.media_url+'?token=mock'})
    if(url.includes('/sign/'))return new Response(data,{headers:{'content-length':String(data.length)}})
    if(url.includes('/upload/')) {
      assert.match(opts.body.toString(),/"privacyStatus":"private"/)
      return Response.json({id:'mock-id',status:{publishAt:p.scheduled_at.toISOString()}})
    }
    return Response.json({items:[{snippet:{channelId:'yt',publishedAt:p.scheduled_at.toISOString()},
      status:{privacyStatus:'public',uploadStatus:'processed'}}]})
  })
  const api=provider(db,p)
  const booked=await api.submit()
  assert.equal(booked.status,'scheduled')
  assert.equal((await api.verify({...p,external_post_id:booked.id})).status,'published')
})
test('Instagram and Threads confirm identities and remote IDs',async t=>{
  const data=Buffer.from('89504e470d0a1a0a00','hex')
  const key=hash(data)+'.png'
  Object.assign(process.env,{LANG_INSTAGRAM_ID:'ig',LANG_INSTAGRAM_TOKEN:'mock',
    LANG_THREADS_ID:'th',LANG_THREADS_TOKEN:'mock',IG_VERSION:'v1.0',STORAGE_ORIGIN:'https://example.supabase.co'})
  t.mock.method(globalThis,'setTimeout',fn=>fn())
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    if(url.includes('me?'))return Response.json({username:'aktlanguages',user_id:url.includes('instagram')?'ig':'th'})
    if(url.includes('sign/') && opts.method==='POST')return Response.json({signedURL:'/object/sign/social-private/'+key+'?token=mock'})
    if(url.includes('sign/'))return new Response(data,{headers:{'content-length':String(data.length)}})
    if(url.includes('container?'))return Response.json({status:'FINISHED',status_code:'FINISHED'})
    if(url.includes('result?'))return Response.json({id:'result',permalink:'url',timestamp:'2027-01-01T00:00:00Z'})
    return Response.json({id:url.endsWith('_publish')?'result':'container'})
  })
  for(const platform of ['instagram','threads']){
    const api=provider(mock(),{business_id:'lang',account_id:'aktlanguages',platform,content:'mock',
      scheduled_at:new Date(),media_url:platform==='instagram'?key:null})
    assert.equal((await api.submit()).status,'published')
  }
})
