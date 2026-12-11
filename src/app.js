import './style.css';
import './revamp.css';
import './festival.css';
import './carnival.css';
import './dice-stage.css';
import './game-feel.css';
import './items.css';
import './online.css';
import './home.css';
import './hud-glass.css';
import './race.css';
import './marble.css';
import './minigames/host.css';
import './duel/view.css';
import {createDiceStage} from './dice-stage.js';
import {ZONES,ZONE_MAP,ROOMS,ROOM_MAP,DECORATIONS,ROUTE,ROUTE_EDGES,JUNCTIONS,JUNCTION_MAP,AVATARS,TILE_LABELS,TRACK_START,TRACK_END,STADIUM,CAMPUS_LANDMARKS,MAP_SCALE,BATTLE_SPAWNS} from './data.js';
import {ITEMS,ITEM_MAP,MAX_BAG_SIZE,OVERFLOW_COINS,getItemPrice} from './items.js';
import {LANDMARKS,LANDMARK_MAP,LANDMARK_GACHA_PRICE,STAR_MILESTONE_STEP,MAX_LANDMARK_CARDS} from './landmarks.js';
import {createGame,createPracticeGame,createBattleGame,computeBattleScores,roll,setDiceCount,advance,getAvailableBranches,chooseBranch,resolveEvent,resolveMarble,resolveMinigame,resolveDuel,endTurn,recoverInterruptedTurn,answerRoom,canBuy,buyRoom,decorateRoom,getDecorateCost,getExpectedQuestionBonus,buyItem,useItem,consumePendingPeerCoins,buyLandmarkGacha,applyLandmarkCard,CAMPUS_BOOTHS,CAMPUS_BOOTH_MAP,isOpenBoothPlot,getBoothFee,getBoothOwnerBonus,getBoothUpgradeCost,canBuyBooth,buyBooth,canUpgradeBooth,upgradeBooth,resolveTerritoryAppeal,counterPenaltyWithUmbrella,restore,drawCard,nextCard,randomInt,SAVE_KEY,log,CLASSROOM_GOAL_PRESETS,evaluateClassroomGoal,computeCoopProgress,advanceTutorialState,dismissTutorial,skipTeacherQuestion,forceFinishClassroomGame,computeConclusionInsights} from './engine.js';
import {spawnFloatText,spawnParticles,spawnConfetti,pulseScreen,playGachaReveal} from './juice.js';
import {CHANCE,DESTINY,REFLECTIONS} from './content.js';
import {play,startMusic,syncMusic,stopMusic} from './audio.js';
import {speakHero,stopHeroVoice,syncHeroVoiceVolume} from './voices.js';
import {createRaceView} from './race-ui.js';
import {createMarbleView} from './marble-ui.js';
import {ALL_BOOTH_TILES,getBattleDuelCandidateTiles} from './minigames/booth-tiles.js';
import {createDuelQuestionSet} from './duel/math.js';
import {createDuelState,submitDuelAnswer} from './duel/state.js';
import {createDuelClient} from './duel/client.js';
import {createDuelView} from './duel/view.js';
import {createDuelVoice} from './duel/voice.js';
import {DUEL_MODES} from './duel/modes.js';
import {fireLocalTank,tankDistance} from './duel/tank.js';
import {resolveSfxCue} from './minigames/sfx.js';
import {HEROES} from './characters.js';
import {SCENERY_TYPES} from './scenery-props.js';
import {drawRoomQuestion,drawZoneQuestion,mergeSharedRecentQuestions} from './question-deck.js';
import {SCHOOL_STANDARD_QUESTIONS} from './room-questions.js';
import {migrateV2,migrateV3} from './save-migration.js';
import {MIN_READ_MS,getTaipeiDateKey,isTestLeaderboardEntry} from './online-logic.js';
import {initOnline,getOnlineMode,getProfile,isGoogleAuthEnabled,signInWithGoogle,signInWithClassPin,signOut,getTodayBlitz,submitDailyBlitz,hasCompletedTodayBlitz,validateClassPinInput,recordBoardActivity,fetchLeaderboards,saveCloudGame,loadCloudGame,checkIsTeacher,teacherResetStudentPin} from './online-client.js';
import {createBattleRoom,joinBattleRoom,getBattleRoomState,updateLobbyHero,leaveBattleRoom,startBattleRoom,configureBattleDuelTiles,syncMyBattlePlayer,claimBattleProperty,claimBattleBooth,grantBattlePeerCoins,grantBattleRoomPermit,useBattleToolkitProperty,applyBattleTurnEvent,claimBattleLandmarkShare,recordBattleQuestion,advanceBattleTurn,finishBattleRoom,subscribeBattleRoom,normalizeRoomCode,toBattleGamePlayers,mapBattleRpcError,startBattleRace,getBattleRaceQuestion,answerBattleRace} from './battle-client.js';

const $=id=>document.getElementById(id);
const diceStage=createDiceStage();
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function getStored(key){try{return localStorage.getItem(key);}catch{return null;}}
function putStored(key,value){try{localStorage.setItem(key,value);return true;}catch{return false;}}
let settings={muted:false,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,volume:.45,musicVolume:.4,current:0,moveSpeed:'normal',projectorMode:false,hideLeaderboard:true};
try{const old=JSON.parse(getStored('daxi-settings')||'null');if(old&&typeof old.muted==='boolean'&&typeof old.reduced==='boolean')settings={...settings,muted:old.muted,reduced:old.reduced,volume:Math.max(0,Math.min(1,Number.isFinite(Number(old.volume))?Number(old.volume):.45)),musicVolume:Math.max(0,Math.min(1,Number.isFinite(Number(old.musicVolume))?Number(old.musicVolume):.4)),moveSpeed:['normal','fast','instant'].includes(old.moveSpeed)?old.moveSpeed:'normal',projectorMode:Boolean(old.projectorMode),hideLeaderboard:old.hideLeaderboard!==undefined?Boolean(old.hideLeaderboard):true,current:0};}catch{}
let game=null,scene=null,sceneLoading=false,sceneUnavailable=false,animating=false,loadingModal=false,rescueBusy=false,runId=0,lockedModal=false,toastTimer,speechTimer,speechHideTimer,cloudSaveInfo=null;
let homeSetupCount=2,homeSelectedHeroes=AVATARS.map(a=>a.heroId),homeFormTouched=false,modalViewSeq=0,lastFocusedBeforeModal=null;
let homeViewMode='main',homeClassroomGoal='none',homeGoalManuallySet=false,homeTutorialOn=true,skipMoveAnim=false,discussionPaused=false,discussionNote='',classroomTimerHandle=null,handoffTimer=null;
let cloudSaveTimer=null,cloudSaveChain=Promise.resolve(),pendingCloudSnapshot=null,pendingCloudUid=null,cloudConflictPrompting=false,battleRoomPermitPromise=Promise.resolve();
let activeTurnCoins={turn:0,player:0,roll:0,tile:0};
const ROOM_NAME_COUNTS=ROOMS.reduce((m,r)=>m.set(r.name,(m.get(r.name)||0)+1),new Map());
const roomDisplayName=r=>!r?'':(ROOM_NAME_COUNTS.get(r.name)||0)>1?`${r.name}（${r.code}）`:r.name;
let activeBattleSub=null,battleTimerHandle=null,battleFinishing=false,afterAuthAction=null,cachedBattleRoom=null;
let raceView=null,raceQuestionLoading=false,raceQuestionId=null,raceDismissed=false,raceBoardResumed=false,raceRewardSynced=false,rescueAfterRace=false,marbleView=null,minigameHost=null,minigameLoading=false,battleMutating=false;
const duelClient=createDuelClient();
let duelView=null,duelPollTimer=null,duelMatchId=null,duelLatest=null,duelBusy=false,duelLocalTimer=null,duelSeenSeq=0,duelSyncEpoch=0;
const storedRaw=getStored(SAVE_KEY),currentSaved=restore(storedRaw);let saved=currentSaved||migrateV3(getStored('daxi-kindness-v3'))||migrateV2(getStored('daxi-kindness-v2'));const wasMigrated=!!saved&&!currentSaved;const modal=$('modal');
const pause=ms=>new Promise(r=>setTimeout(r,settings.reduced?0:ms));
function showSpeechBubble(hero,text){
 let el=$('hero-speech-bubble');
 const bubbleHost=document.getElementById('app')||document.body;
 if(!el){
  el=document.createElement('div');
  el.id='hero-speech-bubble';
  el.className='hero-speech-bubble';
  el.setAttribute('role','status');
  el.setAttribute('aria-live','polite');
  el.hidden=true;
  bubbleHost.appendChild(el);
 }else if(el.parentNode!==bubbleHost){
  bubbleHost.appendChild(el);
 }
 el.style.setProperty('--speaker-color',hero.color||'#ff9d3b');
 el.innerHTML=`<b>${esc(hero.name)}</b><span>${esc(text)}</span>`;
 clearTimeout(speechHideTimer);
 el.hidden=false;
 requestAnimationFrame(()=>el.classList.add('show'));
 clearTimeout(speechTimer);
 speechTimer=setTimeout(()=>{
  el.classList.remove('show');
  speechHideTimer=setTimeout(()=>{if(!el.classList.contains('show'))el.hidden=true;},220);
 },2800);
}
function say(cue,playerIndex=game?.current){
 if(!game||playerIndex==null)return;
 const h=heroFor(playerIndex);
 speakHero(h.id,cue,settings,({text})=>showSpeechBubble(h,text));
}
function duelVoice(heroId,cue){
 const hero=HEROES.find(item=>item.id===heroId)||HEROES[0];
 speakHero(hero.id,cue,settings,({text})=>showSpeechBubble(hero,text));
}
const duelAudio=createDuelVoice({settings,onSpeak:({heroId,text})=>showSpeechBubble(HEROES.find(h=>h.id===heroId)||HEROES[0],text)});
function duelAnswerVoice(actor,target,correct,winner=null){void duelAudio.play({actor,target,correct,winner});}
function clearDuelTimers(){clearTimeout(duelPollTimer);duelPollTimer=null;clearTimeout(duelLocalTimer);duelLocalTimer=null;duelAudio.cancel();}
function disposeDuel(){clearDuelTimers();duelView?.dispose();duelView=null;duelMatchId=null;duelLatest=null;duelBusy=false;settings.presentationActive=false;}
async function finishDuel(){
 const snapshot=duelLatest;
 if(duelMatchId)duelDismissedIds.add(duelMatchId);
 disposeDuel();
 if(snapshot?.kind==='formal'&&game?.roomCode){
  const latest=await getBattleRoomState(game.roomCode).catch(()=>null);
  if(latest){cachedBattleRoom=latest.room;game.endsAt=latest.room.endsAt;latest.players.forEach(remote=>{const local=game.players.find(p=>p.userId===remote.userId);if(local){local.coins=remote.coins;local.receivedCoins=Math.max(local.receivedCoins||0,remote.receivedCoins||0);}});}
 }
 if(game?.phase==='event'&&game.queue?.[0]?.kind==='duel'&&
    (!snapshot?.kind||snapshot.kind!=='formal'||snapshot.challenger?.id===getProfile()?.userId)){
  resolveDuel(game,{serverAwarded:game.mode==='battle-realtime'});save();render();
  if(game.phase==='event')presentEvent();
 }else if(!game)setup();
}
const duelDismissedIds=new Set();
function isStaleDuelState(prev,next){
 if(!prev||!next)return false;
 if(prev.id&&next.id&&prev.id!==next.id)return false;
 if(prev.status==='ended'&&next.status!=='ended')return true;
 const prevSeq=Number(prev.eventSeq??prev.lastEvent?.seq??0),nextSeq=Number(next.eventSeq??next.lastEvent?.seq??0);
 if(nextSeq<prevSeq)return true;
 if(nextSeq===prevSeq&&Number(next.questionIndex||0)<Number(prev.questionIndex||0))return true;
 return false;
}
function renderDuelState(state){
 if(isStaleDuelState(duelLatest,state))return;
 const previous=duelLatest;
 duelLatest=state;
 const me=getProfile()?.userId;
 if(!duelView){
  if(modal.open)modal.close();
  settings.presentationActive=true;
  duelView=createDuelView({onSound:cue=>play(cue,settings),
   onFire:async(angle,power)=>{
    if(duelBusy||!duelMatchId)return;
    const id=duelMatchId;duelBusy=true;duelSyncEpoch++;clearTimeout(duelPollTimer);duelPollTimer=null;
    try{const next=await duelClient.fire(id,angle,power);if(duelMatchId===id)renderDuelState(next);}
    catch(err){notify(err.message);await refreshDuelState();}
    finally{duelBusy=false;const fireButton=duelView?.root.querySelector('#tank-fire');if(fireButton)fireButton.disabled=false;if(duelMatchId===id&&!duelPollTimer)duelPollTimer=setTimeout(refreshDuelState,600);}
   },
   onAnswer:async(index,choice)=>{
    if(duelBusy||!duelMatchId)return;
    const id=duelMatchId;duelBusy=true;duelSyncEpoch++;clearTimeout(duelPollTimer);duelPollTimer=null;
    try{const next=await duelClient.answer(id,index,choice);if(duelMatchId===id)renderDuelState(next);}
    catch(err){notify(err.message);await refreshDuelState();}
    finally{duelBusy=false;if(duelMatchId===id&&!duelPollTimer)duelPollTimer=setTimeout(refreshDuelState,600);}
   },
   onAccept:async()=>{
    if(duelBusy||!duelMatchId)return;
    const id=duelMatchId;duelBusy=true;duelSyncEpoch++;clearTimeout(duelPollTimer);duelPollTimer=null;
    try{const next=await duelClient.acceptFormal(id);if(duelMatchId===id)renderDuelState(next);}
    catch(err){notify(err.message);}
    finally{duelBusy=false;if(duelMatchId===id&&!duelPollTimer)duelPollTimer=setTimeout(refreshDuelState,600);}
   },
   onCancel:async()=>{if(duelBusy)return;duelBusy=true;duelSyncEpoch++;try{await duelClient.cancel(duelMatchId);}catch(err){notify(err.message);}finally{duelBusy=false;await finishDuel();}},
   onExit:async()=>{if(duelBusy)return;duelSyncEpoch++;if(duelLatest?.status==='waiting'&&duelMatchId){try{await duelClient.cancel(duelMatchId);}catch{}}await finishDuel();},
  });
 }
 duelView.update(state,me);
 const event=state.lastEvent;
 if(event&&event.seq>duelSeenSeq&&previous){
  duelSeenSeq=event.seq;
  const hero=event.player===state.challenger?.id?state.challenger?.hero:state.opponent?.hero;
  play(event.correct?'correct':'retry',settings);
  const target=event.player===state.challenger?.id?state.opponent?.hero:state.challenger?.hero;
  const winner=state.status==='ended'?(state.winner===state.challenger?.id?state.challenger?.hero:state.winner===state.opponent?.id?state.opponent?.hero:null):null;
  if(event.kind==='aim')duelVoice(hero,'good');else duelAnswerVoice(hero,target,event.correct,winner);
 }
 if(state.status==='ended'&&previous?.status!=='ended'&&state.winner&&!(event&&event.seq>0&&previous&&event.seq>Number(previous.eventSeq||0))){
  const winner=state.winner===state.challenger?.id?state.challenger:state.opponent;
  duelVoice(winner?.hero,'win');
 }
}
async function refreshDuelState(){
 const id=duelMatchId;if(!id)return;
 const epoch=duelSyncEpoch;
 try{const state=await duelClient.getState(id);if(duelMatchId===id&&epoch===duelSyncEpoch&&!duelBusy)renderDuelState(state);}
 catch(err){if(duelMatchId===id)notify(`對決同步中：${err.message}`);}
 if(duelMatchId===id)duelPollTimer=setTimeout(refreshDuelState,600);
}
async function openOnlineDuel(id){
 if(!id||duelDismissedIds.has(id)||duelMatchId===id)return;
 if(duelMatchId)disposeDuel();
 duelMatchId=id;duelSeenSeq=0;duelSyncEpoch++;
 try{const state=await duelClient.getState(id);if(duelMatchId!==id)return;renderDuelState(state);duelPollTimer=setTimeout(refreshDuelState,600);}
 catch(err){
  if(duelMatchId===id){
   if(game)duelDismissedIds.add(id);
   disposeDuel();if(!game)setup();
   notify(`無法開啟對決：${err.message}。請重新加入或建立練習房。`);
  }
 }
}
function checkRoomDuel(room){
 if(room?.duelId&&['waiting','playing'].includes(room.duelStatus)&&!duelView&&!duelDismissedIds.has(room.duelId))void openOnlineDuel(room.duelId);
}
function launchLocalDuel({practice=false,fromBoard=false,targetIndex=1,gameMode='duel'}={}){
 const challenger=practice?{id:'local-player',name:'練習玩家',hero:getProfile()?.heroId||HEROES[0].id}:{id:'local-player',name:game.players[game.current].name,hero:heroFor(game.current).id};
 const opponent=practice?{id:'cpu',name:'練習電腦',hero:HEROES.find(h=>h.id!==challenger.hero)?.id||HEROES[1].id}:{id:'local-opponent',name:game.players[targetIndex].name,hero:heroFor(targetIndex).id};
 let state=createDuelState(createDuelQuestionSet(Date.now()),{gameMode});
 let localEventSeq=0;
 const localMode=!practice;
 const viewState=()=>({kind:practice?'practice':'formal',status:state.status,
  challenger,opponent,gameMode,pendingShot:state.pendingShot?{player:state.pendingShot.seat===0?challenger.id:opponent.id}:null,questionIndex:state.questionIndex,question:state.questions[state.questionIndex]||null,
  eligible:state.eligible.flatMap((flag,index)=>flag?[index===0?challenger.id:opponent.id]:[]),
  scores:state.scores,health:state.health,winner:state.winner===null?null:state.winner===0?challenger.id:opponent.id,
  lastEvent:state.lastAnswer?{...state.lastAnswer,player:state.lastAnswer.seat===0?challenger.id:opponent.id,seq:localEventSeq}:null,
  eventSeq:localEventSeq});
 const finish=()=>{clearDuelTimers();duelView?.dispose();duelView=null;settings.presentationActive=false;
  const onBoard=Boolean(fromBoard||(!practice&&game?.phase==='event'&&game.queue[0]?.kind==='duel'));
  if(onBoard&&game?.phase==='event'&&game.queue[0]?.kind==='duel'){
   const winnerPlayerIndex=state.status==='ended'&&state.winner!==null?(state.winner===0?game.current:(practice?null:targetIndex)):null;
   resolveDuel(game,{winnerPlayerIndex});
   save();render();if(game.phase==='event')presentEvent();
  }else if(practice&&!onBoard)setup();};
 const fireLocal=(angle,power,seat=state.pendingShot?.seat)=>{
  const next=fireLocalTank(state,seat,angle,power);if(next===state)return;state=next;localEventSeq++;
  const answer=state.lastAnswer;duelAnswerVoice(seat===0?challenger.hero:opponent.hero,seat===0?opponent.hero:challenger.hero,answer.hit,state.status==='ended'&&state.winner!==null?(state.winner===0?challenger.hero:opponent.hero):null);
  duelView.update(viewState(),challenger.id,{localMode,gameMode});if(state.status!=='ended')scheduleCpu();
 };
 duelView=createDuelView({onSound:cue=>play(cue,settings),onFire:(angle,power)=>fireLocal(angle,power,localMode?state.pendingShot?.seat:0),onAnswer:(_,choice,seat)=>{
  state=submitDuelAnswer(state,localMode?seat:0,choice);
  const answer=state.lastAnswer;
  if(answer)localEventSeq++;
  if(answer?.kind==='aim'){play('correct',settings);duelVoice(answer.seat===0?challenger.hero:opponent.hero,'good');}
  else if(answer){play(answer.correct?'correct':'retry',settings);duelAnswerVoice(answer.seat===0?challenger.hero:opponent.hero,answer.seat===0?opponent.hero:challenger.hero,answer.correct,state.status==='ended'&&state.winner!==null?(state.winner===0?challenger.hero:opponent.hero):null);}
  duelView.update(viewState(),challenger.id,{localMode,gameMode});
  if(state.status==='ended')return;
  scheduleCpu();
 },onCancel:finish,onExit:finish});
 const scheduleCpu=()=>{clearTimeout(duelLocalTimer);if(practice&&state.status==='playing'&&state.pendingShot?.seat===1){duelLocalTimer=setTimeout(()=>fireLocal(45,Math.round(Math.sqrt(tankDistance(state.questionIndex)*9.8))),1500);return;}if(!practice||state.status!=='playing'||!state.eligible[1])return;
  duelLocalTimer=setTimeout(()=>{if(!duelView||state.status!=='playing'||!state.eligible[1])return;
   const index=Math.random()<.55?state.questions[state.questionIndex].answerIndex:(state.questions[state.questionIndex].answerIndex+1)%4;
   state=submitDuelAnswer(state,1,index);
   if(state.lastAnswer)localEventSeq++;
   const answer=state.lastAnswer;play(answer.correct?'correct':'retry',settings);if(answer.kind==='aim')duelVoice(opponent.hero,'good');else duelAnswerVoice(opponent.hero,challenger.hero,answer.correct,state.status==='ended'&&state.winner!==null?(state.winner===0?challenger.hero:opponent.hero):null);
   duelView.update(viewState(),challenger.id,{localMode,gameMode});if(state.status!=='ended')scheduleCpu();
  },state.eligible[0]?4500:900);};
 if(modal.open)modal.close();settings.presentationActive=true;duelView.update(viewState(),challenger.id,{localMode,gameMode});scheduleCpu();
}
function isBattleMode(){return Boolean(game&&(game.mode==='battle-realtime'||game.mode==='battle-turn'));}
function isMyBattleTurn(){
 if(!game||game.mode!=='battle-turn')return true;
 const uid=getProfile()?.userId;
 return uid?game.players[game.current]?.userId===uid:true;
}
function stopBattleSession(){
 rescueBusy=false;
 disposeDuel();
 raceView?.dispose();raceView=null;raceQuestionId=null;raceQuestionLoading=false;raceDismissed=false;raceBoardResumed=false;raceRewardSynced=false;rescueAfterRace=false;marbleView?.dispose();marbleView=null;minigameHost?.dispose();minigameHost=null;settings.presentationActive=false;
 activeBattleSub?.unsubscribe?.();
 activeBattleSub=null;
 clearInterval(battleTimerHandle);
 battleTimerHandle=null;
 cachedBattleRoom=null;
 battleFinishing=false;
 if($('battle-hud'))$('battle-hud').hidden=true;
}
function recordBoardActivityRanked(payload){
 if(game?.ranked===false)return Promise.resolve();
 return recordBoardActivity(payload);
}
function applyRemoteBattleProperties(remoteProps){
 if(!game||!remoteProps||typeof remoteProps!=='object')return;
 const next={};
 let missingOwner=false;
 for(const [rid,raw]of Object.entries(remoteProps)){
  if(!Object.hasOwn(ROOM_MAP,rid)||!raw)continue;
  const ownerIdx=raw.ownerUserId
   ?game.players.findIndex(pl=>pl.userId===raw.ownerUserId)
   :game.players.findIndex(pl=>pl.id===raw.owner);
  if(ownerIdx<0){
   if(raw.ownerUserId){missingOwner=true;continue;}
   continue;
  }
  next[rid]={owner:ownerIdx,level:Math.max(0,Math.min(3,Number(raw.level)||0)),style:raw.style||null,...(raw.landmark?{landmark:raw.landmark}:{})};
 }
 game.properties=next;
 if(missingOwner&&game.roomCode)void getBattleRoomState(game.roomCode).then(st=>{if(st&&game?.roomCode===st.room?.roomCode){applyRemoteBattlePlayers(st.players,game.mode,game.localIndex??0);}}).catch(()=>null);
}
function applyRemoteBattleBooths(remoteBooths){
 if(!game||!remoteBooths||typeof remoteBooths!=='object')return;
 const next={};
 for(const [key,raw]of Object.entries(remoteBooths)){
  const idx=Number(key);
  if(String(idx)!==key||!Number.isInteger(idx)||idx<=0||idx>=ROUTE.length-1||!raw||!Object.hasOwn(CAMPUS_BOOTH_MAP,raw.type))continue;
  const ownerIdx=raw.ownerUserId
   ?game.players.findIndex(pl=>pl.userId===raw.ownerUserId)
   :game.players.findIndex(pl=>pl.id===raw.owner);
  if(ownerIdx<0)continue;
  next[key]={owner:ownerIdx,type:raw.type,level:Math.max(1,Math.min(3,Number(raw.level)||1))};
 }
 game.booths=next;
}
const LANDMARK_SHARE_REASONS=new Set(['wishing-well','vine-arch','wood-pavilion','booth-book']);
async function flushPendingPeerCoins(){
 if(!isBattleMode()||!game?.roomCode)return;
 const pending=consumePendingPeerCoins(game);
 if(!pending.length)return;
 const me=game.players[game.localIndex??0];
 const grouped=new Map();
 for(const item of pending){
  const target=game.players[item.targetIndex];
  if(!target?.userId||item.amount<=0)continue;
  const reasonKey=item.reason||'rent';
  const k=`${target.userId}::${reasonKey}`;
  const cur=grouped.get(k)||{targetIndex:item.targetIndex,userId:target.userId,amount:0,reason:reasonKey};
  cur.amount+=item.amount;
  grouped.set(k,cur);
 }
 for(const {targetIndex,userId,amount,reason} of grouped.values()){
  if(LANDMARK_SHARE_REASONS.has(reason)){
   const tileIdx=me?.position??0;
   try{
    const res=await claimBattleLandmarkShare(game.roomCode,tileIdx,reason,userId);
    if(res?.ok&&typeof res.visitor_coins==='number'&&me)me.coins=res.visitor_coins;
   }catch{}
   continue;
  }
  let left=amount;
  while(left>0){
   const chunk=Math.min(60,left);
   left-=chunk;
   const idempotencyKey=globalThis.crypto?.randomUUID?globalThis.crypto.randomUUID():null;
   try{
    const res=await grantBattlePeerCoins(game.roomCode,userId,chunk,reason,{idempotencyKey});
    if(res?.ok===false){
     if(game?.pendingPeerCoins&&!['insufficient_coins','invalid_amount','invalid_target','not_member','target_not_member'].includes(res.reason)){
      game.pendingPeerCoins.push({targetIndex,amount:chunk,reason});
     }
     if(res.reason==='insufficient_coins'||res.reason==='transfer_limit_reached')notify(mapBattleRpcError(res.reason));
    }else if(res?.ok&&typeof res.sender_coins==='number'&&me){
     me.coins=res.sender_coins;
    }
   }catch{
    if(game?.pendingPeerCoins)game.pendingPeerCoins.push({targetIndex,amount:chunk,reason});
   }
  }
 }
}
async function syncBattleTurnEventIfBattle(eventKind,payload={}){
 if(!isBattleMode()||!game?.roomCode)return null;
 const me=game.players[game.localIndex??0];if(!me)return null;
 try{
  const res=await applyBattleTurnEvent(game.roomCode,eventKind,{...payload,position:me.position});
  if(res?.missingRpc){
   await syncLocalBattlePlayer();
   return null;
  }
  if(res?.ok){
   if(typeof res.coins==='number')me.coins=res.coins;
   if(typeof res.stars==='number')me.stars=res.stars;
   if(typeof res.laps==='number')me.laps=res.laps;
   if(typeof res.helper_count==='number')me.helperCount=res.helper_count;
  }
  return res;
 }catch{
  return null;
 }
}
function syncLocalBattlePlayer({positionOnly=false}={}){
 if(!isBattleMode()||!game?.roomCode)return;
 const me=game.players[game.localIndex??0];if(!me)return;
 const peerFlush=positionOnly?Promise.resolve():flushPendingPeerCoins();
 const scores=computeBattleScores(game),mine=scores.find(s=>s.id===me.id);
 const selfSync=syncMyBattlePlayer(game.roomCode,{
  position:me.position,
  coins:me.coins,
  stars:me.stars,
  laps:me.laps||0,
  helperCount:me.helperCount||0,
  ownedRooms:mine?.ownedRooms||0,
  unlockedLandmarks:me.unlockedLandmarks||[],
  score:mine?.score||0,
 },{positionOnly});
 return Promise.all([peerFlush,selfSync]);
}
async function loadRaceQuestion(){
 if(!game||!raceView||raceQuestionLoading||raceQuestionId||cachedBattleRoom?.raceState?.status!=='running')return;
 const myId=getProfile()?.userId;
 if(!cachedBattleRoom.raceState.roster?.includes(myId))return;
 raceQuestionLoading=true;
 try{
  const question=await getBattleRaceQuestion(game.roomCode);
  if(raceView&&cachedBattleRoom?.raceState?.status==='running'){
   raceQuestionId=question.id;raceView.showQuestion(question);
  }
 }catch(error){raceView?.feedback(error.message);}
 finally{raceQuestionLoading=false;}
}
async function submitRaceAnswer(questionId,choice){
 if(!game||questionId!==raceQuestionId)return;
 try{
  const result=await answerBattleRace(game.roomCode,questionId,choice);
  raceView?.feedback(result.correct?'答對！向前衝 2 格！':'再想想，下一題繼續加油！',result.correct?'good':'oops');
  if(!result.correct)raceView?.stumble();
  raceQuestionId=null;
  if(!result.finished){raceQuestionLoading=true;await new Promise(resolve=>setTimeout(resolve,2100));raceQuestionLoading=false;await loadRaceQuestion();}
 }catch(error){raceQuestionId=null;raceView?.feedback(error.message);await loadRaceQuestion();}
}
function resumeBoardAfterRace(){
 if(!game||raceBoardResumed)return;
 raceBoardResumed=true;
 if(game.phase==='moving')void continueMove(runId);
 else if(game.phase==='branch')presentBranchChoice();
 else if(game.phase==='event'||game.phase==='room')presentEvent();
 else render();
}
function handleRaceState(room,remotePlayers=null){
 const state=room?.raceState;
 if(!game||game.mode!=='battle-realtime'||!state)return;
 if(room.endsAt)game.endsAt=room.endsAt;
 scene?.setRaceTile(state.status==='ready'?state.tile:null);
 if(state.status==='ready'){raceRewardSynced=false;raceBoardResumed=false;rescueAfterRace=false;renderMinimap(game);return;}
 if(state.status==='finished'){
  raceQuestionId=null;
  if(remotePlayers&&!raceRewardSynced){
   raceRewardSynced=true;
   const myUid=getProfile()?.userId;
   remotePlayers.forEach(rp=>{
    const lp=game.players.find(p=>p.userId===rp.userId);
    if(!lp)return;
    lp.receivedCoins=Math.max(lp.receivedCoins||0,rp.receivedCoins||0);
    lp.coins=(raceDismissed&&lp.userId===myUid)?Math.max(lp.coins,rp.coins):rp.coins;
   });
  }else if(!remotePlayers&&!raceRewardSynced&&game?.roomCode){
   void getBattleRoomState(game.roomCode).then(st=>{
    if(game?.roomCode===st?.room?.roomCode){handleRaceState(st.room,st.players);render();}
   }).catch(()=>{});
  }
 }else{
  raceRewardSynced=false;
 }
 if(!['running','finished'].includes(state.status))return;
 if(state.status==='finished'&&rescueAfterRace){
  if(!raceRewardSynced)return;
  rescueAfterRace=false;raceDismissed=true;
  raceView?.dispose();raceView=null;
  void rescueGame();
  return;
 }
 if(raceDismissed){if(state.status==='finished')resumeBoardAfterRace();return;}
 if(!raceView){
  if(minigameHost){minigameHost.dispose();minigameHost=null;settings.presentationActive=false;}
  if(marbleView){marbleView.dispose();marbleView=null;settings.presentationActive=false;}
  runId++;animating=false;lockedModal=false;if(modal.open)modal.close();
  const roster=(state.roster||[]).map(id=>{
   const remote=remotePlayers?.find(p=>p.userId===id),local=game.players.find(p=>p.userId===id);
   return {userId:id,nickname:remote?.nickname||local?.name||'參賽者',heroId:remote?.heroId||local?.heroId||null};
  });
  raceView=createRaceView(roster,getProfile()?.userId,submitRaceAnswer,()=>{
   raceDismissed=true;raceView?.dispose();raceView=null;
   resumeBoardAfterRace();
  },settings.reduced,false,()=>{
   raceDismissed=true;raceQuestionId=null;raceView?.dispose();raceView=null;
   render();notify('全員障礙賽仍在進行；按右下角「返回障礙賽」可繼續答題。');
  });
 }
 raceView.update(state);
 if(state.status==='running'){
  if(!state.roster?.includes(getProfile()?.userId))raceView.feedback('比賽開始後入房，這場先擔任觀眾。');
  else void loadRaceQuestion();
 }
}
function formatCountdownMs(ms){
 const s=Math.max(0,Math.ceil(ms/1000)),mm=String(Math.floor(s/60)).padStart(2,'0'),ss=String(s%60).padStart(2,'0');
 return `${mm}:${ss}`;
}
function canHostFinishBattle(){
 return isBattleMode()&&game.phase!=='finished'&&!animating&&!battleFinishing&&cachedBattleRoom?.status==='playing'&&cachedBattleRoom.hostUserId===getProfile()?.userId;
}
function updateBattleHud(){
 if($('battle-host-actions'))$('battle-host-actions').hidden=!canHostFinishBattle();
 const hud=$('battle-hud');if(!hud)return;
 if(!isBattleMode()||!game){hud.hidden=true;return;}
 hud.hidden=false;
 const scores=computeBattleScores(game),meIdx=game.localIndex??0,myRow=scores.find(s=>s.id===meIdx);
 let timerBadge='';
 if(game.mode==='battle-realtime'){
  const rem=game.endsAt?Math.max(0,new Date(game.endsAt).getTime()-Date.now()):game.durationMinutes*60000;
  timerBadge=cachedBattleRoom?.duelStatus==='playing'?'⚔️ 雙人對決中・主賽倒數暫停':cachedBattleRoom?.raceState?.status==='running'?'🏁 障礙賽中・主賽倒數暫停':`⏱️ ${formatCountdownMs(rem)}`;
 }else{
  const dl=cachedBattleRoom?.turnDeadline?Math.max(0,Math.ceil((new Date(cachedBattleRoom.turnDeadline).getTime()-Date.now())/1000)):30;
  const roundNo=Math.ceil(game.turn/Math.max(1,game.players.length));
  timerBadge=`輪次 ${roundNo}/${game.maxTurns} · ⏳ ${dl}s`;
 }
 const duelCountLabel=game.mode==='battle-realtime'&&game.duelTiles?'🎲 3 格隨機對決':'⚔️ 指定對手・5 題快打';
 if(!hud.dataset.ready){
  hud.innerHTML='<span data-hud-room></span><span class="battle-timer" data-hud-timer></span><span data-hud-mode></span><span data-hud-rank></span><button type="button" id="battle-standings-btn">📊 戰況</button>';
  hud.dataset.ready='1';
  $('battle-standings-btn').onclick=()=>showBattleStandingsModal();
 }
 hud.querySelector('[data-hud-room]').textContent=`房號 ${game.roomCode||'LOCAL'} · ${game.players.length} 人`;
 hud.querySelector('[data-hud-timer]').textContent=timerBadge;
 hud.querySelector('[data-hud-mode]').textContent=duelCountLabel;
 hud.querySelector('[data-hud-rank]').textContent=`第 ${myRow?.rank||1} 名 · ${myRow?.score||0} 分`;
}
function notify(text){$('toast').textContent=text;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),4200);}
async function handleCloudSaveConflict(snapshot,uid,res){
 if(cloudConflictPrompting||getProfile()?.userId!==uid||!res?.conflict)return;
 cloudConflictPrompting=true;
 try{
  const timeText=res.serverUpdatedAt?new Date(res.serverUpdatedAt).toLocaleString('zh-TW',{hour12:false}):'較晚時間';
  const useRemote=await askRescueConfirmation({
   title:'☁️ 偵測到另一台裝置的較新進度',
   message:`雲端已有較新的儲存進度（${timeText}）。建議載入雲端最新進度，以免覆蓋另一台裝置的遊玩紀錄；若確定這台進度才是最新，亦可選擇覆蓋。`,
   confirmLabel:'載入雲端較新進度',
   cancelLabel:'以目前這台覆蓋雲端',
  });
  if(getProfile()?.userId!==uid)return;
  if(useRemote&&res.serverPayload){
   const restored=restore(JSON.stringify(res.serverPayload));
   if(restored){
    cloudSaveInfo={game:restored,updatedAt:res.serverUpdatedAt||null};
    startResumedGame(restored);
    notify('☁️ 已載入雲端較新的旅程進度！');
    return;
   }
  }
  const forced=await saveCloudGame(snapshot,{force:true}).catch(()=>null);
  if(forced?.ok&&getProfile()?.userId===uid){
   cloudSaveInfo={game:snapshot,updatedAt:forced.updatedAt||new Date().toISOString()};
   notify('☁️ 已將這台裝置的進度覆蓋並同步至雲端。');
  }
 }finally{
  cloudConflictPrompting=false;
 }
}
function flushCloudSaveNow(){
 clearTimeout(cloudSaveTimer);cloudSaveTimer=null;
 const snapshot=pendingCloudSnapshot,uid=pendingCloudUid;
 pendingCloudSnapshot=null;pendingCloudUid=null;
 if(!snapshot||!uid||getOnlineMode()!=='supabase'||getProfile()?.userId!==uid)return cloudSaveChain;
 cloudSaveChain=cloudSaveChain.then(async()=>{
  if(getProfile()?.userId!==uid)return;
  const res=await saveCloudGame(snapshot,{expectedUpdatedAt:cloudSaveInfo?.updatedAt||null}).catch(()=>null);
  if(res?.ok&&getProfile()?.userId===uid){
   cloudSaveInfo={game:snapshot,updatedAt:res.updatedAt||new Date().toISOString()};
  }else if(res?.conflict&&res.serverPayload&&getProfile()?.userId===uid){
   void handleCloudSaveConflict(snapshot,uid,res);
  }
 });
 return cloudSaveChain;
}
function save({immediate=false}={}){
 if(isBattleMode()){syncLocalBattlePlayer({positionOnly:game?.phase==='moving'});return;}
 if(game&&!putStored(SAVE_KEY,JSON.stringify(game)))notify('本機儲存空間無法使用，這次遊戲仍可繼續；離開頁面前請匯出紀錄。');
 const uid=getProfile()?.userId;
 if(game&&game.mode!=='practice'&&uid&&getOnlineMode()==='supabase'){
  pendingCloudSnapshot=structuredClone(game);
  pendingCloudUid=uid;
  if(immediate||game.phase==='finished'||game.phase==='end'){void flushCloudSaveNow();return;}
  clearTimeout(cloudSaveTimer);
  cloudSaveTimer=setTimeout(()=>{void flushCloudSaveNow();},1500);
 }
}
function saveSettings(){
 putStored('daxi-settings',JSON.stringify({muted:settings.muted,reduced:settings.reduced,volume:settings.volume,musicVolume:settings.musicVolume,moveSpeed:settings.moveSpeed,projectorMode:settings.projectorMode,hideLeaderboard:settings.hideLeaderboard}));
 document.body.classList.toggle('reduce-motion',settings.reduced);
 document.body.classList.toggle('projector-mode',Boolean(settings.projectorMode));
 document.body.classList.toggle('hide-leaderboard',Boolean(settings.projectorMode&&settings.hideLeaderboard));
 $('sound-btn').textContent=`音樂：${settings.muted?'關':'開'}`;
 if($('projector-btn')){$('projector-btn').classList.toggle('selected',Boolean(settings.projectorMode));$('projector-btn').setAttribute('aria-pressed',String(Boolean(settings.projectorMode)));$('projector-btn').textContent=settings.projectorMode?'📽️ 投影中':'📽️ 投影';}
 if($('projector-toolbar'))$('projector-toolbar').hidden=!settings.projectorMode;
 if($('proj-pause-btn'))$('proj-pause-btn').textContent=discussionPaused?'▶️ 繼續遊戲':'⏸️ 暫停討論';
 if($('proj-skip-btn'))$('proj-skip-btn').disabled=!game||!['room','event'].includes(game.phase);
 if($('proj-rank-toggle-btn')){$('proj-rank-toggle-btn').setAttribute('aria-pressed',String(Boolean(settings.hideLeaderboard)));$('proj-rank-toggle-btn').textContent=settings.hideLeaderboard?'🙈 已關排行':'👁️ 顯示排行';}
 document.querySelectorAll('[data-move-speed]').forEach(b=>{const on=b.dataset.moveSpeed===settings.moveSpeed;b.classList.toggle('selected',on);b.setAttribute('aria-pressed',String(on));});
 syncMusic(settings);
}
function moveStepDelayMs(){if(skipMoveAnim||settings.reduced||settings.moveSpeed==='instant')return 0;return settings.moveSpeed==='fast'?100:300;}
function formatClockMs(ms){const s=Math.max(0,Math.ceil(ms/1000)),m=Math.floor(s/60),r=s%60;return `${String(m).padStart(2,'0')}:${String(r).padStart(2,'0')}`;}
function showTurnHandoffBanner(){
 const el=$('turn-handoff-banner');
 if(!el||!game||game.mode||game.players.length<2||game.phase!=='roll')return;
 const p=game.players[game.current],h=heroFor(game.current);
 el.style.setProperty('--turn-color',h.color);
 el.innerHTML=`${portrait(game.current)}<div class="handoff-copy"><span>換手出發・第 ${game.turn} 回合</span><strong>輪到 ${esc(p.name)}（${esc(h.name)}）！</strong><small>請將裝置交給 ${esc(p.name)}，按下「擲骰出發」</small></div><button type="button" id="handoff-dismiss" aria-label="關閉換手提示">知道了</button>`;
 el.hidden=false;
 clearTimeout(handoffTimer);
 if($('handoff-dismiss'))$('handoff-dismiss').onclick=()=>{el.hidden=true;};
 handoffTimer=setTimeout(()=>{if(el)el.hidden=true;},2600);
}
function hideTurnHandoffBanner(){clearTimeout(handoffTimer);if($('turn-handoff-banner'))$('turn-handoff-banner').hidden=true;}
function renderTutorialBanner(){
 const el=$('tutorial-banner');
 if(!el)return;
 const tut=game?.tutorial;
 if(!game||!tut||tut.dismissed||(tut.completed&&game.turn>3)){el.hidden=true;return;}
 const steps=[
  {id:'roll',num:'1/4',title:'擲骰出發',hint:'按下右下角「擲骰出發」，讓角色開始沿校園路線前進！'},
  {id:'answer',num:'2/4',title:'完成情境或抽卡',hint:'停格後閱讀生活情境並選出友善做法（答錯也能重試）。'},
  {id:'buy',num:'3/4',title:'購買教室或空地擺攤',hint:'答對教室題或抵達空地後，按「購買這格土地／擺攤」試試看！'},
  {id:'decorate',num:'4/4',title:'布置教室領取徽章',hint:'點擊擁有的教室土地「布置 1 級」或升級攤位，完成新手任務！'},
  {id:'done',num:'✓',title:'新手領航員徽章已獲得！',hint:'太棒了！接下來一起環遊大溪校舍與操場，收集行動星吧！'},
 ];
 const cur=steps.find(s=>s.id===tut.step)||steps[0];
 el.hidden=false;
 el.innerHTML=`<div class="tutorial-top"><span class="tutorial-badge">${tut.completed?'🌟 完成新手任務':'🎯 30 秒新手任務 · '+cur.num}</span><button type="button" id="tutorial-dismiss-btn" aria-label="略過新手任務引導">✕ 略過</button></div><strong>${cur.title}</strong><p>${cur.hint}</p>`;
 $('tutorial-dismiss-btn').onclick=()=>{dismissTutorial(game);save();renderTutorialBanner();};
}
function handleTeacherSkipQuestion(){
 if(!game||!['room','event'].includes(game.phase)){notify('目前沒有進行中的情境題可跳過。');return;}
 try{
  const res=skipTeacherQuestion(game);
  save({immediate:true});
  lockedModal=false;
  if(modal.open)modal.close();
  render();
  if(game.phase==='event')presentEvent();
  else notify(res.kind==='room'?'⏭️ 教師快速跳題：已略過本題教室情境，可進行布置或換下一位。':'⏭️ 教師快速跳題：已略過本題互動，繼續校園旅程！');
 }catch(err){notify(err.message);}
}
function openDiscussionPauseModal(){
 const dlg=$('pause-dialog'),box=$('pause-content');
 if(!dlg||!box)return;
 discussionPaused=true;
 saveSettings();
 if(dlg.open)return;
 const currentTitle=modal.open?($('modal-title')?.textContent||''):'';
 const promptText=currentTitle&&game&&(game.phase==='room'||game.phase==='event')
  ?`目前討論情境：「${currentTitle}」`
  :`全班討論題：「${REFLECTIONS[(game?.turn||0)%REFLECTIONS.length]}」`;
 box.innerHTML=`<div class="pause-body"><span class="intro-badge">📽️ 教師投影模式・全班暫停討論</span><h2 id="pause-title" tabindex="-1">⏸️ 暫停討論中</h2><p class="pause-prompt">${esc(promptText)}</p><label class="pause-note-label">📝 課堂討論紀錄（將一併匯入學習反思檔）<textarea id="pause-note-input" rows="3" placeholder="例如：多數同學建議先提醒對方安全並向老師求助⋯⋯">${esc(discussionNote)}</textarea></label><div class="button-row"><button type="button" id="pause-resume-btn" class="primary">▶️ 繼續遊戲</button><button type="button" id="pause-export-btn" class="secondary">📝 匯出反思紀錄</button></div></div>`;
 $('pause-note-input').oninput=e=>{discussionNote=e.target.value;};
 $('pause-export-btn').onclick=exportLearning;
 const onClose=()=>{dlg.removeEventListener('close',onClose);discussionPaused=false;saveSettings();};
 dlg.addEventListener('close',onClose);
 $('pause-resume-btn').onclick=()=>{dlg.close();};
 dlg.showModal();
 $('pause-title')?.focus?.({preventScroll:true});
}
function ensureClassroomTimer(){
 if(classroomTimerHandle){clearInterval(classroomTimerHandle);classroomTimerHandle=null;}
 if(!game||game.mode||game.classroomGoal?.kind!=='time'||game.phase==='finished')return;
 classroomTimerHandle=setInterval(()=>{
  if(!game||game.mode||game.classroomGoal?.kind!=='time'||game.phase==='finished'){clearInterval(classroomTimerHandle);classroomTimerHandle=null;return;}
  if(discussionPaused){game.classroomGoal.endsAt+=1000;return;}
  const check=evaluateClassroomGoal(game,Date.now());
  if($('turn-number'))$('turn-number').textContent=`⏱️ ${formatClockMs(check.remainingMs||0)}・第 ${game.turn}/${game.classroomGoal.maxTurns} 回合`;
  if(check.remainingMs===0&&!animating&&['roll','end'].includes(game.phase)){
   clearInterval(classroomTimerHandle);classroomTimerHandle=null;
   forceFinishClassroomGame(game,'time-up');
   save({immediate:true});
   if(modal.open){lockedModal=false;modal.close();}
   render();
   play('victory',settings);say('win');
   showConclusion();
  }
 },1000);
}
function heroFor(i){const idx=Number.isInteger(i)&&i>=0?i:0;return HEROES.find(h=>h.id===(game?.players[idx]?.heroId||AVATARS[idx%AVATARS.length].heroId))||HEROES[0];}
function portrait(i){const h=heroFor(i);return `<span class="hero-portrait" style="--avatar:${h.color}"><img src="${import.meta.env.BASE_URL}${h.portrait}" alt="${h.name}"></span>`;}
function fullscreen(){if(document.fullscreenElement)return;const el=document.documentElement;if(el.requestFullscreen)el.requestFullscreen().catch(()=>notify('瀏覽器未啟用全螢幕，仍可正常遊玩；可按右上角全螢幕重試。'));else notify('這個瀏覽器不支援自動全螢幕，可使用裝置的全螢幕或橫向模式。');}
function dicePips(value){const spots={1:[4],2:[0,8],3:[0,4,8],4:[0,2,6,8],5:[0,2,4,6,8],6:[0,2,3,5,6,8]};return spots[value].map(n=>`<i class="pip" style="left:${22+n%3*24}%;top:${22+Math.floor(n/3)*24}%"></i>`).join('');}
function closeModalOrHome(){
 lockedModal=false;
 modalViewSeq++;
 if(!game)setup();
 else modal.close();
}
function panel(title,body,{eyebrow='DAXI KINDNESS ADVENTURE',locked=false,close=true,variant=null,boardPeek=false,home=false,preserveFocus=false,focusSelector=null}={}){
 setJourneyOpen(false);
 modalViewSeq++;
 const wasOpen=modal.open;
 if(!wasOpen&&document.activeElement instanceof HTMLElement&&!modal.contains(document.activeElement)){
  lastFocusedBeforeModal=document.activeElement;
 }
 modal.classList.toggle('home-dialog',Boolean(home));
 modal.classList.remove('event-reveal','event-lucky','event-challenge');
 if(variant){if(!settings.reduced){void modal.offsetWidth;modal.classList.add('event-reveal');}modal.classList.add(variant);}
 lockedModal=locked;
 const canTeacherSkip=Boolean(settings.projectorMode&&game&&['room','event'].includes(game.phase));
 const topHtml=`<div class="modal-top"><span class="eyebrow">${eyebrow}</span><div class="modal-top-actions">${settings.projectorMode?'<button type="button" id="modal-proj-pause-btn" class="proj-mini-btn">⏸️ 暫停</button>':''}${canTeacherSkip?'<button type="button" id="modal-proj-skip-btn" class="proj-mini-btn">⏭️ 跳題</button>':''}${boardPeek?'<button type="button" id="board-peek-btn" class="board-peek-btn">先看棋盤</button>':''}${game&&game.phase!=='finished'?'<button type="button" id="modal-rescue-btn">🛟 救援回擲骰</button>':''}${close?'<button class="close-btn" id="close-modal" aria-label="關閉視窗">×</button>':''}</div></div>`;
 const headingHtml=`<h2 id="modal-title" tabindex="-1">${title}</h2>`;
 $('modal-content').innerHTML=home
  ?`<div class="modal-body">${topHtml}${headingHtml}${body}</div>`
  :`<div class="modal-body">${topHtml}<div class="modal-scroll">${headingHtml}${body}</div></div>`;
 if(!wasOpen)modal.showModal();
 if($('close-modal'))$('close-modal').onclick=closeModalOrHome;
 if($('board-peek-btn'))$('board-peek-btn').onclick=()=>{lockedModal=false;modal.close();notify('已回棋盤；按右下角按鈕可接續這一格。');};
 if($('modal-rescue-btn'))$('modal-rescue-btn').onclick=rescueGame;
 if($('modal-proj-pause-btn'))$('modal-proj-pause-btn').onclick=openDiscussionPauseModal;
 if($('modal-proj-skip-btn'))$('modal-proj-skip-btn').onclick=handleTeacherSkipQuestion;
 const scroller=modal.querySelector('.modal-scroll')||modal;
 if(!preserveFocus)scroller.scrollTop=0;
 if(!wasOpen||!preserveFocus){
  const focusTarget=(focusSelector&&modal.querySelector(focusSelector))||$('modal-title');
  focusTarget?.focus?.({preventScroll:true});
 }
}
function setJourneyOpen(open){$('journey-drawer').hidden=!open;$('journey-btn').setAttribute('aria-expanded',String(open));}
function syncHudActions(){
 const destination=game?$('menu-online-actions'):$('top-tools');
 for(const id of ['blitz-btn','rank-btn','account-btn']){
  const button=$(id);
  if(game)destination.append(button);
  else destination.insertBefore(button,$('journey-btn'));
 }
}
modal.addEventListener('close',()=>{
 lockedModal=false;
 modalViewSeq++;
 const restoreTarget=lastFocusedBeforeModal;
 lastFocusedBeforeModal=null;
 if(game&&restoreTarget&&restoreTarget.isConnected&&typeof restoreTarget.focus==='function'){
  restoreTarget.focus({preventScroll:true});
 }
 if(!game&&!duelView&&!raceView&&!marbleView&&!minigameHost&&!$('confirm-dialog')?.open){
  if(!modal.open)setup();
 }
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&modal.open&&!$('confirm-dialog')?.open&&!$('pause-dialog')?.open&&(lockedModal||(!game&&modal.classList.contains('home-dialog')))){
  e.preventDefault();
 }
},true);
modal.addEventListener('cancel',e=>{
 if(lockedModal||(!game&&modal.classList.contains('home-dialog'))){e.preventDefault();return;}
 if(!game&&!modal.classList.contains('home-dialog')){e.preventDefault();setup();}
});
modal.addEventListener('click',e=>{if(e.target===modal&&!lockedModal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeModalOrHome();}});
function askRescueConfirmation({title='確定要使用救援回擲骰？',message='',confirmLabel='確定救援並結束回合',cancelLabel='先不救援，回到這格'}){
 const dlg=$('confirm-dialog'),box=$('confirm-content');
 if(!dlg||!box||dlg.open)return Promise.resolve(true);
 const prevFocus=document.activeElement instanceof HTMLElement?document.activeElement:null;
 return new Promise(resolve=>{
  let settled=false;
  const finish=val=>{
   if(settled)return;settled=true;
   dlg.removeEventListener('cancel',onCancel);
   dlg.removeEventListener('close',onClose);
   if(dlg.open)dlg.close();
   if(prevFocus&&prevFocus.isConnected&&typeof prevFocus.focus==='function')prevFocus.focus({preventScroll:true});
   resolve(val);
  };
  const onCancel=e=>{e.preventDefault();finish(false);};
  const onClose=()=>finish(false);
  box.innerHTML=`<div class="confirm-body"><h3 id="confirm-title" tabindex="-1">${esc(title)}</h3><p>${esc(message)}</p><div class="button-row"><button type="button" id="confirm-ok" class="primary">${esc(confirmLabel)}</button><button type="button" id="confirm-cancel" class="secondary">${esc(cancelLabel)}</button></div></div>`;
  dlg.addEventListener('cancel',onCancel);
  dlg.addEventListener('close',onClose);
  dlg.showModal();
  $('confirm-title')?.focus?.({preventScroll:true});
  $('confirm-ok').onclick=()=>finish(true);
  $('confirm-cancel').onclick=()=>finish(false);
 });
}

