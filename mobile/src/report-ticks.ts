import {Platform} from 'react-native';
import * as SecureStore from 'expo-secure-store';
// Q-044: the ticks of the cleaning report are kept on the phone by the id of the cleaning, so a restart of the app
// (the phone unloaded it during a two-hour cleaning) does not bring «Чек-лист · 0 из 4» back. One small key per cleaning.
const key=(jobId:string)=>'aiarenda.ticks.'+jobId.replace(/[^\w.-]/g,'_').slice(0,80);
const browser=()=>{try{return globalThis.localStorage??null;}catch{return null;}};
// The list itself is part of the check: a changed checklist starts again from nothing.
export function ticksSign(items:string[]){let h=0;for(const ch of items.join('|'))h=(h*31+ch.charCodeAt(0))|0;return items.length+':'+(h>>>0).toString(36);}
export function ticksFrom(raw:string|null|undefined,items:string[]):boolean[]|null{
 try{const v=JSON.parse(raw||'null');if(!v||v.s!==ticksSign(items)||!Array.isArray(v.t)||v.t.length!==items.length)return null;return v.t.map((x:unknown)=>x===true);}catch{return null;}
}
export async function readTicks(jobId:string,items:string[]):Promise<boolean[]|null>{
 if(!jobId)return null;
 try{return ticksFrom(Platform.OS==='web'?browser()?.getItem(key(jobId)):await SecureStore.getItemAsync(key(jobId)),items);}catch{return null;}
}
export async function saveTicks(jobId:string,items:string[],ticks:boolean[]){
 if(!jobId)return;
 const value=JSON.stringify({s:ticksSign(items),t:ticks.map(Boolean)});
 try{if(Platform.OS==='web')browser()?.setItem(key(jobId),value);else await SecureStore.setItemAsync(key(jobId),value);}catch{/* Not kept: the ticks live while the app is open. */}
}
