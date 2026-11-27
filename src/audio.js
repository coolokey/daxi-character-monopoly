const audioNames={roll:'dice-shake-1',land:'dice-throw-1',card:'card-slide-1',click:'card-place-1',step:'chip-lay-1'};
const pool={};let context;
export function play(name,settings){
 if(settings.muted)return;
 try{
  if(audioNames[name]){const a=pool[name]||(pool[name]=new Audio(`${import.meta.env.BASE_URL}audio/${audioNames[name]}.ogg`));a.currentTime=0;a.volume=(settings.volume??.45)*(name==='step'?.35:.8);a.play().catch(()=>{});return;}
  context??=new (window.AudioContext||window.webkitAudioContext)();context.resume().catch(()=>{});
  const notes=name==='success'?[523.25,659.25,783.99,1046.5]:[392,523.25];
  notes.forEach((f,i)=>{const o=context.createOscillator(),gain=context.createGain();o.type='sine';o.frequency.value=f;gain.gain.setValueAtTime(0,context.currentTime+i*.09);gain.gain.linearRampToValueAtTime(.08*(settings.volume??.45),context.currentTime+i*.09+.015);gain.gain.exponentialRampToValueAtTime(.001,context.currentTime+i*.09+.28);o.connect(gain);gain.connect(context.destination);o.start(context.currentTime+i*.09);o.stop(context.currentTime+i*.09+.3);});
 }catch{/* Sound is optional; unsupported audio must not stop a turn. */}
}
