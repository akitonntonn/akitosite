export const hour = 3600000
export const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
export function requireOk(condition, code) {
  if (!condition) throw Object.assign(new Error(code), {code})
}
export function slots(day) {
  const list = []
  function add(business_id, time, platform) {
    list.push({business_id, platform, account_id: business_id==='meal'?'aktkondate':'aktlanguages',
      scheduled_at:new Date(day+'T'+time+':00+09:00')})
  }
  for (const time of ['07:30','12:30','18:30'])
    for (const p of ['instagram','x','threads','youtube']) add('meal',time,p)
  if (day >= '2026-12-23') {
    add('lang','08:00','instagram')
    add('lang','12:00',(Date.parse(day)-Date.parse('2026-12-23'))/(24*hour)%2?'threads':'x')
    add('lang','19:00','youtube')
  }
  return list
}
export function route(p) {
  if (p.platform==='x' || (p.platform==='threads' && p.business_id==='meal')) return 'buffer'
  return p.platform
}
export function eligible(p, now, cutover) {
  const due = +new Date(p.scheduled_at)
  const day = new Date(due+9*hour).toISOString().slice(0,10)
  if (p.status!=='approved' || !(due>=cutover) || due>now+24*hour) return false
  requireOk(slots(day).some(s=>s.account_id===p.account_id && s.business_id===p.business_id &&
    s.platform===p.platform && +s.scheduled_at===due),'invalid_slot')
  if (['instagram','threads'].includes(route(p))) {
    requireOk(now-due<25*60000,'expired')
    return now>=due
  }
  requireOk(due-now>5*60000,'expired')
  return true
}
export function checkQuota(used,limit,extra) {
  requireOk(Number.isFinite(used) && used>=0 && Number.isFinite(limit) && limit>0 && extra>=0,'quota')
  const fraction = (used+extra)/limit
  if (fraction>=0.8) console.warn('::warning::free allowance >= 80%')
  requireOk(fraction<0.95,'quota')
  return fraction
}
export async function retry(read, pause=wait, record=async()=>{}) {
  for(let i=0;;i++) {
    try {return await read()} catch(e) {
      if(i===3 || e.code!=='network') throw e
      await record(i+1)
      await pause(1000*2**i)
    }
  }
}
export async function processPost(p, db, provider, now, cutover) {
  let claimed=false
  try {
    if (p.status==='scheduled' || (p.status==='unknown' && p.external_post_id)) {
      const result = await provider.verify(p)
      if (result) {
        await db.save(p,result)
        if(result.status==='failed') {
          console.error('::error::provider reported publication failure')
          process.exitCode=1
        }
      }
      else if (+p.scheduled_at+2*hour<now) requireOk(false,'overdue')
      return
    }
    if (!eligible(p,now,cutover)) return
    claimed=await db.claim(p)
    if(!claimed) return
    const result=await provider.submit(p)
    requireOk(result?.id,'ambiguous')
    await db.save(p,result)
    if(result.status==='unknown') {
      console.error('::error::publication readback required')
      process.exitCode=1
    }
  } catch(e) {
    const code=['auth','quota','network','media','invalid_slot','expired','overdue','rate','queue','identity','paused','rejected'].includes(e.code)?e.code:'ambiguous'
    if (code==='auth' || code==='identity' || code==='rate') await db.pause(p,code)
    const uncertain = provider.writing || ['overdue','ambiguous'].includes(code)
    if(claimed || code==='expired' || code==='invalid_slot' || code==='overdue')
      await db.save(p,{status:uncertain?'unknown':'failed',error:code})
    console.error('::error::'+p.business_id+'/'+p.platform+' '+code)
    process.exitCode=1
  }
}
