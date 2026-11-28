import test from 'node:test';
import assert from 'node:assert/strict';
import {createCameraState,resetCamera,orbitCamera,panCamera,zoomCamera,cameraPose,bindCameraInput} from '../src/camera-controls.js';

test('third-person orbit changes viewing direction without moving its subject',()=>{
 const state=createCameraState(),subject={x:10,y:2,z:30},before=cameraPose(state,subject,.7);
 orbitCamera(state,100,50);const after=cameraPose(state,subject,.7);
 assert.notDeepEqual(after.position,before.position);assert.deepEqual(subject,{x:10,y:2,z:30});
 assert.equal(state.yaw,-.6);assert.equal(state.pitch,.75);
});
test('pitch, distance and pan are bounded even for extreme input',()=>{
 const state=createCameraState();orbitCamera(state,0,1e6);assert.equal(state.pitch,1.2);orbitCamera(state,0,-1e6);assert.equal(state.pitch,.18);
 zoomCamera(state,1e6);assert.equal(state.distance,48);zoomCamera(state,-1e6);assert.equal(state.distance,14);
 panCamera(state,1e6,1e6);assert.equal(state.panRight,-10);assert.equal(state.panUp,5);
 const pose=cameraPose(state,{x:0,y:1.85,z:0},0);assert.ok(pose.position.y>1.85);
});
test('reset returns behind the current heading and wheel directions match zoom',()=>{
 const state=createCameraState();zoomCamera(state,-200);assert.ok(state.distance<28);orbitCamera(state,20,20);panCamera(state,20,20);resetCamera(state);
 assert.deepEqual(state,{yaw:0,pitch:.5,distance:28,panRight:0,panUp:0});
 const a=cameraPose(state,{x:0,y:0,z:0},0),b=cameraPose(state,{x:0,y:0,z:0},Math.PI/2);
 assert.ok(a.position.z<0);assert.ok(b.position.x<0);
});

function inputFixture(){
 const canvas=new EventTarget(),capture=new Set(),state=createCameraState(),selected=[];
 Object.assign(canvas,{clientHeight:600,setPointerCapture:id=>capture.add(id),releasePointerCapture:id=>capture.delete(id),hasPointerCapture:id=>capture.has(id)});
 let changes=0,follow=true;
 const input=bindCameraInput(canvas,{state,isFollow:()=>follow,onChange:()=>changes++,onSelect:(x,y)=>selected.push([x,y])});
 const send=(name,overrides={})=>{const event=new Event(name,{cancelable:true});Object.assign(event,{pointerId:1,pointerType:'mouse',button:0,clientX:30,clientY:40,shiftKey:false,deltaY:100,deltaMode:0,...overrides});canvas.dispatchEvent(event);return event;};
 return {state,selected,input,send,changes:()=>changes,bird:()=>{follow=false;}};
}
test('only a primary short click selects land; secondary or modified clicks never select',()=>{
 const f=inputFixture();f.send('pointerdown');f.send('pointerup');assert.deepEqual(f.selected,[[30,40]]);
 for(const flags of [{button:2},{button:1},{shiftKey:true},{ctrlKey:true}]){f.send('pointerdown',flags);f.send('pointerup',flags);}
 assert.equal(f.selected.length,1);f.input.dispose();
});
test('drag returning to its starting point and cancelled gestures never become clicks',()=>{
 const f=inputFixture();f.send('pointerdown');f.send('pointermove',{clientX:100});f.send('pointermove',{clientX:30});f.send('pointerup');assert.equal(f.selected.length,0);
 f.send('pointerdown');f.send('pointercancel');f.send('pointerup');assert.equal(f.selected.length,0);
 f.bird();f.send('pointerdown');f.send('pointermove',{clientY:80});f.send('pointerup');assert.equal(f.selected.length,0);f.input.dispose();
});
test('multi-touch suppresses both taps and disposal removes all camera input',()=>{
 const f=inputFixture();f.send('pointerdown',{pointerType:'touch'});f.send('pointerdown',{pointerId:2,pointerType:'touch',clientX:70});
 f.send('pointermove',{pointerId:2,pointerType:'touch',clientX:130});assert.ok(f.state.distance<28);
 f.send('pointerup',{pointerType:'touch'});f.send('pointerup',{pointerId:2,pointerType:'touch',clientX:130});assert.equal(f.selected.length,0);
 const before=structuredClone(f.state),changes=f.changes();f.input.dispose();f.send('wheel');f.send('pointerdown');f.send('pointermove',{clientX:200});f.send('pointerup');assert.deepEqual(f.state,before);assert.equal(f.changes(),changes);assert.equal(f.selected.length,0);
});
