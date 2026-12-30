#!/usr/bin/env node
// Работает в GitHub Actions (.github/workflows/instagram-dm.yml): отправляет новые ответы и отдаёт снимок директа.
// Запуск: node scripts/instagram/dm-worker.mjs [marketing/instagram/inbox/….enc ...]
// В журнал открыто идут только числа и ошибки Meta без id. Снимок печатается зашифрованным.
import { readFileSync } from 'node:fs';
import { open, replyKey, sealFor } from './dm-crypto.mjs';

const token = process.env.IG_ACCESS_TOKEN;
const API = 'https://graph.facebook.com/v26.0';
const DAY = 24 * 3600 * 1000;

async function ig(path, params = {}, method = 'GET') {
  const url = new URL(API + path);
  const body = new URLSearchParams({ ...params, access_token: token });
  if (method === 'GET') url.search = body;
  const res = await fetch(url, method === 'GET' ? {} : { method, body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) throw new Error(`${res.status} code=${data.error?.code ?? '-'}/${data.error?.error_subcode ?? '-'} ${String(data.error?.message || '').replace(/\d{6,}/g, '#')}`);
  return data;
}

async function snapshot(accountId) {
  const chats = [];
  let after;
  do {
    const page = await ig(`/${accountId}/conversations`, { platform: 'instagram', fields: 'id,updated_time,participants', limit: '50', ...(after ? { after } : {}) });
    chats.push(...(page.data || []));
    after = page.paging?.next && page.paging.cursors?.after;
  } while (after && chats.length < 200);
  for (const c of chats) {
    try {
      const r = await ig(`/${c.id}`, { fields: 'messages.limit(20){id,created_time,from,to,message,attachments,story,shares}' });
      c.messages = r.messages?.data || [];
    } catch (e) { c.messages = []; c.error = e.message; }
  }
  return chats;
}

// Почему отвечать нельзя, или null. Последнее сообщение беседы должно быть тем, на которое писали ответ:
// так ответ не уйдёт дважды и не уйдёт после того, как Дулат ответил сам.
export function refusal(reply, chats, accountId, now) {
  const chat = chats.find((c) => c.id === reply.conversation);
  const last = chat?.messages?.[0];
  if (!last) return 'беседа не найдена или пуста';
  if (last.id !== reply.reply_to) return 'в беседе уже есть более новое сообщение';
  if (!last.from?.id || last.from.id === accountId) return 'последнее сообщение наше';
  if (now - new Date(last.created_time).getTime() > DAY) return 'прошло больше 24 часов, Instagram не разрешает';
  if (!reply.text?.trim() || Buffer.byteLength(reply.text) > 1000) return 'текст пустой или длиннее 1000 байт';
  return null;
}

// После отправки последнее сообщение беседы наше: второй такой же ответ в этом запуске refusal() не пропустит.
export function markAnswered(chat, accountId, text) {
  chat.messages.unshift({ id: 'sent', from: { id: accountId }, created_time: new Date().toISOString(), message: text });
}

async function main() {
  if (!token) throw new Error('нет секрета IG_ACCESS_TOKEN');
  const accounts = (await ig('/me/assigned_instagram_accounts', { fields: 'id,username' })).data || [];
  const acc = accounts[0];
  if (!acc?.id) throw new Error('маркеру не выдан аккаунт Instagram');
  // Без подписки приложения на сообщения Instagram не открывает ему 24-часовое окно ответа.
  const subs = await ig(`/${acc.id}/subscribed_apps`).catch(() => ({}));
  if (!subs.data?.some((x) => x.subscribed_fields?.includes('messages'))) {
    await ig(`/${acc.id}/subscribed_apps`, { subscribed_fields: 'messages' }, 'POST')
      .then(() => console.log('подписка на сообщения включена'), (e) => console.log(`подписка на сообщения не включилась: ${e.message}`));
  }
  // В участниках беседы наш аккаунт может иметь другой id, поэтому узнаём его по имени.
  const own = (chats) => chats.flatMap((c) => c.participants?.data || []).find((p) => p.username === acc.username)?.id || acc.id;
  let chats = await snapshot(acc.id);
  const results = [];
  for (const file of process.argv.slice(2)) {
    let replies = [];
    try { replies = open(readFileSync(file, 'utf8').trim(), replyKey(token)); } catch { results.push({ file, ok: false, why: 'файл не расшифрован' }); }
    for (const r of replies) {
      const why = refusal(r, chats, own(chats), Date.now());
      if (why) { results.push({ conversation: r.conversation, ok: false, why }); continue; }
      const chat = chats.find((c) => c.id === r.conversation);
      const to = chat.messages[0].from.id;
      try {
        await ig(`/${acc.id}/messages`, { recipient: JSON.stringify({ id: to }), message: JSON.stringify({ text: r.text }) }, 'POST');
        markAnswered(chat, own(chats), r.text);
        results.push({ conversation: r.conversation, ok: true });
      } catch (e) { results.push({ conversation: r.conversation, ok: false, why: e.message }); }
    }
  }
  if (results.some((r) => r.ok)) chats = await snapshot(acc.id);
  console.log(`Бесед ${chats.length}, сообщений ${chats.reduce((n, c) => n + c.messages.length, 0)}, ответов отправлено ${results.filter((r) => r.ok).length}, не отправлено ${results.filter((r) => !r.ok).length}`);
  const sealed = sealFor({ account: acc.username, own_id: own(chats), fetched_at: new Date().toISOString(), reply_key: replyKey(token).toString('base64'), results, conversations: chats },
    readFileSync(new URL('./dm-public-key.txt', import.meta.url), 'utf8'));
  for (let i = 0; i < sealed.length; i += 4000) console.log(`DM:${sealed.slice(i, i + 4000)}`);
}

if (process.argv[1]?.endsWith('dm-worker.mjs')) main().catch((e) => { console.log(`❌ ${e.message}`); process.exitCode = 1; });
