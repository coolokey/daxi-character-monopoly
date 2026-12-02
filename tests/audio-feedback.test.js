import test from 'node:test';
import assert from 'node:assert/strict';

test('background music still starts while original hop and bounce tones play',async()=>{
 const clips=[],oscillators=[];
 globalThis.Audio=class{
  constructor(src){this.src=src;this.paused=true;clips.push(this);}
  addEventListener(){}
  play(){this.paused=false;return Promise.resolve();}
  pause(){this.paused=true;}
 };
 globalThis.AudioContext=class{
  currentTime=0;
  destination={};
  resume(){return Promise.resolve();}
  createGain(){return {gain:{value:0,setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}};}
  createOscillator(){const osc={frequency:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){},start(){},stop(){}};oscillators.push(osc);return osc;}
 };
 const {startMusic,play,stopMusic}=await import('../src/audio.js');
 startMusic({muted:false,volume:.45,musicVolume:.4});
 assert.ok(clips.some(clip=>clip.src.endsWith('kindness-parade.mp3')&&!clip.paused));
 play('hop');play('diceBounce');
 assert.equal(oscillators.length,2);
 stopMusic();
 delete globalThis.Audio;delete globalThis.AudioContext;
});
