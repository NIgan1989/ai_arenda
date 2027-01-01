import {epoch,q,one,rows,type Row} from './operation-core';
import {lateCancel,notVoided} from './reliability';
import type {BookingRisk,RiskLevel} from './booking-risk-text';
import {isVenue} from './listings';
export {riskAdvice,riskLabel} from './booking-risk-text';
export type {BookingRisk,RiskLevel};

// Booking risk: the AI administrator looks at the guest's history and the request itself
// and tells the owner whether to confirm as is, take a deposit or ask for a verified phone.
// It never refuses a guest on its own; under autopilot a high risk only stops the
// automatic confirmation and hands the request to the owner.
// sms: a number can be confirmed at all. Until an SMS provider works nobody can confirm one, so «телефон не подтверждён»
// was said of every guest and made a new guest at short notice «высокий»: the autopilot confirmed nobody (owner audit
// 2026-12-04, 3). The first confirmed number in the service turns the signal on.
export type RiskSignals={sms?:boolean;phone:boolean;completed:number;disputes:number;cancels:number;noShows?:number;accountAge:number;lead:number;nightHourly:boolean;price:number;deposit:number;venue?:boolean};
const DAY=86400;
const plural=(n:number,one:string,few:string,many:string)=>{const a=n%10,b=n%100;return a===1&&b!==11?one:a>=2&&a<=4&&(b<12||b>14)?few:many;};
const round1000=(n:number)=>Math.round(n/1000)*1000;

export function assessBookingRisk(s:RiskSignals):BookingRisk{
 let score=0;const reasons:string[]=[];
 // Q-892: a guest who did not come before is the first thing the owner reads, and weighs as much as a lost phone.
 const missed=Number(s.noShows)||0;
 if(missed>0){score+=2;reasons.push(missed===1?'1 неявка':missed+' '+plural(missed,'неявка','неявки','неявок'));}
 if(s.disputes>0){score+=3;reasons.push(s.disputes===1?'был спор при выезде':s.disputes+' '+plural(s.disputes,'спор','спора','споров')+' при выезде');}
 if(!s.phone&&s.sms!==false){score+=2;reasons.push('телефон не подтверждён');}
 if(s.completed===0){score+=1;reasons.push('первая бронь в сервисе');}
 else if(!s.disputes){const k=s.completed>=3?2:1;score-=k;reasons.push(s.completed+' '+plural(s.completed,'проживание','проживания','проживаний')+' без замечаний');}
 if(s.cancels>=2){score+=1;reasons.push(s.cancels+' '+plural(s.cancels,'отмена','отмены','отмен')+' после подтверждения');}
 if(s.accountAge<DAY){score+=1;reasons.push('аккаунт создан сегодня');}
 if(s.lead<3*3600){score+=1;reasons.push(s.venue?'приход меньше чем через 3 часа':'заезд меньше чем через 3 часа');}
 if(s.nightHourly){score+=1;reasons.push('почасовая бронь на ночь');}
 if(s.phone&&!reasons.includes('телефон не подтверждён'))reasons.push('телефон подтверждён');
 const level:RiskLevel=score>=5?'high':score>=2?'medium':'low';
 // A refundable deposit: half a day's price for a medium risk, a full day for a high one.
 const deposit=level==='low'||s.deposit>0?0:Math.max(5000,Math.min(50000,round1000(s.price*(level==='high'?1:0.5))));
 return {level,score,reasons:reasons.slice(0,4),deposit,phone:s.phone};
}

const localHour=(t:number)=>Number(new Date(t*1000).toLocaleString('en-GB',{timeZone:'Asia/Almaty',hour:'2-digit',hour12:false}))%24;

