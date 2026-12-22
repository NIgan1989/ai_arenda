// The time between guests for a cleaning the owner orders by hand (Q-087): when the last guest left and when the
// next one comes. The form starts right after the checkout and says both, so the owner does not pick a time after
// the next arrival and get «занято» with no hint of what is free.
type Row=Record<string,any>;
export type CleaningGap={after:number|null;before:number|null};
const LIVE=['requested','confirmed'];
export function cleaningGap(bookings:Row[],propertyId:string,now:number):CleaningGap{
 let after:number|null=null,before:number|null=null;
 for(const b of bookings||[]){
  if(b.property_id!==propertyId)continue;
  const left=Number(b.terms?.actual_checkout)||(b.status==='completed'?Number(b.end):0);
  // The last checkout of the past day: older stays say nothing about today.
  if(left&&left<=now&&left>now-86400&&(after===null||left>after))after=left;
  const start=Number(b.start);
  if(LIVE.includes(b.status)&&!b.terms?.actual_checkin&&start>now&&(before===null||start<before))before=start;
 }
 return {after,before};
}
/** The first start on the half-hour grid of the form: not before now and not before the checkout. */
export function cleaningStart(gap:CleaningGap,now:number){
 const from=Math.max(now,gap.after||0);return Math.ceil((from+60)/1800)*1800;
}
/** Minutes that still fit before the next arrival, on the 30-minute step of the form; null when there is no limit. */
export function cleaningFits(gap:CleaningGap,start:number,wanted:number){
 if(!gap.before)return wanted;const room=Math.floor((gap.before-start)/1800)*30;return room>=30?Math.min(wanted,room):wanted;
}
const hhmm=(t:number)=>{const d=new Date((t+18000)*1000);return String(d.getUTCHours()).padStart(2,'0')+':'+String(d.getUTCMinutes()).padStart(2,'0');};
const MONTHS=['янв.','февр.','мар.','апр.','мая','июн.','июл.','авг.','сент.','окт.','нояб.','дек.'];
const dayOf=(t:number)=>Math.floor((t+18000)/86400);
const dated=(t:number)=>{const d=new Date((t+18000)*1000);return d.getUTCDate()+' '+MONTHS[d.getUTCMonth()]+' '+hhmm(t);};
/** The refusal of a cleaning over a stay: which stay and what is free (Kazakhstan time). A stay over midnight, or on
 * another day than the cleaning, is said with its dates: «14:00–13:30» read as a broken time (Q-397). */
export function gapError(stayStart:number,stayEnd:number,start:number){
 const same=dayOf(stayStart)===dayOf(stayEnd)&&dayOf(stayStart)===dayOf(start),at=same?hhmm:dated;
 const busy=same?hhmm(stayStart)+'–'+hhmm(stayEnd):dated(stayStart)+' – '+dated(stayEnd);
 return stayStart>start?'Время занято бронью '+busy+'. Свободно до '+at(stayStart)+'.':'Время занято бронью '+busy+'. Свободно с '+at(stayEnd)+'.';
}
