import {RTCPeerConnection,RTCSessionDescription,mediaDevices} from 'react-native-webrtc';
import InCallManager from 'react-native-incall-manager';
// WebRTC on Android and iPhone (react-native-webrtc). A received audio track plays by itself, so playRemote does nothing.
const ICE={iceServers:[{urls:'stun:stun.cloudflare.com:3478'}],bundlePolicy:'max-bundle'};
export function newPeer():any{return new RTCPeerConnection(ICE as any);}
export function description(type:'offer'|'answer',sdp:string):any{return new RTCSessionDescription({type,sdp});}
export async function microphone():Promise<any>{return await mediaDevices.getUserMedia({audio:true,video:false});}
export function playRemote(_track:any){}
export function stopRemote(){}
// The phone's call audio (react-native-incall-manager): while a call goes on the voice plays as in an ordinary call,
// from the ear speaker, and the screen goes dark at the ear. «Динамик» moves it to the loud speaker and back.
export function callAudio(on:boolean){try{if(on){InCallManager.start({media:'audio'});InCallManager.setForceSpeakerphoneOn(null as any);}else{InCallManager.setForceSpeakerphoneOn(null as any);InCallManager.stop();}}catch{}}
// Off means the automatic route, not a forced ear speaker: connected headphones (Bluetooth too) keep the voice,
// without them an audio call plays from the ear speaker.
export function loudspeaker(on:boolean){try{InCallManager.setForceSpeakerphoneOn(on?true:null as any);}catch{}}
