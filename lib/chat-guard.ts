// What a chat message between a guest and an owner may not carry (offer, the rules of the chat).
// A swindler leads the guest out of the service: a link to «pay here», a card number, a phone for a Kaspi transfer.
// The payout details live only in the booking card (lib/payout.ts), so the chat never carries them:
// - links: never (photos and the map are in the app);
// - a card number: never;
// - a phone number, a messenger or a @nick: not before the phone opens (a day before the check-in of a confirmed
//   booking, phoneOpens); after it, contacts are fine, but not with words about a transfer.
// Why a day and not the confirmation: a confirmed booking is cancelled for free, and a phone given at once lets the two
// agree in WhatsApp and cancel the booking, so the service is left out (2026-11-22). The address still opens at once.
import {t as tr} from './i18n';

export type ChatGuard={ok:true}|{ok:false;reason:string};

const LINK=/(https?:\/\/|www\.|\b(?:t\.me|wa\.me|vk\.cc|bit\.ly|clck\.ru)\b|\b[a-z0-9-]{2,}\.(?:kz|ru|com|net|org|me|link|site|online|shop|app|io|pro)\b)/i;
const digitsIn=(text:string)=>text.replace(/[^\d]/g,'');
// 16 digits, or 4×4 split by spaces or dashes.
const CARD=/(?:\d[ -]?){15}\d/;
// +7 / 8 and a ten-digit number, spaces, dashes and brackets allowed.
const PHONE=/(?:\+?7|8)[\s\-()]*\d{3}[\s\-()]*\d{3}[\s\-]*\d{2}[\s\-]*\d{2}/;
// The same number with every digit apart, or with dots: «8 7 0 1 1 2 3 4 5 6 7», «8.701.123.45.67».
const SPACED=/\d[\d\s\-().]{8,}\d/g;
function spacedPhone(text:string){
 for(const m of text.match(SPACED)||[]){const d=digitsIn(m);if(d.length===11&&/^[78]7/.test(d)||d.length===10&&d[0]==='7')return true;}
 return false;
}
// A number said in words, «восемь семь ноль один 555 44 33» or «семьсот один» (Q-502), is turned into digits first,
// so the same phone checks catch it. Russian and Kazakh words; «семьсот один» is one group, 701.
const UNITS:Record<string,number>={ноль:0,нуль:0,один:1,одна:1,два:2,две:2,три:3,четыре:4,пять:5,шесть:6,семь:7,восемь:8,девять:9,
 нөл:0,бір:1,екі:2,үш:3,төрт:4,бес:5,алты:6,жеті:7,сегіз:8,тоғыз:9};
const TEENS:Record<string,number>={десять:10,одиннадцать:11,двенадцать:12,тринадцать:13,четырнадцать:14,пятнадцать:15,шестнадцать:16,семнадцать:17,восемнадцать:18,девятнадцать:19};
const TENS:Record<string,number>={двадцать:20,тридцать:30,сорок:40,пятьдесят:50,шестьдесят:60,семьдесят:70,восемьдесят:80,девяносто:90,
 жиырма:20,отыз:30,қырық:40,елу:50,алпыс:60,жетпіс:70,сексен:80,тоқсан:90};
const HUNDREDS:Record<string,number>={сто:100,двести:200,триста:300,четыреста:400,пятьсот:500,шестьсот:600,семьсот:700,восемьсот:800,девятьсот:900};
export function numberWordsToDigits(text:string){
 return String(text||'').replace(/[а-яёәіңғүұқөһ]+(?:[\s,.\-]+[а-яёәіңғүұқөһ]+)*/gi,run=>{
  const words=run.split(/([\s,.\-]+)/),out:string[]=[];let group:number|null=null,stage=0,changed=false;
  const flush=()=>{if(group!==null){out.push(String(group));group=null;stage=0;}};
  for(const part of words){
   const w=part.toLowerCase();
   if(!w.trim()||/^[\s,.\-]+$/.test(w)){if(group===null)out.push(part);continue;}
   let value:number|null=null,kind=0;
   if(w in HUNDREDS){value=HUNDREDS[w];kind=3;}else if(w==='жүз'){value=100;kind=3;}else if(w in TENS){value=TENS[w];kind=2;}else if(w in TEENS){value=TEENS[w];kind=1.5;}else if(w in UNITS){value=UNITS[w];kind=1;}
   if(value===null){if(group!==null){flush();out.push(' ');}out.push(part);continue;}
   changed=true;
   // «жеті жүз» = 700: the Kazakh hundred multiplies the unit before it.
   if(w==='жүз'&&group!==null&&stage===1&&group<10){group*=100;stage=3;continue;}
   const joins=group!==null&&(stage===3&&kind<3&&group%100===0||stage===2&&kind===1&&group%10===0);
   if(joins){group=(group as number)+value;stage=kind;continue;}
   flush();out.push(' ');group=value;stage=kind;
  }
  flush();
  return changed?out.join('').replace(/\s+/g,' '):run;
 });
}
// «Пишите в WhatsApp», «мой телеграм», «@nick»: a way to talk outside the service.
const MESSENGER=/(whats\s?app|ватс\s?ап|вотс\s?ап|вацап|вотсап|ватсапп|telegram|телеграм|телеграмм|телегу|instagram|инстаграм|инсту|viber|вайбер|\B@[a-z0-9_.]{3,})/i;
const PAY=/(перевед|переведи|перевести|переводом|предоплат|аванс|задат|оплат|каспи|kaspi|halyk|халык|реквизит|на карту|на номер)/i;

export const PHONE_OPENS=86400;
/** The phone of the other side opens for a confirmed booking a day before the check-in (and stays open after it). */
export function phoneOpens(b:{status?:string;start?:number}|null|undefined,t=Math.floor(Date.now()/1000)){
 if(!b)return false;
 if(b.status==='completed')return true;
 return b.status==='confirmed'&&t>=Number(b.start)-PHONE_OPENS;
}
export function chatGuard(text:string,o:{phoneOpen:boolean}):ChatGuard{
 const t=String(text||'');
 if(LINK.test(t))return {ok:false,reason:'Ссылки в чате брони не отправляются: мошенники уводят по ним оплату мимо сервиса. Фото и адрес есть в карточке брони.'};
 if(CARD.test(t)&&digitsIn(t.match(CARD)![0]).length===16)return {ok:false,reason:'Номер карты в чате не отправляется. Реквизиты для оплаты только в карточке брони.'};
 const said=numberWordsToDigits(t),phone=PHONE.test(t)||spacedPhone(t)||PHONE.test(said)||spacedPhone(said);
 if(phone&&!o.phoneOpen)return {ok:false,reason:'Номер телефона откроется за сутки до заезда. До этого пишите здесь, в чате: так бронь под защитой сервиса.'};
 if(!o.phoneOpen&&MESSENGER.test(t))return {ok:false,reason:'Мессенджеры и ники откроются за сутки до заезда. До этого пишите здесь, в чате: так бронь под защитой сервиса.'};
 if(phone&&PAY.test(t))return {ok:false,reason:'Реквизиты для оплаты только в карточке брони: так гость платит тому, кто прошёл проверку. Номер для перевода в чате не отправляется.'};
 return {ok:true};
}
/** The guest's reminder under the chat. */
export const chatPayNote=()=>tr('Платите только по реквизитам из карточки брони. Если просят перевести на другой номер или по ссылке, нажмите «Есть проблема» в карточке брони.');
