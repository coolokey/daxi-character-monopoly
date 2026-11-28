import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
test('nine licensed Casper clips match their recorded sources and hashes',()=>{
 const manifest=JSON.parse(fs.readFileSync('public/audio/casper/manifest.json','utf8'));
 assert.equal(manifest.clips.length,9);
 assert.equal(new Set(manifest.clips.map(c=>c.event)).size,9);
 for(const clip of manifest.clips){
  const bytes=fs.readFileSync('public/'+clip.file);
  assert.equal(bytes.length,clip.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),clip.sha256);
  assert.ok(clip.duration>0);assert.match(clip.sourceURL,/^https:\/\/www\.casper\.tw\/sound-effects\//);assert.equal(clip.licenseURL,manifest.licenseURL);
 }
 assert.match(fs.readFileSync('public/audio/casper/NOTICE.md','utf8'),/Powered by Stability AI/);
});
