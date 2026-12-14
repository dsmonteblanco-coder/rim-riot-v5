const url=new URL('./audio/on-fire.m4a',import.meta.url);
let audio=null,buffer=null,loading=null,source=null;
const Audio=()=>window.AudioContext||window.webkitAudioContext;
export function armFireAudio(){
 try{
  if(!audio){
   const Constructor=Audio();if(!Constructor)return;
   audio=new Constructor();
   loading=fetch(url).then(r=>{if(!r.ok)throw Error('On Fire audio unavailable');return r.arrayBuffer();})
    .then(bytes=>audio.decodeAudioData(bytes)).then(x=>{buffer=x;}).catch(()=>{loading=null;});
  }
  if(audio.state!=='running')audio.resume().catch(()=>{});
 }catch{}
}
export async function playFireAudio(){
 try{
  if(!audio)return false;
  await loading;
  if(!buffer||audio.state!=='running')return false;
  if(source){try{source.stop();}catch{}}
  const node=audio.createBufferSource(),gain=audio.createGain();
  node.buffer=buffer;gain.gain.value=.76;
  node.connect(gain);gain.connect(audio.destination);node.start();
  source=node;node.onended=()=>{if(source===node)source=null;node.disconnect();gain.disconnect();};
  return true;
 }catch{return false;}
}
