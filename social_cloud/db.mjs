import {checkQuota,requireOk,route,hour} from './engine.mjs'
export async function open() {
  const {Client}=await import('pg')
  const url=new URL(process.env.SOCIAL_DB_URL)
  requireOk(url.protocol.startsWith('postgres') && !url.search,'config')
  const client=new Client({connectionString:url.href,ssl:{rejectUnauthorized:true},connectionTimeoutMillis:10000})
  await client.connect()
  const query=async(sql,params=[]) => (await client.query(sql,params)).rows
  await query('set search_path=social_ops,pg_catalog')
  return {query, close:()=>client.end(),
    async claim(p) {
      return !!(await query("update social_posts set status='processing' where id=$1 and status='approved' returning id",[p.id])).length
    },
    async save(p,r) {
      await query(`update social_posts set status=$2,external_post_id=coalesce($3,external_post_id),
        last_error=$4,published_at=$5,reserved_at=case when $2='scheduled' then now() else reserved_at end
        where id=$1 and status in ('processing','approved','scheduled','unknown')`,
        [p.id,r.status,r.id,r.error,r.at])
    },
    async pause(p,reason) {
      await query('insert into pauses values($1,$2) on conflict do nothing',[route(p),reason])
    },
    async quota(metric,amount) {
      await query('begin')
      try {
        await query('select pg_advisory_xact_lock(983704)')
        const windows=metric==='buffer'?[[0.25,150],[24,600],[720,3000]]:[]
        const [snap]=await query("select * from quota_snapshot where metric=$1 and measured_at between now()-interval '30 days' and now()",[metric])
        if (!windows.length) {
          requireOk(snap,'quota')
          const [row]=await query('select coalesce(sum(amount),0) used from usage_events where metric=$1 and at>=$2',[metric,snap.measured_at])
          checkQuota(+snap.used+Number(row.used),Math.min(+snap.cap,metric==='storage'?1e9:5e9),amount)
        }
        for(const [hours,limit] of windows) {
          const [row]=await query('select coalesce(sum(amount),0) used from usage_events where metric=$1 and at>=$2',[metric,new Date(Date.now()-hours*hour)])
          checkQuota(+row.used,limit,amount)
        }
        await query('insert into usage_events(metric,amount) values($1,$2)',[metric,amount])
        await query('commit')
      } catch(e) {
        await query('rollback')
        throw e
      }
    }
  }
}
