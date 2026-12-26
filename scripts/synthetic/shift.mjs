// «Смена» Оживления (Q-789, 25.12): GitHub срывает большую часть запусков по расписанию, поэтому один запуск workflow
// сам делает ходы по часам Алматы: большой в 09:10, 14:10 и 19:10, короткий каждые 20 минут с 08:40 до 23:40.
// Смена длится до ~5,5 ч (предел задания GitHub 6 ч), потом workflow запускает следующую смену сам.
// Каждый ход — отдельный процесс run.mjs; его отчёт копируется в outputs/synthetic/<время>-<вид>/.
import {spawnSync} from 'node:child_process';
import {copyFileSync,existsSync,mkdirSync,writeFileSync,appendFileSync,rmSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

export const BIG=[9*60+10,14*60+10,19*60+10],FIRST=8*60+40,LAST=23*60+40,STEP=20;
export const almatyMinute=(ms)=>{const d=new Date(ms+5*3600*1000);return d.getUTCHours()*60+d.getUTCMinutes();};
// What to do at this minute of the Almaty day: a big move once a big slot has come (within 40 minutes, so a late start
// still makes it) and it was not made yet, a quick one inside the day, nothing at night.
export function moveAt(minute,done){
 const slot=BIG.find(b=>minute>=b&&minute<b+40&&!done.has(b));
 if(slot!==undefined)return {kind:'big',slot};
 return minute>=FIRST&&minute<=LAST?{kind:'quick'}:{kind:'none'};
}

// Minutes from this Almaty minute to the next 08:40 (night after 23:40 counts to tomorrow's).
export const untilFirst=(minute)=>((FIRST-minute)%1440+1440)%1440||1440;
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
async function shift({limitMs=330*60*1000,now=()=>Date.now(),run}={}){
 const started=now(),done=new Set(),log=[];
 while(now()-started<limitMs){
  const at=now(),minute=almatyMinute(at),move=moveAt(minute,done);
  // Q-822: ночью смена не обрывает цепочку, а ждёт 08:40 (или свой предел, тогда следующую смену запустит workflow).
  if(move.kind==='none'){
   const wait=untilFirst(minute)*60*1000,left=limitMs-(at-started);
   log.push({at,kind:'none'});
   if(left<=60*1000)break;
   await sleep(Math.min(wait,left));
   continue;
  }
  if(move.kind==='big')done.add(move.slot);
  const ok=run(move.kind,at);log.push({at,kind:move.kind,ok});
  // The next move 20 minutes after this one started (a long big move leaves less to wait).
  const wait=STEP*60*1000-(now()-at);
  if(now()-started+Math.max(0,wait)>=limitMs)break;
  if(wait>0)await sleep(wait);
 }
 return log;
}

function runMove(kind,at){
 // A failed run writes no report: the previous move's must not be archived under this one.
 for(const f of ['report.json','report.md'])rmSync('outputs/synthetic/'+f,{force:true});
 const r=spawnSync(process.execPath,[fileURLToPath(new URL('./run.mjs',import.meta.url))],{stdio:'inherit',env:{...process.env,SYNTHETIC_QUICK:kind==='quick'?'1':''}});
 const stamp=new Date(at+5*3600*1000).toISOString().slice(11,16).replace(':',''),dir='outputs/synthetic/'+stamp+'-'+kind;
 mkdirSync(dir,{recursive:true});
 for(const f of ['report.json','report.md'])if(existsSync('outputs/synthetic/'+f))copyFileSync('outputs/synthetic/'+f,dir+'/'+f);
 return r.status===0;
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 if(process.env.SYNTHETIC_PAUSE==='1'){console.log('Оживление на паузе (SYNTHETIC_PAUSE=1).');process.exit(0);}
 const log=await shift({run:runMove});
 const moves=log.filter(l=>l.kind!=='none');
 const line=moves.map(l=>new Date(l.at+5*3600*1000).toISOString().slice(11,16)+' '+(l.kind==='big'?'большой':'короткий')+(l.ok?'':' ✗')).join(', ');
 const md='## Смена Оживления\n\nХоды (время Алматы): '+(line||'нет — ночь')+'.\n';
 console.log(md);if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,md);
 mkdirSync('outputs/synthetic',{recursive:true});writeFileSync('outputs/synthetic/shift.json',JSON.stringify(log,null,1));
 // The next shift is started after a shift that ended normally: it made a move that worked, or it only waited
 // through the night (Q-822). A shift whose every move failed must not loop.
 if(!moves.length||moves.some(l=>l.ok))writeFileSync('outputs/synthetic/shift-ok','1');
}
export {shift};
