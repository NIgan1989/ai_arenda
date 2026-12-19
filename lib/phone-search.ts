// Search by a phone number the way people say it (admin audit 2026-12-18, Q-515, Q-516): «8 700 000 00 01»,
// «+7 700 000 00 01» and «87000000001» find the same person as «+77000000001». Seven digits or more in the query are a
// number: only its digits count, a leading 8 or a missing country code becomes 7, and it is compared with the digits of
// the stored contact.
export function phoneDigits(search:string):string{
 const d=String(search||'').replace(/\D/g,'');
 if(d.length<7||/[a-zа-яё]/iu.test(search))return '';
 if(d.length===11&&d[0]==='8')return '7'+d.slice(1);
 if(d.length===10)return '7'+d;
 return d;
}
/** SQL: the digits of a text column. */
export const digitsSql=(col:string)=>['+',' ','-','(',')','.'].reduce((s,c)=>`replace(${s},'${c}','')`,`COALESCE(${col},'')`);
