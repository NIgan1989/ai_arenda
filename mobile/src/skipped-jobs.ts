import {Platform} from 'react-native';
import * as SecureStore from 'expo-secure-store';
// «Пропустить» on the card «Новое задание» is kept on the phone (cleaner audit 2026-12-02: it lived only in the screen's
// memory, and a skipped job came back after every restart). Per account; the newest 60 ids are enough.
const key=(user:string)=>'aiarenda.skipped.'+user.replace(/[^\w.-]/g,'_');
const browser=()=>{try{return globalThis.localStorage??null;}catch{return null;}};
export async function readSkipped(user:string):Promise<string[]>{
 if(!user)return [];
 try{const raw=Platform.OS==='web'?browser()?.getItem(key(user)):await SecureStore.getItemAsync(key(user));const list=JSON.parse(raw||'[]');return Array.isArray(list)?list.filter(v=>typeof v==='string'):[];}catch{return [];}
}
export async function saveSkipped(user:string,ids:string[]){
 if(!user)return;
 const value=JSON.stringify(ids.slice(-60));
 try{if(Platform.OS==='web')browser()?.setItem(key(user),value);else await SecureStore.setItemAsync(key(user),value);}catch{/* Not kept: the job may be offered once more. */}
}
