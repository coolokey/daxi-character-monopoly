import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DUEL_MODES, modeForMatch, tugPosition, buildMiniArena } from '../src/duel/modes.js';

test('同房固定玩法、重新讀取及不同座位一致，三玩法均可抽到', () => {
  const sampled = new Set();
  for (let n=0; n<100; n++) {
    const id = `00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
    assert.equal(modeForMatch(id), modeForMatch(JSON.parse(JSON.stringify(id))));
    sampled.add(modeForMatch(id));
  }
  assert.deepEqual([...sampled].sort(), Object.keys(DUEL_MODES).sort());
  assert.equal(modeForMatch(null), 'duel');
});
test('拔河旗標朝得分高者移動、平手回中線且不超出舞台', () => {
  assert.equal(tugPosition([0,0]),0);
  assert.equal(tugPosition([2,2]),0);
  assert.equal(tugPosition([3,1]),-10);
  assert.equal(tugPosition([1,3]),10);
  assert.equal(tugPosition([100,0]),-25);
});
test('新玩法容忍未加入空席，使用伺服器的盾值／分數，名稱安全跳脫', () => {
  const heroes = [{ id:'hero',name:'測試',color:'#ffab44',portrait:'test.webp' }];
  const state = {challenger:{id:'a',hero:'hero',name:'<img onerror=alert(1)>'},opponent:null,scores:[2,0],health:[50,30]};
  const tank = buildMiniArena('tank',state,null,'./',heroes,'https://example.org/scene.webp');
  assert.ok(tank.includes('等待加入'));
  assert.ok(tank.includes('&lt;img onerror=alert(1)&gt;'));
  assert.ok(tank.includes('30 盾值'));
  assert.ok(!tank.includes('tank-shot'));
});
test('拔河及坦克所有事件皆有非空原創音檔', () => {
  for (const name of ['tug-start','tug-pull','tug-win','tank-start','tank-fire','tank-hit','tank-win']) {
    const data=fs.readFileSync(`public/audio/duel/${name}.wav`);
    assert.equal(data.subarray(0,4).toString(),'RIFF');
    assert.ok(data.length>5000);
  }
});
