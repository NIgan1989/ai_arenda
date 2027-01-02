import {dateText,forms,t} from '../../lib/i18n';
import React,{useEffect,useState} from 'react';
import {ThinkingLine} from './Thinking';
import {Image,Pressable,Share,StyleSheet,Text,TextInput,View} from 'react-native';
import {C,type} from './styles';
import {T} from './tokens';
import {API_URL,request} from './api';
import {menuIcons} from './AccountRows';
import {regularBenefits,regularSince} from '../../lib/regular-cleaner-text';
import {EditButton,EditNote,EditRow,EditSheet,editStyles as e,type EditMenuItem} from './EditSheet';
type Row=Record<string,any>;
const R=T.radius;
// The three gains named when «Что даёт закрепление» opens: short titles only, the long texts stay on the site.
const SHORT=['first','backup','proof'];
// D-101: without anyone to pin, each gain is a row with its icon and one short line.
const GAIN:Record<string,{icon:'zap'|'shield'|'camera';line:string}>={first:{icon:'zap',line:'15 минут на ответ, потом другим'},backup:{icon:'shield',line:'ИИ сам предложит уборку другому'},proof:{icon:'camera',line:'Отчёт с фото хранится в сервисе'}};
// The number as on the sign-in screen: «+7» stays, the person types 10 digits (an 11-digit 8/7… is taken too).
const phoneDigits=(v:string)=>{const d=v.replace(/\D/g,'');return d.length===11&&/^[78]/.test(d)?d.slice(1):d;};

