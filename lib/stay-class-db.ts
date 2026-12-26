import {DomainError,required} from './domain';
import type {RentalService} from './service';
import type {AIConfig} from './ai';
import {askModelJSON,modelReady} from './ai-json';
import {mediaData} from './media-store';
import {one,rows,q,uuid,epoch,type Row} from './operation-core';
import {amenities as AMENITIES} from './listings';
import {leadOf} from './room-units';
import {RENOVATIONS,STAY_CLASSES,classLabel,classOfRow,hasClass,isStayClass,suggestClass,type Renovation} from './stay-class';

// The class of a place to stay on the server (lib/stay-class.ts): the AI's guess while the owner adds a place, the
// owner's choice, and an administrator's correction. Every change is written to the audit log.

// The model looks at no more than three of the owner's own photos, at low detail, and says only the renovation:
// the class itself is decided by the rules, so the model cannot raise a place above what its space and amenities allow.
const PHOTOS_LOOKED=3;
const renovationSchema={type:'object',properties:{renovation:{type:['string','null'],enum:[...RENOVATIONS,null],description:'old — старый или советский ремонт, ordinary — обычный, good — свежий современный ремонт, designer — дизайнерский, дорогие материалы. null, если по фото не понять.'}},required:['renovation'],additionalProperties:false};
const renovationInstructions='Ты смотришь фото жилья, которое сдают посуточно в Казахстане, и оцениваешь только ремонт и состояние интерьера. Ничего не придумывай: если на фото не интерьер или не понять, ответь null.';

async function photoRenovation(s:RentalService,ids:string[],config:AIConfig&{BUCKET?:R2Bucket}):Promise<Renovation|null>{
 if(!ids.length||!modelReady(config))return null;
 const media=await rows(s.db,`SELECT id,data,object_key FROM media WHERE kind='property' AND user_id=? AND id IN (SELECT value FROM json_each(?))`,s.userId,JSON.stringify(ids.slice(0,PHOTOS_LOOKED)));
 const images:string[]=[];
 for(const m of media){try{images.push(await mediaData(m,config.BUCKET));}catch{/* a photo the storage cannot give is skipped */}}
 if(!images.length)return null;
 const answer=await askModelJSON(s.db,s.userId,config,{name:'stay_renovation',instructions:renovationInstructions,schema:renovationSchema,maxTokens:60,timeoutMs:20000,
  // A low-detail picture is a fixed small number of tokens: the AI budget counts it, not the size of the file.
  budgetBytes:2000+images.length*1000,
  input:[{role:'user',content:[{type:'input_text',text:'Какой здесь ремонт?'},...images.map(image_url=>({type:'input_image',image_url,detail:'low'}))]}]});
 const v=answer?.renovation;
 return (RENOVATIONS as readonly string[]).includes(v)?v as Renovation:null;
}

/** «Класс» while the owner adds a place: the rules from the facts, the photos when the model may look at them. */
export async function guessStayClass(s:RentalService,body:Row,config:AIConfig&{BUCKET?:R2Bucket}={}){
 await s.requireRole('owner');
 const type=String(body.type||'apartment');
 if(!hasClass(type))return {stayClass:null,reasons:[],from:'rules'};
 const ids=Array.isArray(body.photos)?body.photos.filter((v:unknown)=>typeof v==='string'&&/^[\w-]{1,100}$/.test(v as string)).slice(0,8):[];
 const facts={type,area:Number(body.area)||0,capacity:Number(body.capacity)||1,rooms:Number(body.rooms)||1,
  amenities:Array.isArray(body.amenities)?body.amenities.filter((a:unknown)=>typeof a==='string'&&Object.hasOwn(AMENITIES,a as string)):[],
  text:String(body.text||'').slice(0,2500)};
 let photos:Renovation|null=null;
 try{photos=await photoRenovation(s,ids,config);}catch{/* the rules' guess stays */}
 return suggestClass({...facts,photos});
}

