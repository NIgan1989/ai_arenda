import {t} from '../../lib/i18n';
import React from 'react';
import {Modal,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {PlaceBar,PropertyListing} from './PropertyListing';
import {C} from './styles';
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
    <Pressable accessibilityRole="button" accessibilityLabel={t('Закрыть')} hitSlop={8} onPress={onClose} style={({pressed})=>[g.close,pressed&&g.dim]}><Text style={g.closeText}>✕</Text></Pressable>
   </View>
   <ScrollView contentContainerStyle={g.body}>
    <PropertyListing bar property={property} owner={false} onChoose={noop} onEdit={noop} onSettings={noop} onShare={onShare}/>
   </ScrollView>
   {/* Q-307: the pale button alone read as broken; the line says it is the owner's preview. */}
   <View pointerEvents="none" style={{paddingBottom:insets.bottom}}><PlaceBar property={property} busy onChoose={noop}/><Text style={g.note}>{t('Так видит гость · своё жильё бронировать нельзя')}</Text></View>
  </View>
 </Modal>;
}

const g=StyleSheet.create({
 screen:{flex:1,backgroundColor:C.bg},
 head:{flexDirection:'row',justifyContent:'flex-end',paddingHorizontal:16,paddingVertical:8},
 close:{width:44,height:44,borderRadius:T.radius.full,alignItems:'center',justifyContent:'center',backgroundColor:C.surfaceAlt},closeText:{fontSize:18,lineHeight:24,color:C.ink,fontWeight:'600'},
 dim:{opacity:0.6},
 body:{padding:16,paddingBottom:24},
 note:{fontSize:13,lineHeight:18,color:C.muted,textAlign:'center',paddingHorizontal:20,paddingBottom:8,backgroundColor:C.surface},
});
