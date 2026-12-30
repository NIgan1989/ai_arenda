// Шифрование директа: репозиторий и журналы GitHub открыты, поэтому тексты сообщений наружу идут только зашифрованными.
import { createCipheriv, createDecipheriv, createHmac, constants, privateDecrypt, publicEncrypt, randomBytes } from 'node:crypto';

const rsa = (key) => ({ key, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' });

export function seal(data, key) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([c.update(JSON.stringify(data), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
}
export function open(text, key) {
  const b = Buffer.from(text, 'base64');
  const d = createDecipheriv('aes-256-gcm', key, b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'));
}
// Снимок: случайный ключ на каждый запуск, сам ключ закрыт открытым ключом проекта.
export function sealFor(data, publicKey) {
  const key = randomBytes(32);
  return `${publicEncrypt(rsa(publicKey), key).toString('base64')}.${seal(data, key)}`;
}
export function openWith(text, privateKey) {
  const [k, body] = text.split('.');
  return open(body, privateDecrypt(rsa(privateKey), Buffer.from(k, 'base64')));
}
// Ключ для ответов выводится из маркера и передаётся только внутри зашифрованного снимка.
export const replyKey = (token) => createHmac('sha256', token).update('aiqonaq-dm-reply-v1').digest();
