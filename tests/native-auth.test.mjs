import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import ts from 'typescript';
mkdirSync('outputs/auth-test',{recursive:true});
for(const name of ['domain','request-body','legal-documents','sms','native-auth'])writeFileSync(`outputs/auth-test/${name}.js`,ts.transpileModule(readFileSync(`lib/${name}.ts`,'utf8'),{compilerOptions:{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022}}).outputText.replace(/from '(\.\/[^']+)'/g,(_,name)=>`from '${name}.js'`));
const {authRequest,sessionUser,normalizePhone,digest}=await import(pathToFileURL(process.cwd()+'/outputs/auth-test/native-auth.js'));
function fixture(){
 const raw=new DatabaseSync(':memory:');raw.exec(readFileSync('drizzle/0000_boring_unus.sql','utf8'));raw.exec(readFileSync('drizzle/0007_native_auth.sql','utf8'));raw.exec(readFileSync('drizzle/0027_shared_mobile_api.sql','utf8'));raw.exec(readFileSync('drizzle/0052_password_reset.sql','utf8'));raw.exec(readFileSync('drizzle/0102_passkeys.sql','utf8'));raw.exec(readFileSync('drizzle/0076_legal_acceptances.sql','utf8').split('CREATE TRIGGER')[0]);
 const db={prepare(sql){let values=[];return {bind(...args){values=args;return this;},async first(){return raw.prepare(sql).get(...values)||null;},async run(){return {meta:{changes:raw.prepare(sql).run(...values).changes}};}};},async batch(statements){raw.exec('BEGIN');try{const results=[];for(const statement of statements)results.push(await statement.run());raw.exec('COMMIT');return results;}catch(error){raw.exec('ROLLBACK');throw error;}}};
 const call=(action,body={},headers={})=>authRequest(db,new Request('http://localhost/api/auth/'+action,{method:'POST',headers:{origin:'http://localhost','content-type':'application/json',...headers},body:JSON.stringify(action==='register'?{accept:true,...body}:body)}),action);
 return {db,raw,call};
}
test('normalizes phone numbers and rejects malformed input',()=>{
 assert.equal(normalizePhone('8 (777) 123-45-67'),'+77771234567');assert.equal(normalizePhone('+7 777 123 45 67'),'+77771234567');
 // A Kazakh number typed without the country code is the same account, not a ten-digit foreign number (2026-12-23).
 assert.equal(normalizePhone('701 555 44 33'),'+77015554433');assert.equal(normalizePhone('+1 212 555 0100'),'+12125550100');
 for(const value of ['abc+77771234567','123','+00000000000'])assert.throws(()=>normalizePhone(value));
});

