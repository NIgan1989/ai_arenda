#!/usr/bin/env node
// Прямая публикация в Instagram @aiqonaq без Metricool.
// Новые приложения Meta (с конца 2026) дают только «единый вход» (Unified login): graph.facebook.com и маркер
// системного пользователя. Старый путь Instagram Login (graph.instagram.com) оставлен запасным: скрипт пробует оба.
// Запуск: node scripts/instagram/publish.mjs <пост.json> [...]   или   node scripts/instagram/publish.mjs --check-token
// Нужен секрет IG_ACCESS_TOKEN (маркер с правом instagram_content_publish / instagram_business_content_publish).
// Формат поста (marketing/instagram/posts/*.json):
//   { "type": "REELS" | "IMAGE" | "STORIES", "media": "marketing/instagram/media/x.mp4" | "https://…",
//     "caption": "текст", "at": "2026-12-12T11:00:00+05:00" (необязательно), "share_to_feed": true }
// Локальный файл отдаётся Instagram по ссылке raw.githubusercontent.com на текущий коммит (репозиторий открытый).
import { readFileSync } from 'node:fs';

const HOSTS = {
  facebook: 'https://graph.facebook.com/v26.0', // Unified login
  instagram: 'https://graph.instagram.com/v24.0', // Instagram Login (старые приложения)
};
let API = HOSTS.facebook;
const token = process.env.IG_ACCESS_TOKEN;
const repo = process.env.GITHUB_REPOSITORY || 'NIgan1989/ai_arenda';
const sha = process.env.GITHUB_SHA;
const DRY = process.env.IG_DRY_RUN === '1';
const MAX_WAIT_MS = 5.5 * 3600 * 1000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const summary = [];
const note = (line) => { console.log(line); summary.push(line); };

