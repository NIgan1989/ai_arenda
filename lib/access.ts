import { DomainError, roles, type Role } from './domain';

export const roleNames:Record<Role,string>={guest:'Гость',owner:'Владелец',cleaner:'Исполнитель уборки'};
export const rolePages:Record<Role,{id:string;title:string;intent:string}[]>={
  guest:[{id:'map',title:'Поиск',intent:'workspace'},{id:'catalog',title:'Каталог',intent:'properties'},{id:'bookings',title:'Мои брони',intent:'bookings'},{id:'calendar',title:'Календарь',intent:'calendar'},{id:'chats',title:'Чаты',intent:'chats'},{id:'operations',title:'Управление',intent:'operations'},{id:'account',title:'Аккаунт',intent:'account'}],
  owner:[{id:'map',title:'Карта',intent:'workspace'},{id:'properties',title:'Мои объекты',intent:'own-properties'},{id:'bookings',title:'Заявки',intent:'owner-bookings'},{id:'cleaning',title:'Уборки',intent:'owner-jobs'},{id:'calendar',title:'Календарь',intent:'calendar'},{id:'chats',title:'Чаты',intent:'chats'},{id:'operations',title:'Управление',intent:'operations'},{id:'account',title:'Аккаунт',intent:'account'}],
  cleaner:[{id:'map',title:'Карта',intent:'workspace'},{id:'jobs',title:'Найти задания',intent:'jobs'},{id:'assignments',title:'Мои задания',intent:'my-jobs'},{id:'calendar',title:'Календарь',intent:'calendar'},{id:'chats',title:'Чаты',intent:'chats'},{id:'operations',title:'Управление',intent:'operations'},{id:'account',title:'Аккаунт',intent:'account'}],
};
export function parseRole(value:unknown):Role{
  if(!roles.includes(value as Role))throw new DomainError('Сначала выберите роль на экране входа.',403);
  return value as Role;
}
export function intentRole(intent:string):Role|null{
  if(intent.startsWith('book:')||['properties','bookings'].includes(intent))return 'guest';
  if(intent.startsWith('job:')||['property','own-properties','owner-bookings','owner-jobs','job'].includes(intent))return 'owner';
  if(['jobs','my-jobs','cleaner-profile'].includes(intent))return 'cleaner';
  return null;
}
export function commandRole(path:string,body:Record<string,any>):Role[]|null{
  if(path==='profile'||path==='demo'||path==='notifications')return null;
  if(path==='listings'||path.startsWith('listings/')||(path==='media'&&body.kind==='property'))return ['owner'];
  // Уборку своего жилья заказывает только владелец (решение 2026-11-18): у гостя этого входа нет.
  if(path==='home-cleaning')return ['owner'];
  if(path==='quote'||path==='bookings'||path==='service-slots')return ['guest'];
  if(path==='properties'||path.startsWith('properties/')||path==='jobs')return ['owner'];
  if(path.startsWith('bookings/'))return ['confirm','reject','paid','deposit_received','checkin','checkout','dispute_checkout','record_deposit_return','record_refund','keep_deposit','no_show'].includes(body.action)?['owner']:['report_checkout','report_checkin','report_late','door_help','address_accept'].includes(body.action)?['guest']:['owner','guest'];
  if(path.startsWith('jobs/'))return ['apply','withdraw','start','submit','vacant','at_door','guest_here','late','on_way','arrived','payment_received'].includes(body.action)?['cleaner']:['issue','extend','release'].includes(body.action)?['owner','cleaner']:['owner'];
  return null;
}
