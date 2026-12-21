// The choice of language: three equal parts, each language named in itself (Қазақша, Русский, English), so a person
// who does not read the current language still finds their own. In the menu and on the sign-in screen.
import React from 'react';
import {Pressable,Text,View} from 'react-native';
import {LANGS} from '../../lib/i18n';
import {chooseLang,useLang} from './lang';
import {a} from './AccountRows';
import {C} from './styles';

export function LangSwitch({label,compact=false}:{label:string;compact?:boolean}){
  const current=useLang();
  // A small button at the top of the sign-in (board D-034): the current language, a tap moves to the next one.
  if(compact){const i=Math.max(0,LANGS.findIndex(l=>l.id===current)),next=LANGS[(i+1)%LANGS.length];
    return <Pressable accessibilityRole="button" accessibilityLabel={label+': '+LANGS[i].title+'. '+next.title} onPress={()=>void chooseLang(next.id)} hitSlop={8} style={({pressed})=>[{minHeight:36,paddingHorizontal:12,borderRadius:16,borderWidth:1,borderColor:C.line,backgroundColor:C.surface,flexDirection:'row',alignItems:'center',gap:8},pressed&&{opacity:.7}]}>
      <Text numberOfLines={1} style={[a.segText,{fontWeight:'600'}]}>{LANGS[i].title}</Text><Text style={[a.segText,{color:C.muted}]}>›</Text>
    </Pressable>;}
  return <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[a.seg,{padding:4,borderRadius:12}]}>
    {LANGS.map(l=><Pressable key={l.id} accessibilityRole="radio" accessibilityLabel={l.title} accessibilityState={{checked:l.id===current}} onPress={()=>void chooseLang(l.id)} hitSlop={4} style={[a.segItem,{flex:1,minHeight:40,alignItems:'center',paddingHorizontal:4},l.id===current&&a.segOn]}>
      <Text numberOfLines={1} style={[a.segText,{fontWeight:'600'},l.id===current&&a.segTextOn]}>{l.title}</Text>
    </Pressable>)}
  </View>;
}
