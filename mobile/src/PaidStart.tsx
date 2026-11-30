import React,{useEffect,useRef,useState} from 'react';
import {AppState,Image,Modal,Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import {dateText,plural,t} from '../../lib/i18n';
import {request} from './api';
import {menuIcons,type MenuIcon} from './AccountRows';
import {isEntryCovered} from './loading';
import {isPasskeyOfferOpen} from './PasskeyOffer';
import {isRoleIntroOpen} from './RoleIntro';
import {deskSheet,useDesk} from './desk';
import {C,type} from './styles';
import {T} from './tokens';

// «Начало оплаты» (2026-11-30): the end of the free days («14 дней бесплатно», lib/autopilot-plans.ts freeStart) said
// once, by a sheet that opens by itself. Three days before: what is free now, the day the fee starts, when the card is
// charged. On the day and the next two weeks, if it was not seen yet: the fee has started. As the trial pages of Mesh,
// Mimo and N26 in Mobbin: one line icon per step on a thin line, the date in bold, one grey line; one dark button.
// The server sends the same as a notice (sweepPaidStart). Only while the service takes money: freeUntil is null otherwise.
type Stage='soon'|'start';
type Shown={stage:Stage;role:'owner'|'cleaner';until:number;fee:string;card:string;test:boolean;go?:()=>void};
const DAY=86400,SOON=3*DAY,LATE=14*DAY;
// No break inside a sum or a date: «15 000 ₸» and «3 декабря» stay on one line.
const money=(n:number)=>new Intl.NumberFormat('ru-RU').format(n||0).replace(/\s/g,'\u00a0')+'\u00a0₸';
const percent=(bp:number)=>String(bp/100).replace('.',',')+'%';
const day=(at:number)=>dateText(at*1000,{timeZone:'Asia/Qyzylorda',day:'numeric',month:'long'}).replace(/ /g,'\u00a0');

/** Which sheet is due at `at` for free days ending at `until`; null when none. */
export function paidStage(until:number|null|undefined,at:number):Stage|null{
 if(!until)return null;
 const left=until-at;
 return left>0&&left<=SOON?'soon':left<=0&&-left<LATE?'start':null;
}

/** The server's notice of the same (lib/autopilot-plans.ts sweepPaidStart): a tap opens «Оплата услуг». */
export const paidStartNotice=(dedupe:unknown)=>/^(owner|cleaner):paid-(soon|start):/.test(String(dedupe||''));

const browserStore=()=>{try{return globalThis.localStorage??null;}catch{return null;}};
const keyOf=(user:string,role:string,stage:Stage,until:number)=>('paidstart.'+user+'.'+role+'.'+stage+'.'+until).replace(/[^\w.-]/g,'_');
async function seen(key:string){try{return (Platform.OS==='web'?browserStore()?.getItem(key):await SecureStore.getItemAsync(key))==='1';}catch{return true;}}
async function remember(key:string){try{if(Platform.OS==='web')browserStore()?.setItem(key,'1');else await SecureStore.setItemAsync(key,'1');}catch{/* Not kept: it may show once more. */}}

let show:((v:Shown)=>void)|null=null,open=false;
export const isPaidStartOpen=()=>open;

// On the map of the owner or the performer, after the splash, the terms, the passkey offer and the clips of the role;
// again when the app comes back to the screen (the day may have come while it slept).
export function usePaidStart(role:string|null,userId:string,hold:boolean,onBilling:()=>void){
 const billing=useRef(onBilling);billing.current=onBilling;
 useEffect(()=>{
  if((role!=='owner'&&role!=='cleaner')||!userId||hold)return;
  let on=true,timer:ReturnType<typeof setTimeout>|undefined,busy=false;
  const check=async()=>{
   if(!on||busy)return;
   if(isEntryCovered()||isPasskeyOfferOpen()||isRoleIntroOpen()||open){timer=setTimeout(()=>void check(),2000);return;}
   busy=true;
   try{
    const plan=await request('/api/operations/autopilot/state',undefined,undefined,undefined,role).catch(()=>null);
    const until=Number(plan?.billing?.freeUntil)||0,stage=paidStage(until,Date.now()/1000);
    if(!on||!stage)return;
    const key=keyOf(userId,role,stage,until);if(await seen(key))return;
    const bill=await request('/api/operations/service-billing/state',undefined,undefined,undefined,role).catch(()=>null);
    if(!on)return;
    const r=bill?.rates||{};
    const fee=role==='owner'?(Number(r.ownerMax??15000)>0?t('{rate} с заселения гостя, не больше {max}',{rate:percent(Number(r.owner??400)),max:money(Number(r.ownerMax??15000))}):t('{rate} с заселения гостя',{rate:percent(Number(r.owner??400))})):t('{rate} с каждой уборки через приложение',{rate:percent(Number(r.cleaner??500))});
    await remember(key);
    if(on)show?.({stage,role,until,fee,card:bill?.card?.mask||'',test:!!bill?.test,go:()=>billing.current()});
   }finally{busy=false;}
  };
  timer=setTimeout(()=>void check(),2500);
  const sub=AppState.addEventListener('change',s=>{if(s==='active'){if(timer)clearTimeout(timer);timer=setTimeout(()=>void check(),1500);}});
  return()=>{on=false;if(timer)clearTimeout(timer);sub.remove();};
 },[role,userId,hold]);
}

function Step({icon,title,text,last,done}:{icon:MenuIcon;title:string;text:string;last?:boolean;done?:boolean}){
 return <View style={p.step}>
  <View style={p.rail}><View style={[p.ring,done&&p.ringDone]}><Image source={menuIcons[icon]} style={[p.icon,done&&{tintColor:C.muted}]}/></View>{!last&&<View style={p.line}/>}</View>
  <View style={p.words}><Text style={[p.stepTitle,done&&{color:C.muted}]}>{title}</Text><Text style={p.stepText}>{text}</Text></View>
 </View>;
}

export function PaidStartView({v,onBilling,onClose}:{v:Shown;onBilling:()=>void;onClose:()=>void}){
 const soon=v.stage==='soon',left=Math.max(1,Math.ceil((v.until-Date.now()/1000)/DAY)),date=day(v.until),owner=v.role==='owner';
 const title=soon?t('Бесплатный период до {date}',{date}):t('Бесплатный период закончился');
 const lead=soon?t('{left}. Потом сервис берёт плату только за результат.',{left:plural(left,['Остался {n} день','Осталось {n} дня','Осталось {n} дней'],['{n} day left','{n} days left'],'{n} күн қалды').replace('{n}',String(left))}):t('С {date} сервис берёт плату только за результат.',{date});
 const charge=v.card?t('С карты {card} за прошлую неделю. Сумма видна заранее в «Оплате услуг».',{card:v.card}):t('С привязанной карты за прошлую неделю. Сумма видна заранее в «Оплате услуг».');
 return <View style={p.body}>
  <Text accessibilityRole="header" style={p.title}>{title}</Text>
  <Text style={p.lead}>{lead}</Text>
  <View style={p.steps}>
   {soon?<Step icon="check" title={t('Сейчас')} text={owner?t('Заселения без комиссии.'):t('Уборки без комиссии.')}/>:<Step done icon="check" title={t('До {date}',{date})} text={t('Бесплатно.')}/>}
   <Step icon="wallet" title={soon?date:t('С {date}',{date})} text={v.fee.charAt(0).toUpperCase()+v.fee.slice(1)+'. '+(owner?t('«Автопилот», ИИ и подбор исполнителя входят.'):t('«Автопилот» входит.'))}/>
   <Step last icon="calendar" title={t('По понедельникам')} text={charge}/>
  </View>
  <Text style={p.note}>{owner?t('Без заселений платить нечего. Оплату от гостей получаете вы сами.'):t('Без уборок платить нечего. Оплату за уборки получаете вы сами.')}{v.test?' '+t('Пока банк не подключён, списания тестовые.'):''}</Text>
  {v.card?<>
   <Pressable accessibilityRole="button" onPress={onClose} style={({pressed})=>[p.main,pressed&&p.dim]}><Text style={p.mainText}>{t('Понятно')}</Text></Pressable>
   <Pressable accessibilityRole="button" onPress={onBilling} style={p.skip}><Text style={p.skipText}>{t('Оплата услуг')}</Text></Pressable>
  </>:<>
   <Pressable accessibilityRole="button" onPress={onBilling} style={({pressed})=>[p.main,pressed&&p.dim]}><Text style={p.mainText}>{t('Привязать карту')}</Text></Pressable>
   <Pressable accessibilityRole="button" onPress={onClose} style={p.skip}><Text style={p.skipText}>{t('Позже')}</Text></Pressable>
  </>}
 </View>;
}

export function PaidStartHost(){
 const desk=useDesk(),[v,setV]=useState<Shown|null>(null);
 useEffect(()=>{show=setV;return()=>{show=null;};},[]);
 useEffect(()=>{open=!!v;},[v]);
 const close=()=>setV(null);
 return <Modal visible={!!v} transparent animationType="slide" onRequestClose={close}>
  <Pressable accessibilityLabel={t('Закрыть')} onPress={close} style={p.shade}/>
  <View style={[p.sheet,desk&&deskSheet]} accessibilityViewIsModal>
   {!!v&&<PaidStartView v={v} onClose={close} onBilling={()=>{const go=v.go;close();go?.();}}/>}
  </View>
 </Modal>;
}

const p=StyleSheet.create({
 shade:{flex:1,backgroundColor:'rgba(33,32,28,0.32)'},
 sheet:{paddingHorizontal:24,paddingTop:28,paddingBottom:36,borderTopLeftRadius:T.radius.xl,borderTopRightRadius:T.radius.xl,backgroundColor:C.surface},
 body:{gap:4},
 title:{...type.title,color:C.ink,fontWeight:'600',letterSpacing:-.3},
 lead:{...type.label,color:C.muted,marginBottom:16},
 steps:{marginBottom:8},
 step:{flexDirection:'row',gap:12},
 rail:{width:36,alignItems:'center'},
 ring:{width:36,height:36,borderRadius:T.radius.full,borderWidth:1,borderColor:C.lineStrong,alignItems:'center',justifyContent:'center',backgroundColor:C.surface},
 ringDone:{borderColor:C.line,backgroundColor:C.surfaceAlt},
 icon:{width:18,height:18,tintColor:C.ink},
 line:{flex:1,width:1,minHeight:16,backgroundColor:C.lineStrong},
 words:{flex:1,paddingTop:8,paddingBottom:16,gap:2},
 stepTitle:{...type.body,color:C.ink,fontWeight:'600'},
 stepText:{...type.label,color:C.inkSoft},
 note:{...type.caption,color:C.muted},
 main:{alignSelf:'stretch',minHeight:56,marginTop:20,borderRadius:T.radius.full,alignItems:'center',justifyContent:'center',backgroundColor:C.accent},
 mainText:{...type.body,color:C.surface,fontWeight:'600'},
 skip:{alignSelf:'stretch',minHeight:T.control.touch,marginTop:4,alignItems:'center',justifyContent:'center'},
 skipText:{...type.label,color:C.ink,fontWeight:'600'},
 dim:{opacity:.6},
});
