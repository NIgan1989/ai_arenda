#!/usr/bin/env node
// Директ @aiqonaq для цифровых сотрудников (облако само Instagram не видит, запросы делает GitHub Actions).
//   node scripts/instagram/dm.mjs read [снимок.json]            прочитать директ
//   node scripts/instagram/dm.mjs reply <ответы.json> [снимок]  ответить: [{ "conversation": "…", "reply_to": "id последнего сообщения", "text": "…" }]
// Запускать из рабочей ветки claude/**: команда сама делает маленький коммит, пушит его и ждёт запуск.
// Снимок с переписками хранить только в /tmp: ни в репозиторий, ни в файлы проекта, ни в заметки.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { open, openWith, seal } from './dm-crypto.mjs';

const REPO = 'NIgan1989/ai_arenda';
const KEY = process.env.DM_PRIVATE_KEY || '/mnt/project-files/instagram-inbox/private.pem';
const run = (cmd, ...args) => execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 64e6 }).trim();
const api = (path, ...rest) => run('gh', 'api', `repos/${REPO}/${path}`, ...rest);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const [mode, a, b] = process.argv.slice(2);
if (!['read', 'reply'].includes(mode) || (mode === 'reply' && !a)) { console.error('dm.mjs read [снимок] | reply <ответы.json> [снимок]'); process.exit(2); }
const out = (mode === 'read' ? a : b) || '/tmp/ig-dm.json';
const branch = run('git', 'branch', '--show-current');
if (!branch.startsWith('claude/')) { console.error('Нужна рабочая ветка claude/**'); process.exit(2); }
if (mode === 'reply' && !existsSync(out)) { console.error('Сначала read: в снимке лежит ключ для ответов'); process.exit(2); }

const dir = 'marketing/instagram/inbox';
mkdirSync(dir, { recursive: true });
const file = `${dir}/${new Date().toISOString().replace(/[:.]/g, '-')}.${mode === 'read' ? 'read' : 'enc'}`;
if (mode === 'read') writeFileSync(file, 'read\n');
else {
  const key = Buffer.from(JSON.parse(readFileSync(out, 'utf8')).reply_key, 'base64');
  const sealed = seal(JSON.parse(readFileSync(a, 'utf8')), key);
  open(sealed, key);
  writeFileSync(file, `${sealed}\n`);
}
run('git', 'add', file);
run('git', 'commit', '-q', '-m', mode === 'read' ? 'Директ: прочитать' : 'Директ: ответы (зашифрованы)', '--', file);
run('git', 'push', '-q', '-u', 'origin', branch);
const sha = run('git', 'rev-parse', 'HEAD');

let done;
for (let i = 0; i < 60 && !done; i++) {
  await sleep(5000);
  const r = JSON.parse(api(`actions/workflows/instagram-dm.yml/runs?head_sha=${sha}&per_page=1`)).workflow_runs[0];
  if (r?.status === 'completed') done = r;
}
if (!done) { console.error('Запуск не завершился за 5 минут'); process.exit(1); }
const job = JSON.parse(api(`actions/runs/${done.id}/jobs`)).jobs[0].id;
const log = api(`actions/jobs/${job}/logs`).split('\n').map((l) => l.replace(/^\S+Z /, '').trim());
const sealed = log.filter((l) => l.startsWith('DM:')).map((l) => l.slice(3)).join('');
if (!sealed) { console.error(`Снимка нет: ${log.filter((l) => /❌|##\[error\]/.test(l)).join(' ') || done.conclusion}`); process.exit(1); }
for (const l of log.filter((x) => /^подпис/.test(x))) console.log(l);
const snap = openWith(sealed, readFileSync(KEY, 'utf8'));
writeFileSync(out, JSON.stringify(snap, null, 1), { mode: 0o600 });

for (const r of snap.results) console.log(r.ok ? `отправлено: ${r.conversation}` : `НЕ отправлено: ${r.conversation || r.file}: ${r.why}`);
for (const c of snap.conversations) {
  const last = c.messages[0];
  const hours = last && (Date.now() - new Date(last.created_time)) / 36e5;
  const state = !last ? 'пусто (Instagram не отдаёт текст)' : last.from?.id === snap.own_id ? 'ответили мы' : hours < 24 ? `ЖДЁТ ОТВЕТА, осталось ${Math.floor(24 - hours)} ч` : 'ждёт, но 24 часа прошли: ответить может только Дулат в приложении';
  console.log(`\n${c.id} · ${state}${c.error ? ` · ${c.error}` : ''}`);
  for (const m of [...c.messages].reverse()) console.log(`  ${m.created_time} ${m.from?.id === snap.own_id ? 'мы' : 'гость'}: ${m.message || '[вложение]'}${m === last ? `\n  reply_to: ${m.id}` : ''}`);
}
console.log(`\nСнимок: ${out}`);
