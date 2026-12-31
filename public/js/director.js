// Camera direction. Shots set a goal; the camera glides there on damped springs.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { at, clock } from './kit.js';

export function makeDirector(camera, dom, reduced) {
  const pos = new THREE.Vector3(), look = new THREE.Vector3(0, 0, 0), gp = new THREE.Vector3(), gl = new THREE.Vector3();
  let rate = 2, live = null, mode = 'cinematic', side = 0, orbit = false;
  const ctl = new OrbitControls(camera, dom); Object.assign(ctl, { enabled: false, enableDamping: true, maxPolarAngle: 1.45, minDistance: 5, maxDistance: 46, enablePan: false });
  const narrow = () => Math.max(1, Math.min(2.1, 1.45 / camera.aspect));
  const goal = (p, l, r, f = null) => { gp.copy(p); gl.copy(l); rate = r; live = f; if (reduced) { pos.copy(gp); look.copy(gl); } };
  const wide = () => { const n = narrow(); goal(at(side, 0, 26.5 * n, 23.5 * n), at(side, 0, 0, 1.2), 1.7); };
  const shot = f => (...a) => { if (mode === 'cinematic') f(...a); };
  const d = {
    get mode() { return mode; }, get side() { return side; },
    setMode(m) { mode = m; ctl.enabled = m === 'free'; if (m === 'free') { ctl.target.set(0, 0, 0); } else { pos.copy(camera.position); live = null; wide(); } },
    menu() { orbit = true; },
    board(s = side) { side = s; orbit = false; if (mode !== 'free') wide(); },
    dice: shot(s => { side = s; const n = narrow(); goal(at(s, 1.2, 3.4 + n, 6.6 * n), at(s, 0, .55, -.2), 3.4); }),
    result: shot((p, s) => { const n = narrow(); goal(p.clone().add(at(s, .3, 4.6 * n, 2.9 * n)), p, 3.2); }),
    // Low chase from over the basin, so the town slides past behind the piece.
    follow: shot((piece, i) => { const s = Math.floor(i / 10); side = s; const n = narrow(); goal(gp, gl, 4.2, () => { gp.copy(piece.position).add(at(s, -3.3 * n, 2.5 * n, -3.4 * n)); gl.copy(piece.position).add(at(s, .9, .45, .5)); }); }),
    // Slow arc round a space.
    space: shot((p, s, k = 1) => { const t0 = clock.t, n = narrow() * k; goal(gp, gl, 2.6, () => { const a = reduced ? .3 : -.35 + Math.sin((clock.t - t0) * .22) * .45; gp.copy(p).add(at(s, Math.sin(a) * 5.6 * n, 3.3 * n, -Math.cos(a) * 5.6 * n)); gl.copy(p).add(at(s, 0, .75, .5)); }); }),
    poles: shot(s => { side = s; const n = narrow(); goal(at(s, 1.2, 4.2 * n, 11.5 * n), at(s, 0, 2.75, 0), 2.6); }),
    winner() { orbit = false; const t0 = clock.t, n = narrow(); goal(gp, gl, 1.8, () => { const a = (clock.t - t0) * (reduced ? 0 : .28) + .4; gp.set(Math.sin(a) * 9.5 * n, 4.6 * n, Math.cos(a) * 9.5 * n); gl.set(0, 2.1, 0); }); },
    district: shot((p, s) => { const n = narrow(); goal(p.clone().add(at(s, 1.5, 4.8 * n, -11.5 * n)), p.clone().add(at(s, 0, 1.7, 1)), 1.9); }),
    snap() { pos.copy(gp); look.copy(gl); },
    tick(dt) {
      if (mode === 'free') return ctl.update();
      if (orbit) { const a = reduced ? -.7 : -.7 + clock.t * .05, n = narrow(); gp.set(Math.sin(a) * 34 * n, 15 * n, Math.cos(a) * 34 * n); gl.set(0, .6, 0); rate = 3; }
      live?.();
      const k = 1 - Math.exp(-rate * Math.max(1, clock.pace * .8) * dt); pos.lerp(gp, k); look.lerp(gl, k);
      camera.position.copy(pos); camera.lookAt(look);
    },
  };
  return d;
}
