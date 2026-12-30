#!/usr/bin/env node
// Чтение директа Instagram @aiqonaq (только чтение, ничего не отправляет и не отмечает прочитанным).
// Запуск: IG_ACCESS_TOKEN=… node scripts/instagram/inbox.mjs <выход.json>
// Репозиторий открытый: в журнал идут только числа. Сам файл workflow шифрует ключом inbox-public-key.txt,
// закрытый ключ лежит только в файлах проекта (instagram-inbox/private.pem). Расшифровка: scripts/instagram/inbox-read.sh
import { writeFileSync } from 'node:fs';

const token = process.env.IG_ACCESS_TOKEN;
const API = 'https://graph.facebook.com/v26.0';
const PER_CHAT = Number(process.env.IG_INBOX_PER_CHAT || 20);
const outFile = process.argv[2] || 'inbox.json';

async function get(path, params = {}) {
  const url = new URL(path.startsWith('http') ? path : API + path);
  for (const [k, v] of Object.entries({ ...params, access_token: token })) url.searchParams.set(k, v);
  const res = await fetch(url);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) throw new Error(`${res.status} code=${data.error?.code ?? '-'} ${String(data.error?.message || '').replace(/\d{6,}/g, '#')}`);
  return data;
}

async function main() {
  if (!token) throw new Error('Нет IG_ACCESS_TOKEN');
  const acc = (await get('/me/assigned_instagram_accounts', { fields: 'id,username' })).data?.[0];
  if (!acc?.id) throw new Error('маркеру не выдан аккаунт Instagram');
  const chats = [];
  let next = null;
  let page = await get(`/${acc.id}/conversations`, { platform: 'instagram', fields: 'id,updated_time,participants', limit: '50' });
  for (;;) {
    chats.push(...(page.data || []));
    next = page.paging?.next;
    if (!next || chats.length >= 200) break;
    page = await get(next);
  }
  let total = 0;
  for (const c of chats) {
    const m = await get(`/${c.id}`, { fields: `messages.limit(${PER_CHAT}){id,created_time,from,to,message,attachments,story,shares}` }).catch((e) => ({ error: e.message }));
    c.messages = m.messages?.data || [];
    if (m.error) c.error = m.error;
    total += c.messages.length;
  }
  writeFileSync(outFile, JSON.stringify({ account: acc.username || acc.id, account_id: acc.id, fetched_at: new Date().toISOString(), conversations: chats }, null, 1));
  const errs = {};
  for (const c of chats) if (c.error) errs[c.error] = (errs[c.error] || 0) + 1;
  for (const [e, n] of Object.entries(errs)) console.log(`не прочитано бесед: ${n}, причина: ${e}`);
  console.log(`сообщений по беседам: ${chats.map((c) => c.messages.length).join(', ')}`);
  const line = `Директ прочитан: бесед ${chats.length}, сообщений ${total}.`;
  console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const { appendFileSync } = await import('node:fs');
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `- ${line}\n`);
  }
}
main().catch((e) => { console.log(`❌ ${e.message}`); process.exitCode = 1; });
