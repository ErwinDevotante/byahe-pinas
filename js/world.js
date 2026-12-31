// The harbour: sea, island, 40 spaces, building lots, landmarks and the day cycle.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { bilaoTexture, bato, dressPinas, kubo } from './pinas.js';
import { condo, dressModern, isCity, makeWeather, townhouse } from './modern.js';
import { HALF, alongOf, bake, sideOf, yaw, at, ball, box, clock, cyl, dispose, ease, group, lathe, mat, mesh, prism, seeded, tween } from './kit.js';
import { CORNERS, DECKS, dressLook, lookOf, pod, spire } from './looks.js';
import { modelFor } from './land.js';
import { spaceTexture, cornerTexture, deckTexture } from './paint.js';
import { DECK_R, DECK_Y } from './dice.js';
import { kindOf, leafBall, surface } from './surface.js';
const P = Math.PI, SEA = -.55;

const DAY = [ // one look per round, then round again
  { top: '#3f9fd0', low: '#d9f0ee', sun: '#fff3d6', si: 3.1, amb: 1.25, sea: '#1f8f9e', deep: '#0f5f78', night: 0, pos: [14, 24, 13] },
  { top: '#4a8fc4', low: '#eef0dc', sun: '#ffeac8', si: 3.0, amb: 1.05, sea: '#2a8c96', deep: '#14566f', night: 0, pos: [-20, 17, 13] },
  { top: '#3f5796', low: '#ffb09a', sun: '#ffc6a3', si: 2.4, amb: 1.1, sea: '#3f8fb4', deep: '#23588f', night: .65, pos: [-23, 10, 9] },
  { top: '#101f4a', low: '#38558f', sun: '#a9c3ff', si: 1.35, amb: .95, sea: '#1b4a72', deep: '#0c274d', night: 1, pos: [12, 22, 12] },
];