async function initializeScene(){
 try{
  const {createScene}=await import('./scene.js');
  scene=createScene($('board'),showLand,settings,showAttraction,showBoothModal);
  render();
  if(game)scene.setMode('follow',true);
 }catch(error){
  scene?.dispose?.();scene=null;sceneUnavailable=true;
  $('board').hidden=true;$('fallback').hidden=false;updateFallback();
  console.warn('3D unavailable; accessible route view enabled.',error.message);
 }finally{
  sceneLoading=false;
  document.documentElement.classList.remove('loading-scene');
 }
}
function queueScene(){
 if(scene||sceneLoading||sceneUnavailable)return;
 sceneLoading=true;
 $('startup-message').textContent='正在建立 3D 校園場景，請稍候⋯⋯';
 document.documentElement.classList.add('loading-scene');
 requestAnimationFrame(()=>setTimeout(initializeScene,0));
}
function updateFallback(){
 if($('fallback').hidden)return;const p=game?.players[game.current];$('route-list').innerHTML=ZONES.map(z=>`<button data-zone="${z.id}" class="${p&&ROUTE[p.position].zone===z.id?'here':''}"><b>${z.theme}</b><br>${z.name}<br>${p?.visited.includes(z.id)?'已到訪':'等待探索'}</button>`).join('');$('route-list').querySelectorAll('button').forEach(b=>b.onclick=()=>showZone(b.dataset.zone));
}
function render(){
 if(game)queueScene();
 if(game?.tutorial&&!game.tutorial.completed&&!game.tutorial.dismissed){
  const tutRes=advanceTutorialState(game);
  if(tutRes?.justCompleted){
   if(!putStored(SAVE_KEY,JSON.stringify(game)))notify('本機儲存空間無法使用');
   spawnConfetti({reduced:settings.reduced});
   spawnFloatText('🌟 新手領航員徽章 ＋25 🪙',{tone:'landmark',reduced:settings.reduced,target:'board'});
   notify('🌟 完成 30 秒新手任務！獲得「校園新手領航員」徽章（＋25 金幣）！');
  }
 }
 const view=game||createGame(homeSetupCount),p=view.players[view.current],tile=ROUTE[p.position],zone=ZONE_MAP[tile.zone],room=ROOM_MAP[tile.roomId];settings.current=view.current;scene?.update(view);if(!game)scene?.home();updateFallback();saveSettings();document.body.classList.toggle('playing',!!game);document.body.classList.toggle('local-turn',!!game&&!game.mode&&game.players.length>=2);$('rescue-btn').hidden=!game||game.phase==='finished';$('rescue-btn').textContent=cachedBattleRoom?.raceState?.status==='running'?'🛟 救援回棋盤':'🛟 救援回擲骰';if($('skip-move-btn'))$('skip-move-btn').hidden=!animating||!game;syncHudActions();renderMinimap(view);renderTutorialBanner();
 const goalInfo=game?.classroomGoal?evaluateClassroomGoal(game,Date.now()):null;
 $('turn-number').textContent=!game?'邀請夥伴，一起出發':game.mode==='practice'?`🎓 單機練習 · 第 ${game.turn} 回合`:game.mode==='battle-realtime'?`⚡ 同步搶地・第 ${game.turn} 步`:game.mode==='battle-turn'?`🌐 輪流對戰・第 ${Math.ceil(game.turn/game.players.length)}/${game.maxTurns} 輪`:goalInfo?.kind==='time'?`⏱️ ${formatClockMs(goalInfo.remainingMs||0)}・第 ${game.turn}/${goalInfo.maxTurns} 回合`:goalInfo?.kind==='actions'?`✨ 短局行動 ${goalInfo.current}/${goalInfo.target}・第 ${game.turn} 回合`:goalInfo?.kind==='coop-stars'?`🌟 集星 ${goalInfo.current}/${goalInfo.target}・第 ${game.turn} 回合`:`第 ${game.turn} 回合`;
 $('phase-label').textContent=!game?'練習 / 對戰 / 共玩':game.ranked===false?'不計入排行榜':({roll:'準備擲骰',moving:'沿路線前進',branch:'選擇前進路線',event:'友善行動時間',room:'答題取得購地資格',end:'回合完成',finished:'共同完成旅程'}[game.phase]);
 $('active-player').style.setProperty('--turn-color',heroFor(view.current).color);
 $('active-player').innerHTML=`${portrait(view.current)}<div class="active-player-copy">${game?'<span class="turn-overline">現在輪到</span>':''}<h2>${game?esc(p.name):'準備好冒險了嗎？'}</h2><p>${game?`${heroFor(view.current).name} · 金幣 ${p.coins} · 行動星 ${p.stars}${game.loopMap?` · 第 ${(p.laps||0)+1} 圈`:''}`:'選擇社團英雄，打造你的校園。'}</p></div>${game&&(p.effects?.shield||p.effects?.doubleReward)?`<div class="active-buffs">${p.effects.shield?'<span class="buff-tag shield">☂️ 護盾中</span>':''}${p.effects.doubleReward?'<span class="buff-tag double">🍲 雙倍中</span>':''}</div>`:''}`;
 $('current-zone').innerHTML=`<small>${game?zone.name:'依原校園位置展開'}</small><b>${game?(room?`${esc(roomDisplayName(room))}・${room.floor}F`:tile.junction?JUNCTION_MAP[tile.junction].name:zone.theme):'95 個教室與校園空間'}</b><p>${game?`第 ${p.position+1}／${ROUTE.length} 格${room?` · 地價 ${room.price}`:''}`:'答題・購地・布置・環遊操場'}</p>`;
 const showDiceResult=Boolean(game&&game.phase!=='roll');
 $('dice').innerHTML=dicePips(showDiceResult?view.diceValues[0]:1);$('dice-second').hidden=view.diceCount!==2;$('dice-second').innerHTML=dicePips(showDiceResult?(view.diceValues[1]||1):1);$('dice-total').textContent=showDiceResult?(view.diceCount===2?`${view.diceValues[0]} ＋ ${view.diceValues[1]} ＝ ${view.dice}`:`${view.dice} 點`):'';
 $('roll-btn').classList.toggle('is-awaiting-roll',!showDiceResult);
 const canAct=!game||(game.mode!=='battle-turn'||isMyBattleTurn());
 const raceAway=Boolean(game?.mode==='battle-realtime'&&raceDismissed&&cachedBattleRoom?.raceState?.status==='running');
 const canChooseDicePhase=!game||game.phase==='roll'||(game.mode==='battle-realtime'&&game.phase==='end');
 document.querySelectorAll('[data-dice-count]').forEach(b=>{b.classList.toggle('selected',Number(b.dataset.diceCount)===view.diceCount);b.setAttribute('aria-pressed',String(Number(b.dataset.diceCount)===view.diceCount));b.disabled=animating||!canAct||!canChooseDicePhase;});
 $('bag-count').textContent=`${p.items?.length||0}／${MAX_BAG_SIZE}`;
 const lmCount=p.landmarkCards?.length||0;
 $('lm-badge').hidden=!game||lmCount<1;
 $('lm-badge').textContent=`🏛️ ${lmCount}`;
 $('bag-btn').disabled=!game||!canAct||animating||game.phase==='moving'||game.phase==='branch'||game.phase==='finished';
 $('bag-btn').classList.toggle('has-buff',Boolean(game&&(p.effects?.shield||p.effects?.doubleReward)));
 $('roll-label').textContent=raceAway?'返回障礙賽':!game?'開始冒險':!canAct?'等待對手':game.phase==='end'&&game.mode==='battle-realtime'?'再擲一輪':({roll:'擲骰出發',moving:'正在走格',branch:'選擇分岔路線',event:'繼續事件',room:'挑戰生活情境',end:'換下一位',finished:'查看旅程回顧'}[game.phase]);
 $('roll-hint').textContent=raceAway?'全員競速中・先完成跑道再擲骰':!game?'練習 / 多人對戰 / 同機共玩':!canAct?`輪到 ${p.name}（${heroFor(view.current).name}）`:({roll:`可使用 1／2 顆骰子・輪到 ${heroFor(view.current).name}`,moving:`還有 ${game.remaining} 格`,branch:`剩餘 ${game.remaining} 格・請選方向`,event:game.mode==='battle-realtime'?'先完成這格互動，再繼續擲骰':'完成互動，再交棒給夥伴',room:game.mode==='battle-realtime'?'答題後可購地，再繼續擲骰':'答對後，可以購買這一格',end:game.mode==='battle-realtime'?'可切換 1／2 顆骰子，或先購地再擲骰':'可先購地或布置，再換人',finished:'對戰已結算'}[game.phase]);
 $('roll-btn').disabled=animating||game?.phase==='moving'&&!raceAway||!canAct;$('roll-btn').setAttribute('aria-label',$('roll-label').textContent);
 const canBuildRoom=canAct&&game?.phase==='end'&&room&&(canBuy(game,room.id)||game.properties[room.id]?.owner===game.current);
 const curBooth=game?.booths?.[String(p.position)]||null;
 const canBuildBoothHere=canAct&&game?.phase==='end'&&!room&&(canBuyBooth(game,p.position)||canUpgradeBooth(game,p.position));
 const canBuild=Boolean(canBuildRoom||canBuildBoothHere);
 $('build-btn').hidden=!canBuild;$('build-btn').disabled=false;
 $('build-btn').textContent=canBuildRoom
  ?(game.properties[room.id]?'布置我的教室土地':`${room.price} 金幣 · 購買這格土地`)
  :canBuildBoothHere
   ?(curBooth?`🏪 升級我的攤位（Lv.${curBooth.level+1}）`:'🏪 買下空地擺攤')
   :'';
 const built=Object.keys(view.properties).length;$('shared-count').textContent=`${built}／95`;$('shared-meter').style.width=`${built/95*100}%`;
 const coopBar=$('coop-goal-bar');
 if(coopBar){
  coopBar.hidden=!game;
  if(game){
   const coop=computeCoopProgress(view);
   $('coop-goal-title').textContent=coop.title;
   $('coop-goal-value').textContent=`${coop.current}／${coop.target}`;
   $('coop-goal-fill').style.width=`${coop.pct}%`;
   $('coop-goal-sub').textContent=`✦ 行動星 ${coop.totalStars} 顆 · 🏫 點亮 ${coop.litBuildings}／11 棟 · 🤝 互助 ${coop.totalHelpers} 次`;
  }
 }
 ensureClassroomTimer();
 $('recent-log').innerHTML=game?.history.length?game.history.slice(-3).reverse().map(h=>`<p>${esc(h.text)}</p>`).join(''):'<p>選一顆或兩顆骰子，開始一場有笑有暖的校園旅程。</p><p>經過每棟校舍，最後完整繞行操場。</p>';
 const barPlayers=view.players.map((player,i)=>({player,i})).slice(0,6);
 $('players-bar').innerHTML=barPlayers.map(({player,i})=>{
  const roomCount=Object.values(view.properties).filter(pr=>pr.owner===i).length;
  const boothCount=Object.values(view.booths||{}).filter(b=>b&&b.owner===i).length;
  const assetTitle=`教室土地 ${roomCount} 間・校園攤位 ${boothCount} 座`;
  return `<div class="player-card ${i===view.current&&game?'active':''}" style="--avatar:${heroFor(i).color}">${portrait(i)}<div class="player-content"><div class="player-name">${esc(player.name)}・${heroFor(i).name}</div><div class="player-stats"><span><span class="coin-mark">●</span> ${player.coins}</span><span title="${assetTitle}" aria-label="${assetTitle}">教室 ${roomCount}・攤 ${boothCount}</span><span>🎒 ${player.items?.length||0}</span><span>✦ ${player.stars}</span></div><div class="tiny-progress"><i style="width:${Math.max(2,player.position/(ROUTE.length-1)*100)}%"></i></div></div>${game&&i===view.current?'<span class="turn-chip">本回合</span>':''}</div>`;
 }).join('');
 updateBattleHud();
}