// Who may set the class: the owner of the place ('owner', or 'ai' when he keeps the AI's guess) or a platform administrator.
async function writeClass(s:RentalService,asked:string,stayClass:unknown,by:'ai'|'owner'|'admin',restore?:'ai'|'owner'|'estimate',undo=false){
 // Rooms of one type (lib/room-units.ts) copy their card: the class is set on the card and on every room of it at once.
 const propertyId=await leadOf(s.db,asked);
 if(!isStayClass(stayClass))throw new DomainError('Выберите класс: '+STAY_CLASSES.length+' варианта.');
 const p=await one(s.db,"SELECT p.id,p.owner_id,p.title,p.stay_class,p.stay_class_by,json_extract(d.details,'$.type') type FROM properties p LEFT JOIN property_details d ON d.property_id=p.id WHERE p.id=? AND p.archived_at IS NULL",propertyId);
 if(!p||(by!=='admin'&&p.owner_id!==s.userId))throw new DomainError('Жильё не найдено.',404);
 if(!hasClass(p.type||'apartment'))throw new DomainError('Класс есть только у жилья, не у бани и не у зала.');
 if(p.stay_class_by==='admin'&&by!=='admin')throw new DomainError('Класс поправил администратор сервиса. Если не согласны, напишите ИИ-администратору.',409);
 if(!undo&&p.stay_class===stayClass&&p.stay_class_by===by)return {stayClass,by};
 await s.db.batch([
  // An administrator's «Отменить» (Q-537) puts back who had set the class before him, so the owner may change it again.
  q(s.db,'UPDATE properties SET stay_class=?,stay_class_by=? WHERE id=? OR id IN (SELECT property_id FROM room_units WHERE lead_id=?)',restore==='estimate'?null:stayClass,restore==='estimate'?null:restore||by,propertyId,propertyId),
  q(s.db,'INSERT INTO audit_events VALUES (?,?,?,?,?)',uuid(),s.userId,propertyId,JSON.stringify({action:'property.class',from:p.stay_class||null,fromBy:p.stay_class_by||null,to:stayClass,by:restore||by}),epoch()),
  // Q-537: the owner learns at once that an administrator changed the class of his place, and how to dispute it.
  ...(by==='admin'&&p.owner_id?[q(s.db,'INSERT OR IGNORE INTO notifications(id,user_id,body,dedupe,read,created_at) VALUES (?,?,?,?,0,?)',uuid(),p.owner_id,
   undo?'Администратор сервиса вернул прежний класс «'+p.title+'»'+(restore==='estimate'?' по оценке сервиса.':': '+classLabel(stayClass)+'.')
    :'Администратор сервиса изменил класс «'+p.title+'»: '+(classLabel(p.stay_class)||'без класса')+' → '+classLabel(stayClass)+'. Класс влияет на то, рядом с каким жильём вас показывают гостям. Не согласны — напишите в «Помощь».',
   'owner:class:'+propertyId+':'+epoch(),epoch())]:[]),
 ]);
 return {stayClass,by:restore||by};
}

/** The owner keeps the AI's class ('ai') or chooses his own ('owner'). An administrator's class is changed only by him. */
export async function setStayClass(s:RentalService,body:Row){
 await s.requireRole('owner');
 const propertyId=required(body.propertyId,'Жильё',100),by=body.by==='ai'?'ai':'owner';
 return writeClass(s,propertyId,body.stayClass,by);
}

