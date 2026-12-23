import {t} from '../../lib/i18n';
import React from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {classLabel} from '../../lib/stay-class';
import {placeWords} from '../../lib/place-words';
import {Photo} from './ListingMedia';
import {Heart} from './Favorites';
import type {Row} from './model';
import {C,type} from './styles';
import {T} from './tokens';

// D-042 (2026-12-23, agreed; Klook, OpenTable): «Избранное» is a list of rows, not one whole card a screen. Each row:
// the photo with its heart, the title, «★ 4,8 · класс · район», whether the home is free now, the price. A floating
// «Карта» shows the saved homes on the map; the empty list says how to save one.
export function FavoriteList({properties,onOpen,onHeart,onMap}:{properties:Row[];onOpen:(p:Row)=>void;onHeart:(p:Row)=>void;onMap?:()=>void}){
 if(!properties.length)return <Text style={f.empty}>{t('Нажмите ♡ на фото в поиске, чтобы сохранить жильё сюда.')}</Text>;
 return <View>
  {properties.map((p,i)=>{
   const rated=Number(p.rating?.count)>0?'★ '+String(Number(p.rating.average).toFixed(1)).replace('.',','):'';
   const facts=[rated,classLabel(p.stay_class),p.district].filter(Boolean).join(' · ');
   const ready=p.display_status?.tone==='good';
   // The place's own price and unit (an hour, a guest, a service), as on its page (lib/place-words.ts), never a day for all.
   const w=placeWords(p),price=Number(p.price)>0||w.price.startsWith(t('от'))?w.price:'',unit=String(w.priceNote||'').split(' · ')[0].toLocaleLowerCase('ru');
   return <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={[p.title,facts,price].filter(Boolean).join(', ')} onPress={()=>onOpen(p)} style={({pressed})=>[f.row,i>0&&f.line,pressed&&f.dim]}>
    <View style={f.thumb}><Photo id={p.photos?.[0]} alt={t('{title}, фото',{title:String(p.title||'')})} fill/><View style={f.heart}><Heart on title={String(p.title||'')} onPress={()=>onHeart(p)}/></View></View>
    <View style={f.text}>
     <Text numberOfLines={2} style={f.title}>{p.title}</Text>
     {!!facts&&<Text numberOfLines={1} style={f.meta}>{facts}</Text>}
     {!!p.display_status?.label&&<Text numberOfLines={1} style={[f.meta,ready&&f.ready]}>{ready?'✓ ':''}{String(p.display_status.label)}</Text>}
     {!!price&&<Text style={f.price}>{price}{!!unit&&<Text style={f.meta}> {unit}</Text>}</Text>}
    </View>
   </Pressable>;
  })}
  {!!onMap&&<View style={f.mapWrap}><Pressable accessibilityRole="button" accessibilityLabel={t('Показать избранное на карте')} onPress={onMap} style={({pressed})=>[f.map,pressed&&f.dim]}><Text style={f.mapText}>{t('Карта')}</Text></Pressable></View>}
 </View>;
}

const f=StyleSheet.create({
 row:{flexDirection:'row',gap:12,paddingVertical:12},
 line:{borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},
 dim:{opacity:0.6},
 thumb:{width:112,height:96,borderRadius:T.radius.md,overflow:'hidden',backgroundColor:C.surfaceAlt},
 heart:{position:'absolute',top:4,right:4},
 text:{flex:1,minWidth:0,gap:2},
 title:{...type.body,color:C.ink,fontWeight:'600'},
 meta:{...type.caption,color:C.muted},
 ready:{color:C.success},
 price:{...type.body,color:C.ink,fontWeight:'700',marginTop:4},
 empty:{...type.caption,color:C.muted,paddingVertical:16},
 mapWrap:{alignItems:'center',paddingVertical:16},
 map:{minHeight:44,paddingHorizontal:24,borderRadius:T.radius.full,backgroundColor:C.ink,alignItems:'center',justifyContent:'center'},
 mapText:{...type.label,color:C.surface,fontWeight:'600'},
});
