// Email is an unverified login identifier, never proof of ownership or a reset destination.
async function credentials(input){
  const email=typeof input?.email==='string'?input.email.trim().toLowerCase():'';
  if(email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    typeof input?.proof!=='string'|| !/^[0-9a-f]{64}$/.test(input.proof))return null;
  const emailHash=await hash('kondate-email-v1:'+email);
  const salt=crypto.randomUUID();
  return {emailHash,salt,verifier:await hash('kondate-v1:'+salt+':'+input.proof)};
}
async function throttle(db,request,id){
  const period=Math.floor(Date.now()/900);
  const address=request.headers.get('CF-Connecting-IP')||'local';
  const hits=async scope=>(await db.prepare('INSERT INTO signup_limits VALUES (?,1,unixepoch()+900) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits')
    .bind(await hash('auth:'+scope+':'+period)).first()).hits;
  await db.prepare('DELETE FROM signup_limits WHERE expires<unixepoch()').run();
  return await hits('ip:'+address)>50 || await hits('account:'+id)>15;
}
function insertLogin(db,id,info){
  return db.prepare('INSERT INTO login_credentials(member_id,email_hash,salt,verifier) VALUES (?,?,?,?)')
    .bind(id,info.emailHash,info.salt,info.verifier);
}
async function verifyProof(row,proof){
  if(typeof proof!=='string'||!/^[0-9a-f]{64}$/.test(proof))return false;
  const actual=await hash('kondate-v1:'+(row?.salt??'missing')+':'+proof);
  const bytes=new TextEncoder();
  const key=await crypto.subtle.importKey('raw',bytes.encode(actual),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
  const check=await crypto.subtle.sign('HMAC',key,bytes.encode(row?.verifier??'missing'));
  return await crypto.subtle.verify('HMAC',key,check,bytes.encode(actual)) && Boolean(row);
}
