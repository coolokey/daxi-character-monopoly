import * as T from 'three';

// Original, closed profile geometry. Coordinates use the game's Y-up convention.
export function planBody(kind,width,depth,height){
 const s=new T.Shape(),rx=width/2,rz=depth/2;
 if(kind==='heart'){
  s.moveTo(0,-rz*.65);s.bezierCurveTo(-rx*1.7,-rz*.1,-rx,rz*1.35,0,rz*.55);s.bezierCurveTo(rx,rz*1.35,rx*1.7,-rz*.1,0,-rz*.65);
 }else if(kind==='bean'){
  s.moveTo(-rx,0);s.bezierCurveTo(-rx,-rz,rx*.65,-rz*1.18,rx,-rz*.2);s.bezierCurveTo(rx*1.4,rz*.9,rx*.1,rz*1.15,-rx*.2,rz*.55);s.bezierCurveTo(-rx*.85,rz*.9,-rx,rz*.5,-rx,0);
 }else if(kind==='fan'){
  s.moveTo(-rx*.38,-rz);s.quadraticCurveTo(-rx*1.3,0,-rx,rz*.5);s.quadraticCurveTo(0,rz*1.4,rx,rz*.5);s.quadraticCurveTo(rx*1.3,0,rx*.38,-rz);s.closePath();
 }else{
  const lobes=kind==='cloud'?5:kind==='flower'?6:0;
  if(lobes){for(let i=0;i<=96;i++){const a=i/96*Math.PI*2,r=1+.09*Math.cos(lobes*a);const x=Math.cos(a)*rx*r,y=Math.sin(a)*rz*r;i?s.lineTo(x,y):s.moveTo(x,y);}s.closePath();}
  else s.absellipse(0,0,rx,rz,0,Math.PI*2,false);
 }
 const g=new T.ExtrudeGeometry(s,{depth:height,bevelEnabled:true,bevelSize:.07,bevelThickness:.07,bevelSegments:2,curveSegments:18,steps:1});
 g.rotateX(-Math.PI/2);g.translate(0,.07,0);return g;
}

export function archShape(width,height,base=0){
 const r=width/2,s=new T.Shape();s.moveTo(-r,base);s.lineTo(r,base);s.lineTo(r,base+height-r);s.bezierCurveTo(r,base+height+r*.34,-r,base+height+r*.34,-r,base+height-r);s.lineTo(-r,base);return s;
}
export function archGeometry(width,height,depth,frame=0){
 const s=archShape(width,height);
 if(frame)s.holes.push(archShape(width-frame*2,height-frame*2,frame));
 const g=new T.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelSize:.025,bevelThickness:.025,bevelSegments:2,curveSegments:14});g.translate(0,0,-depth/2);return g;
}
export function curvedRoof(width,depth,rise=.8,thickness=.16){
 const s=new T.Shape(),n=24;
 const top=x=>rise*(1-Math.pow(Math.abs(x),1.7))+.10*Math.pow(Math.abs(x),6);
 for(let i=0;i<=n;i++){const x=i/n*2-1;i?s.lineTo(x*width/2,top(x)):s.moveTo(x*width/2,top(x));}
 for(let i=n;i>=0;i--){const x=i/n*2-1;s.lineTo(x*width/2,top(x)-thickness);}s.closePath();
 const g=new T.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelSize:.035,bevelThickness:.035,bevelSegments:2,curveSegments:8});g.translate(0,0,-depth/2);return g;
}
export function vessel(radius,height,style='barrel'){
 const profiles={barrel:[[.89,0],[1,.12],[1.04,.42],[1,.79],[.87,1]],flask:[[.48,0],[.89,.07],[1,.32],[.78,.62],[.31,.81],[.29,1]],trunk:[[1.12,0],[1,.12],[.82,.44],[.88,.79],[1.02,1]],bell:[[1,0],[.98,.12],[.74,.52],[.45,.85],[.24,1]]};
 return new T.LatheGeometry(profiles[style].map(([r,y])=>new T.Vector2(r*radius,y*height)),28,0,Math.PI*2);
}
export function leafRoof(length,width,arch=.55){
 const rows=18,cols=10,positions=[],indices=[];
 for(let i=0;i<=rows;i++){const u=i/rows,x=(u-.5)*length,span=Math.sin(Math.PI*u)*width/2;
  for(let j=0;j<=cols;j++){const v=j/cols*2-1;positions.push(x,arch*Math.sin(Math.PI*u)*(1-v*v*.7),span*v);}
 }
 for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){const a=i*(cols+1)+j,b=a+cols+1;indices.push(a,a+1,b,b,a+1,b+1);}
 // A second, reversed skin gives the leaf a real underside without DoubleSide materials.
 const count=positions.length/3;for(let i=0;i<count;i++)positions.push(positions[i*3],positions[i*3+1]-.09,positions[i*3+2]);
 for(let k=0,n=indices.length;k<n;k+=3)indices.push(indices[k]+count,indices[k+2]+count,indices[k+1]+count);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();return g;
}
export function curvedTube(points,radius=.055){return new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),24,radius,7,false);}

export function fabricCanopy(width,depth,drop=.45){
 const g=new T.PlaneGeometry(width,depth,12,12),p=g.attributes.position;
 for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getY(i);p.setXYZ(i,x,-drop*Math.pow(Math.abs(z/(depth/2)),1.5)-.025*Math.cos(x/width*Math.PI),z);}
 g.computeVertexNormals();g.setIndex([...g.index.array].flatMap((_,i,a)=>i%3?[]:[a[i],a[i+2],a[i+1]]));g.computeVertexNormals();return g;
}

export function organicCrown(radius=1,seed=0){
 const g=new T.IcosahedronGeometry(radius,2),p=g.attributes.position;
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),r=1+.065*Math.sin(x*4+seed)*Math.cos(z*5-y*3);p.setXYZ(i,x*r,y*r,z*r);}
 g.computeVertexNormals();return g;
}
