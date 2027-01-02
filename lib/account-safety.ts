import {DomainError,required,type Role} from './domain';
import type {RentalService} from './service';
import {authorisedRoom} from './process-discussions';
import {epoch,uuid,q,one,rows,type Row} from './operation-core';
import {moderateContent} from './content-moderation';
import {accountDeletionState,accountDeletionAction} from './account-deletion';
const PAGE=50;
function queueArgs(b:Row|undefined){const page=Math.max(0,Math.min(1000,Math.floor(Number(b?.page)||0))),search=String(b?.search||'').trim().slice(0,100);return {page,search,offset:page*PAGE};}
export async function safetyQueues(s:RentalService,b?:Row){
 const {page,search,offset}=queueArgs(b),like=search?'%'+search.replace(/[%_\\]/g,m=>'\\'+m)+'%':'';
 const reportWhere="status<>'resolved'"+(search?" AND (id LIKE ? ESCAPE '\\' OR user_id LIKE ? ESCAPE '\\')":''),reportArgs=search?[like,like]:[];
 const delWhere="d.status='requested'"+(search?" AND (d.id LIKE ? ESCAPE '\\' OR d.previous_id LIKE ? ESCAPE '\\' OR d.user_id LIKE ? ESCAPE '\\')":''),delArgs=search?[like,like,like]:[];
 const stage="(SELECT status FROM account_deletion_reviews r WHERE r.request_id=d.id ORDER BY created_at DESC,rowid DESC LIMIT 1)";
 const [queue,queueTotal,deletions,deletionTotal]=await Promise.all([
  rows(s.db,`SELECT * FROM content_reports WHERE ${reportWhere} ORDER BY created_at LIMIT ${PAGE} OFFSET ${offset}`,...reportArgs),
  one(s.db,`SELECT COUNT(*) n FROM content_reports WHERE ${reportWhere}`,...reportArgs),
  rows(s.db,`SELECT d.id,d.user_id,d.requested_at,d.status,d.previous_id,COALESCE(${stage},'new') stage FROM deletion_requests d WHERE ${delWhere} ORDER BY d.requested_at LIMIT ${PAGE} OFFSET ${offset}`,...delArgs),
  one(s.db,`SELECT COUNT(*) n FROM deletion_requests d WHERE ${delWhere}`,...delArgs)]);
 return {queue,queueTotal:Number(queueTotal?.n||0),deletions,deletionTotal:Number(deletionTotal?.n||0),page,pageSize:PAGE,search};
}
export async function safetyState(s:RentalService,role:Role,admin=false,b?:Row){
 await s.authorizeWorkspace(role,'account');
 const deletionDetails=await accountDeletionState(s,role,admin);
 return {userId:s.userId,deletionDetails,blocks:await rows(s.db,'SELECT room_id FROM discussion_blocks WHERE blocker_id=? AND blocker_role=?',s.userId,role),deletion:await one(s.db,'SELECT id,requested_at,status,previous_id FROM deletion_requests WHERE user_id=?',s.userId),reports:await rows(s.db,'SELECT id,target_kind,status,created_at,resolution FROM content_reports WHERE user_id=? AND role=? ORDER BY created_at DESC LIMIT 50',s.userId,role),...(admin?await safetyQueues(s,b):{})};
}
export async function safetyAction(s:RentalService,role:Role,action:string,b:Row,admin=false){
 await s.authorizeWorkspace(role,'account');
 if(action==='account-deletion')return accountDeletionAction(s,role,b,admin);
 if(action==='queues'){if(!admin)throw new DomainError('Нет полномочий оператора.',403);return safetyQueues(s,b);}
 if(['inspect','moderate'].includes(action))return moderateContent(s,role,action,b,admin);
 if(action==='deletion'){
  if(b.confirmed!==true||!['request','cancel'].includes(b.action))throw new DomainError('Подтвердите действие с запросом удаления.');
  const old=await one(s.db,'SELECT * FROM deletion_requests WHERE user_id=?',s.userId);
  if(b.action==='cancel'){await q(s.db,"UPDATE deletion_requests SET status='cancelled' WHERE user_id=?",s.userId).run();return {message:'Запрос удаления отозван.'};}
  if(old?.status==='requested')return {id:old.id,message:'Запрос уже зарегистрирован. Данные ещё не удалены.'};
  const id=uuid();await q(s.db,"INSERT INTO deletion_requests(user_id,id,requested_at,status,reason,previous_id) VALUES (?,?,?,'requested','',?) ON CONFLICT(user_id) DO UPDATE SET id=excluded.id,requested_at=excluded.requested_at,status='requested',previous_id=excluded.previous_id",s.userId,id,epoch(),old?.id||'').run();
  await s.audit(s.userId,'account.deletion_requested').run();
  return {id,message:'Запрос удаления зарегистрирован. Он требует обработки оператором; данные пока не удалены. Номер обращения: '+id};
 }
 if(action==='review'){
  if(!admin)throw new DomainError('Нет полномочий оператора.',403);
  if(!['reviewing','resolved'].includes(b.status))throw new DomainError('Выберите статус.');
  const note=required(b.resolution,'Результат рассмотрения',1000);
  const r=await q(s.db,'UPDATE content_reports SET status=?,resolution=? WHERE id=?',b.status,note,required(b.id,'Жалоба',100)).run();if(!r.meta.changes)throw new DomainError('Жалоба не найдена.',404);
  await s.audit(b.id,'content.report_reviewed').run();return {message:'Результат рассмотрения сохранён.'};
 }
 if(action==='block'){
  const {room}=await authorisedRoom(s,role,b);
  if(typeof b.blocked!=='boolean')throw new DomainError('Выберите действие.');
  if(b.blocked){
   const at=epoch(),r=await q(s.db,'INSERT OR IGNORE INTO discussion_blocks VALUES (?,?,?,?)',room.id,s.userId,role,at).run();
   // Q-1050: the other side hears who closed the chat and where to turn, instead of a grey field without a word.
   const who=role==='guest'?'Гость':role==='owner'?'Владелец':'Исполнитель';
   if(r.meta.changes)for(const m of JSON.parse(room.members||'[]') as Row[])if(m.id&&m.id!==s.userId)await q(s.db,'INSERT OR IGNORE INTO notifications(id,user_id,body,dedupe,read,created_at) VALUES (?,?,?,?,0,?)',uuid(),m.id,who+' ограничил переписку в чате. Если нужно решить вопрос по брони или уборке, нажмите «Есть проблема»: подключится администратор.','chat:blocked:'+room.id+':'+m.id+':'+at,at).run();
  }
  else await q(s.db,'DELETE FROM discussion_blocks WHERE room_id=? AND blocker_id=? AND blocker_role=?',room.id,s.userId,role).run();
  return {message:b.blocked?'Новые сообщения в этом чате заблокированы. История и действия по процессу сохранены.':'Ваша блокировка чата снята.'};
 }
 if(action!=='report')throw new DomainError('Раздел не найден.',404);
 const kind=b.kind,target=required(b.targetId,'Сообщение',100),reason=required(b.reason,'Причина жалобы',1000);let roomId='';
 if(kind==='ai'){
  if(!await one(s.db,"SELECT id FROM messages WHERE id=? AND user_id=? AND scope=? AND sender='assistant'",target,s.userId,role))throw new DomainError('Ответ недоступен.',403);
 }else if(kind==='message'){
  const {room}=await authorisedRoom(s,role,b);roomId=room.id;
  if(!await one(s.db,'SELECT seq FROM discussion_messages WHERE seq=? AND room_id=?',target,roomId))throw new DomainError('Сообщение недоступно.',403);
 }else throw new DomainError('Выберите тип сообщения.');
 const previous=await one(s.db,'SELECT id FROM content_reports WHERE user_id=? AND role=? AND target_kind=? AND target_id=? AND room_id=?',s.userId,role,kind,target,roomId);if(previous)return {id:previous.id,message:'Жалоба уже зарегистрирована.'};
 const count=await one(s.db,'SELECT COUNT(*) n FROM content_reports WHERE user_id=? AND created_at>?',s.userId,epoch()-3600);if(count!.n>=20)throw new DomainError('Слишком много жалоб. Повторите позже.',429);
 const id=uuid();await q(s.db,'INSERT OR IGNORE INTO content_reports(id,user_id,role,target_kind,target_id,room_id,reason,created_at) VALUES (?,?,?,?,?,?,?,?)',id,s.userId,role,kind,target,roomId,reason,epoch()).run();return {message:'Жалоба отправлена администратору. Ответ придёт в уведомления.'};
}
