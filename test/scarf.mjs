import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleScarf} from '../dist/scarf.js';

const at = (f, frame) => sampleScarf(f.id, f, f.t || 0, frame / 60);
const tipY = shape => shape[0].at(-1).y;
const link = (a, b) => Math.hypot(b.x-a.x, b.y-a.y);

for (const id of [0, 3]) {
  test(`scarf ${id}: signed travel, jump drag and constant-length links`, () => {
    const pose = (vx, vy, facing=1) => at(Object.freeze({id,vx,vy,facing}), 7);
    const ahead = pose(12,0), back = pose(-12,0);
    assert.deepEqual(ahead,pose(-12,0,-1));
    assert.ok(tipY(ahead) < tipY(back)-80);
    assert.ok(tipY(pose(0,15)) > tipY(pose(0,-15))+80);
    for (const shape of [ahead, back, pose(0,15), pose(0,-15)]) {
      for (const strand of shape) {
        assert.equal(strand[0].x,0);
        assert.equal(strand[0].y,0);
        const step = link(strand[0],strand[1]);
        for (let i=1; i<strand.length; i++) {
          assert.ok(Math.abs(link(strand[i-1],strand[i])-step)<1e-8);
          assert.ok(strand[i].x<strand[i-1].x);
        }
      }
    }
  });

  test(`scarf ${id}: inertia, pause, ghost, late settle and floor contact`, () => {
    const f = {id, config:{}, vx:12, x:40, facing:1}, idle = {id};
    const ghost = {...f, stamp:0}, start = at(f,0);
    at(idle,0);
    f.vx = 0;
    const next = at(f,1);
    assert.ok(Math.abs(tipY(next)-tipY(start))<15);
    assert.equal(at(f,1),next);
    assert.deepEqual(at(ghost,0),start);
    assert.equal(at(f,1),next);
    for(let n=2; n<=75; n++) {
      at(f,n);
      at(idle,n);
    }
    assert.ok(Math.abs(tipY(at(f,75))-tipY(at(idle,75)))<1);
    Object.assign(f,{pose:'down',t:1,vy:12});
    const prone = at(f,76);
    assert.deepEqual(at(f,90),prone);
    for (const tail of prone) {
      assert.ok(tail.at(-1).y>60);
      assert.ok(tail.every(a=>a.y+Math.abs(a.ny)<80));
    }
  });
}
