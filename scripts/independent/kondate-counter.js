// Only finite buckets can reach storage. No visitor, account or order identifiers.
async function kondateCount(request, db) {
  const headers={'Cache-Control':'no-store'};
  const empty=status=>new Response(null,{status,headers});
  if(request.method!=='POST'||request.headers.get('Origin')!=='https://aktkondate.com')return empty(403);
  const {searchParams:q}=new URL(request.url);
  const src=q.get('s'),stage=q.get('e');
  // Cloudflare may expose a readable but empty stream for a zero-byte POST.
  if(request.body){
    const reader=request.body.getReader();
    try{
      const chunk=await reader.read();
      if(!chunk.done){await reader.cancel();return empty(400)}
    }catch{return empty(400)}
    finally{reader.releaseLock()}
  }
  if(!['instagram','x','threads','youtube','google','other','direct'].includes(src) ||
    !['visit','home','guide','recipes','chicken','eggs','generate','copy','plans','demo','join','register','checkout','active_return'].includes(stage))return empty(400);
  try{
    await db.prepare("INSERT INTO kondate_daily(day,source,stage,hits) VALUES(date('now','+9 hours'),?,?,1) ON CONFLICT(day,source,stage) DO UPDATE SET hits=hits+1").bind(src,stage).run();
    return empty(204);
  }catch{return empty(503)}
}