// «Постоянный исполнитель» for one flat (same screen as components/regular-cleaner.tsx), as one sheet (board «Экраны
// старой версии»): the pinned cleaner is one card with what they did here; without one, the people to pin are rows to
// choose from and «Закрепить» is pinned at the bottom. «Снять закрепление» is rare, so it lives in «⋯» and asks first.
// «3 уборки у вас · последняя 18 дек.» and any no-shows: picking by more than a name (D-032).
function candidateLine(c:Row,byPhone=false){
 if(byPhone&&!c.here)return t('Ещё не работал у вас');
 const last=Number(c.last)?dateText(Number(c.last)*1000,{timeZone:'Asia/Almaty',day:'numeric',month:'short'}):'';
 return [Number(c.rating)>0?'★ '+Number(c.rating).toFixed(1).replace('.',','):'',c.here?t(forms(c.here,'{n} уборка у вас','{n} уборки у вас','{n} уборок у вас'),{n:c.here}):t('Откликался на уборки'),last?t('последняя {date}',{date:last}):'',Number.isFinite(Number(c.km))&&c.km!==null?t('{km} км',{km:String(c.km).replace('.',',')}):'',c.noShows?t(forms(c.noShows,'{n} срыв','{n} срыва','{n} срывов'),{n:c.noShows}):''].filter(Boolean).join(' · ');
}
// Q-819: onChanged tells the form who is pinned now, so «Постоянный исполнитель» under the sheet is not «Не закреплён».
export function RegularCleaner({propertyId,onBack,onClose,onChanged}:{propertyId:string;onBack:()=>void;onClose:()=>void;onChanged?:(name:string)=>void}){
 const [state,setState]=useState<Row|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[note,setNote]=useState(''),[confirm,setConfirm]=useState(false),[pick,setPick]=useState(''),[phone,setPhone]=useState(''),[found,setFound]=useState<Row|null>(null),[looking,setLooking]=useState(false);
 async function load(){try{const got=await request('/api/operations/regular/state',{propertyId});setState(got);onChanged?.(String(got?.regular?.name||''));}catch(x:any){setError(x?.message||t('Не удалось загрузить.'));}}
 useEffect(()=>{load();},[propertyId]);
 async function run(path:string,body:Row){if(busy)return;setBusy(true);setError('');setNote('');try{const r=await request(path,{propertyId,...body});setNote(r?.message||'');setConfirm(false);await load();}catch(x:any){setError(x?.message||t('Не получилось.'));}finally{setBusy(false);}}
 const r=state?.regular,benefits=state?regularBenefits(state).filter(b=>SHORT.includes(b.key)):[],known:Row[]=state?.candidates||[],foundNew=found&&!known.some(c=>c.id===found.id)?found:null,candidates:Row[]=[...(foundNew?[foundNew]:[]),...known];
 // D-032: a cleaner the owner knows, found by the whole number; the server answers with a name only.
 async function find(){if(looking)return;setLooking(true);setError('');setNote('');try{const r=await request('/api/operations/regular/find',{propertyId,phone:'+7'+phoneDigits(phone)});if(r?.cleaner){setFound(r.cleaner);setPick(r.cleaner.id);}else setNote(r?.message||'');}catch(x:any){setError(x?.message||t('Не получилось.'));}finally{setLooking(false);}}
 // The best-ranked person is chosen until the owner taps another; the button names who will be pinned.
 const chosen=r?null:candidates.find(c=>c.id===pick)||candidates[0]||null;
 const avatar=(name:string,big=false)=><View style={[f.avatar,big&&f.avatarBig]} accessibilityElementsHidden importantForAccessibility="no"><Text style={f.avatarText}>{(name||'?').slice(0,1).toUpperCase()}</Text></View>;
 const menu:EditMenuItem[]=r&&!confirm?[{title:t('Снять закрепление'),danger:true,onPress:()=>setConfirm(true)}]:[];
 const foot=r&&confirm?<><EditButton title={t('Снять')} busy={busy&&t('Снимаем…')} onPress={()=>run('/api/operations/regular/unpin',{})}/><EditButton line title={t('Отмена')} disabled={busy} onPress={()=>setConfirm(false)}/></>
  :chosen?<EditButton dark title={t('Закрепить: {name}',{name:String(chosen.name||'').split(' · ').pop()})} busy={busy&&t('Закрепляем…')} onPress={()=>run('/api/operations/regular/pin',{cleanerId:chosen.id})}/>:undefined;
 const empty=!!state&&!r&&!candidates.length;
 // D-101: the owner's own cleaner who is not in AiQonaq yet gets a link to the app from the owner.
 const invite=()=>void Share.share({message:t('Зову вас убирать {place} через AiQonaq. Установите приложение, войдите как исполнитель и пришлите мне номер: закреплю вас постоянным.',{place:state?.property?.title?'«'+state.property.title+'»':t('моё жильё')})+'\n'+API_URL,title:t('Приглашение в AiQonaq')}).catch(()=>undefined);
 const ready=phoneDigits(phone).length===10;
 return <EditSheet title={t('Постоянный исполнитель')} onBack={confirm?()=>setConfirm(false):onBack} onClose={onClose} menu={menu} foot={foot} busy={busy}>
  {!state&&!error&&<ThinkingLine style={e.note} text={t('Загружаем…')}/>}
  {r&&<View accessible accessibilityLabel={[r.name,regularSince(r)].filter(Boolean).join('. ')} style={f.card}>{avatar(r.name,true)}<View style={e.rowText}><Text numberOfLines={1} style={e.rowTitle}>{r.name}</Text>{!!regularSince(r)&&<Text numberOfLines={1} style={e.rowLine}>{regularSince(r)}</Text>}</View></View>}
  {r&&confirm&&<View style={f.ask}><Text style={f.askTitle}>{t('Снять закрепление: {name}?',{name:r.name})}</Text><EditNote text={t('Уже назначенные уборки останутся у исполнителя, новые ИИ будет предлагать лучшим свободным исполнителям.')}/></View>}
  {state&&!r&&(candidates.length?<>
   {!!state.property?.title&&<Text numberOfLines={1} style={e.note}>{state.property.title}</Text>}
   {/* Q-779: a cleaner found by the number who never worked here is not «Работали с вами»: their own group and line. */}
   {([[t('НАЙДЕН ПО НОМЕРУ'),foundNew?[foundNew]:[],true],[t('РАБОТАЛИ С ВАМИ'),known,false]] as [string,Row[],boolean][]).filter(([,list])=>list.length>0).map(([head,list,byPhone])=><View key={head}>
   <Text style={f.group}>{head}</Text>
   <View accessibilityRole="radiogroup">{list.map((c,i)=>{const on=chosen?.id===c.id,line=candidateLine(c,byPhone);return <Pressable key={c.id} accessibilityRole="radio" accessibilityLabel={[c.name,line].filter(Boolean).join('. ')} accessibilityState={{checked:on,disabled:busy}} disabled={busy} onPress={()=>setPick(c.id)} style={({pressed})=>[e.row,i<list.length-1&&e.rowLineBottom,pressed&&e.pressed]}>
    {avatar(c.name)}<View style={e.rowText}><Text numberOfLines={1} style={e.rowTitle}>{c.name}</Text>{!!line&&<Text numberOfLines={1} style={e.rowLine}>{line}</Text>}</View>
    <View style={[f.radio,on&&f.radioOn]}>{on&&<View style={f.radioDot}/>}</View>
   </Pressable>;})}</View></View>)}
  </>:<View>
   <View style={f.hero}><View style={f.heroIcon}><Image source={menuIcons.users} style={f.heroImage} accessibilityElementsHidden importantForAccessibility="no"/></View><View style={e.rowText}><Text accessibilityRole="header" style={f.heroTitle}>{t('Закрепите своего исполнителя')}</Text>{!!state.property?.title&&<Text numberOfLines={1} style={e.rowLine}>{state.property.title}</Text>}</View></View>
   {benefits.map((b,i)=><EditRow key={b.key} icon={GAIN[b.key]?.icon} title={b.key==='first'?t('Уборки приходят ему первыми'):b.title} line={GAIN[b.key]?t(GAIN[b.key].line):undefined} last={i===benefits.length-1}/>)}
  </View>)}
  {state&&!r&&!confirm&&<View>
   <Text style={f.group}>{t('НАЙТИ ПО НОМЕРУ')}</Text>
   <View style={f.findRow}><View style={f.findBox}><Text style={f.prefix}>+7</Text><TextInput accessibilityLabel={t('Номер исполнителя')} value={phone} onChangeText={setPhone} placeholder="700 123 45 67" placeholderTextColor={C.muted} keyboardType="phone-pad" maxLength={20} editable={!looking&&!busy} returnKeyType="search" onSubmitEditing={()=>{if(ready)void find();}} style={f.findField}/></View><Pressable accessibilityRole="button" disabled={looking||busy||!ready} onPress={()=>void find()} style={({pressed})=>[f.findButton,(pressed||looking||!ready)&&{opacity:.35}]}><Text style={f.findText}>{looking?t('Ищем…'):t('Найти')}</Text></Pressable></View>
   <Text style={e.note}>{t('10 цифр номера, под которым он вошёл в AiQonaq.')}</Text>
   <EditRow icon="send" title={t('Его нет в AiQonaq?')} line={t('Ссылка на приложение')} label={t('Пригласить исполнителя в AiQonaq')} onPress={invite} right={<View style={f.inviteButton}><Text style={f.inviteText}>{t('Пригласить')}</Text></View>} last/>
   {empty&&<EditNote text={t('Или ничего не делайте: после первой уборки через сервис здесь появится тот, кто её сделал.')}/>}
  </View>}
  {/* D-032: what pinning gives, open at once as three checked lines. */}
  {state&&!confirm&&!empty&&<View>
   <Text style={f.group}>{t('ЧТО ДАЁТ')}</Text>
   {/* D-083: the three gains in one quiet line under the choice. */}<Text style={e.note}>{benefits.map(b=>b.title).join(' · ')}</Text>
  </View>}
  {!!note&&<EditNote tone="done" text={note}/>}
  {!!error&&<EditNote tone="error" text={error}/>}
 </EditSheet>;
}
const f=StyleSheet.create({
 findRow:{flexDirection:'row',gap:8,alignItems:'center'},findBox:{flex:1,minWidth:0,minHeight:46,flexDirection:'row',alignItems:'center',gap:6,paddingLeft:12,borderRadius:R.md,borderWidth:1,borderColor:C.line,backgroundColor:C.surface},prefix:{...type.body,color:C.ink,fontWeight:'600'},findField:{flex:1,minWidth:0,minHeight:44,paddingRight:12,...type.body,color:C.ink},
 hero:{flexDirection:'row',alignItems:'center',gap:14,paddingBottom:4},heroIcon:{width:56,height:56,borderRadius:R.full,borderWidth:1,borderColor:C.line,alignItems:'center',justifyContent:'center'},heroImage:{width:26,height:26,tintColor:C.ink},heroTitle:{...type.title,color:C.ink,fontWeight:'600'},
 inviteButton:{minHeight:34,paddingHorizontal:14,borderRadius:R.full,borderWidth:1,borderColor:C.lineStrong,justifyContent:'center'},inviteText:{...type.label,color:C.ink,fontWeight:'600'},
 findButton:{minHeight:46,paddingHorizontal:16,borderRadius:R.md,backgroundColor:C.ink,justifyContent:'center'},findText:{...type.label,color:C.onAccent,fontWeight:'600'},
 // The pinned cleaner: the whole card, outlined, no «›» because the app has no profile screen to open.
 card:{flexDirection:'row',alignItems:'center',gap:12,minHeight:72,padding:12,borderRadius:R.lg,borderWidth:1,borderColor:C.line},
 avatar:{width:40,height:40,borderRadius:R.full,backgroundColor:C.surfaceAlt,borderWidth:1,borderColor:C.line,alignItems:'center',justifyContent:'center'},
 avatarBig:{width:48,height:48},avatarText:{...type.body,color:C.ink,fontWeight:'600'},
 ask:{gap:4},askTitle:{...type.body,color:C.ink,fontWeight:'600'},
 radio:{width:24,height:24,borderRadius:R.full,borderWidth:2,borderColor:C.lineStrong,alignItems:'center',justifyContent:'center'},
 radioOn:{borderColor:C.ink},radioDot:{width:12,height:12,borderRadius:R.full,backgroundColor:C.ink},
 // The gains open under their row, in line with its title (icon 24 + gap 12).
 group:{...type.caption,color:C.muted,fontWeight:'600',letterSpacing:.5,marginTop:16,marginBottom:4},
 check:{flexDirection:'row',alignItems:'flex-start',gap:8,paddingVertical:4},tick:{...type.body,color:C.ink,width:16},
 more:{gap:4,paddingLeft:36,paddingBottom:12,borderBottomWidth:1,borderBottomColor:C.line},
});
