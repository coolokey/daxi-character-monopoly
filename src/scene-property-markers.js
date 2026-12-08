import * as T from 'three';
import {ROOM_MAP,ROOMS} from './data.js';
import {HEROES} from './characters.js';

const axis=new T.Vector3(0,1,0);
const unitBox=new T.BoxGeometry(1,1,1);
const flagGeometry=new T.BufferGeometry();
flagGeometry.setAttribute('position',new T.Float32BufferAttribute([0,0,0,1.75,.32,0,0,.95,0],3));
flagGeometry.computeVertexNormals();

/** Visual-only owner overlays; no mutation of the authoritative game object. */
export function createPropertyMarkers(world){
 const group=new T.Group();group.name='property-owner-markers';world.add(group);
 const mats=[
  new T.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:.24,depthWrite:false}),
  new T.MeshBasicMaterial({color:'#ffffff',toneMapped:false}),
  new T.MeshStandardMaterial({color:'#fff8e8',roughness:.66}),
  new T.MeshBasicMaterial({color:'#ffffff',toneMapped:false,side:T.DoubleSide}),
 ];
 const make=(geo,mat,count,name)=>{const mesh=new T.InstancedMesh(geo,mat,count);mesh.name=name;mesh.count=0;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false;group.add(mesh);return mesh;};
 const fill=make(unitBox,mats[0],ROOMS.length,'owner-parcel-fill');
 const border=make(unitBox,mats[1],ROOMS.length*4,'owner-parcel-border');
 const poles=make(unitBox,mats[2],ROOMS.length,'owner-parcel-poles');
 const flags=make(flagGeometry,mats[3],ROOMS.length,'owner-parcel-flags');
 const pos=new T.Vector3(),scale=new T.Vector3(),rot=new T.Quaternion(),matrix=new T.Matrix4(),local=new T.Vector3(),color=new T.Color();
 let lastSignature='';
 const put=(mesh,index,x,y,z,sx,sy,sz,tint)=>{
  local.set(x,0,z).applyQuaternion(rot);
  pos.set(r.parcelX+local.x,y,r.parcelZ+local.z);
  scale.set(sx,sy,sz);matrix.compose(pos,rot,scale);mesh.setMatrixAt(index,matrix);
  if(tint)mesh.setColorAt(index,color);
 };
 let r;
 function update(game){
  const entries=Object.entries(game?.properties||{}).filter(([id,p])=>ROOM_MAP[id]&&Number.isInteger(p?.owner)&&game.players[p.owner]);
  const signature=entries.map(([id,p])=>`${id}:${p.owner}:${game.players[p.owner].heroId}`).join('|');
  if(signature===lastSignature)return;
  lastSignature=signature;
  fill.count=entries.length;border.count=entries.length*4;poles.count=entries.length;flags.count=entries.length;
  entries.forEach(([id,prop],i)=>{
   r=ROOM_MAP[id];rot.setFromAxisAngle(axis,r.yaw);
   color.set(HEROES.find(h=>h.id===game.players[prop.owner].heroId)?.color||HEROES[0].color);
   put(fill,i,0,1.48,0,r.lotWidth-.24,.06,r.lotDepth-.24,true);
   for(const side of [-1,1]){
    put(border,i*4+(side===-1?0:1),side*r.lotWidth/2,1.76,0,.52,.38,r.lotDepth,true);
    put(border,i*4+(side===-1?2:3),0,1.76,side*r.lotDepth/2,r.lotWidth,.38,.52,true);
   }
   const fx=r.lotWidth/2-.48,fz=r.lotDepth/2-.48;
   put(poles,i,fx,4.4,fz,.22,5.6,.22,false);
   put(flags,i,fx,6.6,fz,1.35,1.35,1.35,true);
  });
  for(const mesh of [fill,border,poles,flags]){mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;mesh.computeBoundingSphere();}
 }
 function dispose(){world.remove(group);for(const mesh of [fill,border,poles,flags])mesh.dispose();for(const mat of mats)mat.dispose();}
 return {group,update,dispose};
}