function startResumedGame(candidate){
 stopBattleSession();fullscreen();startMusic(settings);runId++;game=candidate;save();modal.close();render();scene?.setMode('follow',true);
 if(game.phase==='moving')continueMove(runId);else if(game.phase==='branch')presentBranchChoice();else if(game.phase==='event'||game.phase==='room')presentEvent();else if(game.phase==='finished')showConclusion();
}
function selectPracticeHero(){
 let selectedHero=getProfile()?.heroId||HEROES[0].id;
 function draw(focusSel=null){
  const hero=HEROES.find(h=>h.id===selectedHero)||HEROES[0];
  panel('選擇你的單人練習英雄',`<p>從 <b>校門口（行政大樓）</b> 出發，單人練習不會計入班級週榜，可隨時體驗全部 278 題與校園設施！</p><div class="hero-selection"><div class="hero-preview" style="--hero-glow:${hero.color}"><img src="${import.meta.env.BASE_URL}${hero.portrait}" alt="${hero.name}"><b>${hero.name}</b><span>${hero.role}</span></div><div class="hero-roster">${HEROES.map(h=>`<button data-practice-hero="${h.id}" class="${h.id===selectedHero?'selected':''}" aria-pressed="${h.id===selectedHero}"><img src="${import.meta.env.BASE_URL}${h.portrait}" alt=""><b>${h.name}</b><small>${h.role}</small></button>`).join('')}</div></div><div class="button-row"><button id="launch-practice" class="primary">🎓 從校門口開始練習</button><button id="back-practice-setup" class="secondary">返回首頁</button></div>`,{close:!!game,locked:!game,eyebrow:'SOLO PRACTICE · UNRANKED',preserveFocus:Boolean(focusSel),focusSelector:focusSel});
  document.querySelectorAll('[data-practice-hero]').forEach(b=>b.onclick=()=>{selectedHero=b.dataset.practiceHero;play('click',settings);speakHero(b.dataset.practiceHero,'turn',settings);draw(`[data-practice-hero="${b.dataset.practiceHero}"]`);});
  $('back-practice-setup').onclick=()=>setup('start');
  $('launch-practice').onclick=()=>{stopBattleSession();fullscreen();startMusic(settings);runId++;game=createPracticeGame(selectedHero,{tutorial:homeTutorialOn});activeTurnCoins={turn:0,player:0,roll:0,tile:0};saved=null;modal.close();save({immediate:true});render();scene?.setMode('follow',true);say('turn');notify('🎓 單人練習開始！從校門口出發，本次練習不計入週榜。');};
 }
 draw();
}
function syncHomeSelectedHeroes(targetCount){
 const validIds=new Set(HEROES.map(h=>h.id));
 const used=new Set();
 const pool=[...AVATARS.map(a=>a.heroId),...HEROES.map(h=>h.id)];
 const out=[];
 for(let i=0;i<targetCount;i++){
  const cand=homeSelectedHeroes[i];
  if(cand&&validIds.has(cand)&&!used.has(cand)){used.add(cand);out.push(cand);}
  else{const fallback=pool.find(id=>!used.has(id))||HEROES[0].id;used.add(fallback);out.push(fallback);}
 }
 for(const cand of homeSelectedHeroes.slice(targetCount)){
  if(validIds.has(cand)&&!used.has(cand)){used.add(cand);out.push(cand);}
 }
 homeSelectedHeroes=out;
 return out.slice(0,targetCount);
}
function requireBattleAuth(nextFn){
 if(getProfile()){nextFn();return;}
 afterAuthAction=nextFn;
 notify('請先完成 3 秒班級帳號登入，即可自動進入多人對戰房！');
 showAccountModal('pin');
}
function setup(viewOverride=null){
 if(viewOverride)homeViewMode=viewOverride;
 let count=homeSetupCount;
 const profile=getProfile(),doneToday=hasCompletedTodayBlitz();
 const hasResumeTarget=Boolean(saved||cloudSaveInfo?.game);
 const resumeLabel=saved?`第 ${saved.turn} 回合（本機進度）`:cloudSaveInfo?.game?`第 ${cloudSaveInfo.game.turn} 回合（雲端進度）`:'尚未開始旅程';
 const presetSpec=CLASSROOM_GOAL_PRESETS.find(x=>x.id===homeClassroomGoal)||CLASSROOM_GOAL_PRESETS[0];
 const authCardHtml=profile
  ?(()=>{const hero=HEROES.find(h=>h.id===profile.heroId)||HEROES[0];return `<div class="welcome-auth-card signed-in"><div class="welcome-auth-user"><img src="${import.meta.env.BASE_URL}${hero.portrait}" alt="${hero.name}"><div><b>${esc(profile.classCode)} 班・${esc(profile.nickname)}</b><small>${hero.name} · 累計快閃 ${profile.gachaCoins||0} 金幣 · 地標 ${profile.unlockedLandmarks?.length||0}／5</small></div><span class="streak-chip">🔥 連勝 ${profile.streakDays||0} 天</span></div><button type="button" id="welcome-switch-account" class="welcome-switch-account" aria-label="登出目前帳號並切換帳號">⇄ 登出／切換帳號</button><div class="welcome-quick-row is-signed"><button type="button" id="welcome-blitz-btn" class="${doneToday?'secondary':'primary'}">${doneToday?'✅ 查看今日快閃戰績':'⚡ 打今日 3 題快閃（領 120 週分）'}</button><button type="button" id="welcome-rank-btn" class="secondary">🏆 班級週榜</button><button type="button" id="welcome-account-btn" class="secondary">🪪 我的名片</button></div></div>`;})()
  :`<div class="welcome-auth-card"><div class="welcome-auth-head"><span class="welcome-status-pill">訪客模式・尚未登入</span><span class="welcome-time-pill">⏱️ 只需 3 秒</span></div><b>🏫 學生雲端通行證（週榜＋多人對戰入場券）</b><p>免填信箱！輸入「班級＋座號＋自訂 4 碼 PIN」就能加入週榜、開多人對戰與雲端接續。</p><button type="button" id="welcome-login-btn" class="welcome-login-cta">🎓 立即登入／建檔（班級＋座號＋PIN）</button><div class="welcome-quick-row"><button type="button" id="welcome-blitz-btn" class="secondary">${doneToday?'✅ 今日快閃 <em class="pill-badge">3/3</em>':'⚡ 每日快閃 <em class="pill-badge">0/3</em>'}</button><button type="button" id="welcome-rank-btn" class="secondary">🏆 班級週榜</button></div></div>`;
 const mainEntryHtml=`<div class="home-primary-entries">
  <button type="button" id="home-start-entry" class="home-entry-card is-primary"><span>🎲</span><div><b>開始遊戲</b><small>同機 2～4 人（4 人預設 15 分鐘課堂短局）或單人練習</small></div><strong>前往設定 →</strong></button>
  <button type="button" id="${saved?'resume-game':cloudSaveInfo?.game?'resume-cloud-game':'home-no-save-btn'}" class="home-entry-card is-resume" ${hasResumeTarget?'':'disabled'}><span>▶️</span><div><b>繼續旅程</b><small>${resumeLabel}</small></div><strong>${hasResumeTarget?'立即接續 →':'尚無存檔'}</strong></button>
  ${saved&&cloudSaveInfo?.game?`<button type="button" id="resume-cloud-game" class="secondary" style="width:100%">☁️ 改載入雲端旅程（第 ${cloudSaveInfo.game.turn} 回合）</button>`:''}
  <button type="button" id="home-guide-btn" class="home-entry-card"><span>📖</span><div><b>怎麼玩</b><small>30 秒認識擲骰、校園行動星、土地與互助規則</small></div><strong>看說明 →</strong></button>
 </div>
 <div class="home-more-bar">
  <button type="button" id="home-more-btn" class="secondary">🎯 更多挑戰（每日快閃 ${doneToday?'3/3':'0/3'}・週榜・數學對決・網路多人）</button>
  <button type="button" id="home-projector-btn" class="secondary" aria-pressed="${Boolean(settings.projectorMode)}">${settings.projectorMode?'📽️ 投影模式：開':'📽️ 教師投影模式'}</button>
 </div>`;
 const startSetupHtml=`<div class="home-sub-nav"><button type="button" id="home-back-main" class="secondary">← 回主畫面</button><span>設定新旅程・2～4 人共玩 / 課堂短局</span></div>
  <div class="welcome-board-section"><div class="welcome-board-head"><b>👥 選擇同機人數（4 人自動預設 15 分鐘短局）</b><span>適合小組與課堂投影</span></div><div class="player-picker">${[2,3,4].map(n=>`<button data-count="${n}" class="${n===count?'selected':''}" aria-pressed="${n===count}">${n} 位玩家</button>`).join('')}</div>
  <div class="classroom-goal-picker" aria-label="課堂結束條件"><div class="welcome-board-head"><b>⏱️ 課堂模式與結束條件</b><span>${esc(presetSpec.label)}</span></div><div class="goal-preset-grid">${CLASSROOM_GOAL_PRESETS.map(g=>`<button type="button" data-classroom-goal="${g.id}" class="${g.id===homeClassroomGoal?'selected':''}" aria-pressed="${g.id===homeClassroomGoal}">${g.id==='none'?'🌍 自由探索':g.id==='time'?'⏱️ 15 分／20 回':g.id==='actions'?'✨ 先完 5 行動':'🌟 全班 30 行動星'}</button>`).join('')}</div><p class="fineprint" style="margin-top:6px">${esc(presetSpec.summary)}</p></div>
  <label class="settings-row" style="padding:10px 0 6px;border-bottom:0"><span>🎯 開啟 30 秒新手任務引導（第 1 回合完成給徽章）</span><input id="setup-tutorial-check" type="checkbox" ${homeTutorialOn?'checked':''}></label>
  <button id="start-game" class="primary" style="margin-top:8px">擲骰出發！</button>
  <button type="button" id="start-practice-btn" class="secondary" style="width:100%;margin-top:8px">🎓 改為單機單人練習版（校門口出發，不計入週榜）</button></div>`;
 const moreChallengesHtml=`<div class="home-sub-nav"><button type="button" id="home-back-main" class="secondary">← 回主畫面</button><span>更多挑戰與帳號活動</span></div>${authCardHtml}<div class="welcome-mode-cards"><article class="mode-card is-battle"><b>🌐 網路多人對戰版</b><small>全班同步限時搶地，2～30 人、3～60 分鐘，分散 6 大起點！</small><div class="mode-card-actions"><button type="button" id="open-create-room-btn" class="primary">🏟️ 建立對戰房</button><button type="button" id="open-join-room-btn" class="secondary">🔑 輸入房號</button></div></article></div>`;
 const bodyContent=homeViewMode==='start'?startSetupHtml:homeViewMode==='more'?moreChallengesHtml:mainEntryHtml;
 panel('校園品德大冒險！',`<div class="welcome-banner"><img src="${import.meta.env.BASE_URL}art/welcome-banner.png" alt="大溪品德奇旅校園嘉年華全景插圖"><span class="welcome-banner-chip">✦ 大溪國中・校園嘉年華</span></div>${bodyContent}<p class="fineprint">每人初始 600 金幣；金幣是遊戲資源，不代表品德高低。排行榜僅公開「班級代碼＋自訂暱稱」，絕不顯示姓名與座號。${wasMigrated?'<br>已找到上一版旅程；繼續後會保留土地與學習紀錄，從對應街區重新擲骰。':''}${storedRaw&&!saved?'<br>先前存檔無法讀取；開始新局即可重新出發。':''}</p>`,{close:!!game,locked:!game,home:true});
 modal.classList.add('home-dialog');
 const homeBanner=document.querySelector('.welcome-banner');
 const homeTitle=document.createElement('div');
 homeTitle.className='home-scene-title';
 homeTitle.setAttribute('aria-hidden','true');
 homeTitle.innerHTML='<span>大溪國中・校園桌遊嘉年華</span><strong>擲出好運，<br>走出友善校園！</strong><p>沿著真實校園路線，答題、買教室、抽機會與命運。</p><em>95 個校園空間　／　49 格操場環線</em>';
 homeBanner.append(homeTitle);
 for(const [heroId,position] of [['basketball-ace','lead'],['science-maker','side']]){
  const hero=HEROES.find(h=>h.id===heroId);
  const cutout=document.createElement('img');
  cutout.src=import.meta.env.BASE_URL+hero.portrait;
  cutout.alt='';
  cutout.className='home-hero-cutout '+position;
  homeBanner.append(cutout);
 }
 const homeMenu=document.createElement('div');
 homeMenu.className='home-menu';
 const menuHeading=document.createElement('div');
 menuHeading.className='home-menu-heading';
 menuHeading.innerHTML=`<div><span>${homeViewMode==='more'?'MORE CHALLENGES & ACCOUNT':homeViewMode==='start'?'SETUP & CLASSROOM MODE':'CHOOSE YOUR JOURNEY'}</span><strong>${homeViewMode==='more'?'更多挑戰・每日快閃與對戰':homeViewMode==='start'?'設定遊玩人數與目標':'今天，從哪一格開始？'}</strong></div>`;
 homeMenu.append(menuHeading);
 for(const selector of ['.home-primary-entries','.home-more-bar','.home-sub-nav','.welcome-auth-card','.welcome-board-section','.welcome-mode-cards','.fineprint']){
  const section=document.querySelector('#modal-content '+selector);
  if(section)homeMenu.append(section);
 }
 homeBanner.after(homeMenu);
 if(homeViewMode==='more'){
  const practiceArcade=document.createElement('section');
  practiceArcade.className='home-practice-arcade';
  practiceArcade.setAttribute('aria-label','小遊戲練習場');
  practiceArcade.innerHTML=`<div class="home-practice-heading"><div><span>CAMPUS GAME ARCADE</span><strong>選一款數學對決，開始練習</strong></div><small>三款各有單人・網路模式</small></div><div class="arcade-game-cards">${Object.entries(DUEL_MODES).map(([id,mode])=>`<article class="arcade-game-card arcade-${id}" data-game-card="${id}"><div class="arcade-card-art" aria-hidden="true"><span>${mode.icon}</span><b>${id==='tug'?'PULL TOGETHER':id==='tank'?'AIM & FIRE':'HERO BATTLE'}</b></div><h3>${mode.title}</h3><p>${mode.note}</p><div class="arcade-card-actions"><button type="button" id="practice-${id}-solo">單人練習</button><button type="button" id="practice-${id}-create">建立對戰房</button><button type="button" id="practice-${id}-join">加入對戰房</button></div></article>`).join('')}</div>`;
  homeMenu.insertBefore(practiceArcade,homeMenu.querySelector('.fineprint'));
  for(const mode of Object.keys(DUEL_MODES)){
   $(`practice-${mode}-solo`).onclick=()=>launchLocalDuel({practice:true,gameMode:mode});
   $(`practice-${mode}-create`).onclick=()=>requireBattleAuth(()=>{void createPracticeDuel(mode);});
   $(`practice-${mode}-join`).onclick=()=>requireBattleAuth(()=>showJoinPracticeDuel(mode));
  }
 }
 if($('home-start-entry'))$('home-start-entry').onclick=()=>{homeFormTouched=true;setup('start');};
 if($('home-guide-btn'))$('home-guide-btn').onclick=showGuide;
 if($('home-more-btn'))$('home-more-btn').onclick=()=>{homeFormTouched=true;setup('more');};
 if($('home-back-main'))$('home-back-main').onclick=()=>setup('main');
 if($('home-projector-btn'))$('home-projector-btn').onclick=()=>{settings.projectorMode=!settings.projectorMode;saveSettings();setup(homeViewMode);notify(settings.projectorMode?'📽️ 已開啟教師投影模式（大字＋隱藏排行＋暫停跳題工具）。':'已關閉教師投影模式。');};
 document.querySelectorAll('[data-count]').forEach(b=>b.onclick=()=>{
  homeFormTouched=true;count=Number(b.dataset.count);homeSetupCount=count;
  if(!homeGoalManuallySet)homeClassroomGoal=count===4?'time':'none';
  render();play('click',settings);setup('start');
 });
 document.querySelectorAll('[data-classroom-goal]').forEach(b=>b.onclick=()=>{
  homeFormTouched=true;homeGoalManuallySet=true;homeClassroomGoal=b.dataset.classroomGoal;
  play('click',settings);setup('start');
 });
 if($('setup-tutorial-check'))$('setup-tutorial-check').onchange=e=>{homeTutorialOn=e.target.checked;};
 if($('welcome-login-btn'))$('welcome-login-btn').onclick=()=>{homeFormTouched=true;showAccountModal('pin');};
 if($('welcome-account-btn'))$('welcome-account-btn').onclick=()=>showAccountModal('pin');
 if($('welcome-switch-account'))$('welcome-switch-account').onclick=e=>switchAccount(e.currentTarget);
 if($('welcome-blitz-btn'))$('welcome-blitz-btn').onclick=()=>showDailyBlitzModal();
 if($('welcome-rank-btn'))$('welcome-rank-btn').onclick=()=>showLeaderboardModal('class');
 if($('start-practice-btn'))$('start-practice-btn').onclick=()=>selectPracticeHero();
 if($('open-create-room-btn'))$('open-create-room-btn').onclick=()=>requireBattleAuth(()=>showCreateBattleModal());
 if($('open-join-room-btn'))$('open-join-room-btn').onclick=()=>requireBattleAuth(()=>showJoinBattleModal());
 if($('start-game'))$('start-game').onclick=()=>selectHeroes(homeSetupCount);
 if($('resume-game'))$('resume-game').onclick=()=>startResumedGame(saved);
 if($('resume-cloud-game'))$('resume-cloud-game').onclick=()=>{startResumedGame(cloudSaveInfo.game);notify('☁️ 已載入雲端儲存的校園旅程！');};
}
async function createPracticeDuel(gameMode='duel'){
 const profile=getProfile();if(!profile){requireBattleAuth(()=>{void createPracticeDuel(gameMode);});return;}
 const button=$(`practice-${gameMode}-create`);if(button?.disabled)return;if(button)button.disabled=true;
 try{
  const result=await duelClient.createPractice(profile.nickname||'練習玩家',profile.heroId||HEROES[0].id,gameMode);
  await openOnlineDuel(result.id);
 }catch(error){notify(error.message);}finally{if(button?.isConnected)button.disabled=false;}
}
function showJoinPracticeDuel(gameMode='duel'){
 panel('加入小遊戲對戰房','<p>向夥伴取得 6 碼房號；加入後會進入房主選定的小遊戲。練習賽不影響正式金幣與排行。</p><label>練習房號<input id="duel-practice-code" type="text" maxlength="6" autocomplete="off" inputmode="text" placeholder="例如 A1B2C3"></label><div class="button-row"><button id="duel-practice-join" class="primary">加入練習對決</button><button id="duel-practice-back" class="secondary">返回練習區</button></div>',{eyebrow:'ONLINE PRACTICE · 2 PLAYERS'});
 $('duel-practice-back').onclick=setup;
 $('duel-practice-join').onclick=async()=>{
  const code=String($('duel-practice-code').value||'').trim().toUpperCase();
  if(!/^[A-Z0-9]{6}$/.test(code)){notify('請輸入 6 碼練習房號。');return;}
  const button=$('duel-practice-join');button.disabled=true;
  try{const profile=getProfile();const result=await duelClient.joinPractice(code,profile?.nickname||'練習玩家',profile?.heroId||HEROES[0].id,gameMode);await openOnlineDuel(result.id);}
  catch(error){button.disabled=false;notify(error.message);}
 };
}
function selectHeroes(count=homeSetupCount){
 homeSetupCount=count;
 let current=0;const selected=syncHomeSelectedHeroes(count);
 function draw(focusSel=null){const hero=HEROES.find(h=>h.id===selected[current]);panel('選擇你的校園社團英雄',`<p>每位玩家選一位不同的角色。人物會以立體 Q 版造型，陪你走過真實校園配置。</p><div class="hero-player-tabs" role="tablist" aria-label="切換玩家角色">${selected.map((id,i)=>`<button type="button" role="tab" aria-selected="${i===current}" data-player-tab="${i}" class="${i===current?'selected':''}">玩家 ${i+1}・${HEROES.find(h=>h.id===id).name}</button>`).join('')}</div><div class="hero-selection"><div class="hero-preview" style="--hero-glow:${hero.color}"><img src="${import.meta.env.BASE_URL}${hero.portrait}" alt="${hero.name}"><b>${hero.name}</b><span>${hero.role}</span></div><div class="hero-roster">${HEROES.map(h=>`<button type="button" data-hero="${h.id}" class="${h.id===selected[current]?'selected':''}" aria-pressed="${h.id===selected[current]}" ${selected.some((id,i)=>i!==current&&id===h.id)?'disabled':''}><img src="${import.meta.env.BASE_URL}${h.portrait}" alt=""><b>${h.name}</b><small>${h.role}</small></button>`).join('')}</div></div><div class="button-row"><button id="launch-game" class="primary">一起啟程・全螢幕遊玩</button><button id="back-setup" class="secondary">返回人數</button></div><p class="fineprint">開始時播放原創背景音樂，並向瀏覽器要求全螢幕。可隨時調整音量或退出全螢幕。</p>`,{close:!!game,locked:!game,eyebrow:'12 CAMPUS HEROES · 3D ADVENTURE',preserveFocus:Boolean(focusSel),focusSelector:focusSel});
 document.querySelectorAll('[data-player-tab]').forEach(b=>b.onclick=()=>{current=Number(b.dataset.playerTab);draw(`[data-player-tab="${current}"]`);});
 document.querySelectorAll('[data-hero]').forEach(b=>b.onclick=()=>{selected[current]=b.dataset.hero;homeSelectedHeroes[current]=b.dataset.hero;play('click',settings);speakHero(b.dataset.hero,'turn',settings);draw(`[data-hero="${b.dataset.hero}"]`);});
 $('back-setup').onclick=()=>{homeFormTouched=true;setup('start');};
 $('launch-game').onclick=()=>{stopBattleSession();fullscreen();startMusic(settings);runId++;game=createGame(count,selected,{classroomGoal:homeClassroomGoal,tutorial:homeTutorialOn});activeTurnCoins={turn:0,player:0,roll:0,tile:0};saved=null;modal.close();save({immediate:true});render();scene?.setMode('follow',true);say('turn');notify(game.classroomGoal?`🎯 已開啟「${game.classroomGoal.label}」，輪到你時鏡頭跟隨，一起點亮校園！`:'輪到你時，鏡頭會從角色後方跟隨。可按「鳥瞰地圖」查看全校。');};
 }draw();
}

