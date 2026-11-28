import * as T from 'three';
import {SCENERY_TYPES,createSceneryProp} from './scenery-props.js';
import {getSceneryPlacements} from './scenery-layout.js';

/** Repeated carts share one instanced draw per geometry/material, including their signs. */
export function addCampusScenery(world,clickable){
 const placements=getSceneryPlacements(SCENERY_TYPES),buckets=new Map(),meshes=[];
 // Pocket plazas give the objects a shared setting rather than isolated dots on grass.
 const gardens=new T.Group(),circle=new T.CircleGeometry(1,48),padMaterials=new Map();world.add(gardens);
 const areas=new Map();for(const p of placements){if(!areas.has(p.area))areas.set(p.area,[]);areas.get(p.area).push(p);}
 for(const [area,items] of areas){
  const minX=Math.min(...items.map(p=>p.x)),maxX=Math.max(...items.map(p=>p.x)),minZ=Math.min(...items.map(p=>p.z)),maxZ=Math.max(...items.map(p=>p.z));
  const colors=area==='entrance'?['#f1d6ab','#f8e5c1']:area.includes('garden')||area.includes('forest')?['#83c87d','#a5d293']:['#a7d5be','#b9dfcb'];
  for(let layer=0;layer<2;layer++){
   const color=colors[layer];if(!padMaterials.has(color))padMaterials.set(color,new T.MeshBasicMaterial({color}));
   const pad=new T.Mesh(circle,padMaterials.get(color));pad.rotation.x=-Math.PI/2;pad.position.set((minX+maxX)/2,.76+layer*.012,(minZ+maxZ)/2);pad.scale.set((maxX-minX)/2+6-layer*.65,(maxZ-minZ)/2+6-layer*.65,1);gardens.add(pad);
  }
 }
 for(const placement of placements){
  const prop=createSceneryProp(placement.type);prop.position.set(placement.x,1.1,placement.z);prop.rotation.y=placement.yaw;prop.updateMatrixWorld(true);
  prop.traverse(part=>{if(!part.isMesh)return;const key=part.geometry.uuid+'|'+part.material.uuid;
   if(!buckets.has(key))buckets.set(key,{geometry:part.geometry,material:part.material,items:[]});
   buckets.get(key).items.push({matrix:part.matrixWorld.clone(),placement});
  });
 }
 for(const {geometry,material,items} of buckets.values()){
  const mesh=new T.InstancedMesh(geometry,material,items.length);mesh.castShadow=true;mesh.receiveShadow=true;
  mesh.userData.sceneryInstances=items.map(item=>item.placement);items.forEach((item,i)=>mesh.setMatrixAt(i,item.matrix));
  mesh.computeBoundingBox();mesh.computeBoundingSphere();world.add(mesh);clickable.push(mesh);meshes.push(mesh);
 }
 const emitters=[];
 for(const p of placements){
  if(['takoyaki','squid','sweetpotato','pepperbun','corn'].includes(p.type))for(let i=0;i<2;i++)emitters.push({x:p.x+Math.cos(p.yaw)*i*.35,z:p.z-Math.sin(p.yaw)*i*.35,y:3.4,seed:emitters.length*.71});
  if(p.type==='starfountain')for(let i=0;i<4;i++){const a=i*Math.PI/2;emitters.push({x:p.x+Math.cos(a)*.75,z:p.z+Math.sin(a)*.75,y:3.6,seed:i*.8});}
 }
 const positions=new Float32Array(emitters.length*3),geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(positions,3));
 let mistTexture;
 if(typeof document!=='undefined'){const c=document.createElement('canvas');c.width=c.height=64;const ctx=c.getContext('2d'),g=ctx.createRadialGradient(32,32,0,32,32,30);g.addColorStop(0,'rgba(245,255,255,1)');g.addColorStop(.45,'rgba(245,255,255,.65)');g.addColorStop(1,'rgba(245,255,255,0)');ctx.fillStyle=g;ctx.fillRect(0,0,64,64);mistTexture=new T.CanvasTexture(c);}
 const material=new T.PointsMaterial({color:'#efffff',map:mistTexture||null,size:.35,transparent:true,opacity:.55,depthWrite:false});const mist=new T.Points(geometry,material);mist.frustumCulled=false;world.add(mist);
 return {placements,update(time,reduced){mist.visible=!reduced;if(reduced)return;for(let i=0;i<emitters.length;i++){const e=emitters[i],phase=(time*.00045+e.seed)%1;positions[i*3]=e.x+Math.sin(time*.001+e.seed)*.22;positions[i*3+1]=e.y+phase*1.4;positions[i*3+2]=e.z+Math.cos(time*.001+e.seed)*.18;}geometry.attributes.position.needsUpdate=true;},dispose(){for(const mesh of meshes){world.remove(mesh);mesh.dispose();}world.remove(mist,gardens);circle.dispose();for(const m of padMaterials.values())m.dispose();geometry.dispose();material.dispose();mistTexture?.dispose();}};
}
