import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {AudioEngine} from '../dist/audio.js';

function fixture(t) {
  const original = {fetch: globalThis.fetch, document: globalThis.document};
  const mixer = new AudioEngine();
  const sources = [];
  const requests = [];
  const played = [];
  const node = () => ({
    gain: {setTargetAtTime(v) { this.value = v; }},
    connect(bus) { this.bus = bus; },
    disconnect() { this.bus = null; }
  });
  globalThis.document = { hidden: false };
  globalThis.fetch = async (url, options) => {
    requests.push({url, ...options});
    return {ok: true, arrayBuffer: async () => new ArrayBuffer(16)};
  };
  mixer.context = {
    state: 'running', currentTime: 1, createGain: node,
    async decodeAudioData() { return { duration: 100 }; },
    createBufferSource() {
      const source = {
        ...node(),
        start(time, offset) { this.started = {time, offset}; },
        stop(time) { this.stopped = time; },
      };
      sources.push(source);
      return source;
    },
    async suspend() { this.state = 'suspended'; },
    async resume() { this.state = 'running'; },
  };
  mixer.musicBus = node();
  mixer.playBeat = track => played.push(track);
  t.after(() => {
    mixer.stopTrack();
    Object.assign(globalThis, original);
  });
  return {mixer, requests, sources, played};
}
const settle = () => new Promise(resolve => setImmediate(resolve));

test('the stage requests only its own local song, loops in the music mix, and stops on exit', async t => {
  const {mixer, requests, sources, played} = fixture(t);
  mixer.music('menu');
  mixer.music('select');
  assert.equal(requests.length, 0);
  assert.equal(played.length, 2);
  for (const [i, [file, frames]] of [
    ['hard-battle-2', 3931200], ['heavy-battle-2', 3661492], ['hard-battle-1', 3984565],
  ].entries()) {
    mixer.music('arena' + i);
    await settle();
    assert.equal(requests.length, i + 1);
    const {url} = requests[i];
    assert.equal(url.href, new URL('../dist/assets/music/' + file + '.mp3', import.meta.url).href);
    const mp3 = await readFile(url);
    assert.equal(mp3.toString('ascii', 0, 3), 'ID3');
    assert.ok(mp3.length > 1_000_000 && mp3.length < 2_000_000);
    const s = sources[i];
    assert.equal(s.loop, true);
    assert.equal(s.loopStart, 0.1);
    assert.equal(s.loopEnd, 0.1 + frames / 44100);
    assert.equal(s.started.offset, s.loopStart);
    assert.equal(s.bus.bus, mixer.musicBus);
    assert.equal(mixer.timer, null);
    mixer.music('arena' + i);
    assert.equal(sources.length, i + 1);
    mixer.music('off');
    assert.ok(s.stopped >= mixer.context.currentTime);
    assert.equal(mixer.fightBuffer, null);
  }
});

test('a stale decode never plays over the newly selected stage', async t => {
  const {mixer, requests, sources} = fixture(t);
  let finishDecode;
  mixer.context.decodeAudioData = () => new Promise(resolve => { finishDecode = resolve; });
  mixer.music('arena0');
  await settle();
  mixer.context.decodeAudioData = async () => ({ duration: 100, tag: 'Ember' });
  mixer.music('arena1');
  await settle();
  assert.equal(requests[0].signal.aborted, true);
  finishDecode({duration: 100, tag: 'Neon'});
  await settle();
  assert.equal(sources.length, 1);
  assert.equal(mixer.fightBuffer.tag, 'Ember');
});

test('returning to a tab resumes at the same position without another download', async t => {
  const {mixer, sources, requests} = fixture(t);
  mixer.music('arena0');
  await settle();
  mixer.context.currentTime += 7;
  document.hidden = true;
  mixer.onVisibility();
  await settle();
  document.hidden = false;
  mixer.onVisibility();
  await settle();
  assert.equal(sources.length, 2);
  assert.equal(sources[1].started.offset, sources[0].loopStart + 7);
  assert.equal(requests.length, 1);
});

test('missing or truncated music uses the procedural fallback, not an empty arena', async t => {
  const {mixer, sources, played} = fixture(t);
  mixer.context.decodeAudioData = async () => ({duration: 1});
  mixer.music('arena1');
  await settle();
  globalThis.fetch = async () => ({ok: false});
  mixer.music('arena2');
  await settle();
  assert.equal(played.length, 2);
  assert.equal(sources.length, 0);
});
