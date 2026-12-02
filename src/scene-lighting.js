import * as T from 'three';
import {MAP_SCALE} from './data.js';

/** One broad afternoon key light and a gentle sky/ground fill for the whole campus. */
export function addCampusLighting(scene){
 const center=new T.Vector3(-25*MAP_SCALE/1.8,0,8*MAP_SCALE/1.8);
 const ambient=new T.HemisphereLight('#fff6df','#6b9984',1.27);
 const sun=new T.DirectionalLight('#ffe9c3',2.05);
 sun.target.position.copy(center);
 sun.position.copy(center).add(new T.Vector3(-145,270,165));
 sun.castShadow=true;
 sun.shadow.mapSize.set(2048,2048);
 Object.assign(sun.shadow.camera,{left:-425,right:425,top:325,bottom:-325,near:1,far:850});
 sun.shadow.camera.updateProjectionMatrix();
 sun.shadow.bias=-.00012;
 sun.shadow.normalBias=.075;
 scene.add(ambient,sun,sun.target);
 return {ambient,sun,dispose(){scene.remove(ambient,sun,sun.target);sun.shadow.dispose();}};
}
