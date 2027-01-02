import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture,load} from './helpers/platform.mjs';
// Очередь 02.01, запуск разработчика 09:13: Q-1032…Q-1040.
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Q-1032/1033: «Заработок» steps back to the last month and year; Kaspi warns only about what is owed',()=>{
 const s=src('mobile/src/CleanerEarnings.tsx');
 assert.match(s,/export function periodStats\(jobs:Row\[\],userId:string,now:number,period:Period,back=0\)/);
 assert.match(s,/getUTCMonth\(\)-back,1\)/);
 assert.match(s,/accessibilityLabel=\{period==='month'\?t\('Прошлый месяц'\):t\('Прошлый год'\)\}/);
 assert.match(s,/w\.owed\?t\('Владелец не сможет перевести \{v\}',\{v:tenge\(w\.owed\)\}\)/);
 assert.doesNotMatch(s,/w\.owed\+aheadSum/);
});

test('Q-1034: saving Kaspi settles «укажите Kaspi» notices of the cleaner',async()=>{
 const f=await fixture();try{
  f.db.raw.prepare("INSERT INTO notifications(id,user_id,body,dedupe,read,created_at) VALUES ('n-k','cleaner','Укажите номер Kaspi','cleaner:silence-pay-kaspi:job-1',0,1)").run();
  const {savePayout}=await load('payout');
  await savePayout(f.cleaner,{phone:'+77011234567',recipient:'Айгерим К.'},'cleaner');
  assert.equal(f.db.raw.prepare("SELECT read FROM notifications WHERE id='n-k'").get().read,1);
 }finally{f.release();}
});

test('Q-1035: water on the floor is safety, «владелец не отвечает» during a stay is urgent for any topic',async()=>{
 const {classifyIssue,stayUrgent}=await load('admin-issues');
 for(const text of ['В ванной течёт кран, вода на полу.','Течёт кран','В ванной течет кран.','Началась течь.','Капает с потолка','Заливаем соседей'])assert.equal(classifyIssue(text).kind,'safety',text);
 assert.equal(classifyIssue('Течение договора').kind,'other');
 const at=1_800_000_000,b={start:at-3600,end:at+7200,status:'confirmed'};
 assert.equal(stayUrgent('other','Не работает телевизор, владелец не отвечает',b,at),true);
 assert.equal(stayUrgent('other','Где пульт?',b,at),false);
 assert.equal(stayUrgent('other','владелец не отвечает',{...b,end:at-60},at),false);
});

test('Q-1036: a statement of another month is not «всё совпало»; «Бухгалтерия» takes the month of «Деньги»',async()=>{
 const {reconcileStatement}=await load('accounting-export');
 const r=await reconcileStatement(null,{month:'2027-01',statement:'Дата;Номер документа;Приход;Расход\n15.12.2026;A1;5000;\n16.12.2026;A2;;300'});
 assert.equal(r.bankLines,0);assert.deepEqual(r.outside,{count:2,month:'2026-12'});
 assert.match(r.message,/2 строк за 2026-12/);assert.doesNotMatch(r.message,/всё совпало/);
 const money=src('mobile/src/admin/AdminMoney.tsx'),hub=src('mobile/src/admin/AdminHub.tsx');
 assert.match(money,/month=chosen\|\|accountingMonth\(String\(x\.now\),picked\)/);
 assert.match(money,/d\.save\('accounting\/reconcile',\{month,statement:v\},false\)/);
 assert.match(hub,/param:period==='prev'&&m\?\.month\?\{month:m\.month\}:undefined/);
 assert.match(hub,/case 'accounting':return <Accounting \{\.\.\.props\} month=\{p\.month\}\/>/);
});

test('Q-1037: the home row of «Деньги» says the costs without a minus while there is no income',()=>{
 assert.match(src('mobile/src/admin/AdminHub.tsx'),/money_\.revenue<=0&&money_\.expenses<0\?t\('расходы \{v\}',\{v:money\(-money_\.expenses\)\}\)/);
});

test('Q-1038: taken off the map by an admin is its own check, not «проверка уже не проходила»',async()=>{
 const {flatChecks,unlistedNote}=await load('admin-autocheck');
 const note=unlistedNote(Date.UTC(2027,0,1,12,54)/1000,'Протечка в ванной.');
 assert.equal(note,'Снято с показа 01.01 17:54: Протечка в ванной. Что исправлено, владелец не написал: уточните в чате.');
 const checks=flatChecks({description:'x'.repeat(200),title:'Жильё',photos:5,mapped:true,price:10000,comparable:[],duplicateAddress:false,rejectedBefore:0,openComplaints:0,unlisted:note});
 assert.equal(checks.find(c=>c.key==='unlisted')?.note,note);
 assert.equal(checks.find(c=>c.key==='history')?.state,'ok');
 assert.match(src('lib/admin-autocheck.ts'),/COALESCE\(method,''\)<>'"\+UNLISTED\+"'/);
 assert.match(src('mobile/src/admin/AdminWork.tsx'),/t\('Снято с показа \{date\}'/);
});

test('Q-1039: «Люди» finds by the end of the number and by every word of the query',async()=>{
 const f=await fixture();try{
  f.db.raw.prepare("UPDATE profiles SET name='Гость 3',contact='+7 000 000 05 33',city='Павлодар' WHERE id='guest'").run();
  f.db.raw.prepare("UPDATE profiles SET name='Гость 3',contact='+7 000 000 07 77',city='Астана' WHERE id='cleaner'").run();
  const ids=async search=>(await f.other.listUsers(true,{search})).users.map(u=>u.id).sort();
  assert.deepEqual(await ids('0533'),['guest']);
  assert.deepEqual(await ids('Гость 3 Павлодар'),['guest']);
  assert.deepEqual(await ids('павлодар гость 3'),['guest']);
  assert.deepEqual(await ids('Гость 3'),['cleaner','guest']);
  assert.deepEqual(await ids('+7 000 000 05 33'),['guest']);
 }finally{f.release();}
});

test('Q-1040: «Оживление» counts «гость ещё не выехал» as a skip, not a failure',()=>{
 const s=src('scripts/synthetic/alive.mjs');
 assert.match(s,/early=r\.status===409&&\/выезд\/i\.test/);
 assert.match(s,/начать уборку \(пропущено: гость ещё не выехал\)/);
});