export async function riskSignals(db:D1Database,guestId:string,booking:{start:number;end:number;billingMode:string;price:number;deposit:number},t=epoch()):Promise<RiskSignals>{
 const g=await one(db,`SELECT p.created_at,
  EXISTS(SELECT 1 FROM phone_verifications v WHERE v.user_id=p.id AND v.verified_at IS NOT NULL) phone,
  EXISTS(SELECT 1 FROM phone_verifications v WHERE v.verified_at IS NOT NULL) sms,
  (SELECT COUNT(*) FROM bookings b JOIN properties lp ON lp.id=b.property_id WHERE b.guest_id=p.id AND b.status='completed' AND lp.demo_owner IS NULL) completed,
  (SELECT COUNT(DISTINCT a.entity_id) FROM audit_events a JOIN bookings b ON b.id=a.entity_id JOIN properties lp ON lp.id=b.property_id WHERE b.guest_id=p.id AND lp.demo_owner IS NULL AND a.action LIKE '%booking.checkout_disputed%' AND ${notVoided('dispute','p.id','guest','b.id')}) disputes,
  (SELECT COUNT(DISTINCT a.entity_id) FROM audit_events a JOIN bookings b ON b.id=a.entity_id JOIN properties lp ON lp.id=b.property_id WHERE a.actor_id=p.id AND b.guest_id=p.id AND lp.demo_owner IS NULL AND a.action='booking.cancelled' AND ${lateCancel} AND ${notVoided('guest_cancel','p.id','guest','b.id')} AND EXISTS(SELECT 1 FROM audit_events c WHERE c.entity_id=a.entity_id AND c.action LIKE '%booking.confirmed%' AND c.created_at<=a.created_at)) cancels,
  (SELECT COUNT(DISTINCT a.entity_id) FROM audit_events a JOIN bookings b ON b.id=a.entity_id JOIN properties lp ON lp.id=b.property_id WHERE b.guest_id=p.id AND lp.demo_owner IS NULL AND a.action IN ('booking.no_show_marked','booking.no_show_closed','booking.no_show_released') AND ${notVoided('guest_cancel','p.id','guest','b.id')}) no_shows
  FROM profiles p WHERE p.id=?`,guestId)||{} as Row;
 const h=localHour(booking.start);
 return {sms:!!g.sms,phone:!!g.phone,completed:Number(g.completed||0),disputes:Number(g.disputes||0),cancels:Number(g.cancels||0),noShows:Number(g.no_shows||0),accountAge:t-Number(g.created_at||t),lead:booking.start-t,
  nightHourly:booking.billingMode==='hourly'&&(h>=22||h<5),price:booking.price,deposit:booking.deposit};
}

export function saveRiskSql(db:D1Database,bookingId:string,propertyId:string,guestId:string,ownerId:string,r:BookingRisk,t=epoch()){
 return q(db,'INSERT OR IGNORE INTO booking_risks(booking_id,property_id,guest_id,owner_id,level,score,reasons,deposit_advice,phone_verified,held,created_at) SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM bookings WHERE id=?)',bookingId,propertyId,guestId,ownerId,r.level,r.score,JSON.stringify(r.reasons),r.deposit,r.phone?1:0,r.held?1:0,t,bookingId);
}

export const riskFromRow=(row:Row|null|undefined):BookingRisk|undefined=>{
 if(!row)return undefined;
 let reasons:string[]=[];try{reasons=JSON.parse(row.reasons||'[]');}catch{}
 return {level:row.level,score:row.score,reasons,deposit:row.deposit_advice,phone:!!row.phone_verified,held:!!row.held};
};

// After the administrator cancels a wrong episode, the guest's requests still waiting for the owner are assessed again,
// so the advice on the deposit and the autopilot's hold read the corrected history (audit 2026-11-22).
export async function reassessOpenRequests(db:D1Database,guestId:string,t=epoch()){
 const open=await rows(db,"SELECT b.id,b.start,b.end,b.amount,t.billing_mode,t.deposit,p.price,(SELECT json_extract(details,'$.type') FROM property_details WHERE property_id=p.id) type FROM bookings b JOIN booking_risks r ON r.booking_id=b.id JOIN booking_terms t ON t.booking_id=b.id JOIN properties p ON p.id=b.property_id WHERE b.guest_id=? AND b.status='requested' AND b.expires_at>?",guestId,t);
 const writes=[];
 for(const b of open){
  const r=assessBookingRisk(await riskSignals(db,guestId,{start:Number(b.start),end:Number(b.end),billingMode:String(b.billing_mode),price:isVenue(b.type)?Number(b.amount||0):Number(b.price||0),deposit:Number(b.deposit||0)},t));
  // A hold the autopilot already made stays: the request is with the owner, who now reads the new assessment.
  writes.push(q(db,'UPDATE booking_risks SET level=?,score=?,reasons=?,deposit_advice=?,phone_verified=? WHERE booking_id=?',r.level,r.score,JSON.stringify(r.reasons),r.deposit,r.phone?1:0,b.id));
 }
 if(writes.length)await db.batch(writes);
 return writes.length;
}