export function makeWorld(scene, board) {
  const U = { uT: { value: 0 }, uSea: { value: new THREE.Color() }, uDeep: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uTop: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uGlow: { value: new THREE.Color() }, uCloud: { value: 1 } };
  const spin = [], pick = [], rnd = seeded(41), pin = board.theme === 'pinas', set = !!board.theme, LK = lookOf(board), kind = board.look || board.theme, space = kind === 'space', LAND = set ? 21.8 : 17.6, DAYS = DAY.map((d, i) => ({ ...d, ...LK.day?.[i] }));
  const beamMat = new THREE.MeshBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
  const add = (...o) => { scene.add(...o); return o[0]; };
  const glass = new THREE.MeshStandardMaterial({ color: '#7fb9c9', roughness: .25, emissive: '#ffc35c', emissiveIntensity: 0 });
  const lamp = new THREE.MeshStandardMaterial({ color: '#fff3cf', emissive: '#ffcf6b', emissiveIntensity: .3 });

  // --- light and sky
  const sun = new THREE.DirectionalLight('#fff', 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .035;
  Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, near: 1, far: 85 });
  const hemi = new THREE.HemisphereLight('#fff', '#8a9a7a', 1); add(sun, hemi);
  scene.fog = new THREE.Fog('#fff', 55, 190);
  const sky = add(new THREE.Mesh(new THREE.SphereGeometry(230, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { a: U.uTop, b: U.uSky, n: { value: 0 }, uT: U.uT, sd: U.uSun, sg: U.uGlow, cl: U.uCloud, sp: { value: space ? 1 : 0 } },
    vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 a,b,sd,sg; uniform float n,uT,cl,sp;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
      float v(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fb(vec2 p){ float s=0.,w=.5; for(int k=0;k<5;k++){ s+=w*v(p); p=p*2.03+vec2(17.3,9.1); w*=.5; } return s; }
      void main(){ vec3 q=normalize(d); vec3 c=mix(b,a,smoothstep(-.02,.42,q.y)); float sun=max(dot(q,sd),0.);
      if(sp>.5){ vec2 w=q.xz/(abs(q.y)+.55)*1.7; float m=fb(w+fb(w*1.6+3.)*1.4), k=fb(w*2.3+11.); c+=vec3(.55,.16,.62)*pow(m,2.6)*1.1*k; c+=vec3(.1,.32,.6)*pow(fb(w*1.2+31.),3.)*1.3; }
      else { c+=sg*(pow(sun,7.)*.13+pow(sun,420.)*2.2); if(q.y>.015){ vec2 w=q.xz/(q.y+.16)*1.25+uT*vec2(.006,.002); float m=fb(w+fb(w*.7)*.6), e=smoothstep(.5,.78,m)*smoothstep(.015,.16,q.y)*cl, lit=smoothstep(.0,.3,m-fb(w+sd.xz*.22+fb(w*.7)*.6)+.12); c=mix(c,mix(mix(a,b,.55)*.82,mix(vec3(1.),sg,.35)*1.03,lit*(1.-n*.55)+.12),e*(.9-n*.35)); } } vec2 u=vec2(atan(q.z,q.x)*70.,q.y*90.); vec2 f=fract(u)-.5;
      c+=n*step(.975,h(floor(u)))*smoothstep(.16,.02,length(f))*smoothstep(.05,.3,q.y); gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  }))); sky.frustumCulled = false;

  // --- sea: standard lighting and shadows with procedural waves, foam and sky tint
  const water = new THREE.MeshStandardMaterial({ roughness: .16, envMapIntensity: .7 });
  water.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uT: U.uT, uSea: U.uSea, uDeep: U.uDeep, uSky: U.uSky });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW; uniform float uT; uniform vec3 uSea,uDeep,uSky; vec3 wN;
      float rbox(vec2 p,float b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
      vec2 wv(vec2 p,vec2 d,float f,float s,float a){return d*f*a*cos(dot(p,d)*f+uT*s);}`)
      .replace('#include <color_fragment>', `
      vec2 p=vW.xz; float dist=length(cameraPosition-vW), fade=1./(1.+dist*dist*.0012);
      vec2 g=wv(p,vec2(.71,.7),7.3,3.1,.006)+wv(p+g0(p*1.7),vec2(-.62,.78),9.1,3.7,.005)+(vec2(wn(p*3.1+uT*.35),wn(p*3.1+7.+uT*.3))-.5)*.16+wv(p,vec2(.8,.6),1.3,1.1,.05)+wv(p,vec2(-.55,.83),2.1,1.5,.032)+wv(p,vec2(.2,-.98),3.4,2.,.02)+wv(p+g0(p),vec2(-.95,-.3),5.2,2.6,.012);
      wN=normalize(vec3(-g.x*fade*1.5,1.,-g.y*fade*1.5));
      float inner=9.-max(abs(p.x),abs(p.y)), outer=rbox(p,${(LAND + 1.0).toFixed(1)},3.6), pont=length(p)-${(DECK_R + .15).toFixed(2)};
      float shore=inner>0.?min(inner,pont):outer; shore=max(shore,0.);
      float wob=sin(p.x*2.3+uT*.9)*.09+sin(p.y*2.9-uT*1.1)*.09+sin((p.x+p.y)*5.1)*.04;
      float foam=smoothstep(.2,.05,shore+wob)+.55*smoothstep(.09,.0,abs(shore+wob-.55-.22*sin(uT*.8)));
      vec3 V=normalize(cameraPosition-vW); float fr=pow(1.-max(dot(V,wN),0.),3.);
      vec3 c=mix(uSea,uDeep,smoothstep(.2,5.,shore)); float ca=1.-abs(wn(p*1.5+uT*.16+g*2.)*2.-1.), cb=1.-abs(wn(p*2.3-uT*.13+5.)*2.-1.); c+=uSea*pow(ca*cb,5.)*.85*exp(-shore*.32)*fade; c*=.93+.14*wn(p*.23+uT*.03);
      c=mix(c,mix(uSky,uSea,.45),fr*.6); c=mix(c,vec3(.95,1.,.98),clamp(foam,0.,1.)*.85); diffuseColor.rgb=c;`)
      .replace('vec2 wv(', 'float wh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}\nfloat wn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(wh(i),wh(i+vec2(1,0)),f.x),mix(wh(i+vec2(0,1)),wh(i+vec2(1,1)),f.x),f.y);}\nvec2 g0(vec2 p){return vec2(sin(p.y*1.1),cos(p.x*1.3))*.4;}\nvec2 wv(')
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(wN,0.)).xyz);');
  };
  const sea = add(new THREE.Mesh(new THREE.CircleGeometry(225, 64), water)); sea.rotation.x = -P / 2; sea.position.y = SEA; sea.receiveShadow = true;

  // --- island with a square basin cut out of it
  const slab = (r, k, depth, y, color, hole) => {
    const s = new THREE.Shape(), c = new THREE.Path(); s.moveTo(-r + k, -r); s.lineTo(r - k, -r); s.quadraticCurveTo(r, -r, r, -r + k); s.lineTo(r, r - k); s.quadraticCurveTo(r, r, r - k, r); s.lineTo(-r + k, r); s.quadraticCurveTo(-r, r, -r, r - k); s.lineTo(-r, -r + k); s.quadraticCurveTo(-r, -r, -r + k, -r);
    c.moveTo(-hole, -hole); c.lineTo(-hole, hole); c.lineTo(hole, hole); c.lineTo(hole, -hole); c.closePath(); s.holes.push(c);
    return mesh(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: .12, bevelThickness: .1, bevelSegments: 3, curveSegments: 14 }), color, [0, y, 0], [-P / 2, 0, 0]);
  };
  const turf = LK.grass || '#7fb468', green = !space && kind !== 'manila' && kind !== 'kain';
  add(slab(LAND + .9, 4, .5, -.95, mat(LK.sand || '#ecd6a0', { kind: space ? 'stone' : 'sand', roughness: .9 }), 9.4), slab(LAND, 3.4, .9, -1, mat(turf, { kind: green ? 'grass' : kind === 'kain' ? 'linen' : space ? 'moon' : 'stone', roughness: .9 }), 9.4), slab(HALF + .12, .4, 1.1, -1.12, mat(LK.kerb || '#b9b3a6', { kind: 'stone' }), 9.05));
  if (green) { // real blades where the camera gets close
    const blade = new THREE.BufferGeometry(), v = [], nn = [], cc = []; for (let k = 0; k < 7; k++) { const a = k * 2.4, r = .05 + (k % 3) * .03, x = Math.cos(a) * r, z = Math.sin(a) * r, l = .1 + (k % 4) * .035, dx = Math.cos(a) * .05, dz = Math.sin(a) * .05; v.push(x - dz * .22, 0, z + dx * .22, x + dz * .22, 0, z - dx * .22, x + dx, l, z + dz); for (let j = 0; j < 3; j++) { nn.push(dx * 3, 1, dz * 3); const q = j === 2 ? 1.25 : .62; cc.push(q, q, q * .9); } }
    blade.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); blade.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); blade.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3));
    const M = new THREE.InstancedMesh(blade, new THREE.MeshStandardMaterial({ color: turf, vertexColors: true, side: THREE.DoubleSide, roughness: .85 }), 5200), F = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.032, 0).translate(0, .15, 0), new THREE.MeshStandardMaterial({ roughness: .7 }), 420), o3 = new THREE.Object3D(), tint = new THREE.Color(), gr = seeded(9); let m = 0, f = 0;
    while (m < 5200) { const a = (gr() - .5) * 2 * (LAND - .6), u = gr(), out = !set ? 15.5 + u * (LAND - 16) : u < .55 ? 18.05 + u * .9 : 20.75 + (u - .55) * 1.6, corner = Math.abs(a) > 12.4, q = at(m % 4, a, -.02, corner && u < .35 ? 12.6 + gr() * 5 : out); if (Math.abs(q.x) + Math.abs(q.z) > LAND * 2 - 2.6) { m++; continue; } o3.position.copy(q); o3.rotation.y = gr() * 6.3; o3.scale.setScalar(.75 + gr() * .8); o3.updateMatrix(); M.setMatrixAt(m, o3.matrix); M.setColorAt(m, tint.setHSL(.24 + gr() * .06, .25, .82 + gr() * .16)); if (f < 420 && gr() < .1) { F.setMatrixAt(f, o3.matrix); F.setColorAt(f++, tint.set(['#ffffff', '#f7d23c', '#f08ab0', '#e8553c'][Math.floor(gr() * 4)])); } m++; }
    F.count = f; M.receiveShadow = F.receiveShadow = true; add(M, F);
  }

  // --- pontoon where the dice land
  const planks = mat(space ? '#8f96d0' : '#ffffff', { map: pin ? bilaoTexture() : deckTexture(), roughness: .8 });
  const pont = add(group(new THREE.Mesh(cyl(DECK_R, DECK_R - .1, .62, 64), [mat(pin ? '#b98d48' : '#7d5130'), planks, mat('#7d5130')]), mesh(new THREE.TorusGeometry(DECK_R, .1, 10, 72), pin ? '#a87a38' : '#e8472c', [0, .3, 0], [P / 2, 0, 0])));
  pont.children[0].receiveShadow = true; pont.children[0].rotation.y = P / 2; pont.position.y = DECK_Y - .31;
  for (let k = 0; k < 16; k++) { const a = k * P / 8 + P / 16, q = [Math.sin(a) * (DECK_R - .16), .55, Math.cos(a) * (DECK_R - .16)]; pont.add(mesh(cyl(.065, .075, .56, 10), pin ? '#d9b867' : '#f7fbf8', q), mesh(ball(.09, 10), pin ? ['#ce1126', '#fcd116', '#0038a8'][k % 3] : '#e8472c', [q[0], .86, q[2]])); }
  pont.add(mesh(new THREE.TorusGeometry(DECK_R - .16, .028, 6, 72), '#d9c08c', [0, .7, 0], [P / 2, 0, 0]));

  // --- helpers for things that stand on lots
  const sides = [0, 1, 2, 3].map(s => { const g = new THREE.Group(); g.rotation.y = s * P / 2; add(g); return g; });
  const plaster = ['#fdf4e3', '#f6d9b8', '#e9efe9', '#f3c9b5', '#d9e6ea'];
  const win = (x, y, z, w = .13, h = .17, d = .03) => { const m = mesh(box(w, h, d), glass, [x, y, z]); m.castShadow = false; return m; };
  const house = (n, roof) => {
    const g = group(mesh(box(.68, .56, .78), plaster[n % 5], [0, .28, 0]), mesh(prism(.86, .4, .94), roof, [0, .54, 0]), mesh(box(.12, .34, .12), '#9c5a42', [.2, .86, -.18]),
      mesh(box(.17, .3, .03), '#5a3a28', [0, .15, -.4]), win(-.21, .33, -.4), win(.21, .33, -.4), win(0, .72, -.475, .12, .12), win(-.18, .3, .4), win(.18, .3, .4), ...[-.2, .2].flatMap(z => [win(.345, .32, z, .03, .17, .15), win(-.345, .32, z, .03, .17, .15)]));
    return g;
  };
  const landmark = roof => {
    const g = group(mesh(box(1.5, .7, 1.5), '#fdf4e3', [0, .35, 0]), mesh(box(1.62, .09, 1.62), roof, [0, .74, 0]), mesh(box(1.05, .95, 1.05), '#fdf4e3', [0, 1.25, 0]), mesh(box(1.17, .09, 1.17), roof, [0, 1.76, 0]),
      mesh(cyl(.36, .36, .5, 24), '#fdf4e3', [0, 2.05, 0]), mesh(new THREE.SphereGeometry(.42, 24, 12, 0, 7, 0, P / 2), roof, [0, 2.3, 0]), mesh(cyl(.025, .025, .5, 8), '#d9a441', [0, 2.92, 0]), mesh(ball(.07, 12), '#f8c630', [0, 3.18, 0]), mesh(box(.34, .42, .04), '#5a3a28', [0, .21, -.76]));
    for (let f = 0; f < 4; f++) { const q = new THREE.Group(); q.rotation.y = f * P / 2; for (const x of [-.52, .52]) q.add(win(x, .4, .755, .2, .28)); for (const x of [-.27, .27]) for (const y of [1.08, 1.45]) q.add(win(x, y, .53, .18, .22)); q.add(win(0, 2.07, .36, .12, .24)); g.add(q); }
    return g;
  };
  const cloth = (color, w = .62, h = .4) => { // flag that ripples in tick()
    const geo = new THREE.PlaneGeometry(w, h, 8, 2).translate(w / 2, 0, 0), m = mesh(geo, new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: .8 })); m.userData.flag = geo.attributes.position.array.slice(); m.userData.w = w; return m;
  };
  const flags = new Set();

  // --- spaces
  const tileGeo = new RoundedBoxGeometry(1.93, .34, 2.94, 2, .05), cornerGeo = new RoundedBoxGeometry(2.94, .34, 2.94, 2, .05);
  const top = new THREE.PlaneGeometry(1.82, 2.8).rotateX(-P / 2), cTop = new THREE.PlaneGeometry(2.82, 2.82).rotateX(-P / 2);
  const cur = board.currency.symbol, lots = {};
  board.spaces.forEach((s, i) => {
    const side = sides[sideOf(i)], x = alongOf(i), corner = i % 10 === 0, grp = board.groups.find(g => g.id === s.group);
    const edge = surface(new THREE.MeshStandardMaterial({ color: '#f0ece0', roughness: .7 }), 'plaster');
    const base = mesh(corner ? cornerGeo : tileGeo, edge, [x, 0, 10.5]);
    const face = mesh(corner ? cTop : top, new THREE.MeshStandardMaterial({ map: corner ? cornerTexture(s, cur, board.currency.passStart, pin, board.spaces[10].name, board.theme) : spaceTexture(s, grp, cur, pin), roughness: .5 }), [x, .173, 10.5]);
    face.castShadow = false; side.add(base, face);
    for (const m of [base, face]) { m.userData.space = i; pick.push(m); }
    const lot = new THREE.Group(); lot.position.set(x, 0, 13.9); side.add(lot);
    lots[i] = { lot, face, base, built: [], level: 0, roof: grp?.color };
    if (s.type === 'property') {
      const plot = mesh(new RoundedBoxGeometry(1.76, .12, 3, 2, .05), mat('#cdbd94', { kind: 'sand', roughness: .92 }), [0, .05, 0]); plot.castShadow = false;
      const sign = group(mesh(cyl(.035, .035, .5, 8), '#7d5130', [0, .25, 0]), mesh(box(.62, .36, .05), '#f7fbf8', [0, .62, 0]), mesh(box(.5, .24, .06), grp.color, [0, .62, 0])); sign.position.set(0, .1, -.6); lots[i].sign = sign;
      lot.add(plot, sign); for (const c of [plot]) { c.userData.space = i; pick.push(c); }
    }
    if (set) return; // themed sets add their own landmarks below
    if (s.type === 'transit') {
      const f = group(mesh(new RoundedBoxGeometry(2, .34, .82, 3, .14), '#f7fbf8', [0, .12, 0]), mesh(box(2.02, .1, .84), '#e8472c', [0, .06, 0]), mesh(new RoundedBoxGeometry(1.3, .34, .62, 3, .06), '#f7fbf8', [-.08, .46, 0]), mesh(box(1.36, .05, .7), '#1d5566', [-.08, .65, 0]), mesh(box(.42, .24, .46), '#f7fbf8', [.28, .78, 0]), mesh(cyl(.11, .13, .42), '#e8472c', [-.35, .86, 0]), mesh(cyl(.125, .125, .1), '#143c46', [-.35, 1.02, 0]), ...[-.5, -.2, .1, .4].flatMap(q => [win(q - .08, .48, .315, .16, .14), win(q - .08, .48, -.315, .16, .14)]), win(.5, .8, 0, .03, .14, .36));
      f.position.set(x, SEA + .1, 7.7); side.add(f, mesh(box(.5, .1, 1.1), '#a9764a', [x, -.02, 8.65])); spin.push(t => { f.position.y = SEA + .12 + Math.sin(t * 1.3 + i) * .05; f.rotation.set(Math.sin(t * 1.1 + i) * .035, 0, Math.sin(t * .9 + i) * .025); });
    }
    if (s.type === 'utility') {
      const mill = s.model !== 'watermill', body = mesh(cyl(mill ? .42 : .55, mill ? .66 : .62, mill ? 1.7 : 1.1, 20), '#fdf4e3', [0, mill ? .85 : .55, .2]), cap = mesh(new THREE.ConeGeometry(mill ? .56 : .74, .6, 20), '#2c6f86', [0, mill ? 1.98 : 1.38, .2]);
      const wheel = new THREE.Group();
      if (mill) for (let k = 0; k < 4; k++) { const b = new THREE.Group(); b.rotation.z = k * P / 2; b.add(mesh(box(.05, 1.25, .05), '#7d5130', [0, .62, 0]), mesh(box(.3, .95, .02), '#f7fbf8', [.15, .75, 0])); wheel.add(b); }
      else { wheel.add(...[-.12, .12].map(z => mesh(new THREE.TorusGeometry(.62, .05, 8, 28), '#7d5130', [0, 0, z]))); for (let k = 0; k < 10; k++) wheel.add(mesh(box(.2, .05, .34), '#a9764a', [Math.cos(k * P / 5) * .58, Math.sin(k * P / 5) * .58, 0], [0, 0, k * P / 5])); }
      wheel.position.set(0, mill ? 1.62 : .62, -.52); lot.add(body, cap, wheel, win(0, .55, mill ? -.42 : -.4, .2, .3, .06)); spin.push((t, dt) => { wheel.rotation.z += dt * (mill ? .9 : .5); });
    }
    if (s.type === 'tax') lot.add(mesh(box(1.4, .14, 1.4), '#b9b3a6', [0, .1, .1]), mesh(box(1.1, .75, 1), '#fdf4e3', [0, .5, .25]), mesh(prism(1.4, .42, 1.4), '#2c6f86', [0, .87, .1]), ...[-.48, -.16, .16, .48].map(q => mesh(cyl(.06, .07, .74, 12), '#f7fbf8', [q, .5, -.42])));
    if (s.type === 'event') {
      if (s.deck === 'post') { // a green bottle washed up with a letter in it
        const b = group(mesh(lathe([[0, 0], [.3, 0], [.34, .08], [.34, .75], [.3, .92], [.12, 1.08], [.11, 1.3], [.14, 1.32], [.14, 1.38], [0, 1.38]]), mat('#5fbf94', { transparent: true, opacity: .55, roughness: .08, depthWrite: false })), mesh(cyl(.13, .13, .62), '#fdf4e3', [0, .42, 0], [.15, 0, .2]), mesh(cyl(.1, .1, .16), '#c98f52', [0, 1.42, 0]));
        b.position.set(-.3, .38, 0); b.rotation.set(0, .5, -1.25); lot.add(b, mesh(ball(.8), '#ecd6a0', [0, -.08, 0], [0, 0, 0], [1, .3, 1.2]));
      } else lot.add(...[0, 1, 2].map(k => mesh(new THREE.TorusGeometry(.62 - k * .15, .11, 10, 24, P), ['#2b93a0', '#5cbcc4', '#d5f0ee'][k], [.08 * k, .08, -.4 + k * .42])));
    }
  });

  // --- corner landmarks, on the diagonals
  const cornerAt = (i, d = 14) => at(sideOf(i), -d, 0, d);
  const place = (i, g, d) => { g.position.copy(cornerAt(i, d)); g.rotation.y = sideOf(i) * P / 2; add(g); return g; };
  if (!set) {
  const LH = 5.0, light = group(mesh(ball(1.5), '#8d8a80', [0, -.1, 0], [0, 0, 0], [1, .42, 1]), ...[0, 1, 2, 3, 4].map(k => mesh(cyl(.72 - k * .07, .79 - k * .07, .82, 32), k % 2 ? '#f7fbf8' : '#e8472c', [0, .8 + k * .82, 0])), mesh(cyl(.66, .66, .1, 32), '#143c46', [0, LH - .3, 0]), mesh(cyl(.3, .3, .55, 24), lamp, [0, LH + .02, 0]), ...[0, 1, 2, 3, 4, 5].map(k => mesh(cyl(.02, .02, .6, 6), '#143c46', [Math.cos(k) * .38, LH + .02, Math.sin(k) * .38])), mesh(new THREE.ConeGeometry(.52, .45, 24), '#e8472c', [0, LH + .52, 0]), mesh(ball(.08), '#f8c630', [0, LH + .8, 0]), mesh(new THREE.TorusGeometry(.62, .022, 6, 32), '#f7fbf8', [0, LH - .02, 0], [P / 2, 0, 0]));
  place(0, light, 14.4);
  const beam = group(...[1, -1].map(s => { const m = new THREE.Mesh(new THREE.ConeGeometry(1.5, 17, 28, 1, true), beamMat); m.position.x = s * 8.5; m.rotation.z = s * P / 2; return m; })); beam.position.y = LH; light.add(beam); spin.push((t, dt) => { beam.rotation.y += dt * .45; });
  const brig = group(mesh(box(2.1, 1.5, 2.1), '#8e979a', [0, .75, 0]), ...[-.85, -.28, .28, .85].flatMap(x => [-.95, .95].flatMap(z => [mesh(box(.36, .32, .22), '#7c868a', [x, 1.65, z]), mesh(box(.22, .32, .36), '#7c868a', [z, 1.65, x])])), mesh(box(.8, 1, .12), '#22343a', [0, .52, -1.02]), ...[-.28, -.1, .1, .28].map(x => mesh(cyl(.03, .03, 1, 8), '#c9d2d4', [x, .52, -1.1])), mesh(box(.12, .5, .8), '#22343a', [-1.02, .95, 0]), ...[-.25, 0, .25].map(z => mesh(cyl(.03, .03, .5, 8), '#c9d2d4', [-1.1, .95, z]))); place(10, brig, 14.2);
  const market = new THREE.Group(); [['#e8472c', -1, -.4, .3], ['#f8c630', .9, .3, -.35], ['#2f8fd0', -.3, 1.1, 1.2]].forEach(([c, x, z, r]) => { const st = group(mesh(box(1, .45, .6), '#a9764a', [0, .23, 0]), ...[-.46, .46].flatMap(q => [-.3, .3].map(w => mesh(cyl(.025, .025, 1.1, 6), '#f7fbf8', [q, .55, w]))), ...[0, 1, 2, 3, 4, 5].map(k => mesh(box(.19, .05, .86), k % 2 ? '#f7fbf8' : c, [-.475 + k * .19, 1.12, 0], [-.22, 0, 0])), ...[0, 1, 2, 3, 4, 5].map(k => mesh(ball(.1, 10), ['#e8472c', '#f8c630', '#7bb84f'][k % 3], [-.36 + k * .145, .52, (k % 2) * .2 - .1]))); st.position.set(x, 0, z); st.rotation.y = r; market.add(st); }); place(20, market, 13.9);
  const patrolLamp = mesh(ball(.2), new THREE.MeshStandardMaterial({ color: '#6fb1ff', emissive: '#2a7bff', emissiveIntensity: 1 }), [0, 3, 0]); spin.push(t => { patrolLamp.material.emissiveIntensity = 1 + Math.sin(t * 5) * .9; });
  place(30, group(...[-.55, .55].flatMap(x => [-.55, .55].map(z => mesh(cyl(.07, .09, 1.7, 10), '#7d5130', [x, .85, z]))), mesh(box(1.6, .12, 1.6), '#a9764a', [0, 1.7, 0]), mesh(box(1.2, .8, 1.2), '#f7fbf8', [0, 2.12, 0]), ...[0, 1, 2, 3].map(k => win(Math.sin(k * P / 2) * .61, 2.18, Math.cos(k * P / 2) * .61, k % 2 ? .03 : .8, .4, k % 2 ? .8 : .03)), mesh(new THREE.ConeGeometry(1.08, .5, 4), '#2f6fe4', [0, 2.77, 0], [0, P / 4, 0]), patrolLamp), 14.2);
  }

  // --- trees, rocks, far islands, clouds, sails
  const inst = (geo, color, list) => { const m = new THREE.InstancedMesh(geo, mat(color), list.length), o = new THREE.Object3D(); list.forEach(([x, y, z, s, sy = s], i) => { o.position.set(x, y, z); o.scale.set(s, sy, s); o.rotation.y = i; o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.castShadow = m.receiveShadow = true; add(m); };
  const pines = [], rounds = [], trunks = [];
  if (!set) {
  for (let k = 0; k < 150; k++) {
    const s = k % 4, a = (rnd() - .5) * 32, v = at(s, a, 0, 16.0 + rnd() * 1.1), z = .55 + rnd() * .5; if (Math.abs(a) > 12.2) continue;
    trunks.push([v.x, .12, v.z, z]); (rnd() < .5 ? pines : rounds).push([v.x, 0, v.z, z]);
  }
  inst(cyl(.08, .1, .4, 7), '#7d5130', trunks); inst(new THREE.ConeGeometry(.42, .75, 9).translate(0, .62, 0), '#3f8a56', pines); inst(new THREE.ConeGeometry(.32, .6, 9).translate(0, 1.02, 0), '#4c9a60', pines); inst(leafBall(.42).translate(0, .72, 0), '#6aa84a', rounds);
  } else { const own = !pin || kind === 'kain'; dressPinas({ scene, board, lots, cornerAt, at, spin, rnd, SEA_Y: SEA, yawOf: yaw, find: modelFor, corners: CORNERS[board.theme], decks: pin ? undefined : DECKS, bare: own, kind }); own ? dressLook(kind, { scene, at, spin, rnd, SEA_Y: SEA }) : dressModern({ scene, at, spin, rnd, SEA_Y: SEA, lampMat: lamp, kind }); }
  inst(new THREE.IcosahedronGeometry(.5, 1), LK.rocks || '#9a978c', [...Array(26)].map(() => { const v = at(Math.floor(rnd() * 4), (rnd() - .5) * 38, 0, LAND + 1.1 + rnd() * .9); return [v.x, -.55, v.z, .4 + rnd() * .8, .4 + rnd() * .5]; }));
  if (!LK.noHills) inst(new THREE.IcosahedronGeometry(1, 2), LK.hills || '#6f9f86', [...Array(16)].map((_, k) => { const a = k * .41 + rnd() * .2, r = 92 + rnd() * 46; return [Math.sin(a) * r, -2, Math.cos(a) * r, 9 + rnd() * 15, 5 + rnd() * 10]; }));
  if (0) for (let k = 0; k < 11; k++) { // clouds stay near the horizon, so the overhead view is always clear
    const c = group(...[...Array(5)].map((_, j) => mesh(new THREE.IcosahedronGeometry(1, 2), mat('#ffffff', { roughness: 1, emissive: '#8fa3b8', emissiveIntensity: .25 }), [(j - 2) * 2.6, rnd() * 1.4, rnd() * 2], [0, 0, 0], [2 + rnd() * 1.4, 1.3 + (j % 2) * 1.1, 1.9]))); c.traverse(o => { o.castShadow = o.receiveShadow = false; });
    const r = 88 + rnd() * 30, h = 17 + rnd() * 17, a0 = k * .571; spin.push(t => { const a = a0 + t * .0025; c.position.set(Math.sin(a) * r, h, Math.cos(a) * r); c.rotation.y = a; }); add(c);
  }
  if (!set) for (let k = 0; k < 6; k++) {
    const g = group(mesh(ball(.5), ['#e8472c', '#1d5566', '#f8c630'][k % 3], [0, .1, 0], [0, 0, 0], [1.9, .6, .7]), mesh(cyl(.04, .05, 2.6, 6), '#7d5130', [0, 1.4, 0]));
    const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([.1, .5, 0, .1, 2.6, 0, 1.2, .5, 0, -.1, .5, 0, -.1, 2.3, 0, -.9, .5, 0], 3)); tri.computeVertexNormals(); g.add(mesh(tri, mat('#fdf4e3', { side: THREE.DoubleSide })));
    const r = 25 + k * 5; spin.push(t => { const a = k * 1.05 + t * .012 * (k % 2 ? 1 : -1); g.position.set(Math.sin(a) * r, SEA + Math.sin(t + k) * .06, Math.cos(a) * r); g.rotation.set(Math.sin(t * .8 + k) * .06, a + (k % 2 ? 0 : P), 0); }); add(g);
  }
  if (!set) [[-6.4, 6.2], [6.3, -6.2], [6.2, 6.4]].forEach(([x, z], k) => { const b = group(mesh(cyl(.2, .3, .3, 16), '#e8472c'), mesh(new THREE.ConeGeometry(.2, .55, 16), k % 2 ? '#f8c630' : '#f7fbf8', [0, .42, 0]), mesh(ball(.08), lamp, [0, .74, 0])); b.position.set(x, SEA, z); spin.push(t => { b.position.y = SEA + .05 + Math.sin(t * 1.4 + k * 2) * .06; b.rotation.z = Math.sin(t * 1.2 + k) * .13; }); add(b); });

  // --- time of day
  const setWeather = makeWeather(scene, spin), C = k => new THREE.Color(k); let hour = 0, weather = '', gloom = 0, power = 1;
  const look = h => {
    const a = DAYS[Math.floor(h) % 4], b = DAYS[(Math.floor(h) + 1) % 4], t = h % 1, L = (x, y) => x + (y - x) * t, K = k => C(a[k]).lerp(C(b[k]), t);
    U.uTop.value.copy(K('top')); U.uSky.value.copy(K('low')); U.uSea.value.copy(K('sea')); U.uDeep.value.copy(K('deep')); scene.fog.color.copy(K('low'));
    sun.color.copy(K('sun')); sun.intensity = L(a.si, b.si); sun.position.set(...a.pos.map((v, i) => L(v, b.pos[i]))); hemi.color.copy(K('low')).lerp(C('#fff'), .45); hemi.intensity = L(a.amb, b.amb) * .56;
    U.uSun.value.copy(sun.position).normalize(); U.uGlow.value.copy(sun.color).multiplyScalar(.35 + .65 * (1 - L(a.night, b.night))); U.uCloud.value = 1 + gloom * .5; scene.environmentIntensity = (space ? .7 : .46 * (1 - L(a.night, b.night) * .62)) * (1 - gloom * .4);
    const n = L(a.night, b.night); if (gloom) { const G = C('#8a99a3'); for (const u of [U.uTop, U.uSky, U.uSea]) u.value.lerp(G, gloom * .5); scene.fog.color.lerp(G, gloom * .5); sun.intensity *= 1 - gloom * .62; }
    glass.emissiveIntensity = n * 1.7 * power; lamp.emissiveIntensity = (.3 + n * 2.4) * power; beamMat.opacity = n * .13; sky.material.uniforms.n.value = Math.max(0, n * 2 - 1);
  };
  look(0);

  // --- things the game changes
  const pop = (o, sec = .7) => { o.scale.setScalar(.001); return tween(sec, v => o.scale.setScalar(Math.max(.001, v)), ease.back); };
  const api = {
    pick, lots, cornerAt, air: { top: DAYS[0].top, low: DAYS[0].low, sun: DAYS[0].sun, ground: turf },
    setHour: r => { hour = (r - 1) % 4; look(hour); },
    async toHour(r) { const from = hour, to = (r - 1) % 4, d = (to - from + 4) % 4; if (!d) return; hour = to; await tween(4, v => look((from + d * v) % 4), ease.lin); },
    async setSky(kind, quick) { if (kind === weather) return; weather = kind; setWeather(kind); power = kind === 'dark' ? 0 : 1; const a = gloom, b = kind === 'rain' ? 1 : kind === 'dark' ? .75 : 0; if (quick) { gloom = b; look(hour); } else await tween(1.6, v => { gloom = a + (b - a) * v; look(hour); }); },
    own(i, color, quick) {
      const L = lots[i]; if (L.flag) { flags.delete(L.flag.children[2]); dispose(L.flag); L.flag = null; }
      L.base.material.color.set(color || '#f0ece0'); if (L.sign) L.sign.visible = !color && !L.level;
      if (!color) return Promise.resolve();
      const c = cloth(color); c.position.set(0, 1.45, 0); L.flag = group(mesh(cyl(.035, .045, 1.7, 8), '#f7fbf8', [0, .85, 0]), mesh(ball(.06, 10), '#f8c630', [0, 1.72, 0]), c);
      const s = board.spaces[i].type; L.flag.position.set(-.78, .05, s === 'property' ? -1.35 : -1.5); L.lot.add(L.flag); flags.add(c);
      return quick ? null : pop(L.flag);
    },
    mortgage(i, on) { lots[i].face.material.color.set(on ? '#77858a' : '#ffffff'); },
    level(i, n, quick) {
      const L = lots[i], done = []; if (L.level === n) return Promise.resolve();
      if (L.level === 5 || n === 5) { L.built.forEach(dispose); L.built = []; }
      const want = n === 5 ? 1 : n;
      while (L.built.length > want) dispose(L.built.pop());
      while (L.built.length < want) {
        const k = L.built.length, b = space ? bake(n === 5 ? spire() : pod(i + k)) : pin ? bake(kind === 'manila' || isCity(board.spaces[i].model) ? (n === 5 ? condo(i) : townhouse(i + k)) : n === 5 ? bato(1.32, 1.5) : kubo(i + k)) : bake(n === 5 ? landmark(L.roof) : house(i * 3 + k, L.roof)); if (pin && n < 5) b.rotation.y = (k % 2 ? 1 : -1) * .12;
        n === 5 ? b.position.set(0, .1, .2) : b.position.set(k % 2 ? .43 : -.43, .1, k < 2 ? -.35 : .85); L.lot.add(b); L.built.push(b);
        if (!quick) { const y = b.position.y; done.push(tween(.95, v => { b.scale.set(1, Math.max(.01, v), 1); b.position.y = y; }, ease.back)); }
      }
      L.level = n; if (L.sign) L.sign.visible = !n && !L.flag;
      return Promise.all(done);
    },
    tick(dt) {
      const t = clock.t; U.uT.value = t; for (const f of spin) f(t, dt);
      for (const f of flags) { const p = f.geometry.attributes.position, o = f.userData.flag; for (let k = 0; k < p.count; k++) { const x = o[k * 3]; p.array[k * 3 + 2] = Math.sin(x * 9 - t * 6) * .09 * (x / f.userData.w); } p.needsUpdate = true; f.geometry.computeVertexNormals(); }
    },
  };
  return api;
}
