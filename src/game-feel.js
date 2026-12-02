const clamp01=value=>Math.min(1,Math.max(0,value));

/** One tile is one hop; the camera should follow only the ground-plane position. */
export function hopHeight(progress){
 const u=clamp01(progress);
 return u===0||u===1?0:1.55*Math.pow(Math.sin(Math.PI*u),.85);
}

/** Elastic overshoot for a newly claimed plot or placed decoration. */
export function elasticPop(progress){
 const u=clamp01(progress);
 if(u===0||u===1)return u;
 return Math.pow(2,-10*u)*Math.sin((u*10-.75)*(2*Math.PI)/3)+1;
}

/** Small, transient push-in without changing the player's camera controls. */
export function celebrationZoom(progress){
 const u=clamp01(progress);
 return 1-.055*Math.sin(Math.PI*u);
}
