import {dateText,t} from '../../lib/i18n';
import React,{useEffect,useState} from 'react';
import {View,Text,StyleSheet} from 'react-native';
import {C,s,type} from './styles';
import {request} from './api';

// Review texts on a place's page (2026-12-04): the latest five, stars, text and month, no names.
// Only reviews written after the form said «Текст увидят владелец и другие гости» (lib/stay-reviews.ts publicReviews).
type Review={rating:number;text:string;at:number};
export function PlaceReviews({id,rated}:{id:string;rated:boolean}){
 const [list,setList]=useState<Review[]>([]);
 useEffect(()=>{if(!rated||!id)return;let live=true;request('/api/public/reviews/'+encodeURIComponent(id)).then(r=>{if(live&&Array.isArray(r?.reviews))setList(r.reviews);}).catch(()=>{});return()=>{live=false;};},[id,rated]);
 if(!list.length)return null;
 return <View style={r.box}>
  <Text accessibilityRole="header" style={r.title}>{t('Отзывы гостей')}</Text>
  {list.map((v,k)=><View key={k} style={[r.item,k>0&&r.line]} accessible accessibilityLabel={t('{n} из 5',{n:v.rating})+'. '+v.text}>
   <Text style={r.head}><Text style={{color:C.ink}}>{'★'.repeat(v.rating)}</Text><Text style={{color:C.lineStrong}}>{'★'.repeat(5-v.rating)}</Text>{'  '}<Text style={s.meta}>{dateText(v.at*1000,{month:'long',year:'numeric'})}</Text></Text>
   <Text numberOfLines={4} style={s.text}>{v.text}</Text>
  </View>)}
 </View>;
}
const r=StyleSheet.create({
 box:{marginTop:12},title:{...type.body,color:C.ink,fontWeight:'600',marginBottom:4},
 item:{paddingVertical:8,gap:2},line:{borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},head:{...type.label},
});
