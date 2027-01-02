import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
// Очередь 02.01, запуск разработчика 13:13: Q-1041…1048 (сигналы админки, пауза владельца), Q-1050, Q-1055, Q-1057, Q-1058, Q-1060, Q-1062.
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Q-1041: a pause lifted by a person waits a day and comes back said again',()=>{
 const s=src('lib/owner-silence.ts');
 assert.match(s,/export const HOLD_OVERRIDE=24\*3600;/);
 assert.match(s,/instr\(a\.action,'"account\.restriction_lifted"'\)>0/);
 assert.match(s,/AND NOT \$\{OVERRIDDEN\} ORDER BY b\.end LIMIT 20`,at-60\*86400,at-REFUND_HOLD,at-HOLD_OVERRIDE\)/);
 assert.match(s,/'owner:refund-hold:'\+b\.id\+tag/);assert.match(s,/Снятая вами пауза вернулась/);
 assert.match(src('lib/account-restrictions.ts'),/Пауза снята на сутки\. Возврат гостю не отмечен/);
});
test('Q-1044: the guest of a paused owner is told to use «Есть проблема», not a confirmation that is not there',()=>{
 assert.match(src('lib/owner-silence.ts'),/Если деньги пришли, а владелец не отметил возврат, нажмите «Есть проблема» в брони/);
});
test('Q-1042/Q-1046: money signals leave by themselves and stay on «Убрать все»; the pay signal has no guest',()=>{
 const s=src('lib/admin-waiting.ts');
 for(const k of ['silence-deposit','silence-refund','refund-hold','silence-pay'])assert.match(s,new RegExp(`'${k}':`));
 assert.match(s,/const KEPT_SIGNALS=\[\.\.\.URGENT_SIGNALS,'silence-pay','silence-deposit','silence-refund','refund-hold'\];/);
 assert.match(s,/\['door-wait','overdue-job','silence-report'\]\.includes\(s\.kind\)/);
 assert.match(s,/booking\.refund_left=/);assert.match(s,/booking\.owner_hold=/);
});
test('Q-1043/Q-1045/Q-1047/Q-1048: the signal card says the step, the kind, the date',()=>{
 const h=src('mobile/src/admin/AdminHub.tsx');
 assert.match(h,/'silence-deposit':'Гость ждёт депозит','silence-refund':'Гость ждёт возврат'/);
 assert.match(h,/\['cancelled','expired'\]\.includes\(b\.status\)\?refundStep\(b\)/);
 assert.match(h,/j\.status==='completed'\?jobPay\(j\)/);
 assert.match(h,/Number\(x\.deposit_paid\?\?x\.deposit\)-Number\(x\.deposit_back\|\|0\)/);
 assert.match(h,/const range=\(x:Row\)=>dateSpan\(Number\(x\.start\),Number\(x\.end\)\);/);
 assert.match(h,/\{\[signalWhen\(signal\.created_at\),signal\.body\]/);
 assert.match(h,/callRow:\{flexDirection:'row',gap:8,paddingBottom:12,paddingLeft:40,paddingRight:16\}/);
});
test('Q-1050: a chat of a live booking is blocked by a swipe, the other side is told',()=>{
 const c=src('mobile/src/NativeChats.tsx');
 assert.match(c,/<SwipeConfirm label=\{t\('Проведите: заблокировать'\)\}/);
 assert.match(c,/!blocked&&!!subject&&subjectLive\(subject\)\?setBlockAsk\(true\)/);
 assert.match(src('lib/account-safety.ts'),/ограничил переписку в чате\. Если нужно решить вопрос по брони или уборке, нажмите «Есть проблема»/);
});
test('Q-1055: a suggested chat says its state and date, live ones first',()=>{
 const c=src('mobile/src/NativeChats.tsx');
 assert.match(c,/const candidateNote=\(v:Row\)=>subjectLive\(v\)\?subjectWord\(v\)/);
 assert.match(c,/\.sort\(\(x:Row,y:Row\)=>Number\(!subjectLive\(x\)\)-Number\(!subjectLive\(y\)\)\)/);
});
test('Q-1057/Q-1058/Q-1060: the terms name what hides the jobs; the menu keeps the whole label and the exact week',()=>{
 const t=src('mobile/src/CleanerTerms.tsx');
 assert.match(t,/\['fee',\{minFee:0\}\],\['radius',\{radiusKm:0\}\]/);
 assert.match(t,/Все задания рядом дешевле \{v\}\. Уменьшите «Оплата от»\./);
 assert.match(src('mobile/src/MapHome.tsx'),/blocker=\{blocker\}/);
 const a=src('mobile/src/AccountControl.tsx');
 assert.match(a,/completion<100\?completion\+'%':scoreText\|\|trustLabel\|\|t\('заполнен'\)/);
 assert.doesNotMatch(a,/replace\(\/\^Надёжность\\s\+\//);
 assert.match(a,/const weekTenge=\(v:number\)=>Math\.abs\(v\)<1e5\?tengeExact\(Math\.round\(v\)\)/);
});
test('Q-1062: a bank payment dated ahead of today is refused',()=>{
 assert.match(src('lib/company-finance.ts'),/Дата платежа ещё не наступила\. Проверьте день и месяц\./);
});
