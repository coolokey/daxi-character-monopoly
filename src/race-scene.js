import * as T from 'three';

const COLORS = ['#ff704d','#46b9d5','#f9b849','#ad80e3','#75c97d','#ec78a9'];

export function createRaceScene(canvas, players, reducedMotion=false) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  const scene = new T.Scene();
  scene.background = new T.Color('#8fddf0');
  scene.fog = new T.Fog('#8fddf0', 55, 125);
  const camera = new T.OrthographicCamera(-25, 25, 15, -15, .1, 180);
  const ambient = new T.HemisphereLight('#ffffff','#749066',2.2); scene.add(ambient);
  const sun = new T.DirectionalLight('#fff1c9',2.8);sun.position.set(-15,35,28);scene.add(sun);
  const mat = color => new T.MeshStandardMaterial({ color, roughness: .68 });
  const add = (geo, material, x,y,z, group=scene) => { const mesh = new T.Mesh(geo,material);mesh.position.set(x,y,z);group.add(mesh);return mesh; };
  const box = (w,h,d,color,x,y,z,group=scene) => add(new T.BoxGeometry(w,h,d),mat(color),x,y,z,group);
  const sphere = (r,color,x,y,z,group=scene) => add(new T.SphereGeometry(r,12,10),mat(color),x,y,z,group);
  const laneCount = Math.max(2,players.length), laneGap = laneCount<=8?2.25:laneCount<=16?1.1:.62, width=laneCount*laneGap;
  box(47,.5,width+3,'#e7caa5',0,-.35,0);
  const runners = new Map(), obstacles=[];
  players.forEach((p,i)=>{
    const z=(i-(laneCount-1)/2)*laneGap;
    box(43,.12,laneGap-.08,i%2?'#ef7f73':'#e99776',0,.01,z);
    box(43,.04,.05,'#fff9d9',0,.11,z+laneGap/2);
    const runner=new T.Group();runner.position.set(-19,.2,z);runner.scale.setScalar(Math.min(1,laneGap/1.6));scene.add(runner);
    const c=COLORS[i%COLORS.length];
    sphere(.55,c,0,1.1,0,runner);sphere(.37,'#ffe6c8',0,1.92,0,runner);
    sphere(.09,'#443a3a',.28,2.01,-.16,runner);sphere(.09,'#443a3a',.28,2.01,.16,runner);
    box(.2,.68,.18,'#344d66',-.15,.54,-.23,runner);box(.2,.68,.18,'#344d66',-.15,.54,.23,runner);
    const tag=new T.Sprite(new T.SpriteMaterial({color:c}));tag.scale.set(.65,.65,1);tag.position.set(0,2.85,0);runner.add(tag);
    runners.set(p.userId,{group:runner,z,step:0,stumbleUntil:0});
  });
  box(.3,3,width+3,'#f6fbff',-20,1.5,0);box(.3,3,width+3,'#fff6a9',20,1.5,0);
  for(const x of [-8,4,12]){
    const banana=new T.Group();banana.position.set(x,.25,0);scene.add(banana);
    const curve=new T.CatmullRomCurve3([new T.Vector3(-.8,0,0),new T.Vector3(-.15,1.3,0),new T.Vector3(.5,1.7,0),new T.Vector3(1.05,1.35,0)]);
    add(new T.TubeGeometry(curve,16,.28,8,false),mat('#ffe04b'),0,0,0,banana);
    sphere(.19,'#6b483a',1.06,1.37,0,banana);obstacles.push(banana);
  }
  for(const x of [-2,16]){
    const pencil=new T.Group();pencil.position.set(x,1.45,0);scene.add(pencil);
    add(new T.CylinderGeometry(.24,.24,width+2,8),mat('#7d5de5'),0,0,0,pencil).rotation.x=Math.PI/2;
    sphere(.48,'#fbb7ce',0,0,-width/2-1,pencil);
    obstacles.push(pencil);
  }
  for(const z of [-width/2-2,width/2+2]){
    for(const x of [-17,-5,7,19]){
      add(new T.CylinderGeometry(.2,.45,2.4,8),mat('#f8f4e8'),x,1.1,z);
      sphere(.55,'#ffcf60',x,2.5,z);
    }
  }
  const resize=()=>{
    const w=canvas.clientWidth||innerWidth,h=canvas.clientHeight||innerHeight;
    renderer.setSize(w,h,false);
    const aspect=w/h, span=Math.max(28,width*.75+11,51/aspect);
    camera.left=-span*aspect/2;camera.right=span*aspect/2;camera.top=span/2;camera.bottom=-span/2;
    camera.position.set(5,Math.max(24,width*.85),Math.max(23,width*.82));
    camera.lookAt(0,0,0);camera.updateProjectionMatrix();
  };
  resize();window.addEventListener('resize',resize);
  let frame=0,disposed=false;
  const tick=()=>{
    if(disposed)return;
    const t=performance.now()*.001;
    runners.forEach(({group,step,z,stumbleUntil})=>{
      group.position.x+=((-19+step*3.8)-group.position.x)*(reducedMotion?1:.09);
      group.position.y=reducedMotion?.22:.22+Math.sin(t*9+z)*.12;
      group.rotation.z=reducedMotion?0:stumbleUntil>performance.now()?Math.sin(t*19)*.48:Math.sin(t*8+z)*.09;
    });
    if(!reducedMotion)obstacles.forEach((o,i)=>{o.rotation.y=Math.sin(t*1.8+i)*.28;o.position.y=.25+Math.sin(t*3+i)*.15;});
    renderer.render(scene,camera);frame=requestAnimationFrame(tick);
  };tick();
  return {
    update(progress){runners.forEach((r,id)=>{r.step=Math.max(0,Math.min(10,Number(progress?.[id]?.step)||0));});},
    stumble(userId){const runner=runners.get(userId);if(runner)runner.stumbleUntil=performance.now()+900;},
    dispose(){disposed=true;cancelAnimationFrame(frame);window.removeEventListener('resize',resize);renderer.dispose();scene.clear();},
  };
}
