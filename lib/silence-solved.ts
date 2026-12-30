import {epoch,uuid,q,rows,one} from './operation-core';

// Q-928: the owner confirmed the money (or the readiness) after the guest at the door was handed to the service
// administrator. The administrator's signal closes by itself with one line «Решено», so nobody calls the owner in vain,
// and the guest, who was told «С вами свяжутся», hears that the administrator is no longer needed.
const clock=(at:number)=>{const m=Math.floor(((at+18000)%86400)/60);return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');};
export async function silenceSolved(db:D1Database,bookingId:string,at=epoch()){
 const signals=await rows(db,"SELECT id,user_id,body FROM notifications WHERE substr(dedupe,1,length(?1))=?1 OR substr(dedupe,1,length(?2))=?2",'admin:silence-transfer:'+bookingId+':','admin:silence-checkin:'+bookingId+':');
 if(!signals.length)return 0;
 const b=await one(db,'SELECT b.guest_id,p.title FROM bookings b JOIN properties p ON p.id=b.property_id WHERE b.id=?',bookingId);
 if(!b)return 0;
 const title=String(b.title||'жильё'),when=clock(at);
 await db.batch([
  ...signals.map(s=>q(db,'INSERT OR IGNORE INTO admin_signal_done(user_id,notification_id,done_at) VALUES (?,?,?)',s.user_id,s.id,at)),
  // A test signal keeps its mark (lib/admin-waiting.ts TEST_MARK), so it stays in the folded test list.
  ...[...new Set(signals.map(s=>String(s.user_id)))].map(a=>{const test=signals.find(s=>s.user_id===a&&String(s.body).startsWith('Тест · '))?'Тест · ':'';
   return q(db,'INSERT OR IGNORE INTO notifications(id,user_id,body,dedupe,read,created_at) VALUES (?,?,?,?,0,?)',uuid(),a,test+'Решено: «'+title+'» — гость заселён в '+when+'. Звонить не нужно.','admin:silence-solved:'+bookingId+':'+a,at);}),
  q(db,'INSERT OR IGNORE INTO notifications(id,user_id,body,dedupe,read,created_at) VALUES (?,?,?,?,0,?)',uuid(),b.guest_id,'Вы заселены в «'+title+'». Администратор сервиса больше не нужен.','guest:silence-solved:'+bookingId,at),
 ]);
 return signals.length;
}
