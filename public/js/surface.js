// Procedural surfaces: every material gets grain, stains and relief from its colour, so models look made of something. No image files.
import * as THREE from 'three';
export const detail = { value: 1 }; // 0 switches the extra work off on slow machines
let hint = '';
/** Build something with one kind of surface, whatever its colours are. */
export const withKind = (k, f) => { const was = hint; hint = k; try { return f(); } finally { hint = was; } };
export const kindHint = () => hint;
const hsl = {}, C = new THREE.Color();
export function kindOf(color) {
  if (hint) return hint; C.set(color).getHSL(hsl, THREE.SRGBColorSpace); const h = hsl.h * 360, { s, l } = hsl;
  if (h > 68 && h < 165 && s > .16 && s <= .56 && l > .18 && l < .64) return 'leaf';
  if (l >= .88) return 'plaster';
  if (s < .16) return l > .3 ? 'stone' : 'paint';
  if (h > 33 && h < 48 && l > .42 && l < .64 && s > .34 && s < .72) return 'straw';
  if (h > 14 && h < 48 && l < .46 && s > .2 && s < .62) return 'wood';
  if (h >= 4 && h <= 22 && s > .3 && s < .66 && l > .3 && l < .58) return 'brick';
  if (h > 28 && h < 62 && l >= .62 && s < .72) return 'stone';
  return 'paint';
}
const NOISE = `
  varying vec3 vO, vNo; varying float vOcc; uniform float uDet; float sH, sR;
  float h3(vec3 p){ p=fract(p*.3183099+vec3(.1,.17,.13)); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
  float fb(vec3 p){ return n3(p)*.55+n3(p*2.1+3.1)*.3+n3(p*4.3+7.7)*.15; }
  vec3 bumped(vec3 pos, vec3 n, float h, float fd){ vec3 sx=dFdx(pos), sy=dFdy(pos), r1=cross(sy,n), r2=cross(n,sx); float d=dot(sx,r1)*fd; vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(d)*n-g); }`;
