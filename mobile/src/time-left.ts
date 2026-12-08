import {t} from '../../lib/i18n';
// Time left to answer, in words (Q-063): «11 мин», «45 с», «1 ч 5 мин». «11:16» on a ring or a pin was read as the time
// of day, the owner thought there was time and the request lapsed.
export function timeLeft(seconds:number){
 const v=Math.max(0,Math.floor(seconds));
 if(v<60)return t('{n} с',{n:v});
 const m=Math.floor(v/60);
 return m<60?t('{n} мин',{n:m}):m%60?t('{h} ч {m} мин',{h:Math.floor(m/60),m:m%60}):t('{n} ч',{n:m/60});
}
