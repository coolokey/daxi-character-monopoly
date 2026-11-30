/** Camera-only input: no engine state or character positions are mutated here. */
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
export const createCameraState=()=>({yaw:0,pitch:.2,distance:28,panRight:0,panUp:0});
export function resetCamera(state){Object.assign(state,createCameraState());}
export function orbitCamera(state,dx,dy){state.yaw=Math.atan2(Math.sin(state.yaw-dx*.006),Math.cos(state.yaw-dx*.006));state.pitch=clamp(state.pitch+dy*.005,.12,1.2);}
export function panCamera(state,dx,dy){state.panRight=clamp(state.panRight-dx*state.distance*.002,-10,10);state.panUp=clamp(state.panUp+dy*state.distance*.002,-5,5);}
export function zoomCamera(state,delta){state.distance=clamp(state.distance*Math.exp(clamp(delta*.001,-20,20)),14,48);}
export function cameraPose(state,subject,heading){
 const angle=heading+state.yaw,sin=Math.sin(angle),cos=Math.cos(angle),horizontal=state.distance*Math.cos(state.pitch);
 const target={x:subject.x+cos*state.panRight,y:subject.y+3+state.panUp,z:subject.z-sin*state.panRight};
 return {target,position:{x:target.x-sin*horizontal,y:Math.max(subject.y+2.4,target.y+state.distance*Math.sin(state.pitch)),z:target.z-cos*horizontal}};
}
export function routeHeading(route,index){
 if(!Array.isArray(route)||!route.length)return 0;
 const i=clamp(Math.trunc(index||0),0,route.length-1);
 const curr=route[i];
 const nextIdx=curr.next!==undefined?curr.next:(curr.defaultNext!==undefined?curr.defaultNext:(i+1<route.length?i+1:undefined));
 if(nextIdx!==undefined&&route[nextIdx]){const dx=route[nextIdx].x-curr.x,dz=route[nextIdx].z-curr.z;if(Math.hypot(dx,dz)>=.1)return Math.atan2(dx,dz);}
 if(i>0){const dx=curr.x-route[i-1].x,dz=curr.z-route[i-1].z;if(Math.hypot(dx,dz)>=.1)return Math.atan2(dx,dz);}
 return 0;
}
export const createFollowRig=(subject={x:0,y:0,z:0},heading=0)=>({subject:{x:subject.x,y:subject.y,z:subject.z},heading:Number.isFinite(heading)?heading:0,initialized:false});
export function snapFollowRig(rig,subject,heading){
 rig.subject.x=subject.x;rig.subject.y=subject.y;rig.subject.z=subject.z;
 if(Number.isFinite(heading))rig.heading=heading;
 rig.initialized=true;return rig;
}
export function stepFollowRig(rig,targetSubject,{dtMs=16.67,reduced=false,snap=false,heading,distance=28}={}){
 rig.subject.y=targetSubject.y;
 if(!rig.initialized||snap)return snapFollowRig(rig,targetSubject,heading);
 // Keep heading locked during movement so corners and U-turns do not spin the camera.
 if(reduced){rig.subject.x=targetSubject.x;rig.subject.z=targetSubject.z;return rig;}
 const dtSec=clamp(dtMs,0,100)/1000,alpha=1-Math.exp(-9*dtSec);
 rig.subject.x+=(targetSubject.x-rig.subject.x)*alpha;
 rig.subject.z+=(targetSubject.z-rig.subject.z)*alpha;
 const maxLag=clamp(distance*.14,1.8,4.2);
 const ex=rig.subject.x-targetSubject.x,ez=rig.subject.z-targetSubject.z,dist=Math.hypot(ex,ez);
 if(dist>maxLag){const k=maxLag/dist;rig.subject.x=targetSubject.x+ex*k;rig.subject.z=targetSubject.z+ez*k;}
 return rig;
}

/** Track gestures in both modes so a drag/secondary click can never select land. */
export function bindCameraInput(canvas,{state,isFollow,onChange,onSelect}){
 const points=new Map(),listeners=[];
 const listen=(name,fn,options)=>{canvas.addEventListener(name,fn,options);listeners.push(()=>canvas.removeEventListener(name,fn,options));};
 const span=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
 const touchPoints=()=>[...points.values()].filter(p=>p.touch);
 const cancel=()=>{for(const id of points.keys())if(canvas.hasPointerCapture?.(id)){try{canvas.releasePointerCapture(id);}catch{}}points.clear();};
 function down(e){
  if(e.pointerType!=='touch'&&![0,1,2].includes(e.button))return;
  const p={x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,touch:e.pointerType==='touch',button:e.button,moved:false,action:e.button===1?'zoom':e.button===2||e.shiftKey||e.ctrlKey||e.metaKey?'pan':'orbit'};
  points.set(e.pointerId,p);if(points.size>1)for(const point of points.values())point.moved=true;
  if(isFollow()){e.preventDefault();try{canvas.setPointerCapture(e.pointerId);}catch{}}
 }
 function move(e){
  const p=points.get(e.pointerId);if(!p)return;
  const touches=touchPoints(),before=touches.length>=2?{span:span(touches[0],touches[1]),mid:mid(touches[0],touches[1])}:null;
  const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;
  if(Math.hypot(p.x-p.startX,p.y-p.startY)>6)p.moved=true;
  if(!isFollow())return;
  e.preventDefault();
  if(p.touch&&before){
   const distance=span(touches[0],touches[1]),center=mid(touches[0],touches[1]);
   if(distance>1&&before.span>1)zoomCamera(state,Math.log(before.span/distance)*1000);
   panCamera(state,center.x-before.mid.x,center.y-before.mid.y);
  }else if(p.action==='zoom')zoomCamera(state,dy*5);
  else if(p.action==='pan')panCamera(state,dx,dy);
  else orbitCamera(state,dx,dy);
  onChange();
 }
 function up(e){
  const p=points.get(e.pointerId);if(!p)return;points.delete(e.pointerId);
  if(!p.moved&&p.button===0&&p.action==='orbit'&&Math.hypot(e.clientX-p.startX,e.clientY-p.startY)<=6&&!points.size)onSelect(e.clientX,e.clientY);
  if(isFollow()&&canvas.hasPointerCapture?.(e.pointerId)){try{canvas.releasePointerCapture(e.pointerId);}catch{}}
 }
 function wheel(e){if(!isFollow())return;e.preventDefault();const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1);zoomCamera(state,pixels);onChange();}
 listen('pointerdown',down);listen('pointermove',move);listen('pointerup',up);listen('pointercancel',cancel);listen('lostpointercapture',e=>points.delete(e.pointerId));listen('wheel',wheel,{passive:false});listen('contextmenu',e=>e.preventDefault());
 return {cancel,dispose(){cancel();listeners.forEach(remove=>remove());}};
}
