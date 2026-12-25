// Ход «Оживления» на боевом сервисе (workflow synthetic-users.yml, 3 раза в день). Без зависимостей: только Node 24.
// Переменные: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_D1_DATABASE_ID (пометка и список тестовых),
// SYNTHETIC_SEED (секрет паролей; без него — производный от токена Cloudflare), SYNTHETIC_API (адрес сервиса),
// SYNTHETIC_PLAN «владельцы,исполнители,гости» новых в день (по умолчанию 10,10,10; решение Дулата 2026-12-10: по 10 каждой роли, у владельца 5 объектов), SYNTHETIC_PAUSE=1 — ход пропускается.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,appendFileSync} from 'node:fs';
import {runAlive,cloudflareD1,dayIndex} from './alive.mjs';
import {avatars} from './avatars.mjs';

const env=process.env,api=(env.SYNTHETIC_API||'https://ai-arenda.ai-arenda-kz.workers.dev').replace(/\/$/,'');
if(env.SYNTHETIC_PAUSE==='1'){console.log('Оживление на паузе (SYNTHETIC_PAUSE=1).');process.exit(0);}
for(const k of ['CLOUDFLARE_API_TOKEN','CLOUDFLARE_ACCOUNT_ID','CLOUDFLARE_D1_DATABASE_ID'])if(!env[k]){console.error('Нет секрета '+k);process.exit(1);}
const seed=env.SYNTHETIC_SEED||createHash('sha256').update('aiqonaq-synthetic:'+env.CLOUDFLARE_API_TOKEN).digest('hex');
const db=cloudflareD1({token:env.CLOUDFLARE_API_TOKEN,account:env.CLOUDFLARE_ACCOUNT_ID,database:env.CLOUDFLARE_D1_DATABASE_ID});

// Без миграции 0121 пометку поставить некуда: тогда никого не регистрируем.
const columns=await db.query("SELECT name FROM pragma_table_info('profiles') WHERE name='synthetic'");
if(!columns.length){console.error('В базе нет profiles.synthetic (миграция 0121 не применена). Ход остановлен.');process.exit(1);}

// Новые участники — один раз в день: первый ход дня, когда сегодня ещё никого не регистрировали.
const [o,c,g]=(env.SYNTHETIC_PLAN||'10,10,10').split(',').map(n=>Math.max(0,Math.min(20,Number(n)||0)));
const today=dayIndex(),prefix='+7799'+String(today%1000).padStart(3,'0');
const already=(await db.query('SELECT COUNT(*) n FROM auth_accounts a JOIN profiles p ON p.id=a.id WHERE p.synthetic=1 AND a.phone LIKE ?',[prefix+'%']))[0]?.n||0;
// Короткий ход раз в час (Q-436, SYNTHETIC_QUICK=1): без новых участников, броней и объектов, только дела в окне.
const quick=env.SYNTHETIC_QUICK==='1';
const plan=already||quick?{}:{owner:o,cleaner:c,guest:g};

// Фото объектов: пять разных свободных фото интерьера (scripts/demo-photos/photos.json), уменьшенных до 640 px.
async function interiorPhotos(count=5){
 const out=[];
 try{
  const kinds=JSON.parse(readFileSync(new URL('../demo-photos/photos.json',import.meta.url),'utf8')).kinds,list=kinds.apartment||Object.values(kinds)[0];
  for(let i=0;i<list.length&&out.length<count;i++){
   const item=list[(today+i)%list.length],url=String(item.url).replace(/\/\d+px-/,'/640px-');
   try{
    const r=await fetch(url,{headers:{'User-Agent':'aiqonaq-synthetic/1.0'}});if(!r.ok)throw new Error(String(r.status));
    const bytes=Buffer.from(await r.arrayBuffer());if(bytes.length>600000)throw new Error('too large');
    out.push('data:image/jpeg;base64,'+bytes.toString('base64'));
   }catch(e){console.log('Фото интерьера не скачано ('+e.message+').');}
  }
 }catch(e){console.log('Список фото не прочитан ('+e.message+').');}
 if(!out.length)out.push((await import('../../tests/fixtures/photo.mjs')).photo);
 return out;
}

// The quick turn downloads nothing, but a cleaning it starts still needs its photos «до» и «после» (Codex, PR #397).
const photos=quick?[(await import('../../tests/fixtures/photo.mjs')).photo]:await interiorPhotos();
const report=await runAlive({api,seed,db,photo:photos[0],photos,avatars,plan,quick,log:line=>console.log(line)});
report.plan=plan;report.api=api;
mkdirSync('outputs/synthetic',{recursive:true});
writeFileSync('outputs/synthetic/report.json',JSON.stringify(report,null,1));
const md=['## Оживление: ход '+report.startedAt,'',`Участников в ходе: ${report.accounts}, новых: ${report.registered.length}, ждут следующего хода: ${report.waiting||0}, шагов: ${report.steps.length}, отклонений: ${report.deviations.length}.`,'',`Вошли: владельцев ${report.entered?.owner??'—'}, исполнителей ${report.entered?.cleaner??'—'}, гостей ${report.entered?.guest??'—'}. Дело в окне, но вход не состоялся: ${(report.dueMissed||[]).length}${(report.dueMissed||[]).length?' ('+report.dueMissed.slice(0,10).join(', ')+')':''}.`,'',`Уборок без откликов после хода: ${report.jobsNoApplicants??'—'}. С откликами, но без исполнителя: ${report.jobsAppliedUnassigned??'—'}. Закрыто без уборки (владелец сам, исполнителя не было): ${report.closedWithoutCleaner.length}.`,'',
 ...(report.deviations.length?['### Отклонения','',...report.deviations.map(d=>`- ${d.who}: ${d.what} — ${d.detail}`)]:['Отклонений нет.']),'','### Все шаги','',...report.steps.map(s=>`- ${s.ok?'✓':'✗'} ${s.who}: ${s.what}${s.detail?' — '+s.detail:''}`)].join('\n');
writeFileSync('outputs/synthetic/report.md',md);
if(env.GITHUB_STEP_SUMMARY)appendFileSync(env.GITHUB_STEP_SUMMARY,md+'\n');
console.log(`Итог: участников ${report.accounts}, новых ${report.registered.length}, отклонений ${report.deviations.length}.`);