test('configured administrator email is only a password-protected alias for the same phone account',async()=>{
 const f=fixture();try{
  const user={name:'Operator',phone:'+77771234567',password:'Operator test password'};
  await f.call('register',user);
  const config={ADMIN_LOGIN_EMAIL:'operator@example.test',ADMIN_LOGIN_PHONE:user.phone};
  const login=(phone,password=user.password,settings=config)=>authRequest(f.db,new Request('http://localhost/api/auth/login',{method:'POST',headers:{origin:'http://localhost','content-type':'application/json'},body:JSON.stringify({phone,password,platformAdmin:true,roles:['admin']})}),'login','web',settings);
  const result=await login(' OPERATOR@example.test ');assert.equal(result.status,200);
  const session=await sessionUser(f.db,result.headers.get('set-cookie'));assert.equal(session.phone,user.phone);
  await assert.rejects(login('operator@example.test','Wrong password'),e=>e.status===401);
  await assert.rejects(login('unknown@example.test'),e=>e.status===401);
  await assert.rejects(login('operator@example.test',user.password,{}),e=>e.status===401);
  assert.deepEqual(JSON.parse(f.raw.prepare('SELECT roles FROM profiles').get().roles),['guest']);
 }finally{f.raw.close();}
});
test('registration, password verification, session isolation, logout, recovery and replay rejection',async()=>{
 const f=fixture();try{
 const user={name:'Test User',phone:'+77771234567',password:'Long password 2026'};
 const registration=await f.call('register',user);assert.equal(registration.status,201);
 const code=(await registration.json()).recoveryCode,cookie=registration.headers.get('set-cookie');
 assert.match(cookie,/HttpOnly/);assert.match(cookie,/SameSite=Lax/);
 const account=f.raw.prepare('SELECT * FROM auth_accounts').get();assert.notEqual(account.password_hash,user.password);assert.notEqual(account.recovery_hash,code);
 const profile=f.raw.prepare('SELECT * FROM profiles WHERE id=?').get(account.id);assert.deepEqual(JSON.parse(profile.roles),['guest']);assert.equal(profile.contact,user.phone);assert.equal(profile.name,user.name);
 assert.equal((await sessionUser(f.db,cookie)).userId,account.id);
 assert.equal(await sessionUser(f.db,'arenda_session='+'0'.repeat(64)),null);
 assert.equal(await sessionUser(f.db,'__sites_local_auth=1'),null);
 await assert.rejects(f.call('login',{...user,password:'Wrong password'}),e=>e.status===401);
 await assert.rejects(f.call('register',user),e=>e.status===409);
 const login=await f.call('login',{...user,phone:'8 (777) 123-45-67'}),secondCookie=login.headers.get('set-cookie');
 assert.equal(login.status,200);await f.call('logout',{}, {cookie:secondCookie});assert.equal(await sessionUser(f.db,secondCookie),null);
 await assert.rejects(f.call('recover',{...user,recoveryCode:'incorrect code'}),e=>e.status===401);
 const recovery=await f.call('recover',{...user,password:'New password 2026',recoveryCode:code});const newCode=(await recovery.json()).recoveryCode;assert.notEqual(newCode,code);
 assert.equal(await sessionUser(f.db,cookie),null);
 await assert.rejects(f.call('recover',{...user,recoveryCode:code}),e=>e.status===401);
 await assert.rejects(f.call('login',user),e=>e.status===401);
 const next=await f.call('login',{...user,password:'New password 2026'});assert.equal(next.status,200);
 const nextCookie=next.headers.get('set-cookie');f.raw.prepare('UPDATE auth_sessions SET expires_at=0').run();assert.equal(await sessionUser(f.db,nextCookie),null);
 }finally{f.raw.close();}
});
test('rejects cross-site requests, short passwords, and limits repeated guesses in the database',async()=>{
 const f=fixture();try{
 const user={phone:'+77770000000',password:'Wrong password'};
 await assert.rejects(f.call('login',user,{origin:'https://other.test'}),e=>e.status===403);
 await assert.rejects(f.call('login',user,{origin:''}),e=>e.status===403);
 await assert.rejects(f.call('register',{...user,password:'short'}),e=>e.status===400);
 for(let i=0;i<10;i++)await assert.rejects(f.call('login',user),e=>e.status===401);
 await assert.rejects(f.call('login',user),e=>e.status===429);
 assert.ok(f.raw.prepare('SELECT count(*) AS total FROM auth_attempt_limits').get().total>0);
 }finally{f.raw.close();}
});

test('login adds the base guest profile without overwriting existing roles or profile fields',async()=>{
 const f=fixture();try{
  const user={name:'Owner User',phone:'+77771112233',password:'Long password 2026'};
  await f.call('register',{...user,roles:['admin','owner'],city:'Алматы'});
  const account=f.raw.prepare('SELECT id FROM auth_accounts').get();
  assert.deepEqual(JSON.parse(f.raw.prepare('SELECT roles FROM profiles').get().roles),['guest']);
  f.raw.prepare("UPDATE profiles SET roles='[\"owner\"]',name='Saved name',city='Астана',contact='Saved contact'").run();
  await f.call('login',user);const profile=f.raw.prepare('SELECT * FROM profiles WHERE id=?').get(account.id);
  assert.deepEqual(new Set(JSON.parse(profile.roles)),new Set(['owner','guest']));assert.equal(profile.name,'Saved name');assert.equal(profile.city,'Астана');assert.equal(profile.contact,'Saved contact');
  await f.call('login',user);assert.equal(JSON.parse(f.raw.prepare('SELECT roles FROM profiles').get().roles).length,2);
 }finally{f.raw.close();}
});