async function presentRollAndMove(token,labelPrefix='',cue='roll'){
 skipMoveAnim=false;hideTurnHandoffBanner();
 animating=true;render();play('roll',settings);if(cue)say(cue);
 activeTurnCoins={turn:game.turn,player:game.current,roll:20,tile:0};
 if(isBattleMode())void syncBattleTurnEventIfBattle('roll_supply');
 save();render();
 try{settings.presentationActive=true;await diceStage.roll([...game.diceValues],{reduced:settings.reduced||settings.moveSpeed==='instant'||skipMoveAnim,onLand:()=>{play('diceBounce',settings);play('land',settings);}});}catch(error){console.warn('Dice presentation unavailable:',error.message);}finally{settings.presentationActive=false;}
 if(token!==runId){animating=false;return;}
 notify(`${labelPrefix}${game.players[game.current].name} 擲出 ${game.diceValues.join(' ＋ ')}${game.diceCount===2?`，共 ${game.dice}`:''} 點（擲骰補給 ＋20 🪙）！`);
 spawnFloatText('擲骰補給 ＋20 🪙',{tone:'gold',y:38,reduced:settings.reduced,target:'board'});
 await continueMove(token);
}
async function takeTurn(){
 if(!game){setup();return;}if(animating)return;
 if(cachedBattleRoom?.raceState?.status==='running'){
  if(raceDismissed){raceDismissed=false;handleRaceState(cachedBattleRoom);}
  return;
 }
 if(game.mode==='battle-turn'&&!isMyBattleTurn()){notify(`目前輪到 ${game.players[game.current].name} 操作，請稍候！`);return;}
 if(game.phase==='finished'){if(isBattleMode())void finalizeAndShowBattleResults();else showConclusion();return;}
 if(game.phase==='branch'){presentBranchChoice();return;}
 if(game.phase==='event'||game.phase==='room'){presentEvent();return;}
 if(game.phase==='end'){
  if(game.pendingPenaltyVisit){presentTerritoryPenaltyModal(game.pendingPenaltyVisit);return;}
  endTurn(game);save();render();
  if(game.phase==='finished'){
   if(isBattleMode()){
    try{
     await syncLocalBattlePlayer();
     await finishBattleRoom(game.roomCode);
     play('victory',settings);say('win');
     await finalizeAndShowBattleResults();
    }catch(err){notify(err.message);}
   }else{
    play('victory',settings);say('win');
    showConclusion();
   }
  }else if(game.mode==='battle-turn'){
   const turnRes=await advanceBattleTurn(game.roomCode,cachedBattleRoom?.turnNumber||game.turn-1,game.current,game.history.at(-1)||null);
   if(turnRes&&turnRes.ok===false){
    if(turnRes.reason!=='stale_turn')notify(mapBattleRpcError(turnRes.reason));
    const latest=await getBattleRoomState(game.roomCode).catch(()=>null);
    if(latest){
     cachedBattleRoom=latest.room;
     game.turn=latest.room.turnNumber||game.turn;
     game.current=Math.max(0,Math.min(latest.room.currentTurnIndex||0,game.players.length-1));
     game.phase='roll';
    }
    render();
   }else{
    render();notify(`已交棒給 ${game.players[game.current].name}！`);
   }
  }else if(game.mode==='battle-realtime'){
   roll(game);await presentRollAndMove(runId);
  }else{
   play('turn',settings);say('turn');notify(`換 ${game.players[game.current].name} 擲骰。`);
   showTurnHandoffBanner();
  }
  return;
 }
 if(game.phase!=='roll')return;
 const token=runId;roll(game);await presentRollAndMove(token);
}
function formatRescueCardSummary(cards){
 return cards.map(c=>{
  const kindLabel=c.kind==='chance'?'機會卡':'命運卡';
  const parts=[];
  if(c.shielded)parts.push(`晴天傘護盾擋下扣幣，獲 ＋${c.coinsDelta} 🪙`);
  else if(c.coinsDelta!==0)parts.push(`金幣 ${c.coinsDelta>0?`＋${c.coinsDelta}`:`－${Math.abs(c.coinsDelta)}`}`);
  if(c.grantedItem)parts.push(`贈道具「${ITEM_MAP[c.grantedItem]?.name||c.grantedItem}」`);
  if(c.grantedLandmark)parts.push(`贈地標卡「${LANDMARK_MAP[c.grantedLandmark]?.name||c.grantedLandmark}」`);
  if(c.overflowCoins>0)parts.push(`道具袋滿改贈 ＋${c.overflowCoins} 🪙`);
  if(!parts.length)parts.push('無增減');
  return `${kindLabel}「${c.title}」已結算（${parts.join('、')}）`;
 }).join('；');
}
async function rescueGame(){
 if(!game||rescueBusy)return;
 rescueBusy=true;
 try{
  if(game.mode==='battle-realtime'&&cachedBattleRoom?.raceState?.status==='running'){
   lockedModal=false;if(modal.open)modal.close();setJourneyOpen(false);
   rescueAfterRace=true;raceDismissed=true;
   raceView?.dispose();raceView=null;raceQuestionId=null;raceQuestionLoading=false;
   render();notify('已回棋盤；全員障礙賽結束後會自動救援到擲骰。可按右下角返回賽場。');
   return;
  }
  if(game.mode==='battle-turn'&&!isMyBattleTurn()){
   lockedModal=false;if(modal.open)modal.close();setJourneyOpen(false);
   render();notify(`目前輪到 ${game.players[game.current].name}，請等待交棒。`);return;
  }
  if(game.phase!=='roll'){
   const hasCard=game.phase==='event'&&Array.isArray(game.queue)&&game.queue.some(ev=>ev.kind==='chance'||ev.kind==='destiny');
   const msg=hasCard
    ?'使用救援後，會先依規則結算目前這張機會／命運卡（包含加幣或扣幣），並結束本回合；尚未完成的問答、小遊戲與購地資格不會發放獎勵。確定要救援回擲骰嗎？'
    :game.phase==='end'
     ?'目前在回合結束階段，使用救援將直接結束本回合並進入下一位玩家的擲骰階段。確定要繼續嗎？'
     :'使用救援後，會略過尚未完成的問答／小遊戲與購地資格（未領取的獎勵不會發放），並結束本回合回到擲骰。確定要救援回擲骰嗎？';
   const ok=await askRescueConfirmation({title:'確認使用救援回擲骰？',message:msg});
   if(!ok)return;
  }
  lockedModal=false;if(modal.open)modal.close();setJourneyOpen(false);
  if(game.mode==='battle-realtime'&&cachedBattleRoom?.raceState?.status==='finished'&&!raceRewardSynced){
   const latest=await getBattleRoomState(game.roomCode).catch(()=>null);
   if(!latest){notify('賽事獎勵仍在同步，請稍後再按救援。');return;}
   cachedBattleRoom=latest.room;
   latest.players.forEach(rp=>{const lp=game.players.find(p=>p.userId===rp.userId);if(lp){lp.coins=rp.coins;lp.receivedCoins=Math.max(lp.receivedCoins||0,rp.receivedCoins||0);}});
   raceRewardSynced=true;
  }
  runId++;animating=false;diceStage.cancel();settings.presentationActive=false;
  if(game)game.pendingPenaltyVisit=null;
  marbleView?.dispose();marbleView=null;
  minigameHost?.dispose();minigameHost=null;
  raceView?.dispose();raceView=null;raceQuestionId=null;raceDismissed=true;
  const oldTurn=game.turn,oldCurrent=game.current;
  const result=recoverInterruptedTurn(game);
  if(isBattleMode()&&result.settledCards?.length){
   for(const sc of result.settledCards){
    if(sc.coinsDelta!==0)await syncBattleTurnEventIfBattle('card_settle',{coins:sc.coinsDelta});
    if(sc.grantedItem==='toolkit')await syncBattleTurnEventIfBattle('grant_toolkit');
   }
  }
  if(game.mode==='battle-turn'&&game.turn!==oldTurn&&game.phase==='roll'){
   const next=await advanceBattleTurn(game.roomCode,cachedBattleRoom?.turnNumber||oldTurn,game.current,{text:'🛟 使用救援交棒'});
   if(!next?.ok){
    const latest=await getBattleRoomState(game.roomCode).catch(()=>null);
    if(latest){
     cachedBattleRoom=latest.room;
     game.turn=latest.room.turnNumber||oldTurn;
     game.current=Math.max(0,Math.min(latest.room.currentTurnIndex||0,game.players.length-1));
     game.phase='roll';
    }else{
     game.turn=oldTurn;game.current=oldCurrent;game.phase='end';
     notify('棋盤已恢復，但網路交棒失敗；請稍後按「換下一位」重試。');
    }
   }
  }
  if(game.mode==='battle-realtime'&&cachedBattleRoom?.raceState?.status==='ready'&&game.players[game.current].position===cachedBattleRoom.raceState.tile){
   await syncLocalBattlePlayer();
   const started=await startBattleRace(game.roomCode).catch(()=>null);
   if(started?.ok){
    raceDismissed=false;
    const fresh=await getBattleRoomState(game.roomCode).catch(()=>null);
    if(fresh){cachedBattleRoom=fresh.room;handleRaceState(fresh.room,fresh.players);}
   }
  }
  save({immediate:true});render();
  if(game.phase==='finished')isBattleMode()?void finalizeAndShowBattleResults():showConclusion();
  else if(cachedBattleRoom?.raceState?.status==='running')notify('已回到全員障礙賽；賽事結束後即可擲骰。');
  else if(game.phase==='roll'){
   if(result.settledCards?.length){
    const handoff=game.mode==='battle-realtime'?'可繼續擲骰。':`換 ${game.players[game.current].name} 擲骰。`;
    const net=result.settledCards.reduce((sum,c)=>sum+c.coinsDelta,0);
    if(net!==0)spawnFloatText(`${net>0?`＋${net}`:`－${Math.abs(net)}`} 🪙`,{tone:net>0?'gold':'warn',reduced:settings.reduced,target:'board'});
    notify(`${formatRescueCardSummary(result.settledCards)}，${handoff}`);
   }else{
    notify(result.fromPhase==='roll'?'已回到棋盤，可以擲骰。':'救援完成：未完成的操作不計獎勵，已結束本回合回到擲骰。');
   }
  }
 }catch(error){notify(`救援未完成：${error?.message||'請重新載入遊戲'}`);}
 finally{rescueBusy=false;}
}
async function continueMove(token){
 animating=true;render();
 while(game?.phase==='moving'&&token===runId){
  const stepMs=moveStepDelayMs();
  if(stepMs>0)await pause(stepMs);
  if(token!==runId){animating=false;return;}
  const p=game.players[game.current],prevPos=p.position,prevItems=p.items.length,prevCoins=p.coins,prevShield=p.effects.shield,prevBalloon=p.balloonBonusTurn,prevBranchId=p.activeBranch?.branchId||null,prevLaps=p.laps||0,prevPendingLen=Array.isArray(game.pendingPeerCoins)?game.pendingPeerCoins.length:0;
  const tile=advance(game);
  if(game.phase==='branch'){
   animating=false;save();render();presentBranchChoice();return;
  }
  if(isBattleMode()){
   p.items.slice(prevItems).forEach(it=>{if(it==='toolkit')void syncBattleTurnEventIfBattle('grant_toolkit');});
   const lapDelta=(p.laps||0)-prevLaps;
   for(let li=0;li<lapDelta;li++)void syncBattleTurnEventIfBattle('lap_complete');
   const stepPending=(game.pendingPeerCoins||[]).slice(prevPendingLen);
   const peerDebit=stepPending.filter(x=>x.reason==='rent'||x.reason==='booth-fee').reduce((s,x)=>s+(x.amount||0),0);
   const shareCredit=stepPending.filter(x=>LANDMARK_SHARE_REASONS.has(x.reason)).reduce((s,x)=>s+(x.amount||0),0);
   let remBonus=(p.coins-prevCoins)-lapDelta*100-shareCredit+peerDebit;
   while(remBonus!==0){
    const chunk=remBonus>0?Math.min(60,remBonus):Math.max(-60,remBonus);
    remBonus-=chunk;
    void syncBattleTurnEventIfBattle('tile_bonus',{coins:chunk});
   }
  }
  play('hop',{...settings,step:p.position});save();render();
  const prevTile=ROUTE[prevPos];
  if(prevTile?.junction&&p.activeBranch&&prevBranchId!==p.activeBranch.branchId){
   const b=JUNCTION_MAP[prevTile.junction]?.branches.find(x=>x.id===p.activeBranch.branchId);
   if(b){notify(`🔀 回到${JUNCTION_MAP[prevTile.junction].name}！改走另一條還沒探索的「${b.label}」`);spawnFloatText('🔀 探索另一條支線！',{tone:'gold',reduced:settings.reduced});}
  }else if(prevTile?.junction&&!p.activeBranch){
   notify(`✅ ${JUNCTION_MAP[prevTile.junction].name}兩條支線皆已繞完，繼續前往下一區！`);
  }
  if(tile.checkpoint&&p.items.length>prevItems){const item=ITEM_MAP[p.items.at(-1)];notify(`抵達 ${ZONE_MAP[tile.checkpoint].theme}！驚喜寶箱送你 ${item.icon} ${item.name}！`);spawnFloatText(`🎁 ${item.icon} ${item.name}`,{tone:'gold',reduced:settings.reduced});}
  else if(tile.checkpoint&&p.coins>prevCoins){notify(`抵達 ${ZONE_MAP[tile.checkpoint].theme}！道具袋已滿，驚喜寶箱改贈 ＋${OVERFLOW_COINS} 金幣！`);spawnFloatText(`🎁 ＋${OVERFLOW_COINS} 🪙`,{tone:'gold',reduced:settings.reduced});}
  else if(tile.checkpoint){notify(`抵達 ${ZONE_MAP[tile.checkpoint].theme}！`);}
  if(prevBalloon!==p.balloonBonusTurn){notify('🎈 校慶熱氣球迎風祝福！獲得 ＋25 慶典補給！');spawnFloatText('🎈 熱氣球 ＋25 🪙',{tone:'gold',y:38,reduced:settings.reduced});}
  if(game.phase!=='moving'&&tile.roomId){
   const prop=game.properties[tile.roomId],isVisitor=Boolean(prop&&prop.owner!==p.id);
   if(prevShield&&!p.effects.shield){notify('☂️ 泡泡晴天傘生效！免付使用費並獲 ＋15 禮貌紅利！');spawnFloatText('☂️ 禮貌護盾 ＋15 🪙',{tone:'shield',reduced:settings.reduced});pulseScreen('shield',{reduced:settings.reduced});}
   if(isVisitor&&prop.landmark==='wishing-well'){notify('🪣 校園許願井減半使用費，雙方各獲 ＋15 許願金幣！');spawnFloatText('🪣 許願井 ＋15 🪙',{tone:'gold',reduced:settings.reduced});void recordBoardActivityRanked({helperDelta:1});}
   if(prop?.landmark==='vine-arch'){notify('🌿 穿過藤中寶花拱門，獲得 ＋10 友善金幣！');spawnFloatText('🌿 花拱門 ＋10 🪙',{tone:'gold',y:54,reduced:settings.reduced});if(isVisitor)void recordBoardActivityRanked({helperDelta:1});}
   if(isVisitor&&prop.landmark==='wood-pavilion'&&prop.level>=3){notify('🪵 滿級木藝涼亭歇腳問候，雙方各獲 ＋10 歇腳金幣！');spawnFloatText('🪵 涼亭問候 ＋10 🪙',{tone:'gold',y:58,reduced:settings.reduced});void recordBoardActivityRanked({helperDelta:1});}
  }
  if(game.phase!=='moving'&&game.lastBoothVisit){
   const visit=game.lastBoothVisit;game.lastBoothVisit=null;
   const spec=CAMPUS_BOOTH_MAP[visit.type];
   if(spec){
    if(visit.isOwner){
     play('correct',settings);say('good');
     notify(`${spec.icon} 巡視自己的${spec.name}（Lv.${visit.level}），收穫 ＋${visit.bonus} 營業紅利！`);
     spawnFloatText(`${spec.icon} 營業紅利 ＋${visit.bonus} 🪙`,{tone:'gold',reduced:settings.reduced});
    }else{
     play(visit.shielded?'upgrade':'card',settings);
     const ownerName=game.players[visit.owner]?.name||'夥伴';
     if(visit.shielded){
      notify(`☂️ 泡泡晴天傘生效！光顧 ${ownerName} 的${spec.name}免付費並獲 ＋15 禮貌紅利；${visit.extraText}`);
      spawnFloatText('☂️ 護盾免付 ＋15 🪙',{tone:'shield',reduced:settings.reduced});
      pulseScreen('shield',{reduced:settings.reduced});
     }else{
      notify(`${spec.icon} 光顧 ${ownerName} 的${spec.name}（－${visit.feePaid} 🪙）！${visit.extraText}`);
      spawnFloatText(`${spec.icon} －${visit.feePaid} 🪙`,{tone:'gold',y:42,reduced:settings.reduced});
     }
     if(visit.extraText)spawnFloatText(visit.extraText,{tone:'landmark',y:56,reduced:settings.reduced});
     if(visit.type==='book-swap')void recordBoardActivityRanked({helperDelta:1});
    }
   }
  }
  if(game.phase!=='moving'&&tile.type==='coin'&&!game.lastBoothVisit&&!game.lastPenaltyVisit){
   if(game.phase==='event'&&game.queue[0]?.kind==='quest'){
    activeTurnCoins={turn:game.turn,player:game.current,roll:activeTurnCoins.turn===game.turn&&activeTurnCoins.player===game.current?activeTurnCoins.roll:0,tile:25};
    spawnFloatText('補給格 ＋25 🪙',{tone:'gold',y:46,reduced:settings.reduced,target:'board'});
    notify('🪙 補給格先行入帳 ＋25 金幣，完成校園情境再領加碼！');
   }else if(game.mode==='battle-realtime'&&game.phase==='end'){
    spawnFloatText('元氣補給 ＋30 🪙',{tone:'gold',y:46,reduced:settings.reduced,target:'board'});
    notify('🪙 經過校園元氣補給格，直接獲得 ＋30 金幣！');
   }
  }
 }
 if(token!==runId){animating=false;return;}
 const race=cachedBattleRoom?.raceState;
 if(game?.mode==='battle-realtime'&&race?.status==='ready'&&game.players[game.current].position===race.tile){
  await syncLocalBattlePlayer();
  try{
   const result=await startBattleRace(game.roomCode);
   if(result.ok){animating=false;const fresh=await getBattleRoomState(game.roomCode);if(fresh){cachedBattleRoom=fresh.room;handleRaceState(fresh.room,fresh.players);}return;}
  }catch(error){notify(`競速尚未開始：${error.message}`);}
 }
 if(game?.phase==='event'||game?.phase==='room'){
  if(isBattleMode())void syncLocalBattlePlayer({positionOnly:false});
  const endPause=moveStepDelayMs()>0?260:0;
  if(endPause>0)await pause(endPause);
  if(token!==runId){animating=false;return;}
  skipMoveAnim=false;animating=false;render();
  if(!modal.open)presentEvent();
 }else{
  const penaltyVisit=game?.lastPenaltyVisit||null;
  if(game){
   game.lastPenaltyVisit=null;
   game.pendingPenaltyVisit=penaltyVisit;
  }
  if(isBattleMode())void syncLocalBattlePlayer({positionOnly:false});
  skipMoveAnim=false;animating=false;render();
  const landedTile=ROUTE[game.players[game.current].position];
  if(penaltyVisit&&!modal.open){
   presentTerritoryPenaltyModal(penaltyVisit);
  }else if(landedTile?.type==='junction'){
   notify('🔀 停在交叉口，獲得 ＋15 校園探索補給！');
   spawnFloatText('探索補給 ＋15 🪙',{tone:'gold',y:46,reduced:settings.reduced,target:'board'});
  }else if(!(game?.mode==='battle-realtime'&&landedTile?.type==='coin')){
   notify('這回合完成了，可以查看土地布置，或換下一位。');
  }
 }
}
function presentTerritoryPenaltyModal(visit){
 if(!game||!visit)return;
 game.pendingPenaltyVisit=visit;
 const p=game.players[game.current],ownerPlayer=game.players[visit.owner],ownerHero=heroFor(visit.owner);
 const moveLabel={rock:'✊ 石頭',paper:'🖐️ 布',scissors:'✌️ 剪刀'};
 const hasUmbrella=Boolean(visit.canAppeal&&p.items?.includes('umbrella'));
 const tauntLines=[
  '嘿嘿～歡迎光臨我的專屬地盤！請依校規支付過路支持費！',
  '哈哈被我抓到了吧！這裡已經蓋上我的招牌囉，歡迎支持一下！',
  '哇～貴客臨門！既然踩進我的基地，就大方贊助一下校園建設吧！',
 ];
 const taunt=tauntLines[(visit.tileIndex+game.turn)%tauntLines.length];
 if(!visit.shielded&&visit.feePaid>0){
  play('retry',settings);
  setTimeout(()=>{if(modal.open)say('hurt',game?.current);},140);
  pulseScreen('warn',{reduced:settings.reduced});
 }
 const drawModal=(outcomeHtml='')=>{
  const canStillAct=Boolean(visit.canAppeal&&!visit.appealed);
  const canUmbrella=Boolean(canStillAct&&game.players[game.current]?.items?.includes('umbrella'));
  const badgeText=visit.kind==='booth'?`校慶攤位 Lv.${visit.level}`:`專屬教室基地 Lv.${visit.level}`;
  const feeCard=visit.shielded
   ?`<div class="penalty-receipt is-shielded"><b>☂️ 泡泡晴天傘護盾生效！</b><span>過路費全免，額外獲贈 ＋15 禮貌紅利！</span></div>`
   :`<div class="penalty-receipt"><b>💸 已支付過路費 －${visit.feePaid} 金幣</b><span>由地主 ${esc(ownerPlayer?.name||'夥伴')} 收下這筆收益</span></div>`;
  const extraHtml=visit.extraLines?.length?`<div class="penalty-extras">${visit.extraLines.map(line=>`<p>${esc(line)}</p>`).join('')}</div>`:'';
  const expectedLoss=Math.max(15,Math.ceil(visit.feePaid*0.5));
  const winBonusTxt=visit.feePaid<=15?'再賺 ＋5 🪙':'';
  const counterHtml=canStillAct?`
   <div class="penalty-counter-box">
    <h4>🎲 不甘心被罰？發動搞笑反制！</h4>
    <p>跟地主玩一場「禮貌猜拳求情」：<b>贏了退半價${winBonusTxt}</b>、平手維持原價、<b>輸了加碼賠罪 －${expectedLoss} 🪙 給地主！</b></p>
    <div class="rps-buttons">
     <button type="button" class="rps-btn" data-rps="rock">✊ 出石頭</button>
     <button type="button" class="rps-btn" data-rps="paper">🖐️ 出布</button>
     <button type="button" class="rps-btn" data-rps="scissors">✌️ 出剪刀</button>
    </div>
    ${canUmbrella?`<button type="button" id="penalty-umbrella-btn" class="secondary penalty-umbrella-btn">☂️ 緊急掏出背包「泡泡晴天傘」反制（全額退回 ${visit.feePaid} 🪙 ＋ 15 禮貌紅利）</button>`:''}
   </div>`:'';
  panel(visit.shielded?`☂️ 護盾擋下 ${esc(visit.title)} 過路費！`:`🚨 闖入 ${esc(ownerPlayer?.name||'夥伴')} 的地盤！`,
   `<span class="intro-badge">${esc(visit.title)} · ${badgeText}</span>
    <div class="penalty-owner-row">${portrait(visit.owner)}<div><strong>${esc(ownerPlayer?.name||'夥伴')}（${esc(ownerHero.name)}）</strong><p>「${esc(taunt)}」</p></div></div>
    ${feeCard}${extraHtml}${outcomeHtml}${counterHtml}
    <div class="button-row"><button type="button" id="penalty-close-btn" class="primary">${canStillAct?'💸 乖乖認帳，回到棋盤':'回到棋盤'}</button></div>`,
   {eyebrow:visit.shielded?'TERRITORY SHIELD COUNTER':'TERRITORY PENALTY · COUNTER CHALLENGE',boardPeek:true});
  document.querySelectorAll('[data-rps]').forEach(btn=>btn.onclick=async()=>{
   try{
    const res=resolveTerritoryAppeal(game,visit,btn.dataset.rps);
    game.pendingPenaltyVisit=null;
    if(isBattleMode()){
     if(res.outcome==='win')void syncBattleTurnEventIfBattle('tile_bonus',{coins:res.refund+res.bonus});
     await syncLocalBattlePlayer();
    }
    save();render();
    let msgHtml='';
    if(res.outcome==='win'){
     play('correct',settings);say('good');spawnConfetti({reduced:settings.reduced});
     spawnFloatText(`🎉 求情成功 ＋${res.refund+res.bonus} 🪙`,{tone:'gold',reduced:settings.reduced});
     msgHtml=`<div class="penalty-outcome is-win"><b>🎉 猜拳求情大成功！</b><p>你出 ${moveLabel[res.playerMove]} vs 地主出 ${moveLabel[res.ownerMove]}！地主被你的誠意逗笑，退回 <b>＋${res.refund} 金幣</b>${res.bonus?` 還送上 <b>＋${res.bonus} 友善紅利</b>`:''}！</p></div>`;
    }else if(res.outcome==='draw'){
     play('click',settings);
     spawnFloatText('🤝 猜拳平手・維持原價',{tone:'gold',reduced:settings.reduced});
     msgHtml=`<div class="penalty-outcome is-draw"><b>🤝 猜拳打成平手！</b><p>雙方都出 ${moveLabel[res.playerMove]}，敬禮言和維持原本過路費！</p></div>`;
    }else{
     play('retry',settings);say('oops');pulseScreen('warn',{reduced:settings.reduced});
     spawnFloatText(`😅 求情失敗 －${res.extraPaid} 🪙`,{tone:'warn',reduced:settings.reduced});
     msgHtml=`<div class="penalty-outcome is-lose"><b>😅 求情太緊張出錯拳啦！</b><p>你出 ${moveLabel[res.playerMove]} vs 地主出 ${moveLabel[res.ownerMove]}！只好加碼賠罪 <b>－${res.extraPaid} 金幣</b> 給 ${esc(ownerPlayer?.name||'地主')}！</p></div>`;
    }
    drawModal(msgHtml);
   }catch(err){notify(err.message);}
  });
  if($('penalty-umbrella-btn'))$('penalty-umbrella-btn').onclick=()=>{
   try{
    const res=counterPenaltyWithUmbrella(game,visit);
    game.pendingPenaltyVisit=null;
    if(isBattleMode())void syncBattleTurnEventIfBattle('tile_bonus',{coins:res.refunded+res.bonus});
    save();render();play('upgrade',settings);say('special');
    spawnConfetti({reduced:settings.reduced});pulseScreen('shield',{reduced:settings.reduced});
    spawnFloatText(`☂️ 退回 ＋${res.refunded+res.bonus} 🪙`,{tone:'shield',reduced:settings.reduced});
    drawModal(`<div class="penalty-outcome is-win"><b>☂️ 泡泡晴天傘緊急反制成功！</b><p>全額退回過路費 <b>＋${res.refunded} 金幣</b>，再獲 <b>＋${res.bonus} 禮貌紅利</b>！</p></div>`);
   }catch(err){notify(err.message);}
  };
  $('penalty-close-btn').onclick=()=>{if(game)game.pendingPenaltyVisit=null;modal.close();};
 };
 drawModal();
}
function presentBranchChoice(){
 if(!game||game.phase!=='branch')return;
 const j=JUNCTION_MAP[game.pendingJunction],avail=getAvailableBranches(game);
 if(!j||!avail.length)return;
 play('card',settings);
 const branchSummary=b=>{
  const roomCount=b.zones.reduce((sum,zid)=>sum+ROOMS.filter(r=>r.zone===zid).length,0);
  return roomCount>0?`含 ${roomCount} 間教室與主題設施`:'操場 49 格環線與特別事件';
 };
 panel(`🔀 ${j.name}`,`<span class="intro-badge">剩餘 ${game.remaining} 步・先選擇想走的路線</span><p class="story">這是你第一次來到<b>${esc(j.name)}</b>！先選擇想前往探索的支線；等繞完一圈回到這裡時，系統會自動帶你走另一條沒走過的路，這樣每棟建築跟設施都能完整走透透！</p><div class="branch-choices">${avail.map(b=>`<button type="button" class="branch-card" data-branch="${esc(b.id)}"><b>${esc(b.label)}</b><small>${esc(b.subtitle)} · ${branchSummary(b)}</small><span class="branch-cta">選這條先出發 →</span></button>`).join('')}</div>`,{eyebrow:`${game.players[game.current].name} 來到校園分岔口`,locked:true,close:false,boardPeek:true});
 document.querySelectorAll('[data-branch]').forEach(btn=>btn.onclick=()=>{
  try{
   const branch=chooseBranch(game,btn.dataset.branch);
   play('click',settings);say('special');
   lockedModal=false;modal.close();save();render();
   notify(`🔀 前往「${branch.label}」！`);
   void continueMove(runId);
  }catch(err){notify(err.message);}
 });
}
function sourceLabel(event){if(event.source==='fun-teaser')return '🧠 腦筋急轉彎・幽默與創意思考';if(event.source==='fun-riddle')return '🏮 趣味猜謎・聯想力與語文樂趣';return event.source==='school-growth'?'認錯、補救與成長':'互助、服務與正向肯定';}
function duelTileCandidates(){
 const exclude=new Set(BATTLE_SPAWNS.map(s=>s.tileIndex));
 if(Number.isInteger(cachedBattleRoom?.raceState?.tile))exclude.add(cachedBattleRoom.raceState.tile);
 return getBattleDuelCandidateTiles([...exclude]).filter(idx=>BATTLE_SPAWNS.every(s=>Math.abs(s.tileIndex-idx)>4));
}
function presentDuelEvent(event){
 if(!game||game.phase!=='event'||game.queue[0]!==event)return;
 const lockedKey=event.gameMode&&Object.hasOwn(DUEL_MODES,event.gameMode)?event.gameMode:null;
 if(game.mode==='practice'){
  if(lockedKey){launchLocalDuel({practice:true,fromBoard:true,gameMode:lockedKey});return;}
  panel('選擇小遊戲',`<div class="duel-mode-picker">${Object.entries(DUEL_MODES).map(([id,m])=>`<button data-local-game="${id}">${m.title}</button>`).join('')}</div>`);document.querySelectorAll('[data-local-game]').forEach(b=>b.onclick=()=>launchLocalDuel({practice:true,fromBoard:true,gameMode:b.dataset.localGame}));return;
 }
 const others=game.players.map((player,index)=>({player,index})).filter(({player,index})=>index!==game.current&&
  (game.mode!=='battle-realtime'||Boolean(player.userId)));
 let duelSubmitting=false;
 const skip=()=>{if(duelSubmitting)return;duelSubmitting=true;resolveDuel(game);lockedModal=false;modal.close();save({immediate:true});render();if(game.phase==='event')presentEvent();};
 if(!others.length){panel('目前沒有可挑戰的夥伴','<p>等其他玩家加入後再來挑戰；這次可直接繼續擲骰。</p><button id="duel-skip" class="primary">返回棋盤</button>',{locked:true,close:false});$('duel-skip').onclick=skip;return;}
 const lockedMode=lockedKey?DUEL_MODES[lockedKey]:null;
 const modeHtml=lockedMode
  ?`<div class="duel-locked-banner is-${esc(lockedKey)}"><span class="duel-locked-icon" aria-hidden="true">${lockedMode.icon}</span><div><small>本格限定小遊戲・直接開戰</small><strong>${esc(lockedMode.title)}</strong><p>${esc(lockedMode.note)}</p></div></div>`
  :`<label>小遊戲<select id="formal-duel-mode">${Object.entries(DUEL_MODES).map(([id,m])=>`<option value="${id}">${m.title}</option>`).join('')}</select></label>`;
 panel(lockedMode?`${lockedMode.icon} ${esc(lockedMode.title)}・選擇對手`:'選擇小遊戲與對手',`${modeHtml}<p>5 題數學快打：九九乘法、二位數加法與 1～9 加法。指定一位夥伴立刻開戰；勝者獲得 30 金幣，敗者不扣。</p><div class="duel-targets">${others.map(({player,index})=>`<button type="button" data-duel-target="${index}">${portrait(index)}<span><b>${esc(player.name)}</b><small>${esc(heroFor(index).name)}</small></span><strong>發出挑戰 →</strong></button>`).join('')}</div><button type="button" id="duel-skip" class="secondary">這次先不挑戰</button>`,{eyebrow:lockedKey?`CARNIVAL DUEL · ${lockedKey.toUpperCase()}`:'MATH DUEL · CHOOSE AN OPPONENT',locked:true,close:false,boardPeek:true});
 const duelControls=()=>[...document.querySelectorAll('#modal-content [data-duel-target], #modal-content #duel-skip, #modal-content #formal-duel-mode, #modal-content #modal-rescue-btn, #modal-content #board-peek-btn')];
 $('duel-skip').onclick=skip;
 document.querySelectorAll('[data-duel-target]').forEach(button=>button.onclick=async()=>{
  if(duelSubmitting)return;
  const index=Number(button.dataset.duelTarget);
  const chosenMode=lockedKey||$('formal-duel-mode').value;
  if(game.mode!=='battle-realtime'||getOnlineMode()!=='supabase'){duelSubmitting=true;duelControls().forEach(el=>{el.disabled=true;});launchLocalDuel({targetIndex:index,gameMode:chosenMode});return;}
  duelSubmitting=true;
  duelControls().forEach(el=>{el.disabled=true;});
  try{
   await syncLocalBattlePlayer();
   const result=await duelClient.createFormal(game.roomCode,game.players[index].userId,event.tileIndex,chosenMode);
   await openOnlineDuel(result.id);
  }catch(error){
   duelSubmitting=false;
   duelControls().forEach(el=>{if(el.isConnected)el.disabled=false;});
   notify(error.message);
  }
 });
}
function presentEvent(){
 if(!game||!['event','room'].includes(game.phase)||duelView||raceView)return;play('card',settings);const tile=ROUTE[game.players[game.current].position],room=game.phase==='room'?ROOM_MAP[tile.roomId]:null;const e=room?{kind:'quest',zone:room.zone,eventIndex:(game.players[game.current].position+game.current+game.turn)%2,id:`room-${room.id}`}:game.queue[0];
 if(e.kind==='marble'){presentMarbleEvent(e);return;}
 if(e.kind==='minigame'){presentMinigameEvent(e);return;}
 if(e.kind==='duel'){presentDuelEvent(e);return;}
 if(e.kind!=='quest'){presentCard(e);return;}
 const event=room?drawRoomQuestion(game,room):drawZoneQuestion(game,e),zone=ZONE_MAP[e.zone];save();
 if(isBattleMode()&&game.roomCode&&event?.id)void recordBattleQuestion(game.roomCode,event.id).catch(()=>null);
 const sameTurnCoin=activeTurnCoins.turn===game.turn&&activeTurnCoins.player===game.current;
 const priorRollCoins=sameTurnCoin?activeTurnCoins.roll:0;
 const priorTileCoins=sameTurnCoin&&tile.type==='coin'?activeTurnCoins.tile:0;
 const badgeCls=event.funType==='brain-teaser'?'intro-badge is-fun-teaser':event.funType==='riddle'?'intro-badge is-fun-riddle':'intro-badge';
 const badgeText=event.funType==='brain-teaser'
  ?`🧠 腦筋急轉彎・${room?`${roomDisplayName(room)}・答對取得購地資格`:tile.type==='coin'?'補給 ＋25 金幣已入帳・趣味暖腦':`${zone.name}・腦洞時間`}`
  :event.funType==='riddle'
   ?`🏮 趣味猜謎・${room?`${roomDisplayName(room)}・答對取得購地資格`:tile.type==='coin'?'補給 ＋25 金幣已入帳・猜謎加碼':`${zone.name}・燈謎挑戰`}`
   :`${room?`${roomDisplayName(room)}・${room.floor}F・答對取得購地資格`:tile.type==='coin'?`${zone.name}・補給 ＋25 金幣已入帳・加碼挑戰`:zone.name} · ${zone.tag}`;
 panel(esc(event.title),`<span class="${badgeCls}">${badgeText}</span><div class="speaker">${esc(event.speaker)}</div><p class="story">${esc(event.story)}</p><p class="action-prompt">${esc(event.action)}</p><div id="item-assist" class="item-assist-bar"></div><div id="interaction"></div><div id="answer-feedback" role="status" aria-live="polite"></div><div id="event-continue"></div><p class="fineprint">${sourceLabel(event)}・核心素養 ${event.competency}${event.funType?'・趣味穿插題庫':'・原創情境改編'}${event.sourceRef?`<br>資料對照：${esc(event.sourceRef)}`:''}</p>`,{eyebrow:event.funType?`${game.players[game.current].name} 抽中趣味特別題！`:`${game.players[game.current].name} 的友善行動`,locked:true,close:false,variant:'event-challenge',boardPeek:true});
 let solved=false,hadWrong=false,choicesList=[];
 const renderAssist=()=>{
  const p=game.players[game.current],box=$('item-assist');if(!box)return;
  if(solved){box.innerHTML=p.effects?.doubleReward?'<span class="assist-badge">🍲 暖心雞湯待命於下一題</span>':'';return;}
  const parts=[],soupIdx=p.items.indexOf('chicken-soup'),magIdx=p.items.indexOf('magnifier');
  if(p.effects?.doubleReward)parts.push('<span class="assist-badge">🍲 暖心雞湯生效中：新題獎勵 ＋60</span>');
  else if(soupIdx>=0)parts.push('<button id="use-soup-btn" class="secondary assist-btn" type="button">🍲 喝暖心雞湯（獎勵加倍）</button>');
  if(magIdx>=0)parts.push(`<button id="use-magnifier-btn" class="secondary assist-btn" type="button">🔍 偵探放大鏡（${event.id==='admin-door'||event.id==='tech-report'?'看提示':'刪 1 個錯項'}）</button>`);
  box.innerHTML=parts.join('');
  if($('use-soup-btn'))$('use-soup-btn').onclick=()=>{try{useItem(game,game.players[game.current].items.indexOf('chicken-soup'));save();render();play('upgrade',settings);say('special');notify('🍲 喝下暖心雞湯！首次答對金幣加倍。');renderAssist();}catch(err){notify(err.message);}};
  if($('use-magnifier-btn'))$('use-magnifier-btn').onclick=()=>{
   try{
    const wrong=event.id!=='admin-door'&&event.id!=='tech-report'
     ?[...document.querySelectorAll('[data-choice]')].filter(b=>!b.disabled&&!choicesList[Number(b.dataset.choice)].good)
     :null;
    if(wrong&&wrong.length===0){notify('🔍 錯誤選項都已經排除囉，放心選出正解吧！');return;}
    useItem(game,game.players[game.current].items.indexOf('magnifier'));save();render();play('click',settings);say('special');
    if(event.id==='admin-door'){$('answer-feedback').className='feedback';$('answer-feedback').textContent='🔍 放大鏡提示：把滑桿往左調整到「輕柔」（30 以下），再按下試著關門。';}
    else if(event.id==='tech-report'){$('answer-feedback').className='feedback';$('answer-feedback').textContent='🔍 放大鏡提示：先「停止使用並提醒」，再「告知老師」，最後「依指導處理與追蹤」。';}
    else{
     const pick=wrong[randomInt(wrong.length)];pick.disabled=true;pick.classList.add('eliminated');$('answer-feedback').className='feedback';$('answer-feedback').textContent='🔍 偵探放大鏡已排除一個不適合的選項！';
    }
    renderAssist();
   }catch(err){notify(err.message);}
  };
 };
 const success=feedback=>{
  solved=true;play('correct',settings);say('good');$('answer-feedback').className='feedback success';$('answer-feedback').textContent=feedback;
  const p=game.players[game.current],repeat=p.completed.includes(e.id),expected=getExpectedQuestionBonus(game);
  renderAssist();
  const breakdownParts=[];
  if(priorRollCoins>0)breakdownParts.push(`擲骰補給 ＋${priorRollCoins}`);
  if(priorTileCoins>0)breakdownParts.push(`補給格 ＋${priorTileCoins}`);
  if(!repeat){
   const answerDetail=expected.starDome?`答對 ＋${expected.base}＋觀測儀 ＋${expected.starDome}`:`答對 ＋${expected.total}`;
   breakdownParts.push(answerDetail);
  }
  const totalTurnCoin=priorRollCoins+priorTileCoins+(repeat?0:expected.total);
  const breakdownHtml=breakdownParts.length>1?`<span class="reward-breakdown">明細：${breakdownParts.join('、')}，本回合計 ＋${totalTurnCoin} 🪙</span>`:'';
  $('event-continue').innerHTML=`<p class="reflection">想一想：${esc(event.reflection)}</p><div class="reward">${repeat?'<span>再次練習・取得本回合購地資格</span>':`<span>✦ 行動星 ＋1</span><span>● 本題答對 ＋${expected.total} 🪙${expected.starDome?`（含 🔭 ＋${expected.starDome}）`:''}</span>`}${breakdownHtml}</div><button id="collect-reward" class="primary" style="margin-top:18px">收下鼓勵，繼續旅程</button>`;
  if(!repeat){spawnParticles(12,{x:50,y:40,reduced:settings.reduced});pulseScreen('gold',{reduced:settings.reduced});}
  const canOpenPlotAfter=!room&&isOpenBoothPlot(tile,game)&&!(game.booths&&Object.hasOwn(game.booths,String(tile.index)));
  $('collect-reward').textContent=room?'答對了，前往購地與布置':canOpenPlotAfter?'收下鼓勵，選擇空地擺攤 🏪':'收下鼓勵，繼續旅程';
  $('collect-reward').onclick=()=>{
   const pBefore=game.players[game.current],prevLm=pBefore.landmarkCards.length,prevDome=pBefore.starDomeBonusEarned,coinsBeforeCollect=pBefore.coins;
   log(game,`練習「${event.title}」：${feedback}`);if(room)answerRoom(game,true);else resolveEvent(game);
   const coinsEarned=pBefore.coins-coinsBeforeCollect;
   if(isBattleMode()&&game.roomCode){
    if(room)battleRoomPermitPromise=(async()=>{await Promise.resolve(syncLocalBattlePlayer({positionOnly:true})).catch(()=>null);return grantBattleRoomPermit(game.roomCode,room.id,event.id);})().catch(()=>({ok:false}));
    else void syncBattleTurnEventIfBattle('question_clear',{repeat,coins:coinsEarned});
   }
   save({immediate:true});render();
   if(!repeat)void recordBoardActivityRanked({pointsDelta:20,solvedQuestionId:event.id,firstTryCorrect:!hadWrong,unlockedLandmarks:pBefore.unlockedLandmarks});
   lockedModal=false;modal.close();
   if(!repeat){
    spawnFloatText(`＋${expected.total} 🪙`,{tone:'gold',y:42,reduced:settings.reduced,target:'board'});
    if(breakdownParts.length>1)notify(`🪙 ${breakdownParts.join('、')}，合計 ＋${totalTurnCoin} 金幣！`);
    else if(pBefore.starDomeBonusEarned>prevDome)notify(`🔭 星光觀測儀加持！本題共得 ＋${expected.total} 金幣。`);
    else if(!room&&!canOpenPlotAfter)notify(`✨ 友善行動完成：✦ 行動星 ＋1、● 金幣 ＋${expected.total}！`);
   }
   if(pBefore.landmarkCards.length>prevLm){const lm=LANDMARK_MAP[pBefore.landmarkCards.at(-1)];notify(`🏆 行動星里程碑達成！獲贈 ${lm.icon} ${lm.cardName}（${lm.name}）！`);spawnFloatText(`🏆 ${lm.icon} ${lm.cardName}！`,{tone:'landmark',y:34,reduced:settings.reduced,target:'board'});spawnParticles(16,{reduced:settings.reduced});}
   if(game.phase==='event')presentEvent();
   else if(room)showLand(room.id);
   else if(canOpenPlotAfter&&canBuyBooth(game,tile.index))showBoothModal(tile.index);
   else if(repeat)notify('謝謝你的練習！準備好就換下一位。');
  };
  const scroller=modal.querySelector('.modal-scroll')||modal;
  requestAnimationFrame(()=>scroller.scrollTo({top:scroller.scrollHeight,behavior:settings.reduced?'auto':'smooth'}));
 };
 if(event.id==='admin-door'){
  $('interaction').innerHTML='<div class="story"><label for="door-force">幫自己調整關門力道</label><div class="settings-row"><span>輕柔</span><input id="door-force" type="range" min="0" max="100" value="70" aria-label="關門力道，向左調整更輕柔"><span>用力</span></div><button id="close-door" class="secondary" style="width:100%">試著關門</button></div>';
  $('close-door').onclick=()=>{if(Number($('door-force').value)<=30){$('close-door').disabled=true;$('door-force').disabled=true;success('你放輕力道，讓門慢慢關上，也照顧了正在辦公的人。');}else{hadWrong=true;play('retry',settings);say('oops');$('answer-feedback').className='feedback';$('answer-feedback').textContent='碰！整排辦公桌的老師都嚇到抬頭了！試著把力道滑桿往「輕柔」調整，再試一次。';}};
 }else if(event.id==='tech-report'){
  let step=0;const steps=['先停止使用並提醒周圍的人','告知老師，說明發生什麼事','依老師指導處理與追蹤'];
  $('interaction').innerHTML=`<div class="intro-badge" id="repair-progress">安全處理：0／3 步</div><div class="options" style="margin-top:12px">${[2,0,1].map(i=>`<button class="option" data-step="${i}">${steps[i]}</button>`).join('')}</div>`;
  document.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>{if(Number(b.dataset.step)===step){b.disabled=true;b.classList.add('correct');step++;play('click',settings);$('repair-progress').textContent=`安全處理：${step}／3 步`;$('answer-feedback').className='';$('answer-feedback').textContent='';if(step===3)success('你依序保護現場、告知老師，再依指導處理，讓大家都更安全。');}else{hadWrong=true;play('retry',settings);say('oops');$('answer-feedback').className='feedback';$('answer-feedback').textContent=`再想一下：現在先做「${steps[step]}」，就能更安全地處理。`;}});
 }else{
  choicesList=[...event.options];for(let i=choicesList.length-1;i>0;i--){const j=randomInt(i+1);[choicesList[i],choicesList[j]]=[choicesList[j],choicesList[i]];}
  $('interaction').innerHTML=`<div class="options">${choicesList.map((o,i)=>`<button class="option" data-choice="${i}"><span class="option-number">${i+1}</span><span>${esc(o.text)}</span></button>`).join('')}</div>`;
  document.querySelectorAll('[data-choice]').forEach(b=>b.onclick=()=>{const o=choicesList[Number(b.dataset.choice)];if(o.good){b.classList.add('correct');document.querySelectorAll('[data-choice]').forEach(v=>v.disabled=true);success(o.feedback);}else{hadWrong=true;b.classList.add('wrong');$('answer-feedback').className='feedback';$('answer-feedback').textContent=o.feedback;play('retry',settings);say('oops');}});
 }
 renderAssist();
}
function presentMarbleEvent(e){
 if(!game||marbleView||minigameHost)return;
 const p=game.players[game.current],hero=HEROES.find(h=>h.id===p.heroId)||HEROES[0];
 const question=createMathQuestion();
 settings.presentationActive=true;
 save();
 marbleView=createMarbleView({
  playerName:p.name,
  hero,
  question,
  reducedMotion:settings.reduced,
  onSound:cue=>play(resolveSfxCue(cue),settings),
  onComplete:result=>{
   const res=resolveMarble(game,{slotIndex:result.slotIndex,shielded:result.shielded});
   if(isBattleMode()){
    if(res.coins)void syncBattleTurnEventIfBattle('tile_bonus',{coins:res.coins});
    if(res.itemResult?.granted==='toolkit')void syncBattleTurnEventIfBattle('grant_toolkit');
   }
   marbleView?.dispose();marbleView=null;settings.presentationActive=false;
   save({immediate:true});render();
   if(result.shielded)void recordBoardActivityRanked({pointsDelta:10,firstTryCorrect:true,unlockedLandmarks:p.unlockedLandmarks});
   lockedModal=false;if(modal.open)modal.close();
   spawnFloatText(`＋${res.coins} 🪙`,{tone:'gold',reduced:settings.reduced,target:'board'});
   if(res.itemResult?.granted){
    const item=ITEM_MAP[res.itemResult.granted];
    notify(`🎁 校慶彈珠禮盒送你 ${item.icon} ${item.name}！`);
    spawnParticles(14,{reduced:settings.reduced});
   }else if(res.itemResult?.overflowCoins>0){
    notify(`🎒 道具袋已滿，禮盒改贈 ＋${res.itemResult.overflowCoins} 金幣！`);
   }else{
    notify(`🎉 彈珠競速獲得 ＋${res.coins} 金幣！`);
   }
   if(game.phase==='event')presentEvent();
  },
  onExit:()=>{
   marbleView?.dispose();marbleView=null;settings.presentationActive=false;
   render();notify('已回棋盤；按右下角「繼續事件」可重新挑戰彈珠。');
  },
 });
}
async function presentMinigameEvent(e){
 if(!game||minigameHost||marbleView||minigameLoading)return;
 const activeGame=game;
 minigameLoading=true;
 try{
 const [{mountBoothMinigame},{getMinigameAdapter}]=await Promise.all([
  import('./minigames/host.js'),
  import('./minigames/registry.js'),
 ]);
 if(game!==activeGame||game.phase!=='event'||game.queue[0]!==e||cachedBattleRoom?.raceState?.status==='running')return;
 const adapter=getMinigameAdapter(e.gameId);
 if(!adapter){
  const res=resolveMinigame(game,{tier:'silver',label:'校慶補給站'});
  if(isBattleMode()&&res.coins)void syncBattleTurnEventIfBattle('tile_bonus',{coins:res.coins});
  save();render();
  notify(`🎪 領取攤位補給 ＋${res.coins} 金幣！`);
  if(game.phase==='event')presentEvent();
  return;
 }
 const p=game.players[game.current],hero=HEROES.find(h=>h.id===p.heroId)||HEROES[0];
 const question=createMathQuestion();
 settings.presentationActive=true;
 save();
 minigameHost=mountBoothMinigame({
  adapter,
  playerName:p.name,
  hero,
  question,
  hasBoardShield:Boolean(p.effects?.shield),
  hasUmbrellaItem:Boolean(p.items?.includes('umbrella')),
  seed:(gTurnOrZero()*131+(e.tileIndex||0)*17+(p.id+1)*7)>>>0,
  reducedMotion:settings.reduced,
  onActivateUmbrella:()=>{
   const idx=p.items?.indexOf('umbrella')??-1;
   if(idx<0)return false;
   try{
    useItem(game,idx);
    save();render();
    return true;
   }catch(err){
    notify(err.message);
    return false;
   }
  },
  onSound:cue=>play(resolveSfxCue(cue),settings),
  onComplete:result=>{
   const res=resolveMinigame(game,{tier:result.tier||'bronze',shielded:Boolean(result.shielded),grantItem:Boolean(result.grantItem),consumedShield:Boolean(result.consumedShield),label:result.label||adapter.title});
   if(isBattleMode()){
    if(res.coins)void syncBattleTurnEventIfBattle('tile_bonus',{coins:res.coins});
    if(res.itemResult?.granted==='toolkit')void syncBattleTurnEventIfBattle('grant_toolkit');
   }
   minigameHost?.dispose();minigameHost=null;settings.presentationActive=false;
   save({immediate:true});render();
   if(result.firstTryCorrect)void recordBoardActivityRanked({pointsDelta:10,firstTryCorrect:true,unlockedLandmarks:p.unlockedLandmarks});
   lockedModal=false;if(modal.open)modal.close();
   spawnFloatText(`＋${res.coins} 🪙`,{tone:'gold',reduced:settings.reduced,target:'board'});
   if(res.itemResult?.granted){
    const item=ITEM_MAP[res.itemResult.granted];
    notify(`🎁 ${adapter.title} 送你 ${item.icon} ${item.name}！`);
    spawnParticles(14,{reduced:settings.reduced});
   }else if(res.itemResult?.overflowCoins>0){
    notify(`🎒 道具袋已滿，攤位改贈 ＋${res.itemResult.overflowCoins} 金幣！`);
   }else{
    notify(`🎉 ${adapter.title} 獲得 ＋${res.coins} 金幣！`);
   }
   if(game.phase==='event')presentEvent();
  },
  onExit:()=>{
   minigameHost?.dispose();minigameHost=null;settings.presentationActive=false;
   render();notify('已回棋盤；按右下角「繼續事件」可重新挑戰攤位。');
  },
 });
 }catch(err){
  if(game!==activeGame)return;
  settings.presentationActive=false;
  panel('攤位暫時無法載入','<p>請檢查連線後重新載入遊戲，再從首頁繼續存檔；這回合的攤位進度會保留。</p><button id="retry-minigame" class="primary" type="button">重新載入遊戲</button>',{locked:true,close:false});
  $('retry-minigame').onclick=()=>location.reload();
 }finally{minigameLoading=false;}
}
function gTurnOrZero(){return game?.turn||1;}
function presentCard(e){
 const cards=e.kind==='chance'?CHANCE:DESTINY;let card=cards.find(c=>c.id===e.cardId);if(!card){card=nextCard(game,e.kind,cards);e.cardId=card.id;save();}
 const p=game.players[game.current],isChance=e.kind==='chance',hasShield=Boolean(p.effects?.shield),umbrellaIdx=p.items?.indexOf('umbrella')??-1;
 const shieldHtml=card.coins<0?(hasShield?'<p class="shield-note">☂️ 泡泡晴天傘生效中，將自動擋下這次扣幣！</p>':umbrellaIdx>=0?'<button id="card-use-umbrella" class="secondary" style="width:100%;margin-bottom:10px" type="button">☂️ 使用泡泡晴天傘擋下這次扣幣</button>':''):'';
 panel(esc(card.title),`<span class="intro-badge">${isChance?'機會卡・來點好運':'命運卡・生活有驚喜'}</span><div class="card-visual ${isChance?'':'destiny'}"><img src="${import.meta.env.BASE_URL}art/${isChance?'chance-card.png':'destiny-card.png'}" alt="${isChance?'機會卡插圖':'命運卡插圖'}"></div><p class="story">${esc(card.story)}</p><p class="coin-change">${card.coins>=0?'＋':'－'} ${Math.abs(card.coins)} 枚金幣</p>${card.bonusItem?'<p class="bonus-item-note">🎁 附贈校園驚喜寶箱 × 1</p>':''}${card.bonusLandmark?'<p class="bonus-item-note">🏆 加碼贈送大溪金品獎地形卡 × 1</p>':''}${shieldHtml}<p>資源會有起伏，但每位夥伴都能繼續旅程。沒有破產，也不會跳過任何校舍。</p><button id="accept-card" class="primary">收下這段小插曲</button>`,{eyebrow:`${p.name} 抽到一張卡`,locked:true,close:false,variant:card.coins>=0?'event-lucky':'event-challenge',boardPeek:true});
 if($('card-use-umbrella'))$('card-use-umbrella').onclick=()=>{try{useItem(game,game.players[game.current].items.indexOf('umbrella'));save();render();play('upgrade',settings);say('special');presentCard(e);}catch(err){notify(err.message);}};
 $('accept-card').onclick=()=>{const res=drawCard(game,card);resolveEvent(game);if(isBattleMode()){if(res.coinsDelta!==0)void syncBattleTurnEventIfBattle('card_settle',{coins:res.coinsDelta});if(res.grantedItem==='toolkit')void syncBattleTurnEventIfBattle('grant_toolkit');if(res.overflowCoins>0)void syncBattleTurnEventIfBattle('tile_bonus',{coins:res.overflowCoins});}save({immediate:true});render();const isCelebration=Boolean(res.grantedLandmark||res.grantedItem||card.coins>=40);if(card.coins<0&&!res.shielded){play('click',settings);say('oops');}else if(isCelebration){play('upgrade',settings);say('special');}else{play('correct',settings);say('good');}if(res.grantedLandmark)void recordBoardActivityRanked({unlockedLandmarks:game.players[game.current].unlockedLandmarks});const nextHasEvent=game.phase==='event';if(!nextHasEvent){lockedModal=false;modal.close();}const fxTarget=nextHasEvent?'auto':'board';if(res.grantedLandmark){const lm=LANDMARK_MAP[res.grantedLandmark];notify(`🏆 獲贈大溪金品獎地形卡 ${lm.icon} ${lm.cardName}！`);spawnFloatText(`🏆 ${lm.icon} ${lm.cardName}`,{tone:'landmark',reduced:settings.reduced,target:fxTarget});spawnParticles(16,{reduced:settings.reduced});}else if(res.shielded){notify('☂️ 泡泡晴天傘擋下扣幣並獲 ＋15 禮貌紅利！');spawnFloatText('☂️ 護盾 ＋15 🪙',{tone:'shield',reduced:settings.reduced,target:fxTarget});pulseScreen('shield',{reduced:settings.reduced});}else if(res.grantedItem){const item=ITEM_MAP[res.grantedItem];notify(`🎁 驚喜寶箱送你 ${item.icon} ${item.name}！`);spawnFloatText(`🎁 ${item.icon} ${item.name}`,{tone:'gold',reduced:settings.reduced,target:fxTarget});}else if(res.overflowCoins>0)notify(`🎒 道具袋已滿，驚喜寶箱改贈 ${res.overflowCoins} 枚金幣！`);else if(res.coinsDelta>0)spawnFloatText(`＋${res.coinsDelta} 🪙`,{tone:'gold',reduced:settings.reduced,target:fxTarget});else if(res.coinsDelta<0)notify(`💫 ${card.title}：金幣 －${Math.abs(res.coinsDelta)}`);if(nextHasEvent)presentEvent();};
}

