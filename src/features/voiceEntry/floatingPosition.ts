export interface VoicePosition { x:number; y:number }
export interface VoiceBounds { left:number; top:number; right:number; bottom:number }
export const voicePositionKey='zhiyu.voice-button-position.v21';
export const clamp=(n:number,min:number,max:number)=>Math.min(Math.max(n,min),Math.max(min,max));
export function readVoicePosition():VoicePosition {
 try{const p=JSON.parse(localStorage.getItem(voicePositionKey)??'null');if(p&&Number.isFinite(p.x)&&Number.isFinite(p.y))return{x:clamp(p.x,0,1),y:clamp(p.y,0,1)};}catch{}
 return{x:1,y:.76};
}
export function placeVoiceButton(p:VoicePosition,b:VoiceBounds):VoicePosition{return{x:b.left+(b.right-b.left)*p.x,y:b.top+(b.bottom-b.top)*p.y};}
export function normalizeVoiceButton(p:VoicePosition,b:VoiceBounds):VoicePosition{return{x:b.right>b.left?clamp((p.x-b.left)/(b.right-b.left),0,1):0,y:b.bottom>b.top?clamp((p.y-b.top)/(b.bottom-b.top),0,1):0};}
export function keepVoiceButton(p:VoicePosition,b:VoiceBounds):VoicePosition{return{x:clamp(p.x,b.left,b.right),y:clamp(p.y,b.top,b.bottom)};}