test('forgotten password: a six-digit code, a new password, old sessions end and this device signs in',async()=>{
 const f=fixture();try{
  const user={name:'Forgetful',phone:'+77771234568',password:'Old password 2026'};
  const first=await f.call('register',user),oldCookie=first.headers.get('set-cookie');
  const sent=[];const config={sendResetCode:async(account,code)=>{sent.push({account,code});return true;}};
  const call=(action,body)=>authRequest(f.db,new Request('http://localhost/api/mobile/auth/'+action,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(action==='register'?{accept:true,...body}:body)}),action,'mobile',config);
  const unknown=await (await call('reset-request',{phone:'+77770000000'})).json();
  const known=await (await call('reset-request',{phone:'8 777 123 45 68'})).json();
  assert.equal(unknown.message,known.message);assert.equal(sent.length,1);assert.match(sent[0].code,/^\d{6}$/);
  await assert.rejects(call('reset-request',{phone:user.phone}),e=>e.status===429);
  await assert.rejects(call('reset-request',{phone:'+77770000000'}),e=>e.status===429);
  const wrong=sent[0].code==='000000'?'111111':'000000';
  await assert.rejects(call('reset',{phone:user.phone,code:wrong,password:'New password 2026'}),e=>e.status===401);
  const done=await call('reset',{phone:user.phone,code:sent[0].code,password:'New password 2026'});
  const body=await done.json();assert.equal(done.status,200);assert.match(body.token,/^[a-f0-9]{64}$/);
  assert.equal((await sessionUser(f.db,null,'Bearer '+body.token)).phone,user.phone);
  assert.equal(await sessionUser(f.db,oldCookie),null);
  await assert.rejects(call('reset',{phone:user.phone,code:sent[0].code,password:'Another password 2026'}),e=>e.status===409);
  await assert.rejects(f.call('login',user),e=>e.status===401);
  assert.equal((await f.call('login',{...user,password:'New password 2026'})).status,200);
 }finally{f.raw.close();}
});
test('forgotten password: five wrong codes end the code',async()=>{
 const f=fixture();try{
  await f.call('register',{name:'Guessed',phone:'+77771234569',password:'Old password 2026'});
  let code='';const config={sendResetCode:async(_,c)=>{code=c;return true;}};
  const call=(action,body)=>authRequest(f.db,new Request('http://localhost/api/mobile/auth/'+action,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(action==='register'?{accept:true,...body}:body)}),action,'mobile',config);
  await call('reset-request',{phone:'+77771234569'});
  const wrong=code==='000000'?'111111':'000000';
  for(let i=0;i<5;i++)await assert.rejects(call('reset',{phone:'+77771234569',code:wrong,password:'New password 2026'}),e=>e.status===401);
  await assert.rejects(call('reset',{phone:'+77771234569',code,password:'New password 2026'}),e=>e.status===409);
 }finally{f.raw.close();}
});
test('forgotten password: an undelivered code answers like any number and leaves nothing behind',async()=>{
 const f=fixture();try{
  await f.call('register',{name:'Nobody',phone:'+77771234570',password:'Old password 2026'});
  const config={sendResetCode:async()=>false};
  const ask=phone=>authRequest(f.db,new Request('http://localhost/api/mobile/auth/reset-request',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({phone})}),'reset-request','mobile',config);
  const failed=await ask('+77771234570'),unknown=await ask('+77770000001');
  assert.equal(failed.status,unknown.status);assert.deepEqual(await failed.json(),await unknown.json());
  assert.equal(f.raw.prepare('SELECT count(*) n FROM auth_reset_codes').get().n,0);
 }finally{f.raw.close();}
});
test('forgotten password: recovery with the backup code revokes a reset code already sent',async()=>{
 const f=fixture();try{
  const user={name:'Twice',phone:'+77771234571',password:'Old password 2026'};
  const backup=(await (await f.call('register',user)).json()).recoveryCode;
  let code='';const config={sendResetCode:async(_,c)=>{code=c;return true;}};
  const call=(action,body)=>authRequest(f.db,new Request('http://localhost/api/mobile/auth/'+action,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(action==='register'?{accept:true,...body}:body)}),action,'mobile',config);
  await call('reset-request',{phone:user.phone});
  assert.equal((await f.call('recover',{phone:user.phone,recoveryCode:backup,password:'Owner password 2026'})).status,200);
  await assert.rejects(call('reset',{phone:user.phone,code,password:'Thief password 2026'}),e=>e.status===409);
 }finally{f.raw.close();}
});
