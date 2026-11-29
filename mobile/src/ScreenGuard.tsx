import {t} from '../../lib/i18n';
import React from 'react';
import {Pressable,Text,View} from 'react-native';
import {a} from './AccountRows';
import {s} from './styles';

// A page of the menu that fails to draw shows one line with «Повторить» instead of closing the whole app: in a build
// for the phone an error while drawing ends the app (TestFlight, «Автопилот», 2026-11-29).
export class ScreenGuard extends React.Component<{children:React.ReactNode},{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 componentDidCatch(error:unknown){console.error('Screen failed',error);}
 render(){
  if(!this.state.failed)return this.props.children;
  return <View style={{gap:8,paddingVertical:16}}>
   <Text accessibilityRole="alert" style={s.error}>{t('Не удалось открыть экран.')}</Text>
   <Pressable accessibilityRole="button" onPress={()=>this.setState({failed:false})} style={({pressed})=>[a.edit,pressed&&a.pressed,{alignSelf:'flex-start'}]}><Text style={a.editText}>{t('Повторить')}</Text></Pressable>
  </View>;
 }
}
