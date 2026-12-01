import {plural,t} from '../../../lib/i18n';

// What waits for the platform administrator (lib/admin-waiting.ts): the numbers come with the workspace state,
// before the code from Telegram, so the menu and the profile photo can show them; the names come after the code.
export type AdminCount={reviews:number;ids?:number;issues:number;reports:number;charges:number;signals:number;work:number;total:number};
const part=(n:number,ru:readonly [string,string,string],en:readonly [string,string],kk:string)=>n>0?n+' '+plural(n,ru,en,kk):'';
// «Ждут вас: 2 проверки, 1 жалоба, 2 сигнала» under the menu line.
export function waitingNote(c:AdminCount){
 const parts=[part(c.reviews,['проверка','проверки','проверок'],['review','reviews'],'тексеру'),part(c.ids||0,['удостоверение','удостоверения','удостоверений'],['ID','IDs'],'куәлік'),part(c.issues,['обращение','обращения','обращений'],['appeal','appeals'],'өтініш'),
  part(c.reports,['жалоба','жалобы','жалоб'],['complaint','complaints'],'шағым'),part(c.charges,['списание','списания','списаний'],['charge','charges'],'шегеру'),
  part(c.signals,['сигнал','сигнала','сигналов'],['signal','signals'],'белгі')].filter(Boolean);
 return t('Ждут вас: {v}',{v:parts.join(', ')});
}
