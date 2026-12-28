import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
// Очередь 27.12, запуск разработчика 17:13: дизайн D-067/D-070/D-071 (Q-830/833/834), Q-485, Q-517, Q-550, Q-836.
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('D-071 (Q-834): the review modes are rows with a circle and a line on what each does',()=>{
 const hub=src('mobile/src/admin/AdminHub.tsx');
 assert.match(hub,/accessibilityRole="radio" accessibilityLabel=\{t\(modeName\[v\]\)\+'\. '\+modeLine\[v\]\}/);
 assert.doesNotMatch(hub,/a\.seg\}>\{modes\.map/,'no three-word switch any more');
 assert.match(hub,/<Group title=\{t\('Что проверять'\)\}>/);
 assert.match(src('lib/platform-admin.ts'),/route==='governance'\)return \{[^\n]*sms:smsReady/);
});
test('D-070 (Q-833): «Условия» open over the whole screen with the count, «Сбросить» and a pinned «Показать подходящие»',()=>{
 const plate=src('mobile/src/OwnerPlate.tsx'),terms=src('mobile/src/CleanerTerms.tsx');
 assert.match(plate,/drop==='terms'&&<Modal visible animationType="slide"/);
 assert.match(terms,/tr\('Условия · \{n\}',\{n:changed\}\)/);
 assert.match(terms,/<ScrollView style=\{\{flex:1\}\}[\s\S]*?<\/ScrollView>\s*\{!!terms&&<View style=\{c\.footBox\}>/);
 assert.match(terms,/fitting===0&&<Text style=\{c\.foot\}>/);
 assert.match(terms,/const reset=\(\)=>\{if\(terms\)onChange\(\{\.\.\.DEFAULT_TERMS,radiusKm:0,home:null\}\);\};/,'one save resets everything');
});
test('D-067 (Q-830): the guest profile without frames, three numbers, «Заполните профиль · 1 из 3»',()=>{
 const acc=src('mobile/src/AccountControl.tsx');
 assert.match(acc,/\[t\('Надёжность'\),scoreText\|\|'—',false\],\[t\('Проживаний'\),String\(stays\),false\],\[t\('Личность'\)/);
 assert.match(acc,/t\('Заполните профиль'\)[\s\S]{0,120}t\('\{a\} из \{b\}'/);
 assert.match(acc,/'\+ '\+t\('Добавить'\)/,'an empty «О вас» row says «+ Добавить»');
});
test('Q-550: hours that cost more than a day say so in the results and in the form',()=>{
 assert.match(src('mobile/src/GuestResults.tsx'),/Number\(e\.amount\) >= Number\(flat\.price\) \? t\('На сутки дешевле: \{v\}'/);
 assert.match(src('mobile/src/GuestForm.tsx'),/units >= 7 && <Pressable[^\n]*withMode\(draft, 'daily'\)/);
});
test('Q-517: the service money leaves the test owners out and counts them apart',()=>{
 const b=src('lib/platform-billing.ts');
 assert.match(b,/const ownerFilter="COALESCE\(o\.synthetic,0\)=0 AND/);
 assert.match(b,/\$\{live\} AND \$\{real\?realOwner:testOwner\}/);
 assert.match(src('mobile/src/admin/AdminMoney.tsx'),/b\.tests30\?\.bookings\?/);
});
test('Q-836: the test cleaner finishes an overdue cleaning of their own instead of leaving it assigned',()=>{
 assert.match(src('scripts/synthetic/alive.mjs'),/if\(j\.start-now\(\)>=1800\|\|j\.end<=now\(\)-12\*3600\)return;/);
});
