// Ход «Оживления» на боевом сервисе (workflow synthetic-users.yml, 3 раза в день). Без зависимостей: только Node 24.
// Переменные: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_D1_DATABASE_ID (пометка и список тестовых),
// SYNTHETIC_SEED (секрет паролей; без него — производный от токена Cloudflare), SYNTHETIC_API (адрес сервиса),
// SYNTHETIC_PLAN «владельцы,исполнители,гости» новых в день (по умолчанию 1,1,2), SYNTHETIC_PAUSE=1 — ход пропускается.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,appendFileSync} from 'node:fs';
import {runAlive,cloudflareD1,dayIndex} from './alive.mjs';

const env=process.env,api=(env.SYNTHETIC_API||'https://ai-arenda.ai-arenda-kz.workers.dev').replace(/\/$/,'');
if(env.SYNTHETIC_PAUSE==='1'){console.log('Оживление на паузе (SYNTHETIC_PAUSE=1).');process.exit(0);}
for(const k of ['CLOUDFLARE_API_TOKEN','CLOUDFLARE_ACCOUNT_ID','CLOUDFLARE_D1_DATABASE_ID'])if(!env[k]){console.error('Нет секрета '+k);process.exit(1);}
const seed=env.SYNTHETIC_SEED||createHash('sha256').update('aiqonaq-synthetic:'+env.CLOUDFLARE_API_TOKEN).digest('hex');
const db=cloudflareD1({token:env.CLOUDFLARE_API_TOKEN,account:env.CLOUDFLARE_ACCOUNT_ID,database:env.CLOUDFLARE_D1_DATABASE_ID});

// Без миграции 0121 пометку поставить некуда: тогда никого не регистрируем.
const columns=await db.query("SELECT name FROM pragma_table_info('profiles') WHERE name='synthetic'");
if(!columns.length){console.error('В базе нет profiles.synthetic (миграция 0121 не применена). Ход остановлен.');process.exit(1);}

// Новые участники — один раз в день: первый ход дня, когда сегодня ещё никого не регистрировали.
const [o,c,g]=(env.SYNTHETIC_PLAN||'1,1,2').split(',').map(n=>Math.max(0,Math.min(9,Number(n)||0)));
const today=dayIndex(),prefix='+7799'+String(today%1000).padStart(3,'0');
const already=(await db.query('SELECT COUNT(*) n FROM auth_accounts a JOIN profiles p ON p.id=a.id WHERE p.synthetic=1 AND a.phone LIKE ?',[prefix+'%']))[0]?.n||0;
const plan=already?{}:{owner:o,cleaner:c,guest:g};

// Фото объекта и документа: свободное фото интерьера (scripts/demo-photos/photos.json), уменьшенное до 640 px.
async function interiorPhoto(){
 try{
  const kinds=JSON.parse(readFileSync(new URL('../demo-photos/photos.json',import.meta.url),'utf8')).kinds,list=kinds.apartment||Object.values(kinds)[0];
  const item=list[today%list.length],url=String(item.url).replace(/\/\d+px-/,'/640px-');
  const r=await fetch(url,{headers:{'User-Agent':'aiqonaq-synthetic/1.0'}});if(!r.ok)throw new Error(String(r.status));
  const bytes=Buffer.from(await r.arrayBuffer());if(bytes.length>600000)throw new Error('too large');
  return 'data:image/jpeg;base64,'+bytes.toString('base64');
 }catch(e){console.log('Фото интерьера не скачано ('+e.message+'), беру запасное.');return (await import('../../tests/fixtures/photo.mjs')).photo;}
}

const report=await runAlive({api,seed,db,photo:await interiorPhoto(),plan,log:line=>console.log(line)});
report.plan=plan;report.api=api;
mkdirSync('outputs/synthetic',{recursive:true});
writeFileSync('outputs/synthetic/report.json',JSON.stringify(report,null,1));
const md=['## Оживление: ход '+report.startedAt,'',`Участников в ходе: ${report.accounts}, новых: ${report.registered.length}, шагов: ${report.steps.length}, отклонений: ${report.deviations.length}.`,'',
 ...(report.deviations.length?['### Отклонения','',...report.deviations.map(d=>`- ${d.who}: ${d.what} — ${d.detail}`)]:['Отклонений нет.']),'','### Все шаги','',...report.steps.map(s=>`- ${s.ok?'✓':'✗'} ${s.who}: ${s.what}${s.detail?' — '+s.detail:''}`)].join('\n');
writeFileSync('outputs/synthetic/report.md',md);
if(env.GITHUB_STEP_SUMMARY)appendFileSync(env.GITHUB_STEP_SUMMARY,md+'\n');
console.log(`Итог: участников ${report.accounts}, новых ${report.registered.length}, отклонений ${report.deviations.length}.`);
