// The site on a computer (2026-11-29, «Панель и карта»): the map fills the window and the app's sheet stands as a panel on
// its left, as on Tripadvisor and Mindtrip. Only the browser, and only when it is wide; phones and narrow windows keep the
// sheet over the map exactly as before.
import {Platform,useWindowDimensions} from 'react-native';
export const DESK_PANEL=440;
export const DESK_MIN=1000;
export const isDesk=(width:number)=>Platform.OS==='web'&&width>=DESK_MIN;
export function useDesk(){return isDesk(useWindowDimensions().width);}
// A sheet from the bottom of the phone (PopSheet, ChoiceSheet, PasskeyOffer) is a card in the middle of the bottom edge
// on a computer, as wide as a form, not a strip across the whole window.
export const deskSheet={width:520,maxWidth:'100%' as const,alignSelf:'center' as const,marginBottom:24,borderRadius:24};