function showZone(id){
 if(animating||lockedModal&&modal.open)return;const z=ZONE_MAP[id],p=game?.players[game.current];
 const zoneHint=z.building?'首次經過入口即登錄到訪；停在未購買的教室格，答對生活情境後可取得購地資格。':z.id==='track'?'從操場入口沿橢圓路線完整繞一圈，經過四個不同造景的加油區。':'沿戶外球場與校園景觀步道經過各站，停在挑戰格即可練習生活情境並獲得獎勵。';
 panel(esc(z.theme),`<span class="intro-badge">${z.name}</span><p class="story">${z.intro}</p><p><b>友善主題：</b>${z.tag}</p><p>${zoneHint}</p><p class="fineprint">${p?(p.visited.includes(id)?'這位玩家已到訪這個區域。':'這個區域正在等你沿路線抵達。'):'啟程後會依序經過全部區域。'}<br>校舍與景點依大溪國中校園配置設計；各樓層平面展開，連接路線為遊戲化示意。</p><div class="button-row"><button id="see-zone" class="primary">看看這個布景</button><button id="back-board" class="secondary">回到棋盤</button></div>`);
 $('see-zone').onclick=()=>{scene?.focus(id);modal.close();};$('back-board').onclick=()=>modal.close();
}
function renderMinimap(g){
 if(!$('minimap'))return;
 const s=MAP_SCALE/1.8,bb=CAMPUS_LANDMARKS.basketball,pv=CAMPUS_LANDMARKS.pavilion,vb=CAMPUS_LANDMARKS.volleyball,pl=CAMPUS_LANDMARKS.platform;
 const gh=CAMPUS_LANDMARKS.guardhouse,sc=CAMPUS_LANDMARKS.scooterPark,bk=CAMPUS_LANDMARKS.bikePark,ep=CAMPUS_LANDMARKS.eastParking,fp=CAMPUS_LANDMARKS.frontParking,st=CAMPUS_LANDMARKS.statuePlaza;
 const xmin=Math.min(...ROUTE.map(t=>t.x),STADIUM.x-STADIUM.straight-STADIUM.radius)-18,zmin=Math.min(...ROUTE.map(t=>t.z),pv.z-pv.depth/2)-20,xmax=Math.max(...ROUTE.map(t=>t.x),bk.x+bk.width/2)+18,zmax=Math.max(...ROUTE.map(t=>t.z),sc.z+sc.depth/2)+20;
 const edgeLines=ROUTE_EDGES.map(([ia,ib])=>{const a=ROUTE[ia],b=ROUTE[ib];return `<line x1="${a.x}" y1="${a.z}" x2="${b.x}" y2="${b.z}" stroke="#fff4ba" stroke-width="2" stroke-linecap="round"/>`;}).join('');
 $('minimap').innerHTML=`<svg viewBox="${xmin} ${zmin} ${xmax-xmin} ${zmax-zmin}" role="img" aria-label="校園方位小地圖"><rect x="${xmin}" y="${zmin}" width="${xmax-xmin}" height="${zmax-zmin}" fill="#d6e7be" rx="18"/><rect x="${(-65-355/2)*s}" y="${(145-15/2)*s}" width="${355*s}" height="${15*s}" fill="#dca083" rx="3"/><rect x="${(88-16/2)*s}" y="${(20-265/2)*s}" width="${16*s}" height="${265*s}" fill="#dca083" rx="3"/><ellipse cx="${STADIUM.x}" cy="${STADIUM.z}" rx="${STADIUM.straight+STADIUM.radius}" ry="${STADIUM.radius}" fill="#cd8e78"/><ellipse cx="${STADIUM.x}" cy="${STADIUM.z}" rx="${STADIUM.straight+STADIUM.radius-14}" ry="${STADIUM.radius-14}" fill="#9dc392"/><rect x="${bb.x-bb.width/2}" y="${bb.z-bb.depth/2}" width="${bb.width}" height="${bb.depth}" fill="#499be0" stroke="#2667a8" stroke-width="1.2" rx="3"/><rect x="${vb.x-vb.width/2}" y="${vb.z-vb.depth/2}" width="${vb.width}" height="${vb.depth}" fill="#d17d72" stroke="#a8512b" stroke-width="1.2" rx="3"/><rect x="${pv.x-pv.width/2}" y="${pv.z-pv.depth/2}" width="${pv.width}" height="${pv.depth}" fill="#7ec994" stroke="#2d7c74" stroke-width="1.2" rx="4"/><circle cx="${pv.gazeboX}" cy="${pv.z}" r="8" fill="#c84639"/><circle cx="${pv.pondX}" cy="${pv.z}" r="11" fill="#4ec4cf" stroke="#dfd3bc" stroke-width="1.5"/><rect x="${pl.x-pl.width/2}" y="${pl.z-pl.depth/2}" width="${pl.width}" height="${pl.depth}" fill="#c95d4c" stroke="#8a5749" stroke-width="1.2" rx="2"/><rect x="${gh.x-gh.width/2}" y="${gh.z-gh.depth/2}" width="${gh.width}" height="${gh.depth}" fill="#67b2d6" stroke="#2f6f8e" stroke-width="1" rx="2"/><rect x="${sc.x-sc.width/2}" y="${sc.z-sc.depth/2}" width="${sc.width}" height="${sc.depth}" fill="#84c3e0" stroke="#366b85" stroke-width="1" rx="2"/><rect x="${bk.x-bk.width/2}" y="${bk.z-bk.depth/2}" width="${bk.width}" height="${bk.depth}" fill="#5caad1" stroke="#3b6e88" stroke-width="1" rx="2"/><rect x="${ep.x-ep.width/2}" y="${ep.z-ep.depth/2}" width="${ep.width}" height="${ep.depth}" fill="#70808f" stroke="#475d72" stroke-width="1" rx="2"/><rect x="${fp.x-fp.width/2}" y="${fp.z-fp.depth/2}" width="${fp.width}" height="${fp.depth}" fill="#7f8c96" stroke="#475d72" stroke-width="1" rx="2"/><rect x="${st.x-st.width/2}" y="${st.z-st.depth/2}" width="${st.width}" height="${st.depth}" fill="#c8bda6" stroke="#5d5347" stroke-width="1" rx="2"/>${ZONES.filter(z=>z.building).map(z=>`<rect x="${z.x-z.width/2}" y="${z.z-z.depth/2}" width="${z.width}" height="${z.depth}" fill="${z.color}" stroke="${z.dark}" stroke-width="1"/>`).join('')}${edgeLines}${JUNCTIONS.map(j=>`<circle cx="${j.x}" cy="${j.z}" r="7" fill="#f08b36" stroke="#fff7c0" stroke-width="2"/>`).join('')}${g.players.map((a,i)=>{const t=ROUTE[a.position];return `<circle cx="${t.x}" cy="${t.z}" r="${i===g.current?7.5:4.5}" fill="${HEROES.find(h=>h.id===a.heroId)?.color||'#f48253'}" stroke="#fff" stroke-width="2"/>`;}).join('')}<text x="${ROUTE[0].x-14}" y="${ROUTE[0].z+22}" text-anchor="middle" font-size="13" font-weight="bold" fill="#2f574b">校門</text><text x="${ep.x}" y="${ep.z+4}" text-anchor="middle" font-size="11" font-weight="bold" fill="#fff">P</text><text x="${fp.x}" y="${fp.z+4}" text-anchor="middle" font-size="11" font-weight="bold" fill="#fff">P</text><text x="${STADIUM.x}" y="${STADIUM.z+4}" text-anchor="middle" font-size="13" font-weight="bold" fill="#2d4c3b">操場</text></svg><span>校園小地圖・點選全校鳥瞰</span>`;
 const race=cachedBattleRoom?.raceState;
 if(g.mode==='battle-realtime'&&race?.status==='ready'&&ROUTE[race.tile]){
  const tile=ROUTE[race.tile],svg=$('minimap').querySelector('svg');
  const marker=document.createElementNS('http://www.w3.org/2000/svg','circle');
  marker.setAttribute('cx',tile.x);marker.setAttribute('cy',tile.z);marker.setAttribute('r','10');marker.setAttribute('fill','#ffca42');marker.setAttribute('stroke','#a43753');marker.setAttribute('stroke-width','4');svg.append(marker);
 }
 {
  const svg=$('minimap').querySelector('svg');
  if(g.mode==='battle-realtime'&&g.duelTiles){
   const styles=[['duel','#ef5b6b'],['tug','#1fb592'],['tank','#3b9ae1']];
   for(const [modeKey,fill]of styles){
    const idx=g.duelTiles[modeKey],tile=ROUTE[idx];if(!tile||!svg)continue;
    const marker=document.createElementNS('http://www.w3.org/2000/svg','circle');
    marker.setAttribute('cx',tile.x);marker.setAttribute('cy',tile.z);marker.setAttribute('r','9.5');marker.setAttribute('fill',fill);marker.setAttribute('stroke','#fff7c0');marker.setAttribute('stroke-width','3');svg.append(marker);
   }
  }else if(g.mode!=='battle-realtime'&&g.mode!=='battle-turn'){
   for(const idx of ALL_BOOTH_TILES){
    const tile=ROUTE[idx];if(!tile||!svg)continue;
    const marker=document.createElementNS('http://www.w3.org/2000/svg','circle');
    marker.setAttribute('cx',tile.x);marker.setAttribute('cy',tile.z);marker.setAttribute('r','7');marker.setAttribute('fill','#b378e8');marker.setAttribute('stroke','#fff7c0');marker.setAttribute('stroke-width','2.5');svg.append(marker);
   }
  }
  if(g.booths&&svg){
   for(const [key,booth]of Object.entries(g.booths)){
    const tile=ROUTE[Number(key)],spec=CAMPUS_BOOTH_MAP[booth.type];if(!tile||!spec)continue;
    const rect=document.createElementNS('http://www.w3.org/2000/svg','rect');
    rect.setAttribute('x',tile.x-5.5);rect.setAttribute('y',tile.z-5.5);rect.setAttribute('width','11');rect.setAttribute('height','11');rect.setAttribute('rx','2.5');rect.setAttribute('fill',spec.color);rect.setAttribute('stroke','#fffdf2');rect.setAttribute('stroke-width','2');svg.append(rect);
   }
  }
 }
}
async function mutateBattlePropertyWithSync(roomId,applyLocalFn,btn=null,{usedToolkit=false,isPurchase=false}={}){
 if(battleMutating)return {ok:false};
 battleMutating=true;
 const siblings=[...document.querySelectorAll('#modal-content [data-decor], #modal-content [data-toolkit-decor], #modal-content [data-apply-landmark], #modal-content #purchase-room, #modal-content [data-tk-room], #modal-content [data-apply-lm-room]')];
 const prevDisabled=new Map(siblings.map(el=>[el,el.disabled]));
 siblings.forEach(el=>{el.disabled=true;});
 if(btn)btn.disabled=true;
 const curIdx=game.current;
 const snapPlayer=structuredClone(game.players[curIdx]);
 const snapProps=structuredClone(game.properties);
 const snapPermit=game.permit?structuredClone(game.permit):null;
 const snapHistoryLen=game.history.length;
 try{
  const result=applyLocalFn();
  if(isBattleMode()&&game.roomCode){
   if(isPurchase)await battleRoomPermitPromise.catch(()=>null);
   const pr=game.properties[roomId];
   let claim;
   try{
    claim=usedToolkit
     ?await useBattleToolkitProperty(game.roomCode,roomId,pr?.style||null)
     :await claimBattleProperty(game.roomCode,roomId,{level:pr?.level||0,style:pr?.style||null,landmark:pr?.landmark||null});
   }catch(err){
    claim={ok:false,reason:err?.message||'network_error'};
   }
   if(!claim?.ok){
    game.players[curIdx]=snapPlayer;
    game.properties=snapProps;
    game.permit=snapPermit;
    game.history.length=snapHistoryLen;
    if(claim?.properties)applyRemoteBattleProperties(claim.properties);
    render();
    notify(claim?.reason==='already_owned'
     ?'⚠️ 慢了一步！這間教室剛被同學搶先取得囉！'
     :`⚠️ 無法同步教室變更：${mapBattleRpcError(claim?.reason)}`);
    return {ok:false,claim};
   }
   if(typeof claim.coins==='number')game.players[curIdx].coins=claim.coins;
   if(claim.properties)applyRemoteBattleProperties(claim.properties);
  }
  return {ok:true,result};
 }finally{
  battleMutating=false;
  siblings.forEach(el=>{if(el.isConnected)el.disabled=Boolean(prevDisabled.get(el));});
  if(btn&&btn.isConnected)btn.disabled=false;
 }
}
async function mutateBattleBoothWithSync(tileIndex,applyLocalFn,btn=null){
 if(battleMutating)return {ok:false};
 battleMutating=true;
 const siblings=[...document.querySelectorAll('#modal-content [data-buy-booth], #modal-content #upgrade-booth-btn')];
 const prevDisabled=new Map(siblings.map(el=>[el,el.disabled]));
 siblings.forEach(el=>{el.disabled=true;});
 if(btn)btn.disabled=true;
 const curIdx=game.current;
 const snapPlayer=structuredClone(game.players[curIdx]);
 const snapBooths=structuredClone(game.booths||{});
 const snapHistoryLen=game.history.length;
 try{
  const result=applyLocalFn();
  if(isBattleMode()&&game.roomCode){
   const booth=game.booths?.[String(tileIndex)];
   let claim;
   try{
    claim=await claimBattleBooth(game.roomCode,tileIndex,{type:booth?.type,level:booth?.level||1});
   }catch(err){
    claim={ok:false,reason:err?.message||'network_error'};
   }
   if(!claim?.ok){
    game.players[curIdx]=snapPlayer;
    game.booths=snapBooths;
    game.history.length=snapHistoryLen;
    if(claim?.booths)applyRemoteBattleBooths(claim.booths);
    render();
    notify(claim?.reason==='already_owned'
     ?'⚠️ 慢了一步！這塊空地剛被同學搶先擺攤囉！'
     :`⚠️ 無法同步攤位變更：${mapBattleRpcError(claim?.reason)}`);
    return {ok:false,claim};
   }
   if(typeof claim.coins==='number')game.players[curIdx].coins=claim.coins;
   if(claim.booths)applyRemoteBattleBooths(claim.booths);
  }
  return {ok:true,result};
 }finally{
  battleMutating=false;
  siblings.forEach(el=>{if(el.isConnected)el.disabled=Boolean(prevDisabled.get(el));});
  if(btn&&btn.isConnected)btn.disabled=false;
 }
}
function showBoothModal(tileIndex,opts={}){
 const preserveFocus=Boolean(opts?.preserveFocus);
 const tile=ROUTE[tileIndex];
 if(!game||!tile||animating)return;
 const p=game.players[game.current],zone=ZONE_MAP[tile.zone],booth=game.booths?.[String(tileIndex)]||null;
 if(booth){
  const spec=CAMPUS_BOOTH_MAP[booth.type],owner=game.players[booth.owner],ownerHero=heroFor(booth.owner);
  const isOwner=booth.owner===game.current,upCost=getBoothUpgradeCost(booth),canUp=canUpgradeBooth(game,tileIndex);
  panel(`${spec.icon} ${esc(spec.name)} <small class="land-floor">Lv.${booth.level}</small>`,
   `<span class="intro-badge">${esc(zone.name)}・第 ${tileIndex+1} 格校慶攤位</span>
    <div class="land-deed" style="--land-color:${spec.color}">
     <span>校園園遊會・特色攤位</span><b>${spec.icon} ${esc(spec.name)}</b>
     <div><span>攤主</span><strong>${esc(owner?.name||'夥伴')}・${esc(ownerHero.name)}</strong></div>
     <div><span>攤位等級</span><strong>Lv.${booth.level}／3</strong></div>
     <div><span>訪客支持費</span><strong>${getBoothFee(booth)} 金幣</strong></div>
     <div><span>攤主巡攤紅利</span><strong>＋${getBoothOwnerBonus(booth)} 金幣</strong></div>
    </div>
    <p class="story">${esc(spec.summary)}</p>
    ${isOwner&&booth.level<3?`<button id="upgrade-booth-btn" class="primary" ${canUp?'':'disabled'}>✨ 花費 ${upCost} 金幣升級至 Lv.${booth.level+1}</button>`:''}
    ${isOwner&&booth.level>=3?'<p class="shield-note">🏆 這個攤位已經升到最高級 Lv.3 囉！</p>':''}
    <div class="button-row"><button id="booth-done" class="secondary">回到棋盤</button></div>`,
   {eyebrow:'CAMPUS FAIR BOOTH · INTERACT & UPGRADE',preserveFocus});
  if($('upgrade-booth-btn'))$('upgrade-booth-btn').onclick=async()=>{
   try{
    const sync=await mutateBattleBoothWithSync(tileIndex,()=>upgradeBooth(game,tileIndex),$('upgrade-booth-btn'));
    if(!sync.ok){showBoothModal(tileIndex,{preserveFocus:true});return;}
    save({immediate:true});render();scene?.celebrateBooth(tileIndex);play('upgrade',settings);say('special');
    spawnConfetti({reduced:settings.reduced});
    spawnFloatText(`${spec.icon} 升至 Lv.${sync.result.level}！`,{tone:'gold',reduced:settings.reduced});
    showBoothModal(tileIndex,{preserveFocus:true});
    ($('upgrade-booth-btn')&&!$('upgrade-booth-btn').disabled?$('upgrade-booth-btn'):$('booth-done'))?.focus?.({preventScroll:true});
   }catch(err){notify(err.message);}
  };
  $('booth-done').onclick=()=>modal.close();
  return;
 }
 if(!isOpenBoothPlot(tile,game)){notify('這格無法擺設一般校園攤位。');return;}
 const standingHere=game.phase==='end'&&p.position===tileIndex;
 panel('🏪 買下空地・擺設校慶攤位',
  `<span class="intro-badge">${esc(zone.name)}・第 ${tileIndex+1} 格空地・目前金幣 ${p.coins}</span>
   <p class="story">這是一塊熱鬧的校園空地！選擇一種你最喜歡的校慶品德攤位擺上去，其他同學經過就會光顧互動，讓你獲得金幣與人氣回饋！</p>
   <div class="booth-options">${CAMPUS_BOOTHS.map(b=>{
    const affordable=standingHere&&p.coins>=b.price;
    return `<button type="button" class="booth-card" data-buy-booth="${b.id}" style="--booth-color:${b.color};--booth-accent:${b.accent}" ${affordable?'':'disabled'}>
     <div class="booth-card-head"><span class="booth-card-icon">${b.icon}</span><b>${esc(b.name)}</b><strong class="booth-card-price">${b.price} 🪙</strong></div>
     <p>${esc(b.summary)}</p>
     <span class="booth-card-cta">${affordable?'點此買地擺攤 →':standingHere?'金幣不足':'需停在此格才能擺攤'}</span>
    </button>`;
   }).join('')}</div>
   <div class="button-row"><button id="booth-skip" class="secondary">這次先不擺攤</button></div>`,
  {eyebrow:'OPEN CAMPUS PLOT · CHOOSE YOUR BOOTH',boardPeek:true,preserveFocus});
 document.querySelectorAll('[data-buy-booth]').forEach(btn=>btn.onclick=async()=>{
  const type=btn.dataset.buyBooth,spec=CAMPUS_BOOTH_MAP[type];
  try{
   const sync=await mutateBattleBoothWithSync(tileIndex,()=>buyBooth(game,tileIndex,type),btn);
   if(!sync.ok){showBoothModal(tileIndex,{preserveFocus:true});return;}
   save({immediate:true});render();scene?.celebrateBooth(tileIndex);play('purchase',settings);say('special');
   modal.close();
   spawnConfetti({reduced:settings.reduced});pulseScreen('gold',{reduced:settings.reduced});
   spawnFloatText(`🏪 ${spec.icon} ${spec.shortName}開張！`,{tone:'gold',reduced:settings.reduced,target:'board'});
   notify(`🏪 成功在${zone.name}買地擺設 ${spec.icon} ${spec.name}！`);
  }catch(err){notify(err.message);}
 });
 $('booth-skip').onclick=()=>modal.close();
}
function showLand(id,opts={}){
 const preserveFocus=Boolean(opts?.preserveFocus);
 if(!Object.hasOwn(ROOM_MAP,id)||animating)return;const r=ROOM_MAP[id],displayName=roomDisplayName(r),prop=game?.properties[id],owner=prop?heroFor(prop.owner):null;
 const allowed=game&&canBuy(game,id),isOwner=game&&prop?.owner===game.current,p=game?.players[game.current];
 const cost=game?getDecorateCost(game,id):40,lmSpec=prop?.landmark?LANDMARK_MAP[prop.landmark]:null;
 const hasToolkit=isOwner&&game.phase==='end'&&prop.level<3&&p.items?.includes('toolkit');
 const toolkitHtml=hasToolkit?`<div class="toolkit-land-box"><h4>🧰 背包裡有教室美化工具箱，可免費升 1 級（省 ${cost} 金幣）</h4><div class="toolkit-styles">${DECORATIONS.map(d=>`<button type="button" data-toolkit-decor="${d.id}">${d.name}</button>`).join('')}</div></div>`:'';
 const lmCardsHtml=isOwner&&game.phase==='end'&&p.landmarkCards?.length?`<div class="landmark-apply-box"><h4>🏛️ 套用大溪金品獎地形卡（立體地標登場）</h4><div class="landmark-apply-list">${p.landmarkCards.map((cid,idx)=>{const lm=LANDMARK_MAP[cid];return `<button type="button" data-apply-landmark="${idx}"><b>${lm.icon} ${esc(lm.cardName)} → ${esc(lm.name)}</b><small>${esc(lm.summary)}</small></button>`;}).join('')}</div></div>`:'';
 panel(`${esc(displayName)} <small class="land-floor">${r.floor}F</small>`,`<span class="intro-badge">${ZONE_MAP[r.zone].name}・${r.code}</span><div class="land-deed" style="--land-color:${ZONE_MAP[r.zone].color}"><span>校園大富翁・虛擬土地權</span><b>${esc(displayName)}</b><div><span>地價</span><strong>${r.price} 金幣</strong></div><div><span>擁有者</span><strong>${owner?`${game.players[prop.owner].name}・${owner.name}`:'尚未購買'}</strong></div><div><span>布置等級</span><strong>${prop?.level||0}／3</strong></div><div><span>金品獎地標</span><strong>${lmSpec?`${lmSpec.icon} ${lmSpec.name}`:'尚未布置'}</strong></div></div>${lmSpec?`<p class="shield-note">${lmSpec.icon} ${esc(lmSpec.name)}：${esc(lmSpec.summary)}</p>`:''}${allowed?`<p>你已在本回合答對情境，可以選擇購買這一格。</p><button id="purchase-room" class="primary">${r.price} 金幣・購買土地權</button>`:!prop?'<p>輪到你停在這一格，答對生活情境後，就有機會購買。購地資格只在該回合有效。</p>':''}${isOwner?`<h3>選一種布置風格</h3><div class="decoration-options">${DECORATIONS.map(d=>`<button data-decor="${d.id}" ${game.phase!=='end'||prop.level>=3||p.coins<cost?'disabled':''} style="border-top-color:${d.color}"><b>${d.name}</b><small>${d.description}</small><span>${cost} 金幣${cost<40?'（涼亭優惠）':''}・${prop.level>=3?'已達最高級':'提升 1 級'}</span></button>`).join('')}</div>${toolkitHtml}${lmCardsHtml}`:''}<div class="button-row"><button id="land-done" class="secondary">回到遊戲</button><button id="land-focus" class="secondary">鳥瞰查看此格</button></div><p class="fineprint">這是遊戲中的土地權與布置，並非真實校園產權或教室使用許可。空間及樓層依來源資料，平面展開位置為遊戲化示意。</p>`,{eyebrow:'CLASSROOM PROPERTY · BUILD YOUR CAMPUS',preserveFocus});
 if($('purchase-room'))$('purchase-room').onclick=async()=>{try{const sync=await mutateBattlePropertyWithSync(id,()=>buyRoom(game,id),$('purchase-room'),{isPurchase:true});if(!sync.ok){showLand(id,{preserveFocus:true});return;}save({immediate:true});render();scene?.celebrateProperty(id);play('purchase',settings);say('good');spawnConfetti({reduced:settings.reduced});pulseScreen('gold',{reduced:settings.reduced});spawnFloatText('🏫 買下教室！',{tone:'gold',reduced:settings.reduced});showLand(id,{preserveFocus:true});$('land-done')?.focus?.({preventScroll:true});}catch(e){notify(e.message);}};
 document.querySelectorAll('[data-decor]').forEach(b=>b.onclick=async()=>{try{const sync=await mutateBattlePropertyWithSync(id,()=>decorateRoom(game,id,b.dataset.decor),b);if(!sync.ok){showLand(id,{preserveFocus:true});return;}save({immediate:true});render();scene?.celebrateProperty(id);play(game.properties[id].level>1?'upgrade':'build',settings);say('special');spawnConfetti({reduced:settings.reduced});spawnFloatText(`✨ 升至 ${game.properties[id].level} 級`,{tone:'gold',reduced:settings.reduced});showLand(id,{preserveFocus:true});$('land-done')?.focus?.({preventScroll:true});}catch(e){notify(e.message);}});
 document.querySelectorAll('[data-toolkit-decor]').forEach(b=>b.onclick=async()=>{try{const sync=await mutateBattlePropertyWithSync(id,()=>{const idx=game.players[game.current].items.indexOf('toolkit');return useItem(game,idx,{roomId:id,style:b.dataset.toolkitDecor});},b,{usedToolkit:true});if(!sync.ok){showLand(id,{preserveFocus:true});return;}save({immediate:true});render();scene?.celebrateProperty(id);play(game.properties[id].level>1?'upgrade':'build',settings);say('special');spawnConfetti({reduced:settings.reduced});spawnFloatText(`🧰 免費升至 ${game.properties[id].level} 級！`,{tone:'gold',reduced:settings.reduced});notify(`🧰 使用教室美化工具箱將${displayName}免費升至 ${game.properties[id].level} 級！`);showLand(id,{preserveFocus:true});$('land-done')?.focus?.({preventScroll:true});}catch(e){notify(e.message);}});
 document.querySelectorAll('[data-apply-landmark]').forEach(b=>b.onclick=async()=>{try{const sync=await mutateBattlePropertyWithSync(id,()=>applyLandmarkCard(game,id,Number(b.dataset.applyLandmark)),b);if(!sync.ok){showLand(id,{preserveFocus:true});return;}const res=sync.result;save({immediate:true});render();scene?.celebrateProperty(id);play('upgrade',settings);say('special');const lm=LANDMARK_MAP[res.landmarkId];spawnConfetti({reduced:settings.reduced});spawnFloatText(`${lm.icon} ${lm.name}！`,{tone:'landmark',reduced:settings.reduced});pulseScreen('gold',{reduced:settings.reduced});void recordBoardActivityRanked({unlockedLandmarks:game.players[game.current].unlockedLandmarks});notify(`🏛️ 已在${displayName}布置 ${lm.icon} ${lm.name}！`);showLand(id,{preserveFocus:true});$('land-done')?.focus?.({preventScroll:true});}catch(e){notify(e.message);}});
 $('land-done').onclick=()=>modal.close();$('land-focus').onclick=()=>{scene?.focus(id);modal.close();};
}
function showBag(tab='bag',selectedIdx=null,opts={}){
 const preserveFocus=Boolean(opts?.preserveFocus);
 if(!game||animating||['moving','finished'].includes(game.phase))return;
 const p=game.players[game.current],zone=ZONE_MAP[ROUTE[p.position].zone],isCoopZone=zone.id==='health';
 const lmCards=p.landmarkCards||[],unlockedLm=p.unlockedLandmarks||[];
 const canRemoteDiceNow=game.mode==='battle-realtime'&&game.phase==='end'&&!game.queue.length;
 const phaseHint=spec=>{if(spec.phases.includes(game.phase)||(spec.id==='remote-dice'&&canRemoteDiceNow))return '';if(spec.phases.includes('roll')&&!spec.phases.includes('end'))return '擲骰前使用';if(spec.phases.includes('end')&&!spec.phases.includes('roll'))return '回合結束階段使用';if(spec.phases.includes('room'))return '答題情境時使用';return '目前階段不可用';};
 const buffBanner=(p.effects.shield||p.effects.doubleReward)?`<div class="buff-banner">生效中狀態：${p.effects.shield?'☂️ 泡泡晴天傘護盾（擋下 1 次扣幣／使用費）':''}${p.effects.shield&&p.effects.doubleReward?' · ':''}${p.effects.doubleReward?'🍲 暖心雞湯（下個新題金幣 ＋60）':''}</div>`:'';
 let subHtml='';
 if(tab==='bag'&&selectedIdx!==null&&p.items[selectedIdx]){
  const itemId=p.items[selectedIdx];
  if(itemId==='remote-dice'){
   subHtml=`<div class="item-subpanel"><h3 tabindex="-1">🎯 指定遙控小骰子步數（沿路線逐格前進）</h3><div class="step-picker">${[1,2,3,4,5,6].map(s=>`<button type="button" data-remote-step="${s}">${s} 步</button>`).join('')}</div></div>`;
  }else if(itemId==='megaphone'){
   subHtml=`<div class="item-subpanel"><h3 tabindex="-1">📣 選擇要一起加油的夥伴</h3><div class="cheer-targets">${game.players.map((pl,idx)=>idx===game.current?'':(()=>{const underdog=pl.position<p.position||pl.coins<p.coins;return `<button type="button" data-cheer-target="${idx}"><span>${pl.name}・${heroFor(idx).name}（金幣 ${pl.coins}）</span><span>對方 ＋35 / 自己 ＋${underdog?35:25}${underdog?' 🌟':''}</span></button>`;})()).join('')}</div></div>`;
  }else if(itemId==='toolkit'){
   const ownRooms=Object.entries(game.properties).filter(([,pr])=>pr.owner===game.current&&pr.level<3);
   subHtml=`<div class="item-subpanel"><h3 tabindex="-1">🧰 選擇要免費升 1 級的教室與風格</h3>${ownRooms.length?`<div class="toolkit-list">${ownRooms.map(([rid,pr])=>`<div class="toolkit-room"><div class="toolkit-room-head">${esc(roomDisplayName(ROOM_MAP[rid]))}・目前 ${pr.level}／3 級</div><div class="toolkit-styles">${DECORATIONS.map(d=>`<button type="button" data-tk-room="${rid}" data-tk-style="${d.id}">${d.name}</button>`).join('')}</div></div>`).join('')}</div>`:'<p class="item-hint">目前沒有未滿 3 級的自有教室，先買下教室再來使用！</p>'}</div>`;
  }
 }
 if(tab==='landmarks'&&selectedIdx!==null&&lmCards[selectedIdx]){
  const ownRooms=Object.entries(game.properties).filter(([,pr])=>pr.owner===game.current);
  const lm=LANDMARK_MAP[lmCards[selectedIdx]];
  subHtml=`<div class="item-subpanel"><h3 tabindex="-1">🏛️ 選擇要布置「${esc(lm.name)}」的教室</h3>${ownRooms.length?`<div class="cheer-targets">${ownRooms.map(([rid,pr])=>`<button type="button" data-apply-lm-room="${rid}"><span>${esc(roomDisplayName(ROOM_MAP[rid]))}（目前 ${pr.landmark?LANDMARK_MAP[pr.landmark].name:'尚未設地標'}）</span><span>布置到此格</span></button>`).join('')}</div>`:'<p class="item-hint">目前還沒有買下教室土地，先買地再來布置！</p>'}</div>`;
 }
 const bagBody=p.items.length?`<div class="bag-grid">${p.items.map((id,idx)=>{const spec=ITEM_MAP[id],usable=spec.phases.includes(game.phase)||(id==='remote-dice'&&canRemoteDiceNow);return `<article class="item-card"><div class="item-card-head"><span class="item-card-title"><span class="item-icon">${spec.icon}</span>${esc(spec.name)}</span><span class="item-badge">${esc(spec.badge)}</span></div><p>${esc(spec.summary)}</p><p class="item-flavor">${esc(spec.flavor)}</p><div class="item-card-foot"><span class="item-hint">${usable?'現在可使用':phaseHint(spec)}</span><button type="button" class="primary" data-use-idx="${idx}" aria-pressed="${selectedIdx===idx}" ${usable?'':'disabled'}>使用</button></div></article>`;}).join('')}</div>`:`<p class="story">道具袋目前空空的！經過校舍入口的驚喜寶箱、抽機會卡，或到「合作社補給」就能取得道具。</p>`;
 const ownCount=Object.values(game.properties).filter(pr=>pr.owner===game.current).length;
 const landmarksBody=lmCards.length?`<div class="bag-grid">${lmCards.map((id,idx)=>{const lm=LANDMARK_MAP[id],canPlace=game.phase==='end'&&ownCount>0;return `<article class="item-card" style="border-top:4px solid ${lm.color}"><div class="item-card-head"><span class="item-card-title"><span class="item-icon">${lm.icon}</span>${esc(lm.cardName)}</span><span class="item-badge">${esc(lm.name)}</span></div><p>${esc(lm.summary)}</p><p class="item-flavor">${esc(lm.flavor)}</p><div class="item-card-foot"><span class="item-hint">${canPlace?'可布置於自有教室':game.phase!=='end'?'回合結束階段可布置':'先買下 1 間教室'}</span><button type="button" class="primary" data-lm-pick="${idx}" aria-pressed="${selectedIdx===idx}" ${canPlace?'':'disabled'}>布置</button></div></article>`;}).join('')}</div>`:`<p class="story">地形卡冊還是空的！每累計 <b>${STAR_MILESTONE_STEP} 顆行動星</b>、抽到成長機會卡大獎，或在「合作社補給」轉動大溪金品獎扭蛋都能收集限定 3D 地形卡。</p>`;
 const boughtThisTurn=p.shopBoughtTurn===game.turn,canShopPhase=['roll','end'].includes(game.phase);
 const gachaDisabled=!canShopPhase||lmCards.length>=MAX_LANDMARK_CARDS||p.coins<LANDMARK_GACHA_PRICE;
 const gachaReason=!canShopPhase?'答題中暫停':lmCards.length>=MAX_LANDMARK_CARDS?'卡冊已滿':p.coins<LANDMARK_GACHA_PRICE?'金幣不足':`抽 1 張（${LANDMARK_GACHA_PRICE} 金幣）`;
 const shopBody=`<div class="gacha-card"><div><b>🎰 大溪金品獎・地形卡扭蛋</b><small>優先抽出尚未解鎖的限定 3D 地標卡！本局已解鎖：${unlockedLm.length}／${LANDMARKS.length} 種</small></div><button type="button" id="buy-gacha-btn" class="primary" style="width:auto;min-width:148px" ${gachaDisabled?'disabled':''}>${gachaReason}</button></div><div class="coop-discount-banner">${isCoopZone?'🎉 你正在「健康中心・合作社」區域，全部消耗道具享優惠折 5 金幣！':'💡 走到「健康中心・合作社」區域購買消耗道具可享折 5 金幣優惠！'} 本回合消耗道具可購：<b>${boughtThisTurn?'0／1（已購買）':'1／1'}</b> · 目前金幣：<b>${p.coins}</b></div><div class="bag-grid">${ITEMS.map(spec=>{const price=getItemPrice(spec.id,zone.id),disabled=!canShopPhase||boughtThisTurn||p.items.length>=MAX_BAG_SIZE||p.coins<price;const reason=!canShopPhase?'答題中暫停':boughtThisTurn?'本回合已購':p.items.length>=MAX_BAG_SIZE?'道具袋已滿':p.coins<price?'金幣不足':'購買';return `<article class="item-card"><div class="item-card-head"><span class="item-card-title"><span class="item-icon">${spec.icon}</span>${esc(spec.name)}</span><span class="item-badge">${esc(spec.badge)}</span></div><p>${esc(spec.summary)}</p><div class="item-card-foot"><span class="item-price">● ${price} 金幣</span><button type="button" class="secondary" data-buy-item="${spec.id}" ${disabled?'disabled':''}>${reason}</button></div></article>`;}).join('')}</div>`;
 const bodyHtml=tab==='bag'?bagBody+subHtml:tab==='landmarks'?landmarksBody+subHtml:shopBody;
 panel(`${heroFor(game.current).name} 的道具與地形卡`, `<span class="intro-badge">${p.name}・金幣 ${p.coins}・道具 ${p.items.length}／${MAX_BAG_SIZE}・地形卡 ${lmCards.length} 張</span><div class="bag-tabs three-cols" role="tablist" aria-label="道具與地形卡分頁"><button type="button" data-bag-tab="bag" role="tab" aria-selected="${tab==='bag'}" class="${tab==='bag'?'selected':''}">🎒 道具袋(${p.items.length}／${MAX_BAG_SIZE})</button><button type="button" data-bag-tab="landmarks" role="tab" aria-selected="${tab==='landmarks'}" class="${tab==='landmarks'?'selected':''}">🏛️ 地形卡(${lmCards.length})</button><button type="button" data-bag-tab="shop" role="tab" aria-selected="${tab==='shop'}" class="${tab==='shop'?'selected':''}">🏪 合作社</button></div>${buffBanner}${bodyHtml}<div class="button-row"><button type="button" id="bag-close" class="secondary">回到棋盤</button></div>`,{eyebrow:'CAMPUS ITEMS, LANDMARKS & CO-OP SHOP',preserveFocus});
 document.querySelectorAll('[data-bag-tab]').forEach(b=>b.onclick=()=>{const nextTab=b.dataset.bagTab;play('click',settings);showBag(nextTab,null,{preserveFocus:true});document.querySelector(`[data-bag-tab="${nextTab}"]`)?.focus?.({preventScroll:true});});
 document.querySelectorAll('[data-use-idx]').forEach(b=>b.onclick=()=>{
  const idx=Number(b.dataset.useIdx),id=p.items[idx];
  if(id==='remote-dice'||id==='megaphone'||id==='toolkit'){play('click',settings);showBag('bag',idx,{preserveFocus:true});modal.querySelector('.item-subpanel h3')?.focus?.({preventScroll:true});return;}
  try{
   const res=useItem(game,idx);save({immediate:true});render();play('upgrade',settings);say('special');
   notify(res.effect==='shield'?'☂️ 泡泡晴天傘已開啟！':'🍲 暖心雞湯已飲用，下個新題金幣加倍！');
   showBag('bag',null,{preserveFocus:true});modal.querySelector('[data-bag-tab="bag"]')?.focus?.({preventScroll:true});
  }catch(err){notify(err.message);}
 });
 document.querySelectorAll('[data-remote-step]').forEach(b=>b.onclick=async()=>{
  const step=Number(b.dataset.remoteStep);
  try{
   const token=runId;useItem(game,selectedIdx,{step});modal.close();say('special');
   await presentRollAndMove(token,'🎯 遙控小骰子發動！','');
  }catch(err){notify(err.message);}
 });
 let bagActing=false;
 document.querySelectorAll('[data-cheer-target]').forEach(b=>b.onclick=async()=>{
  if(bagActing)return;
  bagActing=true;
  const targetId=Number(b.dataset.cheerTarget);
  try{
   const res=useItem(game,selectedIdx,{targetId});
   if(game?.players?.[game.current])game.players[game.current].helperCount=(game.players[game.current].helperCount||0)+2;
   if(isBattleMode()){
    await syncBattleTurnEventIfBattle('helper_action',{helperDelta:2,coins:res.selfCoins});
    await flushPendingPeerCoins();
   }
   save({immediate:true});render();play('correct',settings);say('special');
   spawnParticles(10,{palette:['#f472b6','#fbcfe8'],reduced:settings.reduced});spawnFloatText(`📣 ＋${res.selfCoins} 金幣！`,{tone:'gold',reduced:settings.reduced});
   void recordBoardActivityRanked({helperDelta:2});
   notify(`📣 為 ${game.players[targetId].name} 加油！對方 ＋${res.targetCoins}、自己 ＋${res.selfCoins} 金幣！`);
   showBag('bag',null,{preserveFocus:true});modal.querySelector('[data-bag-tab="bag"]')?.focus?.({preventScroll:true});
  }catch(err){notify(err.message);}finally{bagActing=false;}
 });
 document.querySelectorAll('[data-tk-room]').forEach(b=>b.onclick=async()=>{
  const roomId=b.dataset.tkRoom,style=b.dataset.tkStyle;
  try{
   const sync=await mutateBattlePropertyWithSync(roomId,()=>useItem(game,selectedIdx,{roomId,style}),b,{usedToolkit:true});
   if(!sync.ok){showBag('bag',null,{preserveFocus:true});return;}
   const res=sync.result;
   save({immediate:true});render();play(res.level>1?'upgrade':'build',settings);say('special');
   notify(`🧰 已免費將${roomDisplayName(ROOM_MAP[roomId])}升級為 ${res.level} 級！`);
   showBag('bag',null,{preserveFocus:true});modal.querySelector('[data-bag-tab="bag"]')?.focus?.({preventScroll:true});
  }catch(err){notify(err.message);}
 });
 document.querySelectorAll('[data-lm-pick]').forEach(b=>b.onclick=()=>{play('click',settings);showBag('landmarks',Number(b.dataset.lmPick),{preserveFocus:true});modal.querySelector('.item-subpanel h3')?.focus?.({preventScroll:true});});
 document.querySelectorAll('[data-apply-lm-room]').forEach(b=>b.onclick=async()=>{
  const rid=b.dataset.applyLmRoom;
  try{
   const sync=await mutateBattlePropertyWithSync(rid,()=>applyLandmarkCard(game,rid,selectedIdx),b);
   if(!sync.ok){showBag('landmarks',null,{preserveFocus:true});return;}
   const res=sync.result;
   save({immediate:true});render();play('upgrade',settings);say('special');
   const lm=LANDMARK_MAP[res.landmarkId];spawnParticles(14,{palette:[lm.color,'#fde68a'],reduced:settings.reduced});spawnFloatText(`${lm.icon} ${lm.name}！`,{tone:'landmark',reduced:settings.reduced});pulseScreen('gold',{reduced:settings.reduced});
   void recordBoardActivityRanked({unlockedLandmarks:game.players[game.current].unlockedLandmarks});
   notify(`🏛️ 已在${roomDisplayName(ROOM_MAP[rid])}布置 ${lm.icon} ${lm.name}！`);
   showBag('landmarks',null,{preserveFocus:true});modal.querySelector('[data-bag-tab="landmarks"]')?.focus?.({preventScroll:true});
  }catch(err){notify(err.message);}
 });
 if($('buy-gacha-btn'))$('buy-gacha-btn').onclick=async()=>{
  if(bagActing)return;
  bagActing=true;
  try{
   const res=buyLandmarkGacha(game);
   if(isBattleMode())await syncBattleTurnEventIfBattle('purchase_item',{cost:LANDMARK_GACHA_PRICE});
   save({immediate:true});render();play('purchase',settings);say('special');
   const lm=LANDMARK_MAP[res.landmarkId];playGachaReveal(lm,{reduced:settings.reduced});spawnParticles(16,{palette:[lm.color,'#fde68a'],reduced:settings.reduced});
   void recordBoardActivityRanked({unlockedLandmarks:game.players[game.current].unlockedLandmarks});
   notify(`🎰 大溪金品獎扭蛋抽中 ${lm.icon} ${lm.cardName}（${lm.name}）！`);
   showBag('shop',null,{preserveFocus:true});modal.querySelector('[data-bag-tab="shop"]')?.focus?.({preventScroll:true});
  }catch(err){notify(err.message);}finally{bagActing=false;}
 };
 document.querySelectorAll('[data-buy-item]').forEach(b=>b.onclick=async()=>{
  if(bagActing)return;
  bagActing=true;
  try{
   const res=buyItem(game,b.dataset.buyItem);
   if(isBattleMode()){
    await syncBattleTurnEventIfBattle('purchase_item',{cost:res.price});
    if(res.itemId==='toolkit')await syncBattleTurnEventIfBattle('grant_toolkit');
   }
   save({immediate:true});render();play('purchase',settings);say('good');
   notify(`🏪 購得 ${ITEM_MAP[res.itemId].icon} ${ITEM_MAP[res.itemId].name}（－${res.price} 金幣）！`);
   showBag('shop',null,{preserveFocus:true});modal.querySelector('[data-bag-tab="shop"]')?.focus?.({preventScroll:true});
  }catch(err){notify(err.message);}finally{bagActing=false;}
 });
 $('bag-close').onclick=()=>modal.close();
}
function showProperties(){
 if(animating)return;panel('我的校園土地與攤位',`<p>點選土地查看資訊。停在尚未購買的教室格，答對情境後才可買地；自己的土地可在回合結束前布置，也可於校慶空地擺設攤位。</p><label class="property-search">搜尋教室、處室或攤位<input id="property-filter" type="search" placeholder="例如：311、701、教務處、珍奶"></label><div id="property-list" class="property-list"></div>`);
 const draw=()=>{
  const q=$('property-filter').value.trim();
  const qLower=q.toLowerCase();
  const roomMatches=ROOMS.filter(r=>!q||`${r.name}${roomDisplayName(r)}${r.code}${ZONE_MAP[r.zone].name}`.toLowerCase().includes(qLower));
  const boothEntries=Object.entries(game?.booths||{}).map(([key,b])=>{
   const tileIdx=Number(key),tile=ROUTE[tileIdx],spec=CAMPUS_BOOTH_MAP[b?.type],zone=tile?ZONE_MAP[tile.zone]:null;
   return {tileIdx,booth:b,spec,zone};
  }).filter(item=>item.spec&&item.zone&&(!q||`${item.spec.name}${item.spec.shortName}${item.zone.name}第${item.tileIdx+1}格攤位`.toLowerCase().includes(qLower)));
  const roomHtml=roomMatches.map(r=>{
   const p=game?.properties[r.id];
   return `<button type="button" data-property="${r.id}" class="atlas-item" style="border-left:4px solid ${ZONE_MAP[r.zone].color}"><b>${esc(roomDisplayName(r))}・${r.floor}F</b><small>${ZONE_MAP[r.zone].name} · ${esc(r.code)}</small><span>${p?`${esc(game.players[p.owner].name)}・布置 ${p.level} 級`:`${r.price} 金幣・未購買`}</span></button>`;
  }).join('');
  const boothHtml=boothEntries.map(({tileIdx,booth,spec,zone})=>`<button type="button" data-property-booth="${tileIdx}" class="atlas-item" style="border-left:4px solid ${spec.color}"><b>${spec.icon} ${esc(spec.name)}・Lv.${booth.level}</b><small>${esc(zone.name)} · 第 ${tileIdx+1} 格攤位</small><span>${esc(game.players[booth.owner]?.name||'夥伴')}・支持費 ${getBoothFee(booth)} 金幣</span></button>`).join('');
  const combined=boothHtml+roomHtml;
  $('property-list').innerHTML=combined||`<div class="rank-empty property-empty" role="status">🔍 找不到符合「${esc(q)}」的教室、處室或攤位，試試輸入教室代碼（如 311、701）、處室名稱或樓層！</div>`;
  document.querySelectorAll('[data-property]').forEach(b=>b.onclick=()=>showLand(b.dataset.property));
  document.querySelectorAll('[data-property-booth]').forEach(b=>b.onclick=()=>showBoothModal(Number(b.dataset.propertyBooth)));
 };
 $('property-filter').oninput=draw;draw();
}
function showAtlas(){
 if(animating)return;const p=game?.players[game.current];
 const unlocked=new Set(p?.unlockedLandmarks||[]);
 panel('每一站，都有自己的故事。',`<p>沿固定路線探索全部校舍，最後繞操場一圈。點選區域可以欣賞主題布景。</p><div class="atlas-grid">${ZONES.map(z=>`<button class="atlas-item" data-atlas="${z.id}" style="border-top:4px solid ${z.color}"><b>${z.theme}</b>${z.name}<small>${z.tag}</small></button>`).join('')}</div><h3>🏆 大溪金品獎・地形卡圖鑑</h3><p>每累計 ${STAR_MILESTONE_STEP} 顆行動星、抽到成長大獎或轉動合作社扭蛋即可獲得！布置到自有教室前院即可啟用限定 3D 地標。</p><div class="landmark-atlas-grid">${LANDMARKS.map(l=>`<article class="landmark-atlas-card" style="--lm-color:${l.color}"><div class="landmark-atlas-card-head"><b>${l.icon} ${esc(l.cardName)} → ${esc(l.name)}</b><span class="lm-status ${unlocked.has(l.id)?'unlocked':'locked'}">${unlocked.has(l.id)?'已解鎖':'待收集'}</span></div><small>${esc(l.summary)}</small></article>`).join('')}</div><a href="./models.html" target="_blank" rel="noopener" class="secondary" style="display:inline-block;margin-top:10px">在 3D 模型工坊旋轉欣賞地標 ↗</a><h3>校園嘉年華・散步小驚喜</h3><p>點選地標看看附近的小攤與花園，角色仍留在原本的遊戲格。</p><div class="atlas-grid">${SCENERY_TYPES.map(t=>`<button class="atlas-item" data-attraction="${t.id}"><b>${t.name}</b><small>${t.category==='food'?'熱鬧小市集':t.category==='game'?'一起玩一玩':t.category==='learning'?'閱讀與分享':'校園小風景'}</small></button>`).join('')}</div>`);
 document.querySelectorAll('[data-atlas]').forEach(b=>b.onclick=()=>showZone(b.dataset.atlas));document.querySelectorAll('[data-attraction]').forEach(b=>b.onclick=()=>showAttraction(scene?.findAttraction(b.dataset.attraction)||{type:b.dataset.attraction}));
}
const attractionStories={
 takoyaki:'小丸子排成一隊，等候的同學也排得整整齊齊。把「請、謝謝、借過」帶進熱鬧的小市集。',
 squid:'香氣把大家吸引過來了。輪到別人時耐心等一等，讓每位夥伴都能開心參與。',
 sweetpotato:'暖暖的地瓜，像有人記得替你留一個位置。看見需要幫忙的人，先問問對方需要什麼。',
 pepperbun:'小攤前的好滋味，來自每個人的分工。有人整理、有人招呼，完成後一起說聲辛苦了。',
 corn:'一粒粒玉米聚在一起，就像全班一起合作。自己的工作做好，也替身旁的夥伴加油。',
 drinks:'補充元氣，也把共用空間收拾好。離開前帶走杯子與垃圾，留下舒服的校園。',
 bookswap:'一本看過的書，可能成為另一個人的新冒險。分享前先確認書況，借了也記得依約歸還。',
 plants:'每片葉子都有自己的生長速度。照顧植物，也練習尊重每個人不同的步調。',
 ringtoss:'圈圈沒套中也沒關係！尊重輪流、為夥伴喝采，再找一個可以調整的方法。',
 duckpond:'小鴨在水面相遇，夥伴也在遊戲中相遇。器材一起用，空間一起照顧。',
 windmill:'把鏡頭轉一轉，看看彩色葉片。換個角度，也可能看懂別人的想法。',
 starfountain:'許一個可以開始行動的小願望：今天向一個人道謝、幫一次忙，或把一件事做好。',
 rainbowgate:'彩虹有好多顏色，校園也有好多不同的夥伴。邀請大家一起入鏡，讓每個人都有位置。',
 benchgarden:'坐下來休息一下，也留意誰還沒有座位。主動邀請，是友善很簡單的開始。'
};
function showAttraction(placement){
 if(animating||lockedModal&&modal.open)return;const t=SCENERY_TYPES.find(t=>t.id===placement.type);if(!t)return;
 panel(esc(t.name),`<span class="intro-badge">校園嘉年華・散步小驚喜</span><p class="story">${attractionStories[t.id]}</p><p>沿途不只有教室，還有等待你發現的小風景。</p><div class="button-row"><button id="attraction-focus" class="primary" ${!scene||!placement.id?'disabled':''}>轉近一點看看</button><button id="attraction-back" class="secondary">回到旅程</button></div><p class="fineprint">這是虛擬校園景點；觀看不移動角色，也不花費金幣。</p>`);
 $('attraction-focus').onclick=()=>{modal.close();scene?.focusAttraction(placement.id);};$('attraction-back').onclick=()=>modal.close();
}
function showGuide(){
 if(animating)return;panel('熟悉的骰子，全新的校園。',`<p>2～4 位玩家共用同一台裝置，輪流操作。每人從 600 枚金幣開始，目標是一起走完校園。</p><div class="source-section"><h3>每回合怎麼玩？</h3><ol><li>輪到你時，先選 1 顆或 2 顆骰子，再按「擲骰出發」。每顆為 1～6 點，雙骰依合計前進，獲得 20 枚行動補給。</li><li>角色自動沿路線走格；首次經過校舍入口即登錄到訪並獲得驚喜道具；停在未購買的教室格，會出現生活情境。</li><li>落在「機會」「命運」會抽卡；「補給」格獲得 25 金幣並挑戰情境題。</li><li>完成友善行動獲得行動星與 30 金幣，錯選可以重試。</li><li>停在未購買的空間格，答對生活情境後，可在本回合買地。自己的土地可用 40 金幣布置或升級（木造涼亭為 30 金幣），最高 3 級。</li><li>右下角「🎒 道具袋」最多攜帶 3 件道具，也可在「合作社」每回合買 1 件（停在合作社區域折 5 金幣），或花 80 金幣轉「大溪金品獎扭蛋」收集限定 3D 地形卡（每 ${STAR_MILESTONE_STEP} 顆行動星也會贈送 1 張！）。</li><li>按「換下一位」。上方另提供「⚡ 快閃」每日 3 題挑戰、「🏆 排行」班級與小聯盟週榜及「👤 登入」雲端帳號（訪客不登入也能玩）。</li></ol></div><p>金幣是資源，行動星是參與紀錄，都不是學生品德分數。金幣不足仍能遊玩，沒有淘汰。</p><p class="fineprint">預設第三人稱從角色後方跟隨；可按「鳥瞰地圖」查看全校。兩種視角皆可按住左鍵旋轉、右鍵或 Shift＋左鍵平移、滾輪或中鍵拖曳縮放。單指轉動、雙指縮放與平移；按「角色視角」回正。角色仍沿固定路線走格。手機也可用下方鏡頭按鈕；旅程、土地簿與紀錄收在右上「旅程」。全體玩家共用出題紀錄，最近 20 題不重複，關閉再繼續也保留紀錄。<br>角色配音使用 <a href="https://ondoku3.com/" target="_blank" rel="noopener">Ondoku (ondoku3.com)</a> 製作；溪羽 3D 模型試作使用 <a href="https://www.meshy.ai/" target="_blank" rel="noopener">Meshy 6 Lite</a>（CC BY 4.0）。</p><button id="guide-done" class="primary">知道了，準備出發</button>`);$('guide-done').onclick=()=>modal.close();
}
function showSettings(){
 if(animating)return;
 const cloudBtn=cloudSaveInfo?.game?`<button id="settings-load-cloud" class="secondary">☁️ 載入雲端旅程（第 ${cloudSaveInfo.game.turn} 回合）</button>`:'';
 const activeBattle=isBattleMode()&&game.phase!=='finished';
 const hostEndBtn=canHostFinishBattle()?'<button type="button" id="settings-end-battle" class="end-battle-action">房主結束本場</button>':'';
 const soloFinishBtn=game&&!isBattleMode()?'<button type="button" id="settings-finish-journey" class="secondary">🏁 查看旅程總結／匯出</button>':'';
 const restartLabel=activeBattle?'離開對戰畫面':'開始新旅程';
 const settingsNote=activeBattle?'離開畫面不會結束線上房間；房主可用「結束本場」讓所有玩家立即結算。':'本模式可持續繞行校舍與操場接續新圈；隨時可點「查看旅程總結／匯出」保存學習紀錄。';
 panel('讓旅程適合你。',`<label class="settings-row">靜音<input id="mute-setting" type="checkbox" ${settings.muted?'checked':''}></label><label class="settings-row">減少動畫<input id="motion-setting" type="checkbox" ${settings.reduced?'checked':''}></label><label class="settings-row"><span>📽️ 教師投影模式（大字＋隱藏排行＋暫停／跳題）</span><input id="projector-setting" type="checkbox" ${settings.projectorMode?'checked':''}></label><label class="settings-row"><span>🙈 投影時關閉排行榜</span><input id="hide-rank-setting" type="checkbox" ${settings.hideLeaderboard?'checked':''}></label><label class="settings-row">背景音樂音量<input id="music-volume-setting" type="range" min="0" max="1" step=".05" value="${settings.musicVolume}" aria-label="背景音樂音量"></label><label class="settings-row">音效音量<input id="volume-setting" type="range" min="0" max="1" step=".05" value="${settings.volume}" aria-label="音效音量"></label><p class="fineprint">遊戲會自動存到此瀏覽器；若已於上方「👤 登入」連線 Supabase 雲端帳號，進度也會同步備份至雲端。</p><div class="button-row"><button type="button" id="export-save" class="secondary">匯出遊戲備份</button><button type="button" id="import-save-btn" class="secondary">匯入備份</button><input id="import-save" class="sr-only" tabindex="-1" type="file" accept="application/json,.json">${cloudBtn}${soloFinishBtn}${hostEndBtn}<button type="button" id="restart-btn" class="secondary">${restartLabel}</button></div><div id="import-status" role="status" class="fineprint"></div><p class="fineprint">${settingsNote}</p>`);
 $('mute-setting').onchange=e=>{settings.muted=e.target.checked;saveSettings();if(settings.muted)duelAudio.cancel();else startMusic(settings);};$('music-volume-setting').oninput=e=>{settings.musicVolume=Number(e.target.value);saveSettings();};$('motion-setting').onchange=e=>{settings.reduced=e.target.checked;saveSettings();};$('projector-setting').onchange=e=>{settings.projectorMode=e.target.checked;saveSettings();};$('hide-rank-setting').onchange=e=>{settings.hideLeaderboard=e.target.checked;saveSettings();};$('volume-setting').oninput=e=>{settings.volume=Number(e.target.value);saveSettings();syncHeroVoiceVolume(settings);};
 if($('settings-load-cloud'))$('settings-load-cloud').onclick=()=>{startResumedGame(cloudSaveInfo.game);notify('☁️ 已載入雲端儲存的校園旅程！');};
 if($('settings-finish-journey'))$('settings-finish-journey').onclick=()=>showConclusion();
 if($('settings-end-battle'))$('settings-end-battle').onclick=showEndBattleConfirm;
 $('export-save').onclick=()=>{if(!game){notify('開始遊戲後就能匯出備份。');return;}download('大溪品德奇旅_遊戲備份.json',JSON.stringify(game,null,2),'application/json');};
 $('import-save-btn').onclick=()=>$('import-save')?.click();
 $('import-save').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>1e6){$('import-status').textContent='檔案過大，請使用本遊戲匯出的 JSON 備份。';return;}const raw=await file.text(),candidate=restore(raw)||migrateV3(raw)||migrateV2(raw);if(!candidate){$('import-status').textContent='這份備份格式或版本不符，原本的遊戲已保留。第 1 版存檔不會被覆寫，可使用第 2、3 或第 4 版備份。';return;}stopBattleSession();runId++;game=candidate;save({immediate:true});modal.close();render();if(game.phase==='moving')continueMove(runId);else if(game.phase==='branch')presentBranchChoice();else if(game.phase==='event'||game.phase==='room')presentEvent();else if(game.phase==='finished')showConclusion();}finally{e.target.value='';}};
 $('restart-btn').onclick=()=>{const wasBattle=isBattleMode();stopBattleSession();void flushCloudSaveNow();if(!wasBattle)saved=game;game=null;render();setup();};
}
function download(name,text,type){const u=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),5000);}
function showHistory(){
 if(animating)return;panel('好事發生的證據。',`<p>這是這一局的遊戲行動紀錄，可帶回課堂討論；不代表真實品德評量。</p><div class="history-list">${game?.history.length?game.history.slice().reverse().map(h=>`<div class="history-item"><small>第 ${h.turn} 回合 · ${esc(h.player)}</small>${esc(h.text)}</div>`).join(''):'<p>開始旅程後，紀錄會出現在這裡。</p>'}</div><button id="export-learning" class="primary" style="margin-top:20px">匯出本局學習紀錄</button>`);
 $('export-learning').onclick=exportLearning;
}
function exportLearning(){
 if(!game){notify('開始遊戲後才會有紀錄。');return;}
 const insights=computeConclusionInsights(game);
 const noteSection=discussionNote.trim()?['','## 課堂討論筆記',discussionNote.trim()]:[];
 const goalText=game.classroomGoal?`課堂模式：${game.classroomGoal.label}`:'標準探索模式';
 const text=[
  '# 大溪品德奇旅・本局學習與反思紀錄',
  '',
  `${goalText}（全班共點亮 ${insights.coop.litBuildings}／11 棟校舍、累積行動星 ${insights.coop.totalStars} 顆、互助 ${insights.coop.totalHelpers} 次）。`,
  '此為課堂品德旅程紀錄，非學生品德評分；未記錄姓名學號。',
  '',
  ...insights.players.map(pl=>`- **${pl.name}**：到訪校舍 ${pl.buildingsVisited}／11 棟｜幫助他人 ${pl.helperCount} 次｜行動星 ${pl.stars} 顆｜教室 ${pl.ownedRooms} 間・攤位 ${pl.ownedBooths} 座｜最佳品德行動：${pl.bestDeed}`),
  '',
  '## 行動歷程',
  ...game.history.map(h=>`- 第 ${h.turn} 回合｜${h.player}｜${h.text}`),
  '',
  '## 課後反思題',
  ...REFLECTIONS.map((q,i)=>`${i+1}. ${q}`),
  ...noteSection,
 ].join('\n');
 download('大溪品德奇旅_學習與反思紀錄.md',text,'text/markdown;charset=utf-8');
 notify('📝 已匯出學習與反思紀錄（Markdown）。');
}
function showLearning(){
 if(animating)return;
 const stdCount=SCHOOL_STANDARD_QUESTIONS.length;
 panel('把好玩的事，帶回真實生活。',`<span class="intro-badge">課綱導向・原創情境・授權可查</span><p>遊戲以校園日常事件練習判斷、表達、合作與補救。以下是設計對應，並非教育部認證，也尚無實際教學成效數據。</p><div class="source-section"><h3>十二年國教核心素養</h3><ul><li><b>C1 道德實踐與公民意識：</b>透過失物招領、愛護公物、公共建設，討論行動對他人的影響。</li><li><b>C2 人際關係與團隊合作：</b>透過輪流、分工、聆聽與合作，練習尊重不同需要。</li></ul><a href="https://life.edu.tw/policy/5/detail/25" target="_blank" rel="noopener">教育部生命教育全球資訊網・十二年國教總綱</a><p>建議一節課使用：玩法說明 5 分鐘、分組遊玩 25 分鐘、行動反思 10 分鐘。此為建議安排，實際時長依人數與討論調整；可存檔下次繼續。</p></div><div class="source-section"><h3>校方內容依據</h3><p>另依提供的《記功獎懲標準表》改編 ${stdCount} 題，保留頁碼與條款，融入失物、誠實、安全、服務及補救等正向情境。</p><a href="${import.meta.env.BASE_URL}question-bank/school-standard-questions.md" download>下載 ${stdCount} 題題庫與解析（Markdown）</a><br><a href="${import.meta.env.BASE_URL}question-bank/school-standard-questions.json" download>下載結構化題庫（JSON）</a><p>取材互助、服務、拾物不昧、運動精神、肯定進步與改過自新的教育目的。情境、人物與台詞為原創改編。</p><a href="https://www.dsjh.tyc.edu.tw/uploads/tad_blocks/file/rules/大溪國中學生獎懲實施計畫.pdf" target="_blank" rel="noopener">學生獎懲實施計畫（PDF，115 年修正）</a><br><a href="https://www.dsjh.tyc.edu.tw/uploads/tad_blocks/file/rules/學生改過銷過實施原則.pdf" target="_blank" rel="noopener">學生改過銷過實施原則（PDF，109 年）</a><p class="fineprint">兩份文件版本不同；未將實際處分或銷過門檻做成遊戲規則。遊戲獎勵不等於真實嘉獎或銷過。</p></div><div class="source-section"><h3>素材與校園清單</h3><p>棋盤場景與棋子角色由程式原創建模；數學對決沿用本站作者 DD2P 專案的校門口插畫及角色戰鬥圖，溪羽（basketball-ace）另以 <a href="https://www.meshy.ai/" target="_blank" rel="noopener">Meshy 6 Lite</a>（CC BY 4.0）試作 3D 骨架動畫模型；角色配音使用 <a href="https://ondoku3.com/" target="_blank" rel="noopener">Ondoku (ondoku3.com)</a> 製作；沒有使用商業《大富翁》的圖片、角色或音效。校舍清單參考你指定的原校園導覽現行資料，11 棟與 95 個空間均納入固定路線；依原相對方位將樓層平面展開，非實際室內通行圖。</p><a href="https://github.com/coolokey/daxi-campus-3d-explorer/blob/main/public/campus-explorer/campus-data.js" target="_blank" rel="noopener">原校園導覽校舍資料</a><br><a href="https://www.casper.tw/sound-effects/zh-tw/license/" target="_blank" rel="noopener">Casper 情境音效授權</a><br><a href="${import.meta.env.BASE_URL}audio/casper/manifest.json" target="_blank" rel="noopener">本作採用音效與來源紀錄</a><br><a href="https://kenney.nl/assets/casino-audio" target="_blank" rel="noopener">Kenney Casino Audio・CC0 桌遊音效</a><br><a href="${import.meta.env.BASE_URL}audio/License.txt" target="_blank" rel="noopener">原始音效授權檔</a><p class="fineprint">桌遊基礎音效依 Kenney CC0 使用；情境音效來自 Casper 音效庫，依該站授權使用，背景音樂為 32 秒原創合成循環曲。字體 Noto Sans TC／Noto Serif TC 使用 Google Fonts 服務、SIL Open Font License。Three.js 與 @supabase/supabase-js 為 MIT 授權，詳見專案授權紀錄。</p></div><div class="source-section"><h3>參賽說明</h3><p>本作品為可玩的初步原型。可觀察輪流、說明原因、提出補救與遊後反思；正式參賽前仍需實際教學驗證、校方內容審核，以及依競賽辦法補齊文件。未宣稱已獲官方認證或量測學習成效。</p></div>`);
}
function showConclusion(){
 if(!game)return;if(isBattleMode()){showBattleResultsModal();return;}
 lockedModal=false;
 clearInterval(classroomTimerHandle);classroomTimerHandle=null;
 const insights=computeConclusionInsights(game);
 const reasonLabel={
  'time-up':'⏱️ 15 分鐘課堂計時完成！',
  'turn-limit':'🏁 20 回合課堂短局達成！',
  'target-actions':'✨ 夥伴先完成 5 次品德行動達成目標！',
  'coop-stars':'🌟 全班共同收集 30 顆行動星大成功！',
 }[insights.finishedReason]||'✦ 校園友善旅程回顧 ✦';
 const summaryHtml=`<div class="conclusion-coop-banner"><span class="intro-badge">${reasonLabel}</span><div class="conclusion-coop-stats"><span>🏫 共點亮 <b>${insights.coop.litBuildings}／11</b> 棟校舍</span><span>✦ 友善行動星 <b>${insights.coop.totalStars}</b> 顆</span><span>🤝 互助加油 <b>${insights.coop.totalHelpers}</b> 次</span></div></div>`;
 const cardsHtml=insights.players.map(pl=>{
  const h=HEROES.find(x=>x.id===pl.heroId)||HEROES[0];
  return `<article class="conclusion-card" style="--avatar:${h.color}"><div class="conclusion-card-head"><img src="${import.meta.env.BASE_URL}${h.portrait}" alt=""><div><b>${esc(pl.name)}・${esc(h.name)}</b><small>🏫 到訪校舍 ${pl.buildingsVisited}／11 棟 · 第 ${pl.laps+1} 圈</small></div></div><div class="conclusion-metrics"><span>✦ 行動星 <b>${pl.stars}</b></span><span>🤝 幫助次數 <b>${pl.helperCount}</b></span><span>🏫 教室 ${pl.ownedRooms}・攤位 ${pl.ownedBooths}</span></div><p class="conclusion-deed"><b>最佳品德行動：</b>${esc(pl.bestDeed)}</p></article>`;
 }).join('');
 const reflectionsHtml=`<div class="conclusion-reflection-box"><h3>💬 課堂反思討論</h3><ol>${REFLECTIONS.slice(0,3).map(q=>`<li>${esc(q)}</li>`).join('')}</ol><label class="pause-note-label">✍️ 寫下全班／小組一句反思心得（會一起匯出保存）<textarea id="conclusion-reflection-note" rows="2" placeholder="例如：今天我們討論出借器材可以先訂歸還時間⋯⋯">${esc(discussionNote)}</textarea></label></div>`;
 panel('這座校園，因為你們更溫暖！',`<div class="summary-star">✦ ✦ ✦</div>${summaryHtml}<div class="conclusion-cards">${cardsHtml}</div>${reflectionsHtml}<p class="fineprint">不以金幣高低評斷品德，每位同學點亮的校舍、互助與討論思考都同樣珍貴。</p><div class="button-row"><button id="finish-export" class="primary">📝 帶走學習與反思紀錄</button><button id="finish-map" class="secondary">${game.phase==='finished'&&game.classroomGoal?'← 回到首頁開新局':'繼續繞行校園'}</button></div>`,{eyebrow:'KINDNESS REFLECTION & CELEBRATION'});
 if($('conclusion-reflection-note'))$('conclusion-reflection-note').oninput=e=>{discussionNote=e.target.value;};
 $('finish-export').onclick=exportLearning;
 $('finish-map').onclick=()=>{if(game?.phase==='finished'&&game?.classroomGoal){saved=game;game=null;modal.close();render();setup('main');}else modal.close();};
}

