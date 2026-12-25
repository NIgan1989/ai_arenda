type Row=Record<string,any>;
// Q-731: an open appeal of the guest on the owner's own booking («горячей воды нет»). The owner sees it in «Нужны вы»
// and answers it from the booking, until the answer is written into the appeal (lib/service.ts issueWrite appends
// «Ответ второй стороны (владелец, …)»): then it is the administrator's to decide.
export const ownerAnswered=(issue:Row)=>/Ответ второй стороны \(владелец/.test(String(issue?.description||''));
export const issueText=(issue:Row)=>String(issue?.description||'').split('\n')[0].slice(0,200);
export function guestIssues(issues:Row[]|undefined,bookings:Row[]|undefined,ownerId:string):{issue:Row;booking:Row}[]{
 const out:{issue:Row;booking:Row}[]=[];
 for(const issue of issues||[]){
  if(issue.status!=='open'||issue.entity_kind!=='booking'||issue.opened_role!=='guest'||issue.opened_by===ownerId||ownerAnswered(issue))continue;
  const booking=(bookings||[]).find(b=>b.id===issue.entity_id&&b.owner_id===ownerId);
  if(booking&&!out.some(x=>x.booking.id===booking.id))out.push({issue,booking});
 }
 return out;
}
