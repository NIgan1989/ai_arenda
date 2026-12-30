import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import test from 'node:test';
import { open, openWith, replyKey, seal, sealFor } from '../scripts/instagram/dm-crypto.mjs';
import { markAnswered, refusal } from '../scripts/instagram/dm-worker.mjs';

const now = Date.parse('2026-12-30T10:00:00Z');
const chat = (from, at) => [{ id: 'c1', messages: [{ id: 'm2', from: { id: from }, created_time: at }] }];
const reply = { conversation: 'c1', reply_to: 'm2', text: 'Здравствуйте!' };

test('снимок и ответы директа расшифровываются только своим ключом', () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
  assert.deepEqual(openWith(sealFor({ text: 'привет' }, publicKey), privateKey), { text: 'привет' });
  assert.deepEqual(open(seal([reply], replyKey('a')), replyKey('a')), [reply]);
  assert.throws(() => open(seal([reply], replyKey('a')), replyKey('b')));
});

test('ответ уходит только на последнее входящее и в пределах 24 часов', () => {
  const fresh = '2026-12-30T08:00:00+0000';
  assert.equal(refusal(reply, chat('guest', fresh), 'us', now), null);
  assert.match(refusal(reply, chat('us', fresh), 'us', now), /наше/);
  assert.match(refusal({ ...reply, reply_to: 'm1' }, chat('guest', fresh), 'us', now), /новое/);
  assert.match(refusal(reply, chat('guest', '2026-12-29T09:00:00+0000'), 'us', now), /24/);
  assert.match(refusal({ ...reply, text: ' ' }, chat('guest', fresh), 'us', now), /текст/);
});

test('второй ответ на то же сообщение в одном запуске не уходит', () => {
  const chats = chat('guest', '2026-12-30T08:00:00+0000');
  assert.equal(refusal(reply, chats, 'us', now), null);
  markAnswered(chats[0], 'us', reply.text);
  assert.ok(refusal(reply, chats, 'us', now));
});
