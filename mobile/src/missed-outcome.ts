// Q-945: the toast of a refused or expired request that came while the app was closed is shown once per notice,
// across restarts too (src/PaidStart.tsx keeps its sheet the same way).
import {Platform} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import {missedOutcome} from '../../lib/notice-feed';
type Row=Record<string,any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const browserStore=()=>{try{return globalThis.localStorage??null;}catch{return null;}};
const keyOf=(id:string)=>('missed.'+id).replace(/[^\w.-]/g,'_');
async function seen(key:string){try{return (Platform.OS==='web'?browserStore()?.getItem(key):await SecureStore.getItemAsync(key))==='1';}catch{return true;}}
async function remember(key:string){try{if(Platform.OS==='web')browserStore()?.setItem(key,'1');else await SecureStore.setItemAsync(key,'1');}catch{/* Not kept: it may show once more. */}}

/** The notice to show as the toast on opening, or null; remembered as shown. */
export async function missedOnOpen(state:Row|null|undefined,role:string):Promise<Row|null>{
 if(role!=='guest'||!state)return null;
 const now=Number(state.serverTime)||Math.floor(Date.now()/1000),notice=missedOutcome(state.notifications as Row[],now);
 if(!notice)return null;
 const key=keyOf(String(notice.id));if(await seen(key))return null;
 await remember(key);return notice;
}