async function ig(path, { method = 'GET', params = {} } = {}) {
  const url = new URL(API + path);
  const body = new URLSearchParams({ ...params, access_token: token });
  let res;
  if (method === 'GET') { for (const [k, v] of body) url.searchParams.set(k, v); res = await fetch(url); }
  else res = await fetch(url, { method, body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) throw new Error(`${method} ${path}: ${data.error?.message || res.status}`);
  return data;
}

function mediaUrl(media) {
  if (/^https?:\/\//.test(media)) return media;
  if (!sha) throw new Error('Нет GITHUB_SHA для ссылки на файл в репозитории');
  return `https://raw.githubusercontent.com/${repo}/${sha}/${media.replace(/^\.?\//, '')}`;
}

async function findAccount() {
  // Unified login: /me — системный пользователь, аккаунт Instagram берём из assigned_instagram_accounts.
  try {
    API = HOSTS.facebook;
    const r = await ig('/me/assigned_instagram_accounts', { params: { fields: 'id,username' } });
    const acc = r.data?.[0];
    if (!acc?.id) throw new Error('маркеру не выдан ни один аккаунт Instagram');
    const info = acc.username ? acc : await ig(`/${acc.id}`, { params: { fields: 'username' } }).catch(() => ({}));
    return { user_id: acc.id, username: info.username || acc.id, unified: true };
  } catch (e) {
    API = HOSTS.instagram;
    try {
      const me = await ig('/me', { params: { fields: 'user_id,username' } });
      return { ...me, unified: false };
    } catch (e2) {
      throw new Error(`Маркер не подошёл ни к единому входу (${e.message}), ни ко входу Instagram (${e2.message})`);
    }
  }
}

async function checkToken() {
  const me = await findAccount();
  let left = null;
  if (!me.unified) {
    // Долгий токен Instagram Login живёт 60 дней; продлеваем. Новую строку надо положить в секрет руками.
    try {
      const r = await ig('/refresh_access_token', { params: { grant_type: 'ig_refresh_token' } });
      left = Math.round((r.expires_in || 0) / 86400);
      if (r.access_token && r.access_token !== token) note(`⚠️ Instagram выдал новый токен: обновите секрет IG_ACCESS_TOKEN (осталось ${left} дн. у нового).`);
    } catch (e) { note(`Продлить токен не удалось: ${e.message}`); }
  }
  const lim = await ig(`/${me.user_id}/content_publishing_limit`, { params: { fields: 'quota_usage,config' } }).catch(() => null);
  note(`Instagram @${me.username} (${me.unified ? 'единый вход' : 'вход Instagram'}): токен работает${left != null ? `, срок ${left} дн.` : ''}${lim?.data?.[0] ? `, публикаций за сутки ${lim.data[0].quota_usage}/${lim.data[0].config?.quota_total}` : ''}.`);
  return me;
}

async function alreadyPosted(userId, caption) {
  if (!caption) return false;
  const recent = await ig(`/${userId}/media`, { params: { fields: 'caption', limit: '30' } });
  const norm = (t) => t.replace(/\s+/g, ' ').trim();
  const key = norm(caption);
  return recent.data?.some((m) => norm(m.caption || '') === key);
}

async function waitContainer(id) {
  for (let i = 0; i < 20; i++) {
    const s = await ig(`/${id}`, { params: { fields: 'status_code,status' } });
    if (s.status_code === 'FINISHED') return;
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error(`Instagram не принял файл: ${s.status || s.status_code}`);
    await sleep(30_000);
  }
  throw new Error('Instagram обрабатывает файл дольше 10 минут');
}

function load(file) {
  const post = JSON.parse(readFileSync(file, 'utf8'));
  const when = post.at ? new Date(post.at).getTime() : 0;
  return { file, post, when: Number.isNaN(when) ? 0 : when };
}

async function publish({ file, post }, userId) {
  const type = (post.type || 'REELS').toUpperCase();
  if (!post.media) throw new Error(`${file}: нет поля media`);
  if (post.at) {
    const wait = new Date(post.at).getTime() - Date.now();
    if (Number.isNaN(wait)) throw new Error(`${file}: неверное время at`);
    if (wait > MAX_WAIT_MS) throw new Error(`${file}: время ${post.at} дальше 5,5 ч — добавьте файл ближе ко времени`);
    if (wait > 0) { console.log(`${file}: жду до ${post.at}`); await sleep(wait); }
  }
  if (type !== 'STORIES' && await alreadyPosted(userId, post.caption)) { note(`${file}: уже опубликован, пропуск.`); return; }
  const url = mediaUrl(post.media);
  const params = { caption: post.caption || '' };
  const isVideo = /\.(mp4|mov)(\?|$)/i.test(url) || type === 'REELS';
  if (type === 'REELS') Object.assign(params, { media_type: 'REELS', video_url: url, share_to_feed: String(post.share_to_feed ?? true) });
  else if (type === 'STORIES') Object.assign(params, { media_type: 'STORIES', [isVideo ? 'video_url' : 'image_url']: url });
  else params.image_url = url;
  if (type === 'STORIES') delete params.caption;
  if (post.cover_url) params.cover_url = post.cover_url;
  if (DRY) { note(`${file}: проверка без публикации, ${type}, ${url}`); return; }
  const c = await ig(`/${userId}/media`, { method: 'POST', params });
  await waitContainer(c.id);
  const p = await ig(`/${userId}/media_publish`, { method: 'POST', params: { creation_id: c.id } });
  const m = await ig(`/${p.id}`, { params: { fields: 'permalink' } }).catch(() => ({}));
  note(`✅ ${file}: опубликован ${type} ${m.permalink || p.id}`);
}

async function main() {
  if (!token) { note('Нет секрета IG_ACCESS_TOKEN — публикация пропущена.'); process.exitCode = 1; return; }
  const args = process.argv.slice(2);
  const me = await checkToken();
  let failed = 0;
  const posts = [];
  for (const f of args.filter((a) => a !== '--check-token')) {
    try { posts.push(load(f)); } catch (e) { failed++; note(`❌ ${f}: ${e.message}`); }
  }
  posts.sort((a, b) => a.when - b.when); // по времени публикации, чтобы дальний пост не задерживал ближний
  for (const p of posts) {
    try { await publish(p, me.user_id); } catch (e) { failed++; note(`❌ ${e.message}`); }
  }
  if (failed) process.exitCode = 1;
}

main().catch((e) => { note(`❌ ${e.message}`); process.exitCode = 1; }).finally(async () => {
  if (process.env.GITHUB_STEP_SUMMARY) {
    const { appendFileSync } = await import('node:fs');
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.map((s) => `- ${s}`).join('\n') + '\n');
  }
});
