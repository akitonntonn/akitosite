const origin = 'https://kondate.akitosite.com';
const hash = async text => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))), b=>b.toString(16).padStart(2,'0')).join('');
const eligible = "(plan='owner' OR (plan='pro' AND paid_until>unixepoch()))";
const session = '__Host-kondate';
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const headers = new Headers({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});
    const reply = (status, data) => Response.json(data,{status,headers});
    const fail = (status,error) => reply(status,{error});
    const cookie = (value,age) => headers.set('Set-Cookie',session+'='+value+'; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age='+age);
    if(url.origin !== origin || (request.method !== 'GET' && request.headers.get('Origin') !== origin))
      return fail(403,'kondate.akitosite.com から操作してください。');
    const route = request.method+' '+url.pathname;
    try {
      const db = env.DB;
      const token = request.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-kondate=([a-f0-9-]{72})(?:;|$)/)?.[1];
      const digest = token ? await hash(token) : null;
      if(route === 'POST /pro/api/logout'){
        if(digest) await db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(digest).run();
        cookie('',0);
        return reply(200,{});
      }
      const body = async max => {
        if(request.headers.get('Content-Type')?.split(';')[0]!=='application/json' || !request.body) return null;
        const decoder=new TextDecoder();
        let size=0, text='';
        for await(const chunk of request.body){
          if((size+=chunk.length)>max) return null;
          text+=decoder.decode(chunk,{stream:true});
        }
        try {return JSON.parse(text+decoder.decode())}catch{return null}
      };
      if(route === 'POST /pro/api/personal/login'){
        const key=(await body(512))?.key;
        const user=typeof key==='string' && /^karada_[a-zA-Z0-9_-]{43}$/.test(key) &&
          await db.prepare('SELECT id FROM members WHERE key_hash=? AND '+eligible).bind(await hash(key)).first();
        if(!user) return fail(401,'ログインキーと利用期限をご確認ください。');
        const value=crypto.randomUUID()+crypto.randomUUID();
        await db.batch([db.prepare('DELETE FROM sessions WHERE expires<=unixepoch()'),
          db.prepare('INSERT INTO sessions VALUES (?,?,unixepoch()+604800)').bind(await hash(value),user.id)]);
        cookie(value,604800);
        return reply(200,{});
      }
      const user=digest && await db.prepare('SELECT id,plan FROM sessions JOIN members ON members.id=sessions.member_id WHERE token_hash=? AND expires>unixepoch() AND '+eligible).bind(digest).first();
      if(route==='GET /pro/api/account') return reply(200,{mode:'personal',name:user ? (user.plan==='owner'?'オーナー':'Pro会員'):null,local:false,billingEnabled:sandboxEnabled(env,user)});
      if(!user) return fail(401,'ログインしてください。');
      if(['GET /pro/api/billing','POST /pro/api/billing/checkout','POST /pro/api/billing/portal'].includes(route)){
        try { return await sandboxBilling(env,user,route,reply,fail); }
        catch { return fail(502,'Stripeのテスト設定と接続をご確認ください。'); }
      }
      if(route==='GET /pro/api/state'){
        const row=await db.prepare('SELECT revision,payload FROM records WHERE member_id=?').bind(user.id).first();
        return reply(200,row?{revision:row.revision,data:JSON.parse(row.payload)}:{revision:0,data:null});
      }
      if(route==='PUT /pro/api/state'){
        const {revision,data}=await body(maxStateBytes)??{};
        if(!validState(revision,data))return fail(400,'記録の内容とサイズを確認してください。');
        const payload=JSON.stringify(data);
        const result=await (revision===0 ?
          db.prepare('INSERT INTO records VALUES (?,1,?) ON CONFLICT(member_id) DO NOTHING').bind(user.id,payload):
          db.prepare('UPDATE records SET revision=revision+1,payload=? WHERE member_id=? AND revision=?').bind(payload,user.id,revision)).run();
        return result.meta.changes===1?reply(200,{revision:revision+1}):fail(409,'別の端末で記録が更新されました。');
      }
      return fail(404,'操作を確認してください。');
    } catch {return fail(503,'保存先に接続できません。時間をおいて再度お試しください。')}
  }
};
