// What guests may read in a listing. The first review and every later save of a shown flat use the same rules.
export const MIN_PHOTOS=3;
const CONTACT=/(?:\+?[78])[\s\-()]*\d{3}[\s\-()]*\d{3}[\s\-]*\d{2}[\s\-]*\d{2}|https?:\/\/|www\.|t\.me\/|wa\.me|whatsapp|ватсап|вотсап|телеграм|telegram|инстаграм|instagram/i;
// Q-985: a deal out of the service without a number: «оплатите мне на карту», «отмените бронь, я верну… сдам дешевле напрямую».
const DIRECT_PAY=/перевод(ом)? на карту|переведите|оплат[аиу] напрямую|предоплат|kaspi\s*(gold|перевод)|каспи\s*(голд|перевод)|оплати(те|ть)?\s+(мне\s+)?на\s+(карту|каспи|kaspi)|отмени(те|ть)?\s+(эту\s+|свою\s+)?брон[ьию]|(сдам|сдаю|отдам)\s+(дешевле\s+)?напрямую|напрямую\s+дешевле|без\s+(сервиса|приложения|комиссии)/i;
export function hasContacts(text:string){return CONTACT.test(text)||DIRECT_PAY.test(text);}
// A phone (also with every digit apart), a link, a messenger or a @nick: what a profile others read may not carry.
export function hasContactWays(text:string){
 if(CONTACT.test(text)||/\B@[a-z0-9_.]{3,}/i.test(text))return true;
 return (text.match(/\d[\d\s\-().]{8,}\d/g)||[]).some(m=>{const d=m.replace(/\D/g,'');return d.length===11&&/^[78]7/.test(d)||d.length===10&&d[0]==='7';});
}
// The proof belongs to the address it was given for (publication audit 2026-11-22): a new address needs its own.
export const CURRENT_PROOF='address_revision='+'COALESCE((SELECT revision FROM review_property_bindings b WHERE b.property_id=property_right_docs.property_id),0)';
