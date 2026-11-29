import './model-gallery.css';
import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {BUILDING_THEMES,classifyRoom,createRoomBuilding} from './buildings.js';
import {LANDMARKS,LANDMARK_MAP,createLandmarkModel,animateLandmark} from './landmarks.js';

const $=id=>document.getElementById(id);
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const themeById=new Map(BUILDING_THEMES.map(t=>[t.id,t]));
const roomByTheme={
 grade7:{name:'701 教室',cat:'grade7'},grade8:{name:'801 教室',cat:'grade8'},grade9:{name:'901 教室',cat:'grade9'},
 academic:{name:'教務處'},'student-affairs':{name:'學務處'},general:{name:'總務處'},principal:{name:'校長室'},personnel:{name:'人事室'},accounting:{name:'會計室'},counseling:{name:'輔導室'},health:{name:'健康中心'},shop:{name:'員生合作社'},music:{name:'音樂教室'},art:{name:'美術教室'},library:{name:'圖書室'},computer:{name:'電腦教室'},laboratory:{name:'理化實驗室'},woodwork:{name:'木藝教室'},cooking:{name:'餐飲教室'},technology:{name:'科技教室'},meeting:{name:'會議室'},office:{name:'導師辦公室'},community:{name:'家長會辦公室'},storage:{name:'體育器材室'},inclusive:{name:'資源班教室'},kindergarten:{name:'非營利幼兒園'},gym:{name:'學生活動中心大禮堂'},sports:{name:'輕艇隊訓練室'},recycling:{name:'資源回收室'},media:{name:'視聽教室'},language:{name:'本土語教室'},boardgame:{name:'桌遊教室'},history:{name:'校史室'},infrastructure:{name:'消防機房'}
};
const presets={
 grades:{title:'三個年級，三種成長風景。',ids:['grade7','grade8','grade9']},
 offices:{title:'用不同的造型，認識每個處室。',ids:['academic','student-affairs','general']},
 special:{title:'用途不同，大小與模樣也不同。',ids:['library','laboratory','music']},
 service:{title:'把關懷、環保與活力，蓋進校園。',ids:['health','recycling','gym']},
 landmarks:{title:'大溪金品獎・限定 3D 地形地標。',ids:['landmark:wishing-well','landmark:balloon','landmark:wood-pavilion']}
};
const categoryLabels={classroom:'年級教室',office:'行政與服務處室',special:'專科與學習空間',service:'校園服務空間',sports:'運動與活動空間',landmark:'大溪金品獎限定地標'};
let renderer,scene,camera,controls,displayGroup,animationFrame,resizeObserver,disposed=false;
let selectedIds=[...presets.grades.ids],landmarkMeshes=[];
const materials=new Map(),boxGeometry=new RoundedBoxGeometry(1,1,1,2,.12);
function material(color){if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color,roughness:.76}));return materials.get(color);}
function box(parent,color,x,y,z,w,h,d){const m=new T.Mesh(boxGeometry,material(color));m.position.set(x,y,z);m.scale.set(w,h,d);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
function badge(letter,color){const c=document.createElement('canvas');c.width=c.height=192;const ctx=c.getContext('2d');ctx.fillStyle='#fffbe7';ctx.beginPath();ctx.roundRect(6,6,180,180,40);ctx.fill();ctx.strokeStyle=color;ctx.lineWidth=11;ctx.stroke();ctx.fillStyle=color;ctx.font='900 108px Georgia';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(letter,96,105);const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;const s=new T.Sprite(new T.SpriteMaterial({map,depthTest:false,toneMapped:false}));s.scale.set(1.25,1.25,1);s.renderOrder=4;return s;}
function sizeText(t){return `${t.footprint.width} × ${t.footprint.depth} × ${t.footprint.height} 單位`;}
function resolveEntry(id){
 if(id.startsWith('landmark:')){const lm=LANDMARK_MAP[id.slice(9)];if(lm)return {isLandmark:true,lm,id:lm.id,name:`${lm.icon} ${lm.name}`,sub:`地形卡：${lm.cardName}`,description:`${lm.summary} ${lm.flavor}`,color:lm.color,category:'landmark',footprint:lm.footprint};}
 const t=themeById.get(id),room=roomByTheme[id];
 return {isLandmark:false,id,name:t.name,sub:room.name,description:t.description,color:t.color,category:t.category,footprint:t.footprint};
}

function renderCards(){
 $('comparison-cards').classList.toggle('single',selectedIds.length===1);
 $('comparison-cards').innerHTML=selectedIds.map((id,i)=>{const e=resolveEntry(id);return `<article class="comparison-card" style="--model-color:${e.color}"><span class="model-letter">${String.fromCharCode(65+i)}</span><div><small>${escape(e.sub)}</small><h2>${escape(e.name)}</h2></div><p>${escape(e.description)}</p><span class="model-dimensions">寬 × 深 × 高<br>${sizeText(e)}</span></article>`;}).join('');
 const detail=resolveEntry($('theme-select').value)||resolveEntry(selectedIds[0]);
 $('model-details').innerHTML=`<article class="detail-card"><span>✦</span><div><b>${escape(detail.name)}</b><p>${escape(detail.description)}</p></div></article><article class="detail-card"><span>⌂</span><div><b>${escape(categoryLabels[detail.category]||'校園建築')}</b><p>${detail.isLandmark?`對應地形卡：${escape(detail.sub)}。可透過合作社扭蛋或行動星里程碑獲得，布置於自有教室前院。`:`預覽空間：${escape(detail.sub)}。主題依實際用途或年級分類，不依所在大樓任意替換。`}</p></div></article><article class="detail-card"><span>↔</span><div><b>寬 ${detail.footprint.width}・深 ${detail.footprint.depth}・高 ${detail.footprint.height}</b><p>${detail.isLandmark?'於遊戲中置於教室前院右側（縮放 0.52 倍），模型工坊內以 1.35 倍展示細節。':'以同一模型單位呈現。圖書館、大型場館與一般處室保留各自比例，沒有逐座縮成相同大小。'}</p></div></article>`;
}
function populateStage(){
 renderCards();if(!scene)return;
 landmarkMeshes=[];
 if(displayGroup){displayGroup.traverse(o=>{if(o.isSprite)o.material.map?.dispose();if(o.isSprite)o.material.dispose();});scene.remove(displayGroup);}
 displayGroup=new T.Group();displayGroup.name='same-scale-model-comparison';scene.add(displayGroup);
 const offsets=selectedIds.length===1?[0]:[-11,0,11];
 selectedIds.forEach((id,i)=>{
  const entry=resolveEntry(id);
  const pedestal=new T.Group();pedestal.position.set(offsets[i],0,0);displayGroup.add(pedestal);
  box(pedestal,'#cfb97d',0,-.50,0,10.1,.35,9.1);box(pedestal,'#fff2cb',0,-.26,0,10,.30,9);box(pedestal,'#fffbea',0,-.07,0,9.7,.12,8.7);
  if(entry.isLandmark){
   const model=createLandmarkModel(entry.id);model.name=`gallery-landmark-${entry.id}`;model.scale.setScalar(1.35);model.position.set(0,0,0);pedestal.add(model);landmarkMeshes.push(model);
   const letter=badge(String.fromCharCode(65+i),entry.color);letter.position.set(-3.9,.9,4.6);pedestal.add(letter);
  }else{
   const theme=themeById.get(id),room=roomByTheme[id];
   if(classifyRoom(room)!==id)throw Error(`模型預覽用途與主題不符：${id}`);
   const model=createRoomBuilding({...room,id:`gallery-${id}`},{preview:true});model.name=`gallery-model-${id}`;model.scale.set(1,1,1);model.position.set(0,0,0);pedestal.add(model);
   const letter=badge(String.fromCharCode(65+i),theme.color);letter.position.set(-3.9,.9,4.6);pedestal.add(letter);
   for(const side of [-1,1])box(pedestal,theme.color,side*(theme.footprint.width/2),.1,theme.footprint.depth/2+.45,.06,.09,.55);
   box(pedestal,theme.color,0,.1,theme.footprint.depth/2+.45,theme.footprint.width,.07,.06);
  }
 });
}
function resetView(){if(!camera)return;camera.position.set(-16,20,31);camera.zoom=selectedIds.length===1?1.85:1.25;camera.updateProjectionMatrix();controls.target.set(0,2,0);controls.update();}
function selectPreset(key){const preset=presets[key];if(!preset)return;selectedIds=[...preset.ids];$('view-title').textContent=preset.title;document.querySelectorAll('[data-preset]').forEach(b=>{const active=b.dataset.preset===key;b.classList.toggle('selected',active);b.setAttribute('aria-pressed',String(active));});$('theme-select').value=selectedIds[0];populateStage();resetView();}

$('theme-select').innerHTML=`<optgroup label="校園建築主題">${BUILDING_THEMES.filter(t=>roomByTheme[t.id]).map(t=>`<option value="${t.id}">${escape(t.name)}・${escape(roomByTheme[t.id].name)}</option>`).join('')}</optgroup><optgroup label="大溪金品獎限定地標">${LANDMARKS.map(l=>`<option value="landmark:${l.id}">${escape(l.icon+' '+l.name)}（${escape(l.cardName)}）</option>`).join('')}</optgroup>`;
$('theme-select').value='grade7';
$('theme-select').onchange=renderCards;
document.querySelectorAll('[data-preset]').forEach(b=>b.onclick=()=>selectPreset(b.dataset.preset));
$('show-single').onclick=()=>{selectedIds=[$('theme-select').value];$('view-title').textContent=`仔細看看：${resolveEntry(selectedIds[0]).name}`;document.querySelectorAll('[data-preset]').forEach(b=>{b.classList.remove('selected');b.setAttribute('aria-pressed','false');});populateStage();resetView();};
$('restore-three').onclick=()=>selectPreset('grades');
$('gallery-reset').onclick=resetView;
$('gallery-zoom-in').onclick=()=>{if(camera){camera.zoom=T.MathUtils.clamp(camera.zoom+.25,.65,3.5);camera.updateProjectionMatrix();}};
$('gallery-zoom-out').onclick=()=>{if(camera){camera.zoom=T.MathUtils.clamp(camera.zoom-.25,.65,3.5);camera.updateProjectionMatrix();}};
$('gallery-spin').onclick=()=>{if(!controls)return;controls.autoRotate=!controls.autoRotate;$('gallery-spin').setAttribute('aria-pressed',String(controls.autoRotate));$('gallery-spin').textContent=controls.autoRotate?'停止旋轉':'自動旋轉';};

try{
 const canvas=$('models-canvas');renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 scene=new T.Scene();scene.add(new T.HemisphereLight('#fff8e1','#619da0',1.9));const sun=new T.DirectionalLight('#fff1ce',2.7);sun.position.set(-15,28,16);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-25,right:25,top:20,bottom:-20,near:1,far:70});sun.shadow.bias=-.0007;sun.shadow.normalBias=.08;scene.add(sun);
 const floor=new T.Mesh(new T.PlaneGeometry(120,90),material('#9bdbc6'));floor.rotation.x=-Math.PI/2;floor.position.y=-.72;floor.receiveShadow=true;scene.add(floor);
 for(let i=-5;i<=5;i++){box(scene,'#c1e9d4',i*6,-.7,-2,.035,.025,64);box(scene,'#c1e9d4',0,-.7,i*6,75,.025,.035);}
 camera=new T.OrthographicCamera(-24,24,14,-14,.1,250);controls=new OrbitControls(camera,canvas);controls.enableDamping=true;controls.dampingFactor=.07;controls.minZoom=.65;controls.maxZoom=3.5;controls.minPolarAngle=.15;controls.maxPolarAngle=Math.PI*.47;controls.enablePan=true;controls.autoRotateSpeed=.7;
 const resize=()=>{const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);const aspect=w/h,halfHeight=Math.max(13,21/aspect);camera.left=-halfHeight*aspect;camera.right=halfHeight*aspect;camera.top=halfHeight;camera.bottom=-halfHeight;camera.updateProjectionMatrix();};
 resizeObserver=new ResizeObserver(resize);resizeObserver.observe(canvas);resize();resetView();
 let last=0;const draw=t=>{if(disposed)return;animationFrame=requestAnimationFrame(draw);if(document.hidden||t-last<30)return;last=t;for(const lm of landmarkMeshes)animateLandmark(lm,t,false);controls.update();renderer.render(scene,camera);};animationFrame=requestAnimationFrame(draw);
}catch(error){scene=null;$('models-canvas').hidden=true;$('webgl-fallback').hidden=false;document.querySelector('.live-badge').textContent='模型資訊模式';document.querySelectorAll('.viewer-controls button').forEach(b=>b.disabled=true);console.warn('Model gallery WebGL unavailable:',error.message);}
selectPreset('grades');
window.addEventListener('pagehide',()=>{disposed=true;cancelAnimationFrame(animationFrame);resizeObserver?.disconnect();controls?.dispose();renderer?.dispose();});
