// Count observed job durations. Never treat an incomplete scan as zero.
import {request} from './providers.mjs'
import {requireOk} from './engine.mjs'
const env=process.env
export async function minutes(get,now=new Date()){
  const month=now.toISOString().slice(0,7)
  let seconds=0, jobs=0
  for(let page=1;page<=10;page++){
    const data=await get('/actions/workflows/social-post.yml/runs?status=completed&created='+month+'-01..'+now.toISOString().slice(0,10)+'&per_page=100&page='+page)
    requireOk(data.total_count<=1000,'incomplete')
    for(const run of data.workflow_runs){
      const result=await get('/actions/runs/'+run.id+'/jobs?filter=all&per_page=100')
      requireOk(result.total_count===result.jobs.length,'incomplete')
      for(const job of result.jobs){
        if(job.conclusion==='skipped')continue
        const elapsed=Date.parse(job.completed_at)-Date.parse(job.started_at)
        requireOk(elapsed>=0,'incomplete')
        seconds+=elapsed/1000
        jobs++
      }
    }
    if(page*100>=data.total_count)return {month,jobs,minutes:seconds/60}
  }
  throw Error('incomplete')
}
if(env.SOCIAL_TIMING==='true'){
  const get=path=>request('https://api.github.com/repos/'+env.GITHUB_REPOSITORY+path,
    {headers:{Authorization:'Bearer '+env.GH_TOKEN}})
  minutes(get).then(console.log).catch(()=>{console.warn('::warning::Actions duration unavailable');process.exitCode=1})
}
