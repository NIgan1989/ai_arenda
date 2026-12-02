import {t} from '../../lib/i18n';
import React from 'react';
import {Modal,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {PlaceBar,PropertyListing} from './PropertyListing';
import {C,type} from './styles';
import {T} from './tokens';
import type {Row} from './model';

// «Как видит гость» (2026-12-02): the owner's place as a guest sees its page, the photos, the terms and the price bar
// at the bottom, but only to look at. Nothing here books, edits or saves; the bar's button stays off.
const noop=()=>{};
export function GuestPreview({property,onClose,onShare}:{property:Row|null;onClose:()=>void;onShare?:()=>void}){
 const insets=useSafeAreaInsets();
 if(!property)return null;
 return <Modal visible animationType="slide" statusBarTranslucent onRequestClose={onClose}>
  <View style={[g.screen,{paddingTop:insets.top}]}>
   <View style={g.head}>
    <View style={g.headText}><Text accessibilityRole="header" style={g.title}>{t('Так видят гости')}</Text><Text numberOfLines={1} style={g.note}>{t('Только просмотр')}</Text></View>
    <Pressable accessibilityRole="button" accessibilityLabel={t('Закрыть')} hitSlop={8} onPress={onClose} style={({pressed})=>[g.close,pressed&&g.dim]}><Text style={g.closeText}>✕</Text></Pressable>
   </View>
   <ScrollView contentContainerStyle={g.body}>
    <PropertyListing bar property={property} owner={false} onChoose={noop} onEdit={noop} onSettings={noop} onShare={onShare}/>
   </ScrollView>
   <View pointerEvents="none" style={{paddingBottom:insets.bottom}}><PlaceBar property={property} busy onChoose={noop}/></View>
  </View>
 </Modal>;
}

const g=StyleSheet.create({
 screen:{flex:1,backgroundColor:C.bg},
 head:{flexDirection:'row',alignItems:'center',gap:12,paddingHorizontal:16,paddingVertical:8,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line,backgroundColor:C.surface},
 headText:{flex:1,minWidth:0},title:{...type.subtitle,fontWeight:'600',color:C.ink},note:{...type.caption,color:C.muted},
 close:{width:44,height:44,borderRadius:T.radius.full,alignItems:'center',justifyContent:'center',backgroundColor:C.surfaceAlt},closeText:{fontSize:18,lineHeight:22,color:C.ink,fontWeight:'600'},
 dim:{opacity:0.6},
 body:{padding:16,paddingBottom:24},
});
