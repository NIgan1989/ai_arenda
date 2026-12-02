import {t} from '../../lib/i18n';
import React from 'react';
import {Image,Pressable,StyleSheet,Text,View} from 'react-native';
import {menuIcons} from './AccountRows';
import {Photo} from './ListingMedia';
import {PopSheet} from './PopSheet';
import {money,type Row} from './model';
import {C,type} from './styles';
import {T} from './tokens';

// An owner's own place sent into the chat with a guest (2026-12-02): the guest did not like this one, the owner shows
// another. The card carries the photo, the title, the area and the price; the guest opens the place and books it there.
const priceOf=(l:Row)=>Number(l.price)>0?t('{v} за сутки',{v:money(Number(l.price))}):Number(l.hourly)>0?t('{v} в час',{v:money(Number(l.hourly))}):'';

export function ListingBubble({listing,onOpen}:{listing:Row;onOpen?:()=>void}){
 if(listing.gone)return <Text style={b.gone}>{t('Объявление снято')}</Text>;
 const area=[listing.district,listing.city].filter(Boolean).join(', '),price=priceOf(listing);
 return <Pressable accessibilityRole={onOpen?'button':undefined} accessibilityLabel={[listing.title,area,price].filter(Boolean).join('. ')} disabled={!onOpen} onPress={onOpen} style={({pressed})=>[b.card,pressed&&b.dim]}>
  <View style={b.photo}><Photo id={listing.photo} fill alt={t('Фото: {title}',{title:String(listing.title)})}/></View>
  <View style={b.words}>
   <Text numberOfLines={2} style={b.title}>{listing.title}</Text>
   {!!area&&<Text numberOfLines={1} style={b.line}>{area}</Text>}
   {!!price&&<Text numberOfLines={1} style={b.price}>{price}</Text>}
  </View>
 </Pressable>;
}

// «+» of the owner: a photo from the gallery as before, or one of their own published places.
export function ListingPick({visible,listings,onPick,onPhoto,onClose}:{visible:boolean;listings:Row[];onPick:(id:string)=>void;onPhoto:()=>void;onClose:()=>void}){
 return <PopSheet visible={visible} title={t('Прикрепить')} onClose={onClose}>
  <Pressable accessibilityRole="button" accessibilityLabel={t('Фото из галереи')} onPress={onPhoto} style={({pressed})=>[b.row,b.first,pressed&&b.dim]}><View style={[b.thumb,b.center]}><Image source={menuIcons.camera} style={b.iconImage} accessibilityIgnoresInvertColors/></View><Text style={[b.rowTitle,b.grow]}>{t('Фото из галереи')}</Text></Pressable>
  <Text style={b.label}>{t('Свой объект')}</Text>
  {listings.map(l=><Pressable key={l.id} accessibilityRole="button" accessibilityLabel={l.title} onPress={()=>onPick(String(l.id))} style={({pressed})=>[b.row,pressed&&b.dim]}>
   <View style={b.thumb}><Photo id={l.photo} fill alt={t('Фото: {title}',{title:String(l.title)})}/></View>
   <View style={b.rowWords}><Text numberOfLines={1} style={b.rowTitle}>{l.title}</Text><Text numberOfLines={1} style={b.line}>{priceOf(l)}</Text></View>
  </Pressable>)}
 </PopSheet>;
}

const R=T.radius;
const b=StyleSheet.create({
 iconImage:{width:24,height:24,tintColor:C.muted},dim:{opacity:0.6},
 card:{width:240,borderRadius:R.lg,overflow:'hidden',backgroundColor:C.surface,borderWidth:StyleSheet.hairlineWidth,borderColor:C.line},
 photo:{width:'100%',aspectRatio:1.6,backgroundColor:C.surfaceAlt},
 words:{flex:1,minWidth:0,gap:2,padding:12},
 title:{...type.body,fontWeight:'600',color:C.ink},line:{...type.caption,color:C.muted},price:{...type.label,fontWeight:'600',color:C.ink},
 gone:{...type.body,color:C.muted,fontStyle:'italic'},
 row:{flexDirection:'row',alignItems:'center',gap:12,minHeight:64,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},
 thumb:{width:48,height:48,borderRadius:R.md,overflow:'hidden',backgroundColor:C.surfaceAlt},
 first:{borderTopWidth:0},center:{alignItems:'center',justifyContent:'center'},grow:{flex:1},label:{...type.caption,color:C.muted,fontWeight:'600',marginTop:16,marginBottom:4},
 rowWords:{flex:1,minWidth:0,gap:2},rowTitle:{...type.body,color:C.ink},
});
