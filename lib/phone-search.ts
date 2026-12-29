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
/** Q-282: SQLite lower() knows only Latin, so «павлодар» missed «Павлодар». The query goes in four spellings (as typed,
 *  lower case, first letter capital, upper case); lower() on both sides still covers Latin. */
export function caseVariants(search:string):string[]{
 const s=String(search||''),l=s.toLocaleLowerCase('ru-RU');
 return [s,l,l.charAt(0).toLocaleUpperCase('ru-RU')+l.slice(1),s.toLocaleUpperCase('ru-RU')];
}
/** SQL: the column contains one of the four spellings; takes the four caseVariants() as arguments. */
export const anyCaseSql=(col:string)=>'('+[0,1,2,3].map(()=>`instr(lower(${col}),lower(?))>0`).join(' OR ')+')';