function renderOnlineHeader(){
 const profile=getProfile(),doneToday=hasCompletedTodayBlitz();
 const blitzBtn=$('blitz-btn'),lbl=$('blitz-label'),dot=$('blitz-dot'),acctBtn=$('account-btn');
 if(blitzBtn&&dot){
  blitzBtn.classList.toggle('done',Boolean(doneToday));
  dot.textContent=profile?(doneToday?`🔥${profile.streakDays||1}`:'0/3'):(doneToday?'3/3':'0/3');
  if(lbl)lbl.textContent=doneToday?'⚡ 已打卡':'⚡ 快閃';
 }
 if(acctBtn){
  acctBtn.classList.toggle('signed-in',Boolean(profile));
  acctBtn.textContent=profile?`🔥${profile.streakDays||0} ${profile.classCode}・${profile.nickname}`:'👤 登入';
 }
}
async function refreshCloudSave(){
 const uid=getProfile()?.userId;
 if(!uid||getOnlineMode()!=='supabase'){cloudSaveInfo=null;return null;}
 const res=await loadCloudGame();
 if(getProfile()?.userId!==uid)return cloudSaveInfo;
 const restored=res?.payload?restore(JSON.stringify(res.payload)):null;
 cloudSaveInfo=restored?{game:restored,updatedAt:res.updatedAt}:null;
 return cloudSaveInfo;
}
function heroBadgeOption(selectedHero){
 return HEROES.map(h=>`<button type="button" data-online-hero="${h.id}" class="${h.id===selectedHero?'selected':''}" aria-pressed="${h.id===selectedHero}"><img src="${import.meta.env.BASE_URL}${h.portrait}" alt="${h.name}"><span>${h.name}</span></button>`).join('');
}
function modeBannerHtml(){
 return getOnlineMode()==='supabase'
  ?'<div class="mode-banner supabase"><span>🟢 Supabase 雲端連線模式</span><small>跨裝置雲端備份 · 班級週榜即時更新</small></div>'
  :'<div class="mode-banner local"><span>🟡 本機預覽模式（免設定立即試玩）</span><small>含 12 位模擬同校同學 · 填 .env.local 即切雲端</small></div>';
}
async function switchAccount(button){
 if(button)button.disabled=true;
 try{
  await signOut();
  cloudSaveInfo=null;
  renderOnlineHeader();
  notify('已登出目前帳號，請登入其他帳號。');
  showAccountModal('pin');
 }catch(err){
  if(button)button.disabled=false;
  notify(err?.message||'登出未完成，請稍後再試。');
 }
}
function showAccountModal(tab='pin',opts={}){
 if(animating)return;
 const preserveFocus=Boolean(opts?.preserveFocus);
 const profile=getProfile();
 if(profile){
  const hero=HEROES.find(h=>h.id===profile.heroId)||HEROES[0],doneToday=hasCompletedTodayBlitz();
  const cloudBtn=cloudSaveInfo?.game?`<button id="acct-load-cloud" class="secondary">☁️ 載入雲端棋盤進度（第 ${cloudSaveInfo.game.turn} 回合）</button>`:'';
  const backHomeBtn=!game?'<button id="acct-back-home" class="secondary">🎲 回到首頁開局</button>':'';
  panel('校園探險家名片',`${modeBannerHtml()}<div class="profile-switch-top"><button type="button" id="acct-logout" class="secondary">⇄ 登出／切換帳號</button></div><div class="profile-card"><img src="${import.meta.env.BASE_URL}${hero.portrait}" alt="${hero.name}"><div class="profile-meta"><b>${esc(profile.classCode)} 班・${esc(profile.nickname)}</b><small>${hero.name}（${hero.role}） · 累計快閃金幣 ${profile.gachaCoins||0} · 地標 ${profile.unlockedLandmarks?.length||0}／5</small></div><span class="streak-chip">🔥 連勝 ${profile.streakDays||0} 天</span></div><p class="privacy-note">☂️ 晴天傘補簽保護中（每週一自動補 1 次，漏簽 1 天不歸零）。排行榜僅顯示班級與自訂暱稱，絕不公開真實姓名與座號。</p><div class="button-row" style="margin-top:14px"><button id="acct-go-blitz" class="primary">${doneToday?'✅ 查看今日快閃成果':'⚡ 立即挑戰今日 3 題快閃'}</button>${cloudBtn}<button id="acct-go-rank" class="secondary">🏆 查看校園榮譽榜</button>${backHomeBtn}</div><div id="teacher-pin-panel" class="teacher-pin-panel" hidden></div>`,{eyebrow:'STUDENT HONOR CARD',preserveFocus});
  $('acct-go-blitz').onclick=()=>showDailyBlitzModal();
  if($('acct-load-cloud'))$('acct-load-cloud').onclick=()=>{startResumedGame(cloudSaveInfo.game);notify('☁️ 已載入雲端儲存的校園旅程！');};
  $('acct-go-rank').onclick=()=>showLeaderboardModal('class');
  if($('acct-back-home'))$('acct-back-home').onclick=setup;
  $('acct-logout').onclick=e=>switchAccount(e.currentTarget);
  void checkIsTeacher().then(isTeacher=>{
   const box=$('teacher-pin-panel');
   if(!isTeacher||!box?.isConnected||!modal.open)return;
   box.hidden=false;
   box.innerHTML=`<h3>🧑‍🏫 教師管理工具：協助學生重設 PIN 並解除鎖定</h3><p class="fineprint">學生若連續輸錯 PIN 達 5 次遭鎖定 15 分鐘或忘記 PIN，輸入其班級、座號與新的 4 碼數字即可立即解鎖並更新。</p><div class="teacher-pin-grid"><label>班級<input id="reset-pin-class" type="text" maxlength="5" inputmode="numeric" placeholder="例：803"></label><label>座號<input id="reset-pin-seat" type="number" min="1" max="45" inputmode="numeric" placeholder="1～45"></label><label>新 4 碼 PIN<input id="reset-pin-code" type="text" maxlength="4" inputmode="numeric" placeholder="4 碼數字"></label></div><div id="teacher-pin-status" role="status" class="fineprint" style="margin-top:8px"></div><div class="button-row" style="margin-top:10px"><button type="button" id="teacher-pin-reset-btn" class="primary">🔑 重設學生 PIN 並解鎖</button></div>`;
   $('teacher-pin-reset-btn').onclick=async()=>{
    const btn=$('teacher-pin-reset-btn'),st=$('teacher-pin-status');
    btn.disabled=true;st.textContent='處理中…';
    try{
     const res=await teacherResetStudentPin({classCode:$('reset-pin-class').value,seatNo:$('reset-pin-seat').value,newPin:$('reset-pin-code').value});
     st.textContent=`✅ ${res.message}`;
     $('reset-pin-code').value='';
     notify(`🔑 ${res.message}`);
    }catch(err){
     st.textContent=`⚠️ ${err.message}`;
    }finally{
     if(btn.isConnected)btn.disabled=false;
    }
   };
  });
  return;
 }
 let selectedHero=HEROES[0].id;
 const googleOn=isGoogleAuthEnabled();
 const activeTab=(tab==='google'&&googleOn)?'google':'pin';
 const tabsHtml=googleOn
  ?`<div class="online-tabs" role="tablist" aria-label="登入方式"><button type="button" data-acct-tab="pin" role="tab" aria-selected="${activeTab==='pin'}" class="${activeTab==='pin'?'selected':''}">🏫 班級座號速登（推薦）</button><button type="button" data-acct-tab="google" role="tab" aria-selected="${activeTab==='google'}" class="${activeTab==='google'?'selected':''}">🔑 Google 一鍵登入</button></div>`
  :'';
 const formHtml=activeTab==='pin'
  ?`<div class="online-form"><div id="acct-form-error" class="form-error-banner" role="alert" aria-live="assertive" hidden></div><div class="pin-grid"><label class="online-field">班級（3 碼，如 701）<input id="pin-class" type="text" inputmode="numeric" maxlength="3" autocomplete="off" placeholder="例：803"></label><label class="online-field">座號（1～45）<input id="pin-seat" type="number" min="1" max="45" autocomplete="off" placeholder="例：12"></label><label class="online-field">自訂 4 碼 PIN<div class="pin-input-wrap"><input id="pin-code" type="password" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="例：2468"><button type="button" id="toggle-pin-vis" class="pin-toggle-btn" aria-pressed="false" aria-label="顯示或隱藏 PIN 碼">顯示</button></div></label></div><p class="online-hint">💡 首次輸入即自動建檔；記住這組「班級＋座號＋4 碼 PIN」，下次換手機或平板也能直接登入續玩。</p><label class="online-field">排行榜暱稱（勿填真實姓名）<input id="pin-nick" type="text" maxlength="16" autocomplete="off" placeholder="例：溪羽神算"></label><div class="online-field">選擇代表英雄<div id="online-hero-grid" class="hero-mini-picker">${heroBadgeOption(selectedHero)}</div></div><button type="button" id="pin-submit-btn" class="primary">3 秒建檔 / 登入</button></div>`
  :`<div class="online-form"><div id="acct-form-error" class="form-error-banner" role="alert" aria-live="assertive" hidden></div><div class="pin-grid"><label class="online-field">班級（3 碼，如 701）<input id="google-class" type="text" inputmode="numeric" maxlength="3" autocomplete="off" placeholder="例：803"></label><label class="online-field">排行榜暱稱<input id="google-nick" type="text" maxlength="16" autocomplete="off" placeholder="例：大溪小太陽"></label></div><div class="online-field">選擇代表英雄<div id="online-hero-grid" class="hero-mini-picker">${heroBadgeOption(selectedHero)}</div></div><button type="button" id="google-submit-btn" class="primary">🔑 使用 Google 帳號一鍵登入</button></div>`;
 panel('加入校園榮譽週榜',`${modeBannerHtml()}${tabsHtml}${formHtml}<p class="privacy-note" style="margin-top:12px">🛡️ 隱私保護：排行榜僅公開「班級代碼＋自訂暱稱」，座號僅本人帳號可見。不登入也能當訪客自由遊玩！</p><button type="button" id="acct-guest-close" class="secondary" style="width:100%;margin-top:10px">${game?'訪客先逛逛':'← 返回遊戲首頁'}</button>`,{eyebrow:googleOn?'DUAL-TRACK SIGN IN':'CLASS PIN SIGN IN',preserveFocus});
 const fieldIdMap={classCode:'pin-class',seatNo:'pin-seat',pin:'pin-code',nickname:'pin-nick'};
 const showAccountFieldError=(message,fields={})=>{
  const errEl=$('acct-form-error');
  if(errEl){errEl.textContent=message;errEl.hidden=false;}
  let firstInvalid=null;
  for(const [k,id]of Object.entries(fieldIdMap)){
   const el=$(id);if(!el)continue;
   const bad=Boolean(fields[k]);
   el.classList.toggle('is-invalid',bad);
   if(bad){el.setAttribute('aria-invalid','true');if(!firstInvalid)firstInvalid=el;}
   else el.removeAttribute('aria-invalid');
  }
  firstInvalid?.focus?.({preventScroll:true});
 };
 for(const id of ['pin-class','pin-seat','pin-code','pin-nick','google-class','google-nick']){
  const el=$(id);
  if(el)el.oninput=()=>{el.classList.remove('is-invalid');el.removeAttribute('aria-invalid');};
 }
 if($('toggle-pin-vis')&&$('pin-code')){
  $('toggle-pin-vis').onclick=()=>{
   const pinInput=$('pin-code'),show=pinInput.type==='password';
   pinInput.type=show?'text':'password';
   $('toggle-pin-vis').textContent=show?'隱藏':'顯示';
   $('toggle-pin-vis').setAttribute('aria-pressed',String(show));
  };
 }
 document.querySelectorAll('[data-acct-tab]').forEach(b=>b.onclick=()=>{const nextTab=b.dataset.acctTab;showAccountModal(nextTab,{preserveFocus:true});document.querySelector(`[data-acct-tab="${nextTab}"]`)?.focus?.({preventScroll:true});});
 document.querySelectorAll('[data-online-hero]').forEach(b=>b.onclick=()=>{selectedHero=b.dataset.onlineHero;document.querySelectorAll('[data-online-hero]').forEach(x=>{const on=x===b;x.classList.toggle('selected',on);x.setAttribute('aria-pressed',String(on));});});
 if($('pin-submit-btn'))$('pin-submit-btn').onclick=async()=>{
  const errEl=$('acct-form-error');if(errEl){errEl.hidden=true;errEl.textContent='';}
  const checked=validateClassPinInput({classCode:$('pin-class').value,seatNo:$('pin-seat').value,pin:$('pin-code').value,nickname:$('pin-nick').value});
  if(!checked.ok){showAccountFieldError(checked.message,checked.fields);notify(checked.message);return;}
  const submitSeq=modalViewSeq;
  $('pin-submit-btn').disabled=true;
  try{
   const prof=await signInWithClassPin({classCode:checked.cls,seatNo:checked.seat,pin:checked.validPin,nickname:checked.nick,heroId:selectedHero});
   await refreshCloudSave();
   renderOnlineHeader();play('correct',settings);spawnParticles(12,{reduced:settings.reduced});
   notify(`🎉 歡迎 ${prof.classCode} 班・${prof.nickname}！快去打今日 3 題快閃拿 🔥 連勝！`);
   if(afterAuthAction){const fn=afterAuthAction;afterAuthAction=null;fn();return;}
   if(submitSeq===modalViewSeq)showAccountModal('pin');
  }catch(err){
   if($('pin-submit-btn'))$('pin-submit-btn').disabled=false;
   if(submitSeq===modalViewSeq)showAccountFieldError(err.message,err.fieldErrors||{});
   notify(err.message);
  }
 };
 if($('google-submit-btn'))$('google-submit-btn').onclick=async()=>{
  const clsEl=$('google-class'),nickEl=$('google-nick');
  const gCls=clsEl?.value?.trim()||'',gNick=nickEl?.value?.trim()||'';
  if(!gCls||!gNick){
   const miss=[];if(!gCls){miss.push('班級');clsEl?.classList.add('is-invalid');clsEl?.setAttribute('aria-invalid','true');}if(!gNick){miss.push('暱稱');nickEl?.classList.add('is-invalid');nickEl?.setAttribute('aria-invalid','true');}
   const msg=`請填寫以下必填欄位：${miss.join('、')}`;
   const errEl=$('acct-form-error');if(errEl){errEl.textContent=msg;errEl.hidden=false;}
   (miss.includes('班級')?clsEl:nickEl)?.focus?.({preventScroll:true});
   notify(msg);return;
  }
  const submitSeq=modalViewSeq;
  $('google-submit-btn').disabled=true;
  try{
   const res=await signInWithGoogle({classCode:gCls,nickname:gNick,heroId:selectedHero});
   if(!res.redirected){await refreshCloudSave();renderOnlineHeader();play('correct',settings);notify(`🎉 Google 帳號已登入：${res.profile.classCode} 班・${res.profile.nickname}！`);if(submitSeq===modalViewSeq)showAccountModal('google');}
  }catch(err){
   if($('google-submit-btn'))$('google-submit-btn').disabled=false;
   const errEl=$('acct-form-error');if(errEl&&submitSeq===modalViewSeq){errEl.textContent=err.message;errEl.hidden=false;}
   notify(err.message);
  }
 };
 $('acct-guest-close').onclick=closeModalOrHome;
}

