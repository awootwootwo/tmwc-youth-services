import {createClient} from '@supabase/supabase-js';
import assert from 'node:assert/strict';
const env=process.env, url=env.NEXT_PUBLIC_SUPABASE_URL;
const db=createClient(url,env.SUPABASE_SERVICE_ROLE_KEY);
const ids=[],name='QA-'+crypto.randomUUID();
async function call(route,token,body,status=200){
const response=await fetch('http://127.0.0.1:3267/api/'+route,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined});
console.log(route,response.status);
assert.equal(response.status,status);
return response.json()
}
async function account(role){
const email=role+name+'@example.com',password=crypto.randomUUID();
const {data,error}=await db.auth.admin.createUser({email,password,email_confirm:true});
if(error) throw error;
ids.push(data.user.id);
assert.equal((await db.from('profiles').insert({id:data.user.id,role,email})).error,null);
return (await createClient(url,env.NEXT_PUBLIC_SUPABASE_ANON_KEY).auth.signInWithPassword({email,password})).data.session.access_token;
}
try{
await call('team',null,null,401);
await call('request',null,{},400);
const admin=await account('admin'),staff=await account('staff');
const services=(await call('team',admin)).services;
await call('request',null,{service:services.find(s=>s.active).id,consent:'on',name,notes:'QA',contact:'qa@example.com'});
const id=(await call('team',admin)).requests.find(r=>r.guest_name===name).id;
const update={id,action:'status',status:'contacted'};
await call('team',staff,update,403);
await call('team',staff,{action:'service'},403);
await call('team',admin,{action:'assign',staff:ids[1],id});
assert.deepEqual((await call('team',staff)).requests.map(r=>r.id),[id]);
await call('team',staff,update);
}finally{
assert.equal((await db.from('service_requests').delete().eq('guest_name',name)).error,null);
for(const id of ids)assert.equal((await db.auth.admin.deleteUser(id)).error,null);
console.log('cleaned')
}
