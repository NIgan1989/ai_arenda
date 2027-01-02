import {kindCategory} from './listings';

// «Условия» of a cleaner (concept «Условия как фильтр», 2026-11-30): what cleanings the cleaner wants. The same check
// runs on the server, where the autopilot takes a cleaning by itself (lib/autopilot-plans.ts autopilotFits), and in the
// app, where it dims the jobs on the map and in «Рядом» that do not fit. An empty list of kinds means every kind.
export const TERM_KINDS=['stay','home','bath','venue'] as const;
export type TermKind=typeof TERM_KINDS[number];
export const TERM_RADII=[0,3,5,10] as const;
/** Up to this many rooms a place is «до 2 комнат»; a place without a number of rooms fits either size. */
export const SMALL_ROOMS=2;
export const SIZE_SMALL=1,SIZE_LARGE=2,SIZE_ANY=3;
const ZONE=5*3600,DAY=86400;

export type CleanerTerms={radiusKm:number;home:{longitude:number;latitude:number}|null;kinds:string[];sizes:number;days:number;fromMinute:number;toMinute:number;minFee:number};
export type TermJob={fee?:unknown;start?:unknown;end?:unknown;type?:string;rooms?:unknown;point?:{longitude:number;latitude:number}|null};

/** The kind of a place as a cleaner chooses it: a home to live in, a private home to clean, a bath, any other venue. */
export const termKind=(type?:string):TermKind=>type==='home'?'home':kindCategory(type)==='stay'?'stay':kindCategory(type)==='bath'?'bath':'venue';

/** Kilometres between two points on the ground (haversine). */
export function kmBetween(a:{longitude:number;latitude:number},b:{longitude:number;latitude:number}){
 const rad=Math.PI/180,dLat=(b.latitude-a.latitude)*rad,dLon=(b.longitude-a.longitude)*rad;
 const s=Math.sin(dLat/2)**2+Math.cos(a.latitude*rad)*Math.cos(b.latitude*rad)*Math.sin(dLon/2)**2;
 return 12742*Math.asin(Math.min(1,Math.sqrt(s)));
}

/** The place itself: its kind, its size and how far it is. A distance is promised only for a place with a point. */
export function placeFits(terms:Pick<CleanerTerms,'radiusKm'|'home'|'kinds'|'sizes'>,job:TermJob){
 if(terms.kinds.length&&!terms.kinds.includes(termKind(job.type)))return false;
 const rooms=Number(job.rooms)||0;
 if(terms.sizes!==SIZE_ANY&&rooms>0&&!(terms.sizes&(rooms<=SMALL_ROOMS?SIZE_SMALL:SIZE_LARGE)))return false;
 if(terms.radiusKm>0){if(!terms.home||!job.point)return false;if(kmBetween(terms.home,job.point)>terms.radiusKm)return false;}
 return true;
}

/** Everything a cleaner chose but the load of the day and the owner, which only the server knows. */
export function termsFit(terms:CleanerTerms,job:TermJob){
 if(!placeFits(terms,job))return false;
 if(Number(job.fee)<terms.minFee)return false;
 const start=Number(job.start),end=Number(job.end),day=(t:number)=>Math.floor((t+ZONE)/DAY),minute=(t:number)=>Math.floor(((t+ZONE)%DAY)/60);
 if(!(terms.days>>((day(start)+3)%7)&1))return false;
 const from=minute(start),to=day(end-1)===day(start)?minute(end-1)+1:1441,allDay=terms.fromMinute<=0&&terms.toMinute>=1440;
 return allDay||(from>=terms.fromMinute&&(to<=terms.toMinute||nightTail(terms.toMinute,start,end)));
}
/** Q-1005: hours up to 24:00 («Ночь») take a cleaning that starts in them and runs past midnight, until 06:00. */
export function nightTail(toMinute:number,start:number,end:number){
 const day=(t:number)=>Math.floor((t+ZONE)/DAY),minute=(t:number)=>Math.floor(((t+ZONE)%DAY)/60);
 return toMinute>=1440&&day(end-1)===day(start)+1&&minute(end-1)<360;
}