/** «Классы жилья» for the platform administrator: the published places of a city with their class and who set it. */
export async function adminClassList(s:RentalService,params:Row){
 // The administrator's own city by default (the pilot is one city); ?city= names another, ?city=* every city.
 const asked=String(params.city||'').trim().slice(0,80),city=asked==='*'?'':asked||String((await s.profile())?.city||'');
 // Q-536: a search by the title (instr, not LIKE: D1 caps a LIKE pattern at 50 bytes), as typed, lower and capitalised —
 // SQLite's lower() leaves Cyrillic as it is. Q-787: the name of a city finds its places too («Экибастуз»).
 const text=String(params.q||'').trim().slice(0,60),find=[text,text,text.toLocaleLowerCase('ru'),text.charAt(0).toLocaleUpperCase('ru')+text.slice(1)];
 const list=await rows(s.db,`SELECT p.id,p.title,p.city,p.district,p.price,p.rooms,p.capacity,p.description,p.stay_class,p.stay_class_by,d.details FROM properties p LEFT JOIN property_details d ON d.property_id=p.id
  WHERE p.published=1 AND p.archived_at IS NULL AND p.demo_owner IS NULL AND NOT EXISTS(SELECT 1 FROM room_units u WHERE u.property_id=p.id) AND (?='' OR p.city=?) AND (?='' OR instr(p.title,?)>0 OR instr(p.title,?)>0 OR instr(p.title,?)>0 OR instr(p.city,?)>0) ORDER BY CASE WHEN p.stay_class_by='admin' THEN 1 ELSE 0 END,p.created_at DESC LIMIT 100`,city,city,...find,find[3]);
 const items=list.filter(p=>hasClass(JSON.parse(p.details||'{}').type||'apartment')).map(p=>({id:p.id,title:p.title,city:p.city,district:p.district,price:Number(p.price)||0,stayClass:classOfRow(p),by:p.stay_class_by||'estimate',
  // The rules' own estimate (board D-029): a class set by the owner that the estimate does not share is «спорный».
  estimate:classOfRow({...p,stay_class:null})}));
 // «Цена выше класса» (board D-029): over one and a half times the median price of the same class in the same city,
 // counted when the class has at least three places there to compare with.
 const median=(v:number[])=>{const a=[...v].sort((x,y)=>x-y),m=a.length>>1;return a.length%2?a[m]:(a[m-1]+a[m])/2;};
 // The groups are counted over every published place of the city, not only the hundred shown (Codex PR #392).
 const all=await rows(s.db,`SELECT p.city,p.price,p.rooms,p.capacity,p.description,p.stay_class,d.details FROM properties p LEFT JOIN property_details d ON d.property_id=p.id
  WHERE p.published=1 AND p.archived_at IS NULL AND p.demo_owner IS NULL AND NOT EXISTS(SELECT 1 FROM room_units u WHERE u.property_id=p.id) AND (?='' OR p.city=?) LIMIT 5000`,city,city);
 const groups=new Map<string,number[]>();for(const r of all){const c=hasClass(JSON.parse(r.details||'{}').type||'apartment')?classOfRow(r):null,price=Number(r.price)||0;if(!c||!price)continue;const k=r.city+'|'+c;groups.set(k,[...(groups.get(k)||[]),price]);}
 // Q-536: the cities with their published places, to switch between them, and how many places the shown hundred cut.
 // Q-787: «Все города · N» counts every city, not the sum of the chips; the city shown (the administrator's own by default)
 // is always a chip and comes first, then the largest ones.
 const counted=await rows(s.db,`SELECT p.city,COUNT(*) n FROM properties p WHERE p.published=1 AND p.archived_at IS NULL AND p.demo_owner IS NULL AND p.city<>'' AND NOT EXISTS(SELECT 1 FROM room_units u WHERE u.property_id=p.id) GROUP BY p.city ORDER BY n DESC,p.city`);
 const allCities=counted.map(c=>({city:String(c.city),n:Number(c.n)})),own=allCities.find(c=>c.city===city);
 const cities=[...(own?[own]:[]),...allCities.filter(c=>c.city!==city).slice(0,own?29:30)];
 const everywhere=allCities.reduce((n,c)=>n+c.n,0),cityCount=allCities.length;
 const total=Number((await one(s.db,`SELECT COUNT(*) n FROM properties p WHERE p.published=1 AND p.archived_at IS NULL AND p.demo_owner IS NULL AND NOT EXISTS(SELECT 1 FROM room_units u WHERE u.property_id=p.id) AND (?='' OR p.city=?) AND (?='' OR instr(p.title,?)>0 OR instr(p.title,?)>0 OR instr(p.title,?)>0 OR instr(p.city,?)>0)`,city,city,...find,find[3]))?.n)||0;
 return {city:city||'*',cities,everywhere,cityCount,total,shown:list.length,items:items.map(p=>{const g=p.stayClass?groups.get(p.city+'|'+p.stayClass)||[]:[],m=g.length>=3?median(g):0;return {...p,pricey:!!m&&p.price>m*1.5,classMedian:m?Math.round(m):0};})};
}
export async function adminSetClass(s:RentalService,body:Row){
 return writeClass(s,required(body.propertyId,'Жильё',100),body.stayClass,'admin');
}
/** Q-537: «Отменить» right after an administrator's change: the class and who set it come back from the audit log. */
export async function adminUndoClass(s:RentalService,body:Row){
 const propertyId=await leadOf(s.db,required(body.propertyId,'Жильё',100));
 const last=await one(s.db,"SELECT actor_id,action FROM audit_events WHERE entity_id=? AND (CASE WHEN json_valid(action) THEN json_extract(action,'$.action') END)='property.class' ORDER BY created_at DESC,rowid DESC LIMIT 1",propertyId);
 const d=last?JSON.parse(String(last.action||'{}')):{};
 if(!last||last.actor_id!==s.userId||d.by!=='admin')throw new DomainError('Отменить можно только своё последнее изменение класса.',409);
 const fromBy=d.fromBy==='ai'||d.fromBy==='owner'||d.fromBy==='admin'?d.fromBy:'estimate';
 if(fromBy!=='estimate'&&!isStayClass(d.from))throw new DomainError('Прежний класс не сохранился.',409);
 const back=await writeClass(s,propertyId,fromBy==='estimate'?(isStayClass(d.from)?d.from:STAY_CLASSES[0]):d.from,'admin',fromBy==='admin'?undefined:fromBy,true);
 return {...back,stayClass:fromBy==='estimate'?null:back.stayClass};
}
