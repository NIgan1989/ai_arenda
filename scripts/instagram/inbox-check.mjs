#!/usr/bin/env node
// Проверка: может ли маркер IG_ACCESS_TOKEN читать директ @aiqonaq.
// Репозиторий открытый, журнал запуска виден всем: печатаем только названия прав, коды ответов и ЧИСЛА.
// Тексты сообщений, имена и id собеседников НЕ выводятся.
const token = process.env.IG_ACCESS_TOKEN;
const FB = 'https://graph.facebook.com/v26.0';
const IG = 'https://graph.instagram.com/v24.0';
const out = [];
const note = (s) => { console.log(s); out.push(s); };

async function get(base, path, params = {}, tok = token) {
  const url = new URL(base + path);
  for (const [k, v] of Object.entries({ ...params, access_token: tok })) url.searchParams.set(k, v);
  const res = await fetch(url);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    const e = data.error || {};
    throw new Error(`${res.status} code=${e.code ?? '-'} sub=${e.error_subcode ?? '-'} ${String(e.message || '').replace(/\d{6,}/g, '#')}`);
  }
  return data;
}
const tryGet = async (label, ...a) => { try { return await get(...a); } catch (e) { note(`${label}: ${e.message}`); return null; } };

async function main() {
  if (!token) { note('Нет IG_ACCESS_TOKEN'); return; }
  // 1. Права маркера (единый вход)
  const perms = await tryGet('FB /me/permissions', FB, '/me/permissions');
  if (perms) note(`FB права: ${perms.data.map((p) => `${p.permission}=${p.status}`).join(', ') || 'нет'}`);
  const dbg = await tryGet('FB debug_token', FB, '/debug_token', { input_token: token });
  if (dbg?.data) note(`debug_token: type=${dbg.data.type} valid=${dbg.data.is_valid} scopes=${(dbg.data.scopes || []).join(',')} expires=${dbg.data.expires_at}`);
  const igAcc = await tryGet('FB assigned_instagram_accounts', FB, '/me/assigned_instagram_accounts', { fields: 'id' });
  const igId = igAcc?.data?.[0]?.id;
  note(`Аккаунт Instagram найден (единый вход): ${igId ? 'да' : 'нет'}`);
  // 2. Страницы Facebook (переписка Instagram через страницу)
  const pages = await tryGet('FB /me/accounts', FB, '/me/accounts', { fields: 'id,access_token,instagram_business_account' });
  note(`Страниц Facebook у маркера: ${pages?.data?.length ?? 0}`);
  for (const p of pages?.data || []) {
    const c = await tryGet('FB page conversations', FB, `/${p.id}/conversations`, { platform: 'instagram', fields: 'id,updated_time', limit: '50' }, p.access_token || token);
    if (c) note(`Директ через страницу: читается, бесед ${c.data.length}${c.paging?.next ? '+' : ''}`);
  }
  if (igId) {
    const c = await tryGet('FB ig conversations', FB, `/${igId}/conversations`, { platform: 'instagram', fields: 'id,updated_time', limit: '50' });
    if (c) note(`Директ через аккаунт IG: читается, бесед ${c.data.length}${c.paging?.next ? '+' : ''}`);
  }
  // 3. Старый вход Instagram Login
  const me = await tryGet('IG /me', IG, '/me', { fields: 'user_id' });
  if (me) {
    const c = await tryGet('IG /me/conversations', IG, '/me/conversations', { fields: 'id,updated_time', limit: '50' });
    if (c) note(`Директ через вход Instagram: читается, бесед ${c.data.length}${c.paging?.next ? '+' : ''}`);
  }
}
main().catch((e) => note(`ошибка: ${e.message}`)).finally(async () => {
  if (process.env.GITHUB_STEP_SUMMARY) {
    const { appendFileSync } = await import('node:fs');
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, out.map((s) => `- ${s}`).join('\n') + '\n');
  }
});
