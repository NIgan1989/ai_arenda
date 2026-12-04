import {DomainError,number,required} from './domain';
import type {RentalService} from './service';
import {q,one,rows,uuid,epoch,type Row} from './operation-core';
import {venueOr,wordsOf,TYPE_SQL} from './stay-words';
import {pilotPropertyVisibleSql} from './pilot-governance';

// After checkout the AI administrator asks the guest to rate the stay, once. A rating needs a
// completed booking of this guest; the average is public. Since 2026-12-04 the text is public too, without the name
// (public=1, the form says so); older texts stay with the owner.
import {REVIEW_ASK_AFTER,REVIEW_WINDOW} from './review-window';
export {REVIEW_ASK_AFTER,REVIEW_WINDOW};

export async function saveStayReview(s:RentalService,body:Row){
 await s.requireRole('guest');
 const bookingId=required(body.bookingId,'Бронь',100),rating=number(body.rating,'Оценка',1,5),text=String(body.text??'').trim();
 if(text.length>1000)throw new DomainError('Сократите отзыв до 1000 знаков.');
 const b=await one(s.db,"SELECT b.id,b.property_id,b.guest_id,b.status,p.owner_id,p.title,t.actual_checkout,"+TYPE_SQL+" FROM bookings b JOIN properties p ON p.id=b.property_id LEFT JOIN booking_terms t ON t.booking_id=b.id WHERE b.id=? AND b.guest_id=?",bookingId,s.userId);
 if(!b)throw new DomainError('Бронь не найдена.',404);
 if(b.status!=='completed'||!b.actual_checkout)throw new DomainError(venueOr(b,'Оценить проживание можно после выезда.','Оценка доступна '+wordsOf(b).afterLeave+'.'),409);
 if(b.actual_checkout<epoch()-REVIEW_WINDOW)throw new DomainError('Срок для отзыва по этой брони прошёл.',409);
 // When the service requires confirmed numbers (an SMS provider is connected), a review counts only from a confirmed one:
 // a rating bought from throwaway accounts is the cheapest way to dress up a fake home (fraud check, step 2).
 if((await one(s.db,"SELECT require_phone FROM pilot_policy WHERE id='global'"))?.require_phone&&!await one(s.db,'SELECT 1 x FROM phone_verifications v JOIN auth_accounts a ON a.id=v.user_id AND a.phone=v.phone WHERE v.user_id=? AND v.verified_at IS NOT NULL',s.userId))throw new DomainError('Чтобы оставить отзыв, подтвердите номер телефона: Меню → Профиль → «Подтвердить номер».',409);
 // Public only from a form that told the guest so: an older app build sends no marker and stays with the owner (Codex, PR #352).
 const open=body.public===true?1:0;
 const t=epoch(),stars='★'.repeat(rating)+'☆'.repeat(5-rating);
 const result=await s.db.batch([
  q(s.db,"INSERT OR IGNORE INTO stay_reviews(booking_id,property_id,guest_id,owner_id,rating,body,created_at,public) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM bookings WHERE id=? AND guest_id=? AND status='completed')",b.id,b.property_id,s.userId,b.owner_id,rating,text,t,open,b.id,s.userId),
  q(s.db,'INSERT OR IGNORE INTO notifications SELECT ?,?,?,?,0,? WHERE changes()>0',uuid(),b.owner_id,venueOr(b,'Гость оценил проживание в «','Гость оценил '+wordsOf(b).stay.toLowerCase()+' в «')+b.title+'»: '+stars+(text?' «'+text+'»':''),'owner:stay-review:'+b.id,t),
  q(s.db,'UPDATE notifications SET read=1 WHERE user_id=? AND dedupe=?',s.userId,'guest:review-request:'+b.id)
 ]);
 if(!result[0].meta.changes)throw new DomainError(venueOr(b,'Вы уже оценили это проживание.','Вы уже оценили эту бронь.'),409);
 return {message:text&&open?'Спасибо за отзыв! Его увидят владелец и другие гости.':'Спасибо за оценку! Владелец её увидит.'};
}

// Public rating per card: average and count. Rooms of one type («таких номеров 12», lib/room-units.ts) share one rating,
// the lead's and every room's together: the search shows whichever room is free, the rating stays the same (audit 2026-11-22).
export async function ratingsFor(db:D1Database,ids:string[]){
 if(!ids.length)return new Map<string,Row>();
 // One JSON parameter for the whole list: D1 caps bound parameters at 100 per statement.
 const list=await rows(db,`WITH asked AS (SELECT value id,COALESCE((SELECT lead_id FROM room_units WHERE property_id=value),value) lead FROM json_each(?)),
  rated AS (SELECT COALESCE(u.lead_id,r.property_id) lead,ROUND(AVG(r.rating),1) average,COUNT(*) count FROM stay_reviews r LEFT JOIN room_units u ON u.property_id=r.property_id WHERE COALESCE(u.lead_id,r.property_id) IN (SELECT lead FROM asked) GROUP BY 1)
  SELECT asked.id property_id,rated.average,rated.count FROM asked JOIN rated ON rated.lead=asked.lead`,JSON.stringify([...new Set(ids)]));
 return new Map(list.map(r=>[r.property_id,{average:r.average,count:r.count}]));
}

// The latest public review texts of a published place, for its page: rating, text and month, no names.
// Rooms of one type share them, like the rating.
export async function publicReviews(db:D1Database,id:string){
 if(!/^[\w-]{1,100}$/.test(id))return {reviews:[]};
 const list=await rows(db,`WITH lead AS (SELECT COALESCE((SELECT lead_id FROM room_units WHERE property_id=?),?) id)
  SELECT r.rating,r.body,r.created_at FROM stay_reviews r LEFT JOIN room_units u ON u.property_id=r.property_id JOIN properties p ON p.id=r.property_id
  WHERE COALESCE(u.lead_id,r.property_id)=(SELECT id FROM lead) AND r.public=1 AND length(trim(r.body))>0 AND p.published=1 AND p.archived_at IS NULL AND ${pilotPropertyVisibleSql('p')}
  ORDER BY r.created_at DESC LIMIT 5`,id,id);
 return {reviews:list.map(r=>({rating:Number(r.rating),text:String(r.body),at:Number(r.created_at)}))};
}

// Called by the owner's coordinator: an hour after checkout the guest is asked once to rate the stay.
export async function askForReviews(s:RentalService){
 const t=epoch();
 const due=await rows(s.db,`SELECT b.id,b.guest_id,p.title,${TYPE_SQL} FROM bookings b JOIN properties p ON p.id=b.property_id JOIN booking_terms t ON t.booking_id=b.id
  WHERE p.owner_id=? AND b.status='completed' AND t.actual_checkout BETWEEN ? AND ? AND NOT EXISTS(SELECT 1 FROM stay_reviews r WHERE r.booking_id=b.id)
  AND NOT EXISTS(SELECT 1 FROM notifications n WHERE n.user_id=b.guest_id AND n.dedupe='guest:review-request:'||b.id)`,s.userId,t-REVIEW_WINDOW+86400,t-REVIEW_ASK_AFTER);
 for(const b of due)await s.notify(b.guest_id,venueOr(b,'ИИ-администратор: как прошло проживание в «'+b.title+'»? Оцените его в карточке брони, это займёт пару секунд.','ИИ-администратор: как всё прошло в «'+b.title+'»? Оцените в карточке брони, это займёт пару секунд.'),'review-request:'+b.id,'guest').run();
 return due.length;
}