const BODY = {
  paint: 'float a=fb(p*5.); c*=.93+.13*a; c*=1.-.1*smoothstep(.62,.85,n3(p*13.))*fine; sR=(a-.5)*.22;',
  toy: 'float a=fb(p*4.); c*=.96+.08*a; sR=-.22+(a-.5)*.16;',
  plush: 'float a=n3(p*vec3(60.,26.,60.)), b=fb(p*5.); c*=.78+.22*b+.26*mix(.5,a,fine); sH=a*.009*fine; sR=.2;',
  leaf: 'float a=n3(p*13.), b=n3(p*36.); c*=.58+.5*a+.4*mix(.5,b,fine); c.r*=.86+.34*a; c.b*=.9; sH=(a*.6+b*.5*fine)*.045; sR=.1;',
  wood: 'float g=n3(vec3(p.x*24.,p.y*3.2,p.z*24.)), k=n3(vec3(p.x*70.,p.y*7.,p.z*70.)); c*=.74+.34*g+.2*mix(.5,k,fine); sH=(g+k*fine)*.007; sR=(g-.5)*.2;',
  stone: 'float a=fb(p*5.5), b=n3(p*48.), s=n3(vec3(p.x*17.,p.y*1.3,p.z*17.)); c*=.76+.34*a+.14*mix(.5,b,fine); c=mix(c,c*vec3(.8,.78,.7),smoothstep(.55,.95,s)*.5*wall); sH=(a+b*.4*fine)*.011; sR=.16*(a-.3);',
  plaster: 'float a=fb(p*3.2), b=n3(p*55.), s=n3(vec3(p.x*21.,p.y*1.6,p.z*21.)); c*=.9+.13*a; c=mix(c,c*vec3(.84,.78,.66),smoothstep(.5,.95,s)*.42*wall); sH=b*.0035*fine; sR=.08;',
  brick: `float u=abs(vNo.x)>abs(vNo.z)?p.z:p.x; if(vNo.y>.3){ float r=p.y*15., w=u*15.; float e=fract(r); c*=.7+.34*smoothstep(0.,.45,e)+.12*sin(w*6.283)*fine; c*=.82+.36*h3(vec3(floor(r),floor(w),3.)); sH=(e*.012+.006*sin(w*6.283))*fine; }
    else { float r=p.y*17., w=u*8.+.5*mod(floor(r),2.); vec2 f=vec2(fract(w),fract(r)); float m=smoothstep(0.,.07,f.x)*smoothstep(1.,.93,f.x)*smoothstep(0.,.13,f.y)*smoothstep(1.,.87,f.y); c*=.84+.3*h3(vec3(floor(w),floor(r),1.)); c=mix(mix(c,vec3(.62,.55,.47)*.75,.5),c,mix(.85,m,fine)); sH=m*.007*fine; } sR=.15;`,
  straw: 'float g=n3(vec3(p.x*46.,p.y*5.,p.z*46.)), k=n3(p*8.); c*=.58+.55*mix(.5,g,fine)+.26*k; sH=g*.02*fine; sR=.2;',
  food: 'float a=fb(p*6.), b=n3(p*30.); c*=.74+.42*a+.12*mix(.5,b,fine); c.r*=1.03; sH=(a+b*.3*fine)*.014; sR=-.24+.4*a;',
  planet: 'float a=fb(p*3.6+fb(p*2.)*2.), b=fb(p*13.); c*=.55+.62*a+.28*b; sH=(a*.7+b*.5)*.05; sR=.2;',
  cloth: 'float w=sin(p.x*260.)*sin((p.y+p.z)*260.), a=fb(p*vec3(6.,3.,6.)); c*=.88+.2*a+.05*w*fine2; sH=a*.012+w*.0008*fine2; sR=.12;',
  skin: 'float a=fb(p*9.); c*=.95+.09*a; c.r*=1.015; sH=n3(p*90.)*.0006*fine2; sR=(a-.5)*.14;',
  linen: 'float w=sin(p.x*70.)*sin(p.y*70.), a=fb(p*.7); vec2 q=step(.5,fract(p.xy*.25)); c*=.95+.07*a+.02*w*fine2; c=mix(c,c*vec3(1.03,.86,.62),(q.x+q.y)*.17); sH=w*.002*fine2;',
  moon: 'float a=fb(p*.9), b=fb(p*7.), d=n3(p*42.), r=0.; for(int k=0;k<2;k++){ float q=k==0?.75:2.1; vec2 w=p.xy*q+float(k)*7.3, i=floor(w), f=fract(w)-.5; float e=h3(vec3(i,4.)), l=length(f-(vec2(h3(vec3(i,1.)),h3(vec3(i,2.)))-.5)*.4)/(.1+.16*e); if(e>.45) r+=(smoothstep(1.25,1.,l)*smoothstep(.62,1.,l)-smoothstep(.95,.2,l)*.7)*(k==0?1.:.5); } c*=.68+.3*a+.18*b+.12*(d-.5)*fine; c*=1.+.22*r; sH=r*.05+b*.03+d*.004*fine; sR=.2;',
  grass: 'float a=fb(p*.55), b=n3(p*6.), d=n3(vec3(p.x*30.,p.y*30.,1.)), e=n3(vec3(p.x*74.,p.y*22.,3.)); d=d*.5+e*.5; c*=.5+.34*a+.24*b+.42*mix(.5,d,fine); c=mix(c,c*vec3(1.28,1.08,.62),smoothstep(.5,.8,fb(p*.3+9.))*.6); sH=(b*.5+d*fine)*.03; sR=.25;',
  sand: 'float a=fb(p*1.1), r=sin((p.x*.6+p.y)*9.+a*9.), d=n3(p*70.); c*=.88+.14*a+.035*r+.1*(d-.5)*fine; sH=r*.006+d*.004*fine; sR=.2;',
  card: 'float a=n3(p*70.); c*=.97+.05*mix(.5,a,fine);',
};
/** Adds a surface to any standard material. */
export function surface(m, kind) {
  if (!BODY[kind]) return m;
  m.customProgramCacheKey = () => 'surface-' + kind;
  m.onBeforeCompile = s => {
    s.uniforms.uDet = detail;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float occ; varying vec3 vO, vNo; varying float vOcc;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position; vNo=normal; vOcc=occ;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + NOISE)
      .replace('#include <color_fragment>', `#include <color_fragment>
      sH=0.; sR=0.; if(uDet>.5){ vec3 p=vO, c=diffuseColor.rgb; float px=length(fwidth(p)), fine=1.-smoothstep(.01,.045,px), fine2=1.-smoothstep(.002,.008,px), wall=1.-smoothstep(.3,.7,abs(vNo.y)); ${BODY[kind]} diffuseColor.rgb=c; }
      diffuseColor.rgb*=1.-clamp(vOcc,0.,1.)*vec3(.74,.72,.66);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+sR,.06,1.);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif(uDet>.5&&sH!=0.) normal=bumped(-vViewPosition,normal,sH,faceDirection);');
  };
  return m;
}
/** Soft light and reflections taken from a level's own sky. */
export function skyLight(renderer, { top, low, ground, sun }) {
  const s = new THREE.Scene(), c = k => new THREE.Color(k), geo = new THREE.SphereGeometry(20, 32, 20), p = geo.attributes.position, col = new Float32Array(p.count * 3); const T = c(top), L = c(low), G = c(ground).multiplyScalar(.55), q = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 20; y > 0 ? q.copy(L).lerp(T, Math.min(1, y * 1.5)) : q.copy(L).lerp(G, Math.min(1, -y * 5)); q.toArray(col, i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); s.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const glow = new THREE.Mesh(new THREE.SphereGeometry(2.2, 16, 12), new THREE.MeshBasicMaterial({ color: c(sun).multiplyScalar(14) })); glow.position.set(7, 14, 7); s.add(glow);
  const g = new THREE.PMREMGenerator(renderer), rt = g.fromScene(s, .02); g.dispose(); geo.dispose(); glow.geometry.dispose(); return rt.texture;
}
// ---- shapes
/** A box with softened edges: 24 corners, so it costs no more to light than a plain one. */
export function softBox(w, h, d) {
  const m = Math.min(w, h, d); if (h <= .14 && w >= 1.2 && d >= .9) return new THREE.BoxGeometry(w, h, d, 14, 1, 14); if (m < .03) return new THREE.BoxGeometry(w, h, d);
  const e = Math.min(.024, m * .16), H = [w / 2, h / 2, d / 2], pos = [], nor = [], uv = [], id = {}, idx = [];
  for (const a of [0, 1, 2]) for (const s of [0, 1, 2, 3, 4, 5, 6, 7]) { const g = [s & 1 ? 1 : -1, s & 2 ? 1 : -1, s & 4 ? 1 : -1], v = g.map((q, k) => q * (H[k] - (k === a ? 0 : e))), n = [0, 0, 0]; n[a] = g[a]; id[a + '' + s] = pos.length / 3; pos.push(...v); nor.push(...n); const [i, j] = [[2, 1], [0, 2], [0, 1]][a]; uv.push(g[i] * .5 + .5, g[j] * .5 + .5); }
  const face = (...q) => { const P = q.map(k => pos.slice(k * 3, k * 3 + 3)), u = P[1].map((x, k) => x - P[0][k]), v = P[2].map((x, k) => x - P[0][k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], o = P[0].map((x, k) => x + P[1][k] + P[2][k]); if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0) q.reverse(); idx.push(q[0], q[1], q[2]); if (q.length > 3) idx.push(q[0], q[2], q[3]); };
  for (const a of [0, 1, 2]) { const [b, c] = [0, 1, 2].filter(k => k !== a); for (const s of [0, 1]) { const f = (x, y) => id[a + '' + ((s << a) | (x << b) | (y << c))]; face(f(0, 0), f(1, 0), f(1, 1), f(0, 1)); } for (const x of [0, 1]) for (const y of [0, 1]) { const f = (k, z) => id[k + '' + ((z << a) | (x << b) | (y << c))]; face(f(b, 0), f(b, 1), f(c, 1), f(c, 0)); } }
  for (let s = 0; s < 8; s++) face(id['0' + s], id['1' + s], id['2' + s]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
const wob = (x, y, z) => Math.sin(x * 5.1 + 1.3) * Math.sin(y * 5.7 + .4) * Math.sin(z * 5.3 + 2.1) * .6 + Math.sin(x * 11.3 + y * 7.1) * Math.sin(z * 12.7 - y * 9.2) * .4;
/** Tree crowns: a ball pushed in and out into clumps of leaves. */
export function leafBall(r) { const g = new THREE.IcosahedronGeometry(1, 5), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = r * (1 + .17 * wob(x * r / .2 + r * 9, y, z) + .05 * Math.sin(x * 31) * Math.sin(y * 29) * Math.sin(z * 33)); p.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); return g; }
const DIRS = [...Array(20)].map((_, i) => { const y = 1 - (i + .5) / 10, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
/** Contact shadows worked out once per model: how closed-in is each corner? Returns one array per geometry. */
export function shade(list) {
  let lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9], n = 0; for (const g of list) { const a = g.array; n += a.length / 3; for (let i = 0; i < a.length; i++) { const k = i % 3; if (a[i] < lo[k]) lo[k] = a[i]; if (a[i] > hi[k]) hi[k] = a[i]; } }
  if (n > 90000 || !n) return list.map(g => new Float32Array(g.array.length / 3));
  const N = 30, cell = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / N || 1, D = lo.map((v, k) => Math.floor((hi[k] - v) / cell) + 3), G = new Uint8Array(D[0] * D[1] * D[2]), at = (x, y, z) => { const i = Math.floor((x - lo[0]) / cell) + 1, j = Math.floor((y - lo[1]) / cell) + 1, k = Math.floor((z - lo[2]) / cell) + 1; return i < 0 || j < 0 || k < 0 || i >= D[0] || j >= D[1] || k >= D[2] ? -1 : i + D[0] * (j + D[1] * k); };
  for (const g of list) { const a = g.array; for (let t = 0; t < a.length; t += 9) { const ux = a[t + 3] - a[t], uy = a[t + 4] - a[t + 1], uz = a[t + 5] - a[t + 2], vx = a[t + 6] - a[t], vy = a[t + 7] - a[t + 1], vz = a[t + 8] - a[t + 2], q = Math.min(24, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz)) / cell * 1.3)); for (let i = 0; i <= q; i++) for (let j = 0; j <= q - i; j++) { const s = i / q, w = j / q, k = at(a[t] + ux * s + vx * w, a[t + 1] + uy * s + vy * w, a[t + 2] + uz * s + vz * w); if (k >= 0) G[k] = 1; } } }
  return list.map(({ array: a, normal: m }) => { const o = new Float32Array(a.length / 3), seen = new Map(); for (let i = 0; i < o.length; i++) {
    const x = a[i * 3], y = a[i * 3 + 1], z = a[i * 3 + 2], nx = m[i * 3], ny = m[i * 3 + 1], nz = m[i * 3 + 2], key = `${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)},${nx.toFixed(1)},${ny.toFixed(1)},${nz.toFixed(1)}`; if (seen.has(key)) { o[i] = seen.get(key); continue; } let sum = 0, c = 0;
    for (const [dx, dy, dz] of DIRS) { const f = dx * nx + dy * ny + dz * nz; if (f < .12) continue; c += f; for (let t = 1; t <= 7; t++) { const s = cell * (t + .7), Y = y + dy * s; const k = at(x + dx * s, Y, z + dz * s); if (Y < lo[1] - cell * .4) { sum += f * .75 * (1 - t / 9); break; } if (k >= 0 && G[k]) { sum += f * (1 - t / 9); break; } } }
    seen.set(key, o[i] = Math.min(1, Math.max(0, c ? sum / c - .06 : 0) * 1.15)); } return o; });
}
