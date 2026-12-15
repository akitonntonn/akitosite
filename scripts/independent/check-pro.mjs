import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import worker from './dist/kondate/_worker.js';
const db=new DatabaseSync(':memory:');
db.exec(readFileSync('schema.sql','utf8'));
const env={DB:{prepare(sql){const s=db.prepare(sql);let params=[];return {bind(...p){params=p;return this},run(){return {meta:s.run(...params)}},first(){return s.get(...params)}}},batch:queries=>queries.map(q=>q.run())}};
const origin='https://kondate.akitosite.com';
const req=(method,path,cookie='',data)=>worker.fetch(new Request(origin+'/pro/api/'+path,{method,headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(data)}),env);
async function login(id) {
 const key='karada_'+id.repeat(43);
 db.prepare("INSERT INTO members VALUES(?,?,'pro',unixepoch()+60) ON CONFLICT DO NOTHING").run(id,Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key))).toString('hex'));
 const res=await req('POST','personal/login','',{key});
 assert.equal(res.status,200);
 return res.headers.get('set-cookie').split(';')[0];
}
const a=await login('a'),other=await login('b'),phone=await login('a');
const state={revision:0,data:{profile:{},inventory:[],meals:[]}};
assert.equal((await req('GET','state')).status,401);
assert.equal((await req('PUT','state',a,state)).status,200);
assert.equal((await req('PUT','state',phone,state)).status,409);
assert.equal((await (await req('GET','state',phone)).json()).revision,1);
assert.equal((await (await req('GET','state',other)).json()).revision,0);
assert.equal((await req('PUT','state',phone,{...state,revision:1})).status,200);
await req('POST','logout',a);
assert.equal((await req('GET','state',a)).status,401);
db.exec("UPDATE members SET paid_until=0");
assert.equal((await req('GET','state',phone)).status,401);
console.log('D1 contract OK');