async function showDailyBlitzModal(){
 if(animating||loadingModal)return;
 const reqSeq=modalViewSeq;
 loadingModal=true;
 let data;
 try{data=await getTodayBlitz();}
 catch(err){notify(err?.message||'無法讀取今日快閃題目，請稍後再試。');return;}
 finally{loadingModal=false;}
 if(animating||reqSeq!==modalViewSeq)return;
 const profile=getProfile();
 if(data.completedRun){
  const pts=data.completedRun.pointsAwarded??data.completedRun.points_awarded??120;
  const coins=data.completedRun.coinsAwarded??data.completedRun.coins_awarded??0;
  const doneDetail=profile
   ?`<span>✅ 今日已完成 3/3 題生活情境打卡，獲得 ＋${pts} 本週榮譽分！</span><span class="streak-chip">🔥 目前連勝 ${profile?.streakDays||1} 天</span>`
   :`<span>✅ 訪客今日已完成 3/3 題快閃打卡（${coins?`本輪獲得 ＋${coins} 金幣・`:''}暫不重複發放同日獎勵）。明天再來挑戰新題目，或立即登入參加班級週榜！</span>`;
  panel('⚡ 今日已完成 3/3 快閃！',`${modeBannerHtml()}<div class="blitz-summary"><b>📅 日期：${data.dateKey}（台北時間）· 今日已完成 3/3</b>${doneDetail}</div><p class="story">每天只需 3 分鐘！明天（台北時間 00:00 後）再回來解鎖全新 3 道校園趣味情境，繼續替 ${profile?`${esc(profile.classCode)} 班`:'校園'} 添光加彩。</p><div class="button-row">${profile?'':'<button id="blitz-completed-login" class="primary">👤 登入班級帳號</button>'}<button id="blitz-to-rank" class="${profile?'primary':'secondary'}">🏆 查看本週班級排行</button><button id="blitz-close" class="secondary">${game?'回到棋盤':'← 返回首頁'}</button></div>`,{eyebrow:'DAILY 3-QUESTION BLITZ'});
  if($('blitz-completed-login'))$('blitz-completed-login').onclick=()=>showAccountModal('pin');
  $('blitz-to-rank').onclick=()=>showLeaderboardModal('class');
  $('blitz-close').onclick=closeModalOrHome;
  return;
 }
 let qIdx=0,firstTryCount=0,hadWrongOnCurrent=false,qOpenedAt=Date.now(),totalElapsedMs=0,submittingBlitz=false;
 const firstTryResults=[];
 function renderQuestion(){
  const q=data.questions[qIdx],choices=[...q.options];
  for(let k=choices.length-1;k>0;k--){const j=randomInt(k+1);[choices[k],choices[j]]=[choices[j],choices[k]];}
  const stepsHtml=`<div class="blitz-progress">${data.questions.map((_,i)=>`<span class="blitz-step ${i<qIdx?'done':i===qIdx?'active':''}"></span>`).join('')}</div>`;
  panel(`⚡ 每日 3 題快閃（${qIdx+1}／3）`,`${stepsHtml}<span class="intro-badge">${esc(data.dateKey)} 全校同題 · ${esc(q.speaker)}</span><p class="story">${esc(q.story)}</p><p class="action-prompt">${esc(q.action)}</p><div id="blitz-options" class="options">${choices.map((o,i)=>`<button type="button" class="option" data-blitz-choice="${i}"><span class="option-number">${i+1}</span><span>${esc(o.text)}</span></button>`).join('')}</div><div id="blitz-feedback" role="status" aria-live="polite"></div><div id="blitz-next-box"></div><p class="fineprint">${profile?`已登入 ${esc(profile.classCode)} 班・${esc(profile.nickname)}，成績將計入本週排行。`:'目前為訪客試玩，答對仍可賺本局金幣並記錄今日進度；登入後可把榮譽分計入班級週榜！'}</p>`,{eyebrow:'DAILY 3-QUESTION BLITZ',locked:true,close:true,variant:'event-challenge'});
  qOpenedAt=Date.now();hadWrongOnCurrent=false;
  document.querySelectorAll('[data-blitz-choice]').forEach(b=>b.onclick=()=>{
   const readMs=Date.now()-qOpenedAt,opt=choices[Number(b.dataset.blitzChoice)],fb=$('blitz-feedback');
   if(readMs<MIN_READ_MS){
    fb.className='blitz-read-nudge';fb.textContent='👀 題目還沒看清楚吧！先讀完故事 1.5 秒再出手，才能拿神算手加成喔～';
    play('retry',settings);return;
   }
   if(opt.good){
    b.classList.add('correct');document.querySelectorAll('[data-blitz-choice]').forEach(btn=>btn.disabled=true);
    totalElapsedMs+=Math.max(MIN_READ_MS,readMs);if(!hadWrongOnCurrent)firstTryCount++;
    firstTryResults[qIdx]=!hadWrongOnCurrent;
    play('correct',settings);spawnParticles(10,{reduced:settings.reduced});
    fb.className='feedback success';fb.textContent=opt.feedback;
    const isLast=qIdx+1>=data.questions.length;
    $('blitz-next-box').innerHTML=`<button id="blitz-next-btn" class="primary" style="margin-top:14px">${isLast?'🎁 領取今日快閃獎勵':'下一題 →'}</button>`;
    $('blitz-next-btn').onclick=async()=>{
     if(!isLast){qIdx++;renderQuestion();return;}
     if(submittingBlitz)return;
     const submitSeq=modalViewSeq;
     submittingBlitz=true;$('blitz-next-btn').disabled=true;
     try{
      const res=await submitDailyBlitz({questionIds:data.questions.map(x=>x.id),firstTryCount,firstTryResults,totalElapsedMs});
      if(game){game.players[game.current].coins+=res.coinsAwarded;save({immediate:true});render();}
      renderOnlineHeader();play('victory',settings);
      if(submitSeq!==modalViewSeq){notify(`⚡ 今日快閃 3/3 完成！＋${res.coinsAwarded} 金幣`);return;}
      spawnParticles(18,{reduced:settings.reduced});pulseScreen('gold',{reduced:settings.reduced});
      spawnFloatText(`⚡ ＋${res.coinsAwarded} 金幣 / ＋${res.pointsAwarded} 週分`,{tone:'gold',reduced:settings.reduced});
      panel('⚡ 今日 3 題快閃過關！',`<div class="blitz-summary"><b>🎉 今日已完成 3/3（一次答對 ${res.firstTryCount}／3 題）</b><span>● 獲得 <b>${res.coinsAwarded}</b> 枚金幣（${game?'已入帳目前棋盤角色':'訪客已完成今日 3/3，登入後可累計個人檔案'}）</span><span>🏆 本次成績 <b>＋${res.pointsAwarded}</b> 本週榮譽分</span>${res.guest?'<span>👤 訪客模式今日 3/3 進度已保存！登入班級帳號即可參加週榜衝榜。</span>':`<span class="streak-chip">🔥 連勝火苗：${res.streakDays} 天${res.usedFreeze?'（☂️ 晴天傘幫你自動補簽保住連勝！）':''}</span>`}</div><div class="button-row">${res.guest?'<button id="blitz-done-login" class="primary">👤 立即登入登記班級</button>':'<button id="blitz-done-rank" class="primary">🏆 查看班級榮譽榜</button>'}<button id="blitz-done-close" class="secondary">${game?'回到校園':'← 返回首頁'}</button></div>`,{eyebrow:'BLITZ COMPLETE',locked:false,close:true});
      if($('blitz-done-login'))$('blitz-done-login').onclick=()=>showAccountModal('pin');
      if($('blitz-done-rank'))$('blitz-done-rank').onclick=()=>showLeaderboardModal('class');
      $('blitz-done-close').onclick=closeModalOrHome;
     }catch(err){lockedModal=false;notify(err.message);closeModalOrHome();}
    };
   }else{
    hadWrongOnCurrent=true;b.classList.add('wrong');fb.className='feedback';fb.textContent=opt.feedback;play('retry',settings);
   }
  });
 }
 renderQuestion();
}

