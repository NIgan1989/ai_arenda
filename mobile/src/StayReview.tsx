import {L,t} from '../../lib/i18n';
import React,{useState} from 'react';
import {View,Text,TextInput,Pressable,StyleSheet} from 'react-native';
import {s,C,type} from './styles';
import {LineRow,PopSheet} from './PopSheet';
import {Send} from './StayRequest';
import {stayWords,isHome} from '../../lib/stay-words';

// The guest rates a completed stay: the first row of the card «Оцените проживание ›»; a tap opens a sheet with five
// black stars, an optional note (public since 2026-12-04, without the name) and «Отправить» at the bottom (board «Экраны старой версии», 2026-11-26).
const words=L(['Выберите оценку','Плохо','Так себе','Нормально','Хорошо','Отлично']);
// The words follow the place (Q-405): a bath is «Оцените отдых», not «проживание».
// D-022: the place and the dates on top, after the stars what was liked as chips (they go into the text of the review),
// a few words if the guest wants, the dark «Отправить отзыв» at the bottom.
const LIKES=L(['Чисто','Как на фото','Тихо','Быстрое заселение','Владелец на связи','Удобное место']);
// Q-930: at one or two stars the chips ask what went wrong; the words go into the review and into «Есть проблема».
const DISLIKES=L(['Грязно','Не как на фото','Шумно','Сломано','Долго заселяли']);
// D-049: `stars` draws the five stars right in the «Мои брони» row; a tap on one opens the review with that rating.
export function StayReview({busy,type,subject,when,onSubmit,stars=false}:{busy:boolean;type?:string|null;subject?:string;when?:string;onSubmit:(rating:number,text:string)=>void;stars?:boolean}){
 const home=isHome({property_type:type}),[open,setOpen]=useState(false),[rating,setRating]=useState(0),[text,setText]=useState(''),[likes,setLikes]=useState<string[]>([]);
 const said=()=>[likes.length?likes.join(', ')+'.':'',text.trim()].filter(Boolean).join(' ');
 return <>
  {stars?<View accessibilityRole="radiogroup" accessibilityLabel={stayWords(type).rate} style={r.rowStars}>{[1,2,3,4,5].map(n=><Pressable key={n} accessibilityRole="radio" accessibilityLabel={t('{n} из 5',{n})} accessibilityState={{checked:false,disabled:busy}} disabled={busy} onPress={()=>{setRating(n);setOpen(true);}} hitSlop={4} style={({pressed})=>[r.rowStar,pressed&&{opacity:.6}]}><Text style={r.rowStarText}>☆</Text></Pressable>)}</View>
  :<LineRow title={stayWords(type).rate} disabled={busy} onPress={()=>setOpen(true)}/>}
  <PopSheet visible={open} title={t('Отзыв')} onClose={()=>setOpen(false)} footer={<><Text style={[r.note,r.center]}>{t('Отзыв увидят владелец и гости. Имя не показываем.')}</Text><Send title={t('Отправить отзыв')} disabled={busy||!rating} busy={busy} onPress={()=>{setOpen(false);onSubmit(rating,said().slice(0,1000));}}/></>}>
   {!!subject&&<View style={r.place}><Text numberOfLines={1} style={r.placeTitle}>{subject}</Text>{!!when&&<Text numberOfLines={1} style={r.note}>{when}</Text>}</View>}
   <Text accessibilityRole="header" style={r.ask}>{home?t('Как прошло проживание?'):t('Как всё прошло?')}</Text>
   <View accessibilityRole="radiogroup" accessibilityLabel={home?t('Оценка проживания'):t('Оценка')} style={r.stars}>{[1,2,3,4,5].map(n=><Pressable key={n} accessibilityRole="radio" accessibilityLabel={t('{n} из 5',{n})} accessibilityState={{checked:rating===n,disabled:busy}} disabled={busy} onPress={()=>{if((n<=2)!==(rating<=2))setLikes([]);setRating(n);}} hitSlop={4} style={r.star}><Text style={[r.starText,{color:n<=rating?C.ink:C.lineStrong}]}>★</Text></Pressable>)}</View>
   <Text style={r.word}>{words[rating]}</Text>
   {rating>0&&<><Text style={r.label}>{rating<=2?t('Что не так?'):t('Что понравилось?')}</Text><View style={r.likes}>{(rating<=2?DISLIKES:LIKES).map(like=>{const on=likes.includes(like);return <Pressable key={like} accessibilityRole="checkbox" accessibilityState={{checked:on,disabled:busy}} disabled={busy} onPress={()=>setLikes(on?likes.filter(x=>x!==like):[...likes,like])} style={[r.like,on&&r.likeOn]}><Text style={[r.likeText,on&&r.likeTextOn]}>{like}</Text></Pressable>;})}</View></>}
   <Text style={r.label}>{t('Пару слов')}<Text style={r.note}>{' · '+t('по желанию')}</Text></Text>
   <TextInput accessibilityLabel={t('Отзыв')} placeholder={t('Что понравилось или нет: увидят другие гости')} placeholderTextColor={C.muted} value={text} onChangeText={setText} maxLength={1000} multiline style={[s.input,r.input]} editable={!busy}/>
  </PopSheet>
 </>;
}
const r=StyleSheet.create({
 stars:{flexDirection:'row',gap:8},// D-087: big stars across the whole frame, easy to hit with a thumb.
 rowStars:{flexDirection:'row',justifyContent:'space-between',paddingHorizontal:8,marginTop:4},rowStar:{padding:4},rowStarText:{fontSize:36,lineHeight:40,color:C.ink},star:{padding:2},starText:{fontSize:40,lineHeight:44},
 word:{...type.label,color:C.inkSoft},center:{textAlign:'center',marginBottom:8},
 place:{paddingBottom:12,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line,gap:2},placeTitle:{...type.body,color:C.ink,fontWeight:'600'},
 ask:{...type.subtitle,color:C.ink,fontWeight:'700',marginTop:4},label:{...type.body,color:C.ink,fontWeight:'600',marginTop:8},
 likes:{flexDirection:'row',flexWrap:'wrap',gap:8},like:{minHeight:40,paddingHorizontal:16,borderRadius:999,borderWidth:1,borderColor:C.lineStrong,justifyContent:'center'},likeOn:{backgroundColor:C.ink,borderColor:C.ink},
 likeText:{...type.label,color:C.ink},likeTextOn:{color:C.surface,fontWeight:'600'},note:{...type.caption,color:C.muted},input:{minHeight:96,padding:12,borderWidth:1,borderColor:C.line,borderRadius:12,textAlignVertical:'top'},
});
