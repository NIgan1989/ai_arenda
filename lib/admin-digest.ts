import {epoch,uuid,q,one,type OperationConfig} from './operation-core';
import {bypassWatch} from './bypass-watch';
import {realSql,worldOf} from './synthetic';

// The platform administrator's morning summary (09:00 Kazakhstan time, UTC+5): what the AI administrator
// decided by itself over the last day, what waits for the administrator, and how the service did.
export const DIGEST_HOUR=9,TZ=5*3600;
const money=(n:number)=>Math.round(n||0).toLocaleString('ru-RU').replace(/ /g,' ')+' ₸';
export function digestDay(at:number){const local=new Date((at+TZ)*1000);return {date:local.toISOString().slice(0,10),due:local.getUTCHours()>=DIGEST_HOUR};}
// A deal taken out of the service often looks like this: the owner confirms, the two get in touch, the booking is
// cancelled and the guest stays anyway, paid in WhatsApp. A confirmation writes a commission row (lib/platform-billing.ts),
// so a cancelled booking with such a row was confirmed first. Two or more in 30 days are worth a look.
export const BYPASS_DAYS=30,BYPASS_MIN=2;
export async function bypassSuspects(db:D1Database,at=epoch()){
 const {results}=await db.prepare(`SELECT c.owner_id,COALESCE(p.name,'Владелец') name,COUNT(*) n FROM platform_commissions c JOIN bookings b ON b.id=c.booking_id LEFT JOIN profiles p ON p.id=c.owner_id
  WHERE b.status='cancelled' AND c.created_at>? GROUP BY c.owner_id HAVING COUNT(*)>=? ORDER BY n DESC LIMIT 5`).bind(at-BYPASS_DAYS*86400,BYPASS_MIN).all<{owner_id:string;name:string;n:number}>();
 return results||[];
}
/** Guests who answered «Да» to «Вы заселились?» about a cancelled booking (lib/approvals.ts), by owner, 30 days. */
export async function staysAfterCancel(db:D1Database,at=epoch()){
 const {results}=await db.prepare(`SELECT c.owner_id,COALESCE(p.name,'Владелец') name,COUNT(*) n FROM audit_events a JOIN platform_commissions c ON c.booking_id=a.entity_id LEFT JOIN profiles p ON p.id=c.owner_id
  WHERE a.action='stay.checked:yes' AND a.created_at>? GROUP BY c.owner_id ORDER BY n DESC LIMIT 5`).bind(at-BYPASS_DAYS*86400).all<{owner_id:string;name:string;n:number}>();
 return results||[];
}
export async function digestFacts(db:D1Database,at=epoch()){
 const since=at-86400,n=async(sql:string,...a:unknown[])=>Number((await one(db,sql,...a))?.n||0);
 // Тестовые участники «Оживления» (profiles.synthetic=1) в цифры сводки не входят (Q-362): иначе админ видит
 // выдуманную активность. Они идут одной строкой отдельно.
 const realUser=realSql('r.user_id'),realGuest=realSql('b.guest_id'),testGuest=worldOf('b.guest_id')+'=1';
 return {
  aiFlats:await n(`SELECT COUNT(*) n FROM participant_reviews r WHERE r.reviewer_id='ai-administrator' AND r.role='owner' AND r.status='approved' AND r.reviewed_at>? AND ${realUser}`,since),
  aiCleaners:await n(`SELECT COUNT(*) n FROM participant_reviews r WHERE r.reviewer_id='ai-administrator' AND r.role='cleaner' AND r.status='approved' AND r.reviewed_at>? AND ${realUser}`,since),
  waitingReviews:await n(`SELECT COUNT(*) n FROM participant_reviews r WHERE r.status='pending' AND (r.ai_verdict<>'fix' OR (SELECT ai_review FROM pilot_policy WHERE id='global')=0) AND ${realUser}`),
  waitingParticipant:await n(`SELECT COUNT(*) n FROM participant_reviews r WHERE r.status='pending' AND r.ai_verdict='fix' AND ${realUser}`),
  newIssues:await n(`SELECT COUNT(*) n FROM administrator_issues i WHERE i.created_at>? AND ${realSql('i.opened_by')}`,since),
  resolvedIssues:await n(`SELECT COUNT(*) n FROM administrator_issues i WHERE i.status='resolved' AND i.resolved_at>? AND ${realSql('i.opened_by')}`,since),
  lateIssues:await n(`SELECT COUNT(*) n FROM operator_tickets t JOIN administrator_issues i ON i.id=t.issue_id WHERE t.status<>'resolved' AND i.status<>'resolved' AND t.deadline<=? AND ${realSql('i.opened_by')}`,at),
  hidden:await n("SELECT COUNT(*) n FROM moderation_access_events WHERE actor_id='ai-administrator' AND action='hide' AND created_at>?",since),
  openReports:await n(`SELECT COUNT(*) n FROM content_reports c WHERE c.status<>'resolved' AND ${realSql('c.user_id')}`),
  bookings:await n(`SELECT COUNT(*) n FROM bookings b WHERE b.created_at>? AND ${realGuest}`,since),
  confirmed:await n(`SELECT COUNT(*) n FROM bookings b WHERE b.created_at>? AND b.status IN ('confirmed','completed') AND ${realGuest}`,since),
  income:await n(`SELECT COALESCE(SUM(c.amount),0) n FROM platform_commissions c WHERE c.created_at>? AND ${realSql('c.owner_id')}`,since),
  testBookings:await n(`SELECT COUNT(*) n FROM bookings b WHERE b.created_at>? AND ${testGuest}`,since),
  testIssues:await n(`SELECT COUNT(*) n FROM administrator_issues i WHERE i.created_at>? AND ${worldOf('i.opened_by')}=1`,since),
  testApproved:await n(`SELECT COUNT(*) n FROM participant_reviews r WHERE r.status='approved' AND r.reviewed_at>? AND ${worldOf('r.user_id')}=1`,since),
  failures:await n("SELECT COUNT(*) n FROM background_jobs WHERE status='dead'"),
  bypass:await bypassSuspects(db,at),
  stayed:await staysAfterCancel(db,at),
  watch:(await bypassWatch(db,at)).length
 };
}
export function digestText(f:Awaited<ReturnType<typeof digestFacts>>){
 const lines=['Сводка ИИ-администратора за сутки'];
 lines.push('Сделал сам: одобрил объектов '+f.aiFlats+', исполнителей '+f.aiCleaners+(f.hidden?', скрыл нарушений в чатах '+f.hidden:'')+'.');
 const yours=[f.waitingReviews?'заявок на проверку '+f.waitingReviews:'',f.lateIssues?'просроченных обращений '+f.lateIssues:'',f.openReports?'жалоб '+f.openReports:''].filter(Boolean);
 lines.push(yours.length?'Ждут вас: '+yours.join(', ')+'.':'Ждут вас: ничего.');
 if(f.waitingParticipant)lines.push('Ждут, пока участник допишет: '+f.waitingParticipant+'.');
 lines.push('Обращения: новых '+f.newIssues+', решено '+f.resolvedIssues+'.');
 lines.push('Брони: новых '+f.bookings+', подтверждено '+f.confirmed+'. Комиссия сервиса: '+money(f.income)+'.');
 if(f.stayed.length)lines.push('Гости сказали, что жили по отменённой брони: '+f.stayed.map(o=>o.name+' ('+o.n+')').join(', ')+'. Это похоже на сделку в обход.');
 if(f.bypass.length)lines.push('Проверьте, нет ли сделок в обход: отмены после подтверждения за 30 дней у '+f.bypass.map(o=>o.name+' ('+o.n+')').join(', ')+'.');
 if(f.watch)lines.push('Похожи на обход сервиса: '+f.watch+'. Профиль → «Обход сервиса», там можно предупредить.');
 if(f.testBookings||f.testApproved||f.testIssues)lines.push('Тестовые участники (в цифры выше не входят): броней '+f.testBookings+', одобрено проверок '+f.testApproved+(f.testIssues?', обращений '+f.testIssues:'')+'.');
 if(f.failures)lines.push('Сбои фоновых задач: '+f.failures+'. Админка → Состояние сервиса.');
 return lines.join('\n');
}
export async function sendDigest(db:D1Database,config:OperationConfig&{PLATFORM_ADMIN_IDS?:string}={},at=epoch()){
 const day=digestDay(at),admins=typeof config.PLATFORM_ADMIN_IDS==='string'?config.PLATFORM_ADMIN_IDS.split(',').map(v=>v.trim()).filter(Boolean):[];
 if(!day.due||!admins.length)return {sent:0};
 const text=digestText(await digestFacts(db,at));
 const r=await db.batch(admins.map(admin=>q(db,'INSERT OR IGNORE INTO notifications(id,user_id,body,dedupe,read,created_at) VALUES (?,?,?,?,0,?)',uuid(),admin,text,'admin:digest:'+day.date+':'+admin,at)));
 return {sent:r.reduce((s,x)=>s+x.meta.changes,0)};
}
