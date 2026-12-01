import { createRaceScene } from './race-scene.js';

const escapeHtml = value => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]));

export function createRaceView(players, myUserId, onAnswer, onReturn, reducedMotion=false) {
  const root=document.createElement('section');root.id='race-overlay';root.setAttribute('aria-label','校園搞笑障礙賽');
  root.innerHTML=`<div class="race-head"><div><small>校園品德大富翁・全員競速</small><h2>香蕉皮亂入！搞笑障礙賽</h2></div><strong id="race-state-label">答對前進 2 格・先到終點就贏</strong></div><div class="race-stage"><canvas id="race-canvas" aria-label="3D 搞笑障礙賽跑道"></canvas></div><div class="race-panel"><div id="race-standings" class="race-standings"></div><div class="race-question"><h3 id="race-prompt">準備好回答品德情境題！</h3><div id="race-choices" class="race-choices"></div><div id="race-feedback" class="race-feedback" role="status" aria-live="polite"></div></div></div>`;
  document.body.append(root);
  const scene=createRaceScene(root.querySelector('canvas'),players,reducedMotion);
  let currentQuestion=null,finished=false;
  root.querySelector('#race-choices').addEventListener('click',event=>{
    const button=event.target.closest('[data-race-choice]');
    if(!button||!currentQuestion||finished)return;
    root.querySelectorAll('[data-race-choice]').forEach(b=>b.disabled=true);
    onAnswer(currentQuestion.id,Number(button.dataset.raceChoice));
  });
  return {
    update(state){
      scene.update(state.progress);
      root.querySelector('#race-standings').innerHTML=players.map(p=>{
        const step=Number(state.progress?.[p.userId]?.step)||0;
        return `<span class="race-chip ${p.userId===myUserId?'is-me':''}">${escapeHtml(p.nickname)}　<b>${step}／10</b></span>`;
      }).join('');
      if(state.status==='finished'&&!finished){
        finished=true;currentQuestion=null;
        const winner=players.find(p=>p.userId===state.winner);
        const award=myUserId===state.winner?60:myUserId===state.runnerUp?30:state.roster?.includes(myUserId)?20:0;
        root.querySelector('#race-state-label').textContent=`${winner?.nickname||'選手'} 衝線！`;
        root.querySelector('#race-prompt').textContent='頒獎時間！香蕉皮也要替大家鼓掌。';
        root.querySelector('#race-feedback').textContent=award?`你獲得 ${award} 金幣！冠軍 60、第二名 30、其他參賽者 20。`:'本場以觀眾身分替選手加油。';
        root.querySelector('#race-choices').innerHTML='<button type="button" class="race-return">回到校園棋盤</button>';
        root.querySelector('.race-return').onclick=onReturn;
      }
    },
    showQuestion(question){
      if(finished)return;currentQuestion=question;
      root.querySelector('#race-prompt').textContent=question.prompt;
      root.querySelector('#race-choices').innerHTML=question.choices.map((choice,i)=>`<button type="button" data-race-choice="${i}">${escapeHtml(choice)}</button>`).join('');
    },
    feedback(message){root.querySelector('#race-feedback').textContent=message;},
    stumble(){scene.stumble(myUserId);},
    dispose(){scene.dispose();root.remove();},
  };
}
