import {t} from '../../lib/i18n';
import React,{useState} from 'react';
import {View,Text,Pressable,StyleSheet} from 'react-native';
import {C,type} from './styles';
import {T} from './tokens';
import {Photo} from './ListingMedia';
import type {Row} from './model';

// D-049: rows of the guest's «Мои брони» around the cards. A stay to rate is one row with its photo, the date and the
// time of leaving, and five stars right in the list (Klook's «To review»): a tap on a star opens the review with that
// rating; a tap on the place opens the whole card. The past and cancelled ones are folded into one row «Прошлые».
const ZONE=5*3600;
const hm=(at:number)=>{const d=new Date((at+ZONE)*1000);return String(d.getUTCHours()).padStart(2,'0')+':'+String(d.getUTCMinutes()).padStart(2,'0');};
const photos=(b:Row):string[]=>{try{return Array.isArray(b.property_photos)?b.property_photos:JSON.parse(b.property_photos||'[]');}catch{return [];}};

export function GuestRateRow({booking:b,day,stars,card,hint}:{booking:Row;day:string;stars:React.ReactNode;card:React.ReactNode;hint:boolean}){
 const [open,setOpen]=useState(false),pic=photos(b)[0];
 if(open)return <>{card}<Pressable accessibilityRole="button" accessibilityState={{expanded:true}} onPress={()=>setOpen(false)} hitSlop={8} style={({pressed})=>[g.fold,pressed&&g.dim]}><Text style={g.foldText}>{t('Свернуть')}</Text></Pressable></>;
 return <View style={g.rateBox}>
  <View style={g.rate}>
   <Pressable accessibilityRole="button" accessibilityHint={t('Открыть подробности')} accessibilityLabel={String(b.title||'')+', '+day} onPress={()=>setOpen(true)} style={({pressed})=>[g.photo,pressed&&g.dim]}>{!!pic&&<Photo id={pic} alt={t('{title}, фото',{title:String(b.title||'')})} fill/>}</Pressable>
   <View style={g.grow}>
    <Pressable accessibilityRole="button" accessibilityHint={t('Открыть подробности')} onPress={()=>setOpen(true)} style={({pressed})=>pressed&&g.dim}>
     <Text numberOfLines={1} style={g.title}>{b.title}</Text>
     <Text numberOfLines={1} style={g.line}>{day+' · '+t('выехали в {t}',{t:hm(Number(b.terms?.actual_checkout||b.terms?.checkout_reported_at||b.end))})}</Text>
    </Pressable>
   </View>
  </View>
  {/* D-087 (2026-12-30, agreed): a frame with big stars across it and the line under them, hard to miss. */}
  {stars}
  {hint&&<Text style={[g.hint,g.center]}>{t('Коснитесь звезды · отзыв займёт минуту')}</Text>}
 </View>;
}

export function PastFold({count,open,onPress}:{count:number;open:boolean;onPress:()=>void}){
 return <Pressable accessibilityRole="button" accessibilityState={{expanded:open}} accessibilityLabel={t('Прошлые')+'. '+t('Завершённые и отменённые')+': '+count} onPress={onPress} style={({pressed})=>[g.past,pressed&&g.dim]}>
  <View style={g.grow}><Text style={g.pastTitle}>{t('Прошлые')+' · '+count}</Text><Text style={g.line}>{t('завершённые и отменённые')}</Text></View>
  <Text style={[g.chev,open&&g.chevOpen]}>›</Text>
 </Pressable>;
}

const g=StyleSheet.create({
 rateBox:{gap:8,marginTop:8,padding:12,borderRadius:T.radius.lg,borderWidth:1,borderColor:C.line},
 rate:{flexDirection:'row',alignItems:'center',gap:12},
 photo:{width:48,height:48,borderRadius:T.radius.md,overflow:'hidden',backgroundColor:C.surfaceAlt},
 grow:{flex:1,minWidth:0},
 title:{...type.body,color:C.ink,fontWeight:'600'},line:{...type.label,color:C.muted},
 hint:{...type.caption,color:C.muted},center:{textAlign:'center'},
 fold:{alignSelf:'center',minHeight:T.control.compact,justifyContent:'center',paddingHorizontal:16},foldText:{...type.label,color:C.muted,fontWeight:'600'},
 past:{flexDirection:'row',alignItems:'center',gap:12,minHeight:64,marginTop:16,paddingVertical:12,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.lineStrong,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.lineStrong},
 pastTitle:{...type.body,color:C.ink,fontWeight:'600'},
 chev:{fontSize:22,color:C.ink},chevOpen:{transform:[{rotate:'90deg'}]},
 dim:{opacity:.6},
});