async function showLeaderboardModal(activeTab='class',preloadedBoard=null){
 if(animating)return;
 if(settings.projectorMode&&settings.hideLeaderboard){notify('📽️ 教師投影模式已關閉排行榜顯示，專注課堂合作討論。');return;}
 let board=preloadedBoard;
 if(!board){
  if(loadingModal)return;
  const reqSeq=modalViewSeq;
  loadingModal=true;
  try{board=await fetchLeaderboards();}
  catch(err){notify(err?.message||'排行榜載入失敗，請稍後再試。');return;}
  finally{loadingModal=false;}
  if(animating||reqSeq!==modalViewSeq)return;
 }
 const tabs=[
  {id:'class',label:'🏆 班級榮譽榜'},
  {id:'league',label:'📅 本週小聯盟'},
  {id:'helper',label:'🤝 校園神隊友'},
  {id:'explorer',label:'🗺️ 百景探索榜'},
 ];
 const heroAvatar=id=>`${import.meta.env.BASE_URL}${(HEROES.find(h=>h.id===id)||HEROES[0]).portrait}`;
 const medalFor=rank=>rank>=1&&rank<=3?['🥇','🥈','🥉'][rank-1]:rank;
 let listHtml='';
 if(activeTab==='class'){
  listHtml=board.classBoard.map(c=>`<div class="rank-row ${c.isMyClass?'is-me':''}" data-rank="${c.rank}"><div class="rank-medal">${medalFor(c.rank)}</div><div class="rank-info"><b>${esc(c.classCode)} 班${c.isMyClass?'（你的班級）':''}</b><small>活躍 ${c.activeCount} 人 · 平均 ${c.avgPoints} 分 · 全班地標 ${c.uniqueLandmarks} 種</small></div><div class="rank-score"><strong>${c.honorScore}</strong><span>班級榮譽分</span></div></div>`).join('');
 }else if(activeTab==='league'){
  listHtml=board.leagueBoard.map(r=>`<div class="rank-row ${r.isMe?'is-me':''}" data-rank="${r.rank}"><div class="rank-medal">${medalFor(r.rank)}</div><img class="rank-avatar" src="${heroAvatar(r.heroId)}" alt=""><div class="rank-info"><b>${esc(r.classCode)}・${esc(r.nickname)}${r.isMe?'（你）':''}</b><small>🔥 連勝 ${r.streakDays} 天 · 地標 ${r.landmarkCount ?? r.unlockedLandmarks?.length ?? 0}／5</small></div><div class="rank-score"><strong>${r.weeklyPoints}</strong><span>本週分</span></div></div>`).join('');
 }else if(activeTab==='helper'){
  listHtml=board.helperBoard.map(r=>`<div class="rank-row ${r.isMe?'is-me':''}" data-rank="${r.rank}"><div class="rank-medal">${medalFor(r.rank)}</div><img class="rank-avatar" src="${heroAvatar(r.heroId)}" alt=""><div class="rank-info"><b>${esc(r.classCode)}・${esc(r.nickname)}${r.isMe?'（你）':''}</b><small>大聲公加油 ＋ 3D 地標祝福互動</small></div><div class="rank-score"><strong>${r.helperPoints}</strong><span>神隊友分</span></div></div>`).join('');
 }else{
  listHtml=board.explorerBoard.map(r=>`<div class="rank-row ${r.isMe?'is-me':''}" data-rank="${r.rank}"><div class="rank-medal">${medalFor(r.rank)}</div><img class="rank-avatar" src="${heroAvatar(r.heroId)}" alt=""><div class="rank-info"><b>${esc(r.classCode)}・${esc(r.nickname)}${r.isMe?'（你）':''}</b><small>覆蓋率 ${r.coveragePct}% · 解鎖地標 ${r.landmarkCount}／5</small></div><div class="rank-score"><strong>${r.uniqueCorrectCount}</strong><span>新題正解</span></div></div>`).join('');
 }
 if(!listHtml){
  listHtml=board.fetchError
   ?`<div class="rank-empty">⚠️ 暫時無法連線讀取週榜（${esc(board.fetchError)}），請稍後再試或先遊玩單機棋盤。</div>`
   :'<div class="rank-empty">🌱 本週尚無大於 0 分的上榜紀錄！完成每日「⚡ 快閃 3 題」或校園互動即可搶得頭香！</div>';
 }
 const s=board.myRankSummary;
 const summaryDetail=s?(
  activeTab==='helper'
   ?`神隊友 ${s.helperRank?`第 <b>${s.helperRank}</b> 名`:'<b>尚未上榜</b>'}（${s.helperPoints||0} 分）`
   :activeTab==='explorer'
    ?`百景探索 ${s.explorerRank?`第 <b>${s.explorerRank}</b> 名`:'<b>尚未上榜</b>'}（${s.uniqueCorrectCount||0} 題）`
    :`${s.classRank?`班級第 <b>${s.classRank}</b> 名`:'班級 <b>尚未上榜</b>'} · ${s.leagueRank?`小聯盟第 <b>${s.leagueRank}</b> 名`:'小聯盟 <b>尚未上榜</b>'}（${s.weeklyPoints||0} 分）`
 ):'';
 const summaryHtml=s
  ?`<div class="rank-summary-bar"><span>👤 ${esc(s.classCode)}・${esc(s.nickname)}</span><span>${summaryDetail}</span></div>`
  :`<div class="rank-summary-bar"><span>尚未登入帳號</span><button type="button" id="rank-quick-login" class="secondary">👤 3 秒登入參加週榜</button></div>`;
 panel('🏆 大溪校園榮譽週榜',`${modeBannerHtml()}<div class="rank-countdown"><span>📅 ${esc(board.weekKey)} 賽季</span><span>⏳ ${esc(board.countdown.label)}</span></div>${summaryHtml}<div class="rank-tabs" role="tablist" aria-label="校園榮譽週榜分頁">${tabs.map(t=>`<button type="button" data-rank-tab="${t.id}" role="tab" aria-selected="${activeTab===t.id}" class="${activeTab===t.id?'selected':''}">${t.label}</button>`).join('')}</div><div class="rank-list">${listHtml}</div><div class="button-row" style="margin-top:12px"><button id="rank-go-blitz" class="primary">⚡ 去打每日快閃衝分</button><button id="rank-close" class="secondary">${game?'回到校園':'← 返回首頁'}</button></div>`,{eyebrow:'WEEKLY CLASS & LEAGUE RANKINGS',preserveFocus:Boolean(preloadedBoard)});
 document.querySelectorAll('[data-rank-tab]').forEach(b=>b.onclick=()=>{const nextTab=b.dataset.rankTab;void showLeaderboardModal(nextTab,board);document.querySelector(`[data-rank-tab="${nextTab}"]`)?.focus?.({preventScroll:true});});
 if($('rank-quick-login'))$('rank-quick-login').onclick=()=>showAccountModal('pin');
 $('rank-go-blitz').onclick=()=>showDailyBlitzModal();
 $('rank-close').onclick=closeModalOrHome;
}

function showCreateBattleModal(){
 let durationMinutes=10,maxPlayers=12;
 const prof=getProfile();
 let selectedHero=prof?.heroId||HEROES[0].id;
 function draw(preserveFocus=false,focusSel=null){
  const modeControls=`<div class="online-field">比賽時間（房主可自由設定 3～60 分鐘）<div class="battle-option-grid">${[5,10,15,20].map(m=>`<button type="button" data-dur-preset="${m}" class="${durationMinutes===m?'selected':''}" aria-pressed="${durationMinutes===m}">${m} 分鐘</button>`).join('')}</div><div class="custom-duration-row"><span>自訂分鐘：</span><input id="battle-custom-min" type="number" min="3" max="60" value="${durationMinutes}"><span>分鐘（3～60）</span></div></div><div class="online-field">房間人數上限<div class="battle-option-grid">${[6,12,20,30].map(n=>`<button type="button" data-max-p="${n}" class="${maxPlayers===n?'selected':''}" aria-pressed="${maxPlayers===n}">最多 ${n} 人</button>`).join('')}</div></div>`;
  panel('🏟️ 建立網路多人對戰房',`${modeBannerHtml()}<div class="online-form"><div class="mode-banner local">⏱️ 全班同步限時搶地賽（2～30 人）</div>${modeControls}<div class="online-field">6 大校區分散起點（自動輪流分配給每位進房同學）<div class="spawn-preview-grid">${BATTLE_SPAWNS.map(s=>`<div class="spawn-chip">${esc(s.badge)}</div>`).join('')}</div></div><div class="online-field">選擇我的代表英雄<div class="hero-mini-picker">${heroBadgeOption(selectedHero)}</div></div><button type="button" id="create-room-submit" class="primary">✨ 建立對戰房並產生房號</button><button type="button" id="create-room-back" class="secondary">← 返回首頁</button></div>`,{eyebrow:'ONLINE BATTLE LOBBY SETUP',preserveFocus});
  document.querySelectorAll('[data-dur-preset]').forEach(b=>b.onclick=()=>{durationMinutes=Number(b.dataset.durPreset);draw(true,`[data-dur-preset="${durationMinutes}"]`);});
  if($('battle-custom-min'))$('battle-custom-min').onchange=()=>{durationMinutes=Math.max(3,Math.min(60,Number($('battle-custom-min').value)||10));$('battle-custom-min').value=durationMinutes;document.querySelectorAll('[data-dur-preset]').forEach(x=>{const on=Number(x.dataset.durPreset)===durationMinutes;x.classList.toggle('selected',on);x.setAttribute('aria-pressed',String(on));});};
  document.querySelectorAll('[data-max-p]').forEach(b=>b.onclick=()=>{maxPlayers=Number(b.dataset.maxP);draw(true,`[data-max-p="${maxPlayers}"]`);});
  document.querySelectorAll('[data-online-hero]').forEach(b=>b.onclick=()=>{selectedHero=b.dataset.onlineHero;document.querySelectorAll('[data-online-hero]').forEach(x=>{const on=x===b;x.classList.toggle('selected',on);x.setAttribute('aria-pressed',String(on));});});
  $('create-room-back').onclick=closeModalOrHome;
  $('create-room-submit').onclick=async()=>{
   if($('battle-custom-min'))durationMinutes=Math.max(3,Math.min(60,Number($('battle-custom-min').value)||durationMinutes));
   const submitSeq=modalViewSeq;
   $('create-room-submit').disabled=true;
   try{
    let state=await createBattleRoom({mode:'realtime',maxPlayers,durationMinutes,heroId:selectedHero});
    await configureBattleDuelTiles(state.room.roomCode,duelTileCandidates()).catch(()=>{});
    state=(await getBattleRoomState(state.room.roomCode).catch(()=>null))||state;
    if(submitSeq!==modalViewSeq)return;
    play('correct',settings);showBattleLobbyModal(state);
   }catch(err){if($('create-room-submit'))$('create-room-submit').disabled=false;notify(err.message);}
  };
  if(focusSel)modal.querySelector(focusSel)?.focus?.({preventScroll:true});
 }
 draw();
}

function showJoinBattleModal(prefill=''){
 const prof=getProfile();
 let selectedHero=prof?.heroId||HEROES[0].id;
 panel('🔑 加入網路多人對戰',`${modeBannerHtml()}<div class="online-form"><label class="online-field">輸入 5 碼對戰房號（不分大小寫）<input id="join-room-code" type="text" maxlength="5" style="text-transform:uppercase;letter-spacing:0.18em;font-weight:900;text-align:center;font-size:20px" placeholder="例：8A3K9" value="${esc(normalizeRoomCode(prefill))}"></label><div class="online-field">選擇我的代表英雄<div class="hero-mini-picker">${heroBadgeOption(selectedHero)}</div></div><button type="button" id="join-room-submit" class="primary">🚀 加入房間並分配校園起點</button><button type="button" id="join-room-back" class="secondary">← 返回首頁</button></div>`,{eyebrow:'JOIN MULTIPLAYER BATTLE'});
 document.querySelectorAll('[data-online-hero]').forEach(b=>b.onclick=()=>{selectedHero=b.dataset.onlineHero;document.querySelectorAll('[data-online-hero]').forEach(x=>{const on=x===b;x.classList.toggle('selected',on);x.setAttribute('aria-pressed',String(on));});});
 $('join-room-back').onclick=closeModalOrHome;
 $('join-room-submit').onclick=async()=>{
  const submitSeq=modalViewSeq;
  $('join-room-submit').disabled=true;
  try{
   const state=await joinBattleRoom($('join-room-code').value,{heroId:selectedHero});
   if(submitSeq!==modalViewSeq)return;
   play('correct',settings);
   if(state.room.status==='playing')enterActiveBattle(state);
   else showBattleLobbyModal(state);
  }catch(err){if($('join-room-submit'))$('join-room-submit').disabled=false;notify(err.message);}
 };
}

function showBattleLobbyModal(initialState){
 stopBattleSession();
 let currentState=initialState;
 const code=currentState.room.roomCode,me=getProfile();
 const renderLobby=()=>{
  const {room,players}=currentState,isHost=room.hostUserId===me?.userId;
  const inviteUrl=`${window.location.origin}${window.location.pathname}?room=${code}`;
  const modeDesc=room.mode==='realtime'?`⏱️ 全班同步限時搶地（${room.durationMinutes} 分鐘 · 最多 ${room.maxPlayers} 人）`:`🎲 經典輪流擲骰（${room.maxTurns} 輪 · 最多 ${room.maxPlayers} 人）`;
  const rosterHtml=players.map(pl=>{
   const h=HEROES.find(x=>x.id===pl.heroId)||HEROES[0],isMe=pl.userId===me?.userId;
   return `<div class="lobby-member ${isMe?'is-me':''}"><img src="${import.meta.env.BASE_URL}${h.portrait}" alt="${h.name}"><div class="lobby-member-info"><b>${esc(pl.classCode)}・${esc(pl.nickname)}${pl.userId===room.hostUserId?' 👑 房主':''}${isMe?'（你）':''}</b><small>${esc(h.name)} · 起點：${esc(pl.spawnBadge)} ${esc(pl.spawnName)}</small></div></div>`;
  }).join('');
  const tileTags=room.duelTiles
   ?`<div class="lobby-duel-pills"><span>⚔️ 不打不相識 · 第 ${room.duelTiles.duel+1} 格</span><span>⚑ 拔河比賽 · 第 ${room.duelTiles.tug+1} 格</span><span>▰ 坦克大戰 · 第 ${room.duelTiles.tank+1} 格</span></div>`:'';
  const minigameNotice=room.mode==='realtime'?`<div class="mode-banner local is-duel-tiles"><span>🎲 本局隨機分布 3 款對決攤位</span><small>⚔️ 不打不相識、⚑ 校園拔河、▰ 坦克大戰各隨機 1 格；踩中直接開戰（勝者 ＋30 金幣）</small>${tileTags}</div>`:'';
  panel(`對戰等候室 · ${players.length}／${room.maxPlayers} 人`, `${modeBannerHtml()}<div class="room-code-banner"><div><small style="display:block;font-weight:800;color:#47688a">分享 5 碼房號給同學</small><div id="lobby-room-code" class="room-code-big">${code}</div></div><button type="button" id="lobby-copy-link" class="secondary">📋 複製邀請連結</button></div><div class="mode-banner local"><span>${modeDesc}</span><small>開局分散 6 校區</small></div>${minigameNotice}<div id="lobby-players-list" class="lobby-roster">${rosterHtml}</div><div class="online-field">快速切換代表英雄<div class="hero-mini-picker">${heroBadgeOption(players.find(p=>p.userId===me?.userId)?.heroId||HEROES[0].id)}</div></div><div class="button-row" style="margin-top:12px">${isHost?'<button type="button" id="lobby-start-btn" class="primary">🚀 全員出發，開始對戰！</button>':'<button type="button" class="secondary" disabled>⏳ 等待房主按下開始對戰…</button>'}<button type="button" id="lobby-leave-btn" class="secondary">← 離開房間</button></div>`,{eyebrow:'BATTLE ROOM LOBBY',locked:true,close:false});
  $('lobby-copy-link').onclick=()=>{navigator.clipboard?.writeText(inviteUrl).then(()=>notify(`已複製房號 ${code} 邀請連結！`),()=>notify(`房號：${code}`));};
  document.querySelectorAll('[data-online-hero]').forEach(b=>b.onclick=async()=>{
   try{currentState=await updateLobbyHero(code,b.dataset.onlineHero);renderLobby();}catch(err){notify(err.message);}
  });
  if($('lobby-start-btn'))$('lobby-start-btn').onclick=async()=>{
   $('lobby-start-btn').disabled=true;
   try{if(currentState.room.mode==='realtime'&&!currentState.room.duelTiles)await configureBattleDuelTiles(code,duelTileCandidates());const next=await startBattleRoom(code);enterActiveBattle(next);}catch(err){if($('lobby-start-btn'))$('lobby-start-btn').disabled=false;notify(err.message);}
  };
  $('lobby-leave-btn').onclick=async()=>{stopBattleSession();await leaveBattleRoom(code);setup();};
 };
 const lobbySig=st=>`${st.room.status}|${st.room.hostUserId}|${st.room.duelTiles?`${st.room.duelTiles.duel},${st.room.duelTiles.tug},${st.room.duelTiles.tank}`:''}|${st.players.map(p=>`${p.userId}:${p.heroId}:${p.seatIndex}`).join(',')}`;
 let lastLobbySig=lobbySig(currentState);
 renderLobby();
 activeBattleSub=subscribeBattleRoom(code,{
  onStateRefresh:st=>{
   currentState=st;
   if(st.room.status==='playing'){enterActiveBattle(st);return;}
   const sig=lobbySig(st);
   if(st.room.status==='lobby'&&sig!==lastLobbySig){lastLobbySig=sig;renderLobby();}
  },
 });
}

function applyRemoteBattlePlayers(remotePlayers,engineMode,myIdx){
 if(!game||!Array.isArray(remotePlayers))return;
 const meUid=getProfile()?.userId;
 let added=false;
 for(const rp of remotePlayers){
  let lp=game.players.find(pl=>(rp.userId&&pl.userId===rp.userId)||(Number.isInteger(rp.seatIndex)&&pl.id===rp.seatIndex));
  if(!lp){
   const nextId=game.players.length;
   lp={...game.players[0],id:nextId,userId:rp.userId,classCode:rp.classCode,name:rp.nickname,heroId:rp.heroId,spawnId:rp.spawnId,spawnTile:rp.spawnTile,position:rp.position,coins:rp.coins,receivedCoins:rp.receivedCoins||0,stars:rp.stars,laps:rp.laps,helperCount:rp.helperCount,items:[],landmarkCards:[],unlockedLandmarks:Array.isArray(rp.unlockedLandmarks)?[...rp.unlockedLandmarks]:[],completed:[],visited:[],completedBranches:{},activeBranch:null,effects:{shield:false,doubleReward:false},playedMinigames:[],shopBoughtTurn:0,starDomeBonusEarned:0,balloonBonusTurn:0,trackComplete:false};
   game.players.push(lp);
   added=true;
  }
  const resolvedIdx=lp.id;
  const resolvedLocalIdx=meUid?game.players.findIndex(pl=>pl.userId===meUid):myIdx;
  if(resolvedLocalIdx>=0)game.localIndex=resolvedLocalIdx;
  const isLocalControlled=(engineMode==='battle-realtime'&&resolvedIdx===(game.localIndex??myIdx))||(engineMode==='battle-turn'&&resolvedIdx===game.current&&isMyBattleTurn());
  if(!isLocalControlled){
   lp.position=rp.position;lp.coins=rp.coins;lp.stars=rp.stars;lp.laps=rp.laps;lp.helperCount=rp.helperCount;
   if(Array.isArray(rp.unlockedLandmarks))lp.unlockedLandmarks=[...rp.unlockedLandmarks];
   lp.receivedCoins=Math.max(lp.receivedCoins||0,rp.receivedCoins||0);
  }else{
   const remoteReceived=Math.max(0,Number(rp.receivedCoins)||0);
   const prevReceived=Math.max(0,Number(lp.receivedCoins)||0);
   if(remoteReceived>prevReceived){
    const delta=remoteReceived-prevReceived;
    lp.receivedCoins=remoteReceived;
    lp.coins+=delta;
    notify(`💰 收到夥伴支付／分享金幣 ＋${delta}！`);
    spawnFloatText(`💰 ＋${delta} 🪙`,{tone:'gold',reduced:settings.reduced});
    if(game.phase!=='finished')void syncLocalBattlePlayer()?.catch?.(()=>null);
   }
  }
 }
 if(added&&cachedBattleRoom){
  applyRemoteBattleProperties(cachedBattleRoom.properties);
  applyRemoteBattleBooths(cachedBattleRoom.booths);
 }
}
async function finalizeAndShowBattleResults(latestState=null){
 if(!game)return;
 const code=game.roomCode;
 const engineMode=game.mode;
 const myIdx=game.localIndex??0;
 battleFinishing=true;
 clearInterval(battleTimerHandle);battleTimerHandle=null;
 let snapshot=latestState?.players?latestState:null;
 if(!snapshot&&code){
  snapshot=await getBattleRoomState(code).catch(()=>null);
 }
 if(!game||game.roomCode!==code)return;
 if(snapshot?.room){
  cachedBattleRoom=snapshot.room;
  applyRemoteBattleProperties(snapshot.room.properties);
  applyRemoteBattleBooths(snapshot.room.booths);
  mergeSharedRecentQuestions(game,snapshot.room.recentQuestions);
 }
 if(snapshot?.players){
  applyRemoteBattlePlayers(snapshot.players,engineMode,myIdx);
 }
 game.phase='finished';
 render();
 showBattleResultsModal();
}
function enterActiveBattle(state){
 stopBattleSession();
 const {room,players}=state,me=getProfile();
 const myIdx=Math.max(0,players.findIndex(p=>p.userId===me?.userId));
 const engineMode=room.mode==='turn'?'battle-turn':'battle-realtime';
 game=createBattleGame({
  mode:engineMode,
  players:toBattleGamePlayers(players),
  maxTurns:room.maxTurns,
  durationMinutes:room.durationMinutes,
  roomCode:room.roomCode,
  endsAt:room.endsAt,
  minigameIds:room.minigameIds,
  duelTiles:room.duelTiles,
  localIndex:myIdx,
 });
 cachedBattleRoom=room;
 game.turn=room.turnNumber||1;
 if(engineMode==='battle-turn')game.current=Math.max(0,Math.min(room.currentTurnIndex||0,game.players.length-1));
 applyRemoteBattleProperties(room.properties);
 applyRemoteBattleBooths(room.booths);
 mergeSharedRecentQuestions(game,room.recentQuestions);
 fullscreen();startMusic(settings);runId++;modal.close();render();scene?.setMode('follow',true);say('turn');
 scene?.setDuelTiles?.(game.duelTiles);
 handleRaceState(room,players);
 checkRoomDuel(room);
 const mySpawn=BATTLE_SPAWNS.find(s=>s.id===game.players[myIdx]?.spawnId);
 notify(`🚀 對戰開始！你的起點在「${mySpawn?.name||'校園大門'}」！`);

 activeBattleSub=subscribeBattleRoom(room.roomCode,{
  onRoomUpdate:nextRoom=>{
   if(!game||game.roomCode!==nextRoom.roomCode)return;
   cachedBattleRoom=nextRoom;
   if(game.mode==='battle-realtime'){game.endsAt=nextRoom.endsAt;if(nextRoom.duelTiles){game.duelTiles=nextRoom.duelTiles;scene?.setDuelTiles?.(game.duelTiles);}}
   applyRemoteBattleProperties(nextRoom.properties);
   applyRemoteBattleBooths(nextRoom.booths);
   mergeSharedRecentQuestions(game,nextRoom.recentQuestions);
   handleRaceState(nextRoom);
   checkRoomDuel(nextRoom);
   if(nextRoom.status==='finished'&&!battleFinishing){void finalizeAndShowBattleResults();return;}
   if(engineMode==='battle-turn'&&nextRoom.turnNumber>game.turn&&!animating){
    game.turn=nextRoom.turnNumber;
    game.current=Math.max(0,Math.min(nextRoom.currentTurnIndex||0,game.players.length-1));
    game.diceCount=1;game.diceValues=[1];game.dice=1;game.remaining=0;
    game.phase='roll';
   }
   render();
  },
  onStateRefresh:st=>{
   if(!game||game.roomCode!==st.room.roomCode)return;
   cachedBattleRoom=st.room;
   if(game.mode==='battle-realtime'){game.endsAt=st.room.endsAt;if(st.room.duelTiles){game.duelTiles=st.room.duelTiles;scene?.setDuelTiles?.(game.duelTiles);}}
   applyRemoteBattleProperties(st.room.properties);
   applyRemoteBattleBooths(st.room.booths);
   mergeSharedRecentQuestions(game,st.room.recentQuestions);
   applyRemoteBattlePlayers(st.players,engineMode,myIdx);
   handleRaceState(st.room,st.players);
   checkRoomDuel(st.room);
   if(st.room.status==='finished'&&!battleFinishing){void finalizeAndShowBattleResults(st);return;}
   if(engineMode==='battle-turn'&&st.room.turnNumber>game.turn&&!animating){
    game.turn=st.room.turnNumber;
    game.current=Math.max(0,Math.min(st.room.currentTurnIndex||0,game.players.length-1));
    game.diceCount=1;game.diceValues=[1];game.dice=1;game.remaining=0;
    game.phase='roll';
   }
   render();
  },
 });

 battleTimerHandle=setInterval(()=>{
  if(!isBattleMode()||!game){clearInterval(battleTimerHandle);return;}
  updateBattleHud();
  if(cachedBattleRoom?.raceState?.status==='running'||cachedBattleRoom?.duelStatus==='playing')return;
  if(game.mode==='battle-realtime'&&game.endsAt&&Date.now()>=new Date(game.endsAt).getTime()&&!battleFinishing){
   battleFinishing=true;
   void Promise.resolve(syncLocalBattlePlayer()).catch(()=>null)
    .then(()=>finishBattleRoom(game.roomCode))
    .then(st=>{if(game)return finalizeAndShowBattleResults(st);})
    .catch(()=>{battleFinishing=false;});
  }else if(game.mode==='battle-turn'&&cachedBattleRoom?.turnDeadline&&Date.now()-new Date(cachedBattleRoom.turnDeadline).getTime()>2000&&!animating){
   const nextIdx=(game.current+1)%game.players.length;
   void advanceBattleTurn(game.roomCode,cachedBattleRoom.turnNumber||game.turn,nextIdx,{text:`⏱️ ${game.players[game.current].name} 回合逾時自動交棒`});
  }
 },1000);
}

function showEndBattleConfirm(){
 if(!canHostFinishBattle()){notify('只有目前對戰的房主能結束本場。');return;}
 const code=game.roomCode;
 panel('確定結束本場對戰？',`<p>房號 <b>${esc(code)}</b> 將立即依目前成績結算，所有玩家都會看見最終結果。</p><p class="fineprint">如果只是想離開畫面，請到「設定與存檔」選擇「離開對戰畫面」。</p><div class="button-row"><button type="button" id="confirm-end-battle" class="end-battle-action">確認結束並結算</button><button type="button" id="cancel-end-battle" class="secondary">繼續對戰</button></div>`,{eyebrow:'BATTLE HOST CONTROL'});
 $('cancel-end-battle').onclick=()=>modal.close();
 $('confirm-end-battle').onclick=async()=>{
  if(!canHostFinishBattle()){notify('房間狀態已更新，請重新查看戰況。');return;}
  const button=$('confirm-end-battle');
  button.disabled=true;
  battleFinishing=true;
  try{
   await Promise.resolve(syncLocalBattlePlayer()).catch(()=>null);
   const state=await finishBattleRoom(code);
   if(game?.roomCode!==code)return;
   await finalizeAndShowBattleResults(state);
  }catch(err){
   battleFinishing=false;
   if(button.isConnected)button.disabled=false;
   notify(err?.message||'結束對戰失敗，請稍後再試。');
  }
 };
}

function showBattleStandingsModal(){
 if(!game)return;
 const rows=computeBattleScores(game),meId=game.localIndex??0;
 const listHtml=rows.map(r=>{
  const h=HEROES.find(x=>x.id===r.heroId)||HEROES[0],isMe=r.id===meId;
  return `<div class="rank-row ${isMe?'is-me':''}" data-rank="${r.rank}"><div class="rank-medal">${r.rank<=3?['🥇','🥈','🥉'][r.rank-1]:r.rank}</div><img class="rank-avatar" src="${import.meta.env.BASE_URL}${h.portrait}" alt=""><div class="rank-info"><b>${r.classCode?`${esc(r.classCode)}・`:''}${esc(r.name)}${isMe?'（你）':''}</b><small>✦ ${r.stars} 星 · 🏫 ${r.ownedRooms} 教室 · 🏪 ${r.ownedBooths||0} 攤位 · 🏛️ ${r.landmarkCount} 地標 · 💰 ${r.coins}</small></div><div class="rank-score"><strong>${r.score}</strong><span>對戰分</span></div></div>`;
 }).join('');
 panel('📊 即時對戰戰況',`<p>房號 <b>${esc(game.roomCode)}</b> · 計分公式：行動星 ×40 ＋ 教室 ×50 ＋ 布置 ×20 ＋ 地標 ×35 ＋ 攤位 ×25 ＋ 攤位等級 ×20 ＋ 神隊友 ×20 ＋ 繞圈 ×45 ＋ 金幣／20。</p><div class="rank-list">${listHtml}</div><div class="button-row" style="margin-top:12px"><button type="button" id="standings-close" class="primary">回到對戰棋盤</button></div>`,{eyebrow:'LIVE BATTLE STANDINGS'});
 $('standings-close').onclick=()=>modal.close();
}

function showBattleResultsModal(){
 if(!game)return;
 battleFinishing=true;
 clearInterval(battleTimerHandle);battleTimerHandle=null;
 const rows=computeBattleScores(game),meIdx=game.localIndex??0,myRank=rows.find(r=>r.id===meIdx)?.rank||1;
 const bonusPts=Math.max(30,90-myRank*10);
 if(game.ranked!==false&&!game._battleAwarded){
  game._battleAwarded=true;
  void recordBoardActivityRanked({pointsDelta:bonusPts,helperDelta:game.players[meIdx]?.helperCount||0,unlockedLandmarks:game.players[meIdx]?.unlockedLandmarks||[]});
 }
 const listHtml=rows.map(r=>{
  const h=HEROES.find(x=>x.id===r.heroId)||HEROES[0],isMe=r.id===meIdx;
  return `<div class="rank-row ${isMe?'is-me':''}" data-rank="${r.rank}"><div class="rank-medal">${r.rank<=3?['🥇','🥈','🥉'][r.rank-1]:r.rank}</div><img class="rank-avatar" src="${import.meta.env.BASE_URL}${h.portrait}" alt=""><div class="rank-info"><b>${r.classCode?`${esc(r.classCode)}・`:''}${esc(r.name)}${isMe?'（你）':''}</b><small>✦ ${r.stars} 星 · 🏫 ${r.ownedRooms} 教室 · 🏪 ${r.ownedBooths||0} 攤位 · 🏛️ ${r.landmarkCount} 地標 · 繞 ${r.laps} 圈</small></div><div class="rank-score"><strong>${r.score}</strong><span>總分</span></div></div>`;
 }).join('');
 panel('🏆 校園對戰結算頒獎臺',`<div class="blitz-summary"><b>🎉 你獲得第 ${myRank} 名！（本場榮譽加成 ＋${bonusPts} 週榜分）</b><span>房號 ${esc(game.roomCode)} · 感謝全場夥伴一起把校園點亮！</span></div><div class="rank-list">${listHtml}</div><div class="button-row" style="margin-top:12px"><button type="button" id="battle-to-rank" class="primary">🏆 查看全校週榜</button><button type="button" id="battle-back-home" class="secondary">回到大廳首頁</button></div>`,{eyebrow:'BATTLE RESULTS PODIUM',locked:false,close:true});
 $('battle-to-rank').onclick=()=>{stopBattleSession();game=null;render();showLeaderboardModal('class');};
 $('battle-back-home').onclick=()=>{stopBattleSession();game=null;render();setup();};
}

$('roll-btn').onclick=takeTurn;$('bag-btn').onclick=()=>showBag('bag');$('build-btn').onclick=()=>{if(!game||animating)return;const pos=game.players[game.current].position,rid=ROUTE[pos]?.roomId;if(rid)showLand(rid);else showBoothModal(pos);};
$('rescue-btn').onclick=rescueGame;
if($('projector-btn'))$('projector-btn').onclick=()=>{settings.projectorMode=!settings.projectorMode;saveSettings();notify(settings.projectorMode?'📽️ 已開啟教師投影模式（大字＋隱藏排行＋暫停／跳題控場列）。':'已關閉教師投影模式。');};
if($('proj-pause-btn'))$('proj-pause-btn').onclick=openDiscussionPauseModal;
if($('proj-skip-btn'))$('proj-skip-btn').onclick=handleTeacherSkipQuestion;
if($('proj-rank-toggle-btn'))$('proj-rank-toggle-btn').onclick=()=>{settings.hideLeaderboard=!settings.hideLeaderboard;saveSettings();notify(settings.hideLeaderboard?'🙈 投影時已隱藏排行榜。':'👁️ 投影時恢復顯示排行榜按鈕。');};
if($('proj-export-btn'))$('proj-export-btn').onclick=exportLearning;
if($('proj-exit-btn'))$('proj-exit-btn').onclick=()=>{settings.projectorMode=false;saveSettings();notify('已關閉教師投影模式。');};
if($('skip-move-btn'))$('skip-move-btn').onclick=()=>{skipMoveAnim=true;$('skip-move-btn').disabled=true;};
document.querySelectorAll('[data-move-speed]').forEach(b=>b.onclick=()=>{settings.moveSpeed=b.dataset.moveSpeed;saveSettings();play('click',settings);notify({normal:'走格速度：一般（0.3 秒／格）',fast:'⚡ 走格速度：2× 加速（0.1 秒／格）',instant:'⏩ 已切換為「略過移動動畫」模式！'}[settings.moveSpeed]);});
$('account-btn').onclick=()=>showAccountModal('pin');
$('blitz-btn').onclick=()=>showDailyBlitzModal();
$('rank-btn').onclick=()=>showLeaderboardModal('class');
$('guide-btn').onclick=showGuide;$('atlas-btn').onclick=showAtlas;$('settings-btn').onclick=showSettings;$('learning-btn').onclick=showLearning;$('history-btn').onclick=showHistory;
$('end-battle-btn').onclick=showEndBattleConfirm;
$('journey-btn').onclick=()=>setJourneyOpen($('journey-drawer').hidden);$('journey-close').onclick=()=>{setJourneyOpen(false);$('journey-btn').focus();};
$('board').addEventListener('pointerdown',()=>setJourneyOpen(false));document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!modal.open)setJourneyOpen(false);});
$('sound-btn').onclick=()=>{settings.muted=!settings.muted;saveSettings();if(settings.muted)duelAudio.cancel();else{startMusic(settings);play('click',settings);}};
$('zoom-in').onclick=()=>scene?.zoom(.2);$('zoom-out').onclick=()=>scene?.zoom(-.2);$('home-view').onclick=()=>game?scene?.neighborhood():scene?.home();$('focus-btn').onclick=()=>{if(game)scene?.setMode('follow',true);else notify('開始旅程後，就能跟上本回合角色。');};
$('properties-btn').onclick=showProperties;$('minimap').onclick=()=>scene?.home();$('fullscreen-btn').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});else fullscreen();};
$('board').addEventListener('viewchange',e=>{$('view-label').textContent=e.detail==='follow'?'第三人稱・跟隨本回合角色':'街區鳥瞰・小地圖查看全校';$('focus-btn').classList.toggle('selected',e.detail==='follow');$('home-view').classList.toggle('selected',e.detail==='bird');});
document.querySelectorAll('[data-dice-count]').forEach(b=>b.onclick=()=>{if(animating)return;if(!game){notify('選角開始後，可在每回合擲骰前選擇骰子顆數。');return;}try{setDiceCount(game,Number(b.dataset.diceCount));save();render();play('click',settings);}catch(e){notify(e.message);}});
document.addEventListener('fullscreenchange',()=>{$('fullscreen-btn').textContent=document.fullscreenElement?'退出全螢幕':'全螢幕';});
window.addEventListener('pagehide',e=>{save({immediate:true});void flushCloudSaveNow();if(!e.persisted){stopBattleSession();diceStage.dispose();scene?.dispose();}});
renderOnlineHeader();
const inviteRoomCode=normalizeRoomCode(new URLSearchParams(window.location.search).get('room')||'');
void initOnline().then(async res=>{
 if(res.authError)notify(`登入通知：${res.authError}`);
 await refreshCloudSave();
 renderOnlineHeader();
 if(!game&&inviteRoomCode.length===5&&modal.open&&modal.classList.contains('home-dialog')){
  requireBattleAuth(()=>showJoinBattleModal(inviteRoomCode));
  return;
 }
 if(!game&&!homeFormTouched&&(getProfile()||cloudSaveInfo?.game)&&modal.open&&modal.classList.contains('home-dialog'))setup(homeViewMode);
 else if(modal.open&&$('pin-submit-btn')&&isGoogleAuthEnabled()&&!document.querySelector('[data-acct-tab="google"]')){
  const hasDraftInput=['pin-class','pin-seat','pin-code','pin-nick'].some(id=>Boolean($(id)?.value?.trim()));
  if(!hasDraftInput&&!document.activeElement?.closest?.('.online-form'))showAccountModal('pin');
 }
});
setup();render();
document.documentElement.classList.remove('booting');
