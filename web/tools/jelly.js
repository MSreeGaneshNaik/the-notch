/* Jelly slider for volume and brightness. The track and its engraved number are SVG; the rubber, its glow and the light it throws are
   a small WebGL mesh drawn at the display's own resolution, because the shading changes along and across the strip at once.
   Units: the track is 186 x 29, with 28 of headroom for the arch and 44 below for the thrown light. */
const JELLY = {W: 186, T: 29, UP: 28, DOWN: 44, PAD: 12, D: 26, SX: 3.5, M: 72};
const jellyVS = `#version 300 es
in vec2 pos,nor;in vec3 at;uniform vec4 view;uniform float shift;out vec3 a;out vec2 n;out float wx;
void main(){a=at;n=nor;wx=pos.x;vec2 p=pos+vec2(-nor.x,nor.y)*shift;gl_Position=vec4((p-view.xy)/view.zw*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);}`;
/* what the strip does to the light around it: a bright floor under the arch, an amber pool, and the beams on the panel */
const jellyLight = `#version 300 es
precision highp float;in vec3 a;in vec2 n;out vec4 o;uniform float h,x0,top,dark;
float blob(vec2 d){return exp(-dot(d,d));}
float beam(float x,float l,float r,float w){return smoothstep(l-w,l+w,x)-smoothstep(r-w,r+w,x);}
void main(){vec2 p=a.xy;vec4 c=vec4(0.);
 vec2 q=abs(p-vec2(93.,14.5))-vec2(78.5,0.);float s=length(max(q,0.))-14.5;float in_=smoothstep(.3,-.3,s);
 #define ADD(col,al) {float k=clamp(al,0.,1.);c=vec4(col,1.)*k+c*(1.-k);}
 float mid=mix(x0,h,.42),wide=max(h-x0,20.);
 ADD(mix(vec3(1.),vec3(1.,.72,.42),dark),in_*mix(.95,.3,dark)*smoothstep(2.,14.,top)*blob((p-vec2(mid,27.))/vec2(wide*.34,13.)))
 ADD(vec3(.36,.2,.1),in_*mix(.3,.5,dark)*blob((p-vec2(h+3.,13.))/vec2(12.,17.)))
 ADD(vec3(1.,.5,.13),in_*.85*blob((p-vec2(h+5.,27.))/vec2(17.,11.)))
 float d=max(p.y-28.6,0.),x=p.x-d*.52,out_=1.-in_;out_*=step(14.,p.y);
 float w=1.6+d*.2;
 ADD(vec3(.96,.5,.16),out_*mix(.62,.5,dark)*beam(x,h-17.,h+1.,w)*exp(-d/15.))
 ADD(vec3(1.,.74,.34),out_*mix(.7,.6,dark)*beam(x,h-12.,h-5.,w*.7)*exp(-d/8.))
 ADD(vec3(1.,.55,.2),out_*.34*blob((p-vec2(h+4.,29.))/vec2(20.,8.)))
 c*=smoothstep(72.5,52.,p.y)*smoothstep(198.,184.,p.x);c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/110.*step(.004,c.a);o=clamp(c,0.,1.);}`;
/* the rubber: at = (distance along 0..1, units to the free end, 0 front .. 1 back). layer 0 is its underside, 1 its face */
const jellyBody = `#version 300 es
precision highp float;in vec3 a;in vec2 n;in float wx;out vec4 o;uniform float layer,k,dark,depth;
vec3 ramp(float t){vec3 milk=mix(vec3(.90,.875,.86),vec3(.50,.45,.42),dark),gold=vec3(.985,.70,.36),amb=vec3(.93,.46,.12),burnt=vec3(.70,.225,.055);
 vec3 c=mix(milk,gold,smoothstep(.2,.62,t)*.92);c=mix(c,amb,smoothstep(.5,.8,t));return mix(c,burnt,smoothstep(.72,.95,t)*(.35+.65*k));}
void main(){float R=10.5,b=depth*.5-abs(a.z*depth-depth*.5),e=a.y;
 float d=(e<R&&b<R)?R-length(vec2(R-e,R-b)):min(e,b);float al=smoothstep(0.,fwidth(d)*1.3+1e-4,d);
 vec3 N=normalize(vec3(n,.35));float up=n.y,t=clamp(pow(a.x,1.18-.45*k),0.,1.);
 vec3 c=ramp(t);float tip=smoothstep(19.,9.,e);
 if(layer<.99){ // rim: lit glass on top, deep colour underneath
  vec3 deep=mix(c*c*mix(1.02,.8,t),vec3(.80,.25,.05),tip*.8),lit=mix(vec3(1.),vec3(1.,.80,.42),smoothstep(.2,.7,t));
  lit=mix(lit,lit*.62,dark*(1.-t));c=mix(deep,lit,smoothstep(.35,.95,layer)*.92);
  c=mix(c,vec3(1.,.70,.25),tip*(1.-layer)*.7*smoothstep(.75,.0,a.z));
 }else{
  float down=smoothstep(.0,.85,n.x),rise=smoothstep(.1,.95,-n.x);
  c=mix(c,c*mix(vec3(.93,.80,.62),vec3(.95,.8,.7),t),down*.6);              // light travels further through the falling side
  c=mix(c,mix(vec3(.60,.585,.58),vec3(.22,.21,.21),dark),rise*.62);          // the riser turns away from the light
  float crest=exp(-pow((n.x+.12)/.33,2.))*smoothstep(.02,.12,a.x)*(1.-tip);
  c=mix(c,vec3(1.,.985,.95),crest*(1.-smoothstep(.1,.75,t))*mix(.55,.22,dark)*smoothstep(-.1,.7,a.z));   // milky sheen along the back
  c+=vec3(.20,.13,.03)*exp(-pow((t-.5)/.16,2.))*exp(-pow((a.z-.42)/.34,2.))*(.5+.5*k);   // glow held inside
  vec3 peach=mix(vec3(.93,.50,.24),vec3(1.,.735,.56),.25+.75*smoothstep(.1,.95,a.z));
  c=mix(c,peach,tip*.86);
  float side=smoothstep(3.4,.3,d);
  c=mix(c,mix(c*c,vec3(.86,.27,.05),tip),side*mix(.35,.95,tip)*smoothstep(1.,.55,a.z+(e<R?-.3:0.)));   // colour pools at the edge
  c=mix(c,vec3(1.,.96,.90),smoothstep(1.5,.35,d)*smoothstep(.62,.95,a.z)*mix(.8,.35,dark*(1.-t)));     // back edge catches the light
  c+=vec3(1.,.9,.8)*.34*exp(-pow((e-9.)/4.5,2.)-pow((a.z-.78)/.10,2.));     // small gloss on the grip
 }
 c=mix(c,mix(vec3(.985,.875,.875),vec3(.13,.13,.14),dark),(1.-smoothstep(.02,.2,a.x))*.75); // at the root it takes the track's colour
 float solid=mix(mix(.74,.55,dark),1.,smoothstep(.02,.42,t));
 c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/160.; // hides banding
 // the root is cut to the track's round end and melts into its floor, so the rubber grows out of the track
 vec2 cap=vec2(min(wx-14.5,0.),mix(12.5,-13.5,a.z));al*=smoothstep(14.5,13.4,length(cap)*step(wx,14.5))*smoothstep(.5,17.,wx);
 al*=solid;o=vec4(clamp(c,0.,1.)*al,al);}`;

function jellyTrack(id, dark) {
  const c = dark ? {top: '#08090a', mid: '#141518', low: '#24262a', rim: '#ffffff24', num: '#b8a2a4', cut: '#000'} : {top: '#d9a3a3', mid: '#f6cfcf', low: '#fde3e3', rim: '#ffffff', num: '#7f1d1d', cut: '#ffffffb0'};
  return `<svg aria-hidden="true" viewBox="0 -28 186 57"><defs>
<linearGradient id="${id}a" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${c.top}"/><stop offset=".22" stop-color="${c.mid}"/><stop offset="1" stop-color="${c.low}"/></linearGradient>
<linearGradient id="${id}b"><stop stop-color="#000" stop-opacity=".12"/><stop offset=".13" stop-color="#000" stop-opacity=".05"/><stop offset=".3" stop-color="#000" stop-opacity="0"/></linearGradient>
<linearGradient id="${id}c" x1="0" y1="0" x2="0" y2="1"><stop offset=".3" stop-color="${c.rim}" stop-opacity="0"/><stop offset="1" stop-color="${c.rim}"/></linearGradient></defs>
<rect x="-.7" y="-.5" width="187.400" height="30.500" rx="15.200" fill="url(#${id}c)"/><rect width="186" height="29" rx="14.500" fill="url(#${id}a)"/><rect width="186" height="29" rx="14.500" fill="url(#${id}b)"/>
<g text-anchor="end" style="font:500 15px 'DIN Condensed','Avenir Next Condensed','Roboto Condensed','Arial Narrow',-apple-system,sans-serif"><text x="173.500" y="20.600" fill="${c.cut}" data-n></text><text x="173.500" y="20" fill="${c.num}" data-n></text></g></svg>`;
}

/* one WebGL surface, compiled once at load, paints every slider; each slider keeps a plain canvas that receives the picture */
const jellies = []; // every painted slider, in the page or not: a lost context leaves them all plain
const jellyGL = (() => {
  const {W, T, UP, DOWN, PAD, M} = JELLY, canvas = document.createElement('canvas'), gl = canvas.getContext('webgl2', {premultipliedAlpha: true, antialias: true}); if (!gl) return null;
  const make = (vs, fs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); }
    ['pos', 'nor', 'at'].forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    const u = {}; return {p, u: n => u[n] ??= gl.getUniformLocation(p, n)}; };
  const light = make(jellyVS, jellyLight), body = make(jellyVS, jellyBody); if (!light || !body) return null;
  const x = -PAD, y = -UP, w = W + PAD * 2, hh = UP + T + DOWN, quad = new Float32Array([[x, y], [x + w, y], [x, y + hh], [x + w, y + hh]].flatMap(([a, b]) => [a, b, 0, 0, a, b, 0]));
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); [[0, 2, 0], [1, 2, 8], [2, 3, 16]].forEach(([i, n, o]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 28, o); });
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  canvas.addEventListener('webglcontextlost', () => jellies.forEach(e => e.classList.add('plain')));
  return {lost: () => gl.isContextLost(), ratio: hh / w, paint(ctx, pw, ph, mesh, {h, x0, top, k, dark, depth}) {
    if (canvas.width < pw || canvas.height < ph) { canvas.width = Math.max(canvas.width, pw); canvas.height = Math.max(canvas.height, ph); }
    gl.viewport(0, canvas.height - ph, pw, ph); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(light.p); gl.uniform4f(light.u('view'), x, y, w, hh); gl.uniform1f(light.u('shift'), 0); gl.uniform1f(light.u('h'), h); gl.uniform1f(light.u('x0'), x0); gl.uniform1f(light.u('top'), top); gl.uniform1f(light.u('dark'), dark);
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.useProgram(body.p); gl.uniform4f(body.u('view'), x, y, w, hh); gl.uniform1f(body.u('k'), k); gl.uniform1f(body.u('dark'), dark); gl.uniform1f(body.u('depth'), depth);
    gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 7; i++) { gl.uniform1f(body.u('layer'), i / 6); gl.uniform1f(body.u('shift'), 2.3 * (1 - i / 6)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, M * 2); } // the thickness, stacked from the underside up
    ctx.clearRect(0, 0, pw, ph); ctx.drawImage(canvas, 0, 0, pw, ph, 0, 0, pw, ph);
  }};
})();

function bindJelly(canvas, opt) {
  if (!jellyGL || jellyGL.lost()) return null;
  jellies.push(canvas.parentNode);
  const {T, D, SX, M} = JELLY, N = 20, STEP = 1 / 240, X0 = 0, LO = 44, HI = 169, ctx = canvas.getContext('2d'), mesh = new Float32Array(M * 2 * 7);
  let dark = +opt.dark, later = 0, tint = 0;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let target = (opt.value ?? 50) / 100, h = LO + (HI - LO) * target, hv = 0, shown = target * 100, raf = 0, last = 0, acc = 0, still = 0, p;

  function rest() {
    h = LO + (HI - LO) * target; hv = 0; shown = target * 100;
    p = Array.from({length: N}, (_, i) => { const t = i / (N - 1), x = X0 + (h - X0) * t, y = Math.sin(Math.PI * t) * 20; return {x, y, px: x, py: y}; });
    for (let i = 0; i < 500; i++) step();
  }
  /* One 1/240 s tick, so it feels the same at 60, 90 and 120 fps */
  function step() {
    const goal = LO + (HI - LO) * target, was = h;
    hv += ((goal - h) * 900 - hv * 48) * STEP; h += hv * STEP;                               // handle: quick, a hair of overshoot
    shown += ((h - LO) / (HI - LO) * 100 - shown) * (1 - Math.exp(-STEP / .07));             // the number trails the hand
    const w = h - X0, len = Math.min(Math.pow(w ** 4 + 100 ** 4, .25), w * 1.55), seg = len / (N - 1); // rubber: squeezed it arches, pulled it stretches
    for (let i = 1; i < N - 2; i++) {
      const q = p[i], vx = (q.x - q.px) * .975, vy = (q.y - q.py) * .975, drag = (h - was) * (i / (N - 1)) * .85; // the whole strip is dragged along
      q.px = q.x + drag; q.py = q.y; q.x += vx + drag; q.y += vy;
    }
    const pin = () => { p[0].x = X0; p[0].y = 0; p[N - 1].x = h; p[N - 1].y = 0; for (const i of [2, 3]) { p[N - i].x = h - seg * (i - 1); p[N - i].y = 0; } p[1].x = X0 + seg; p[1].y = 0; p[2].x = Math.max(p[2].x, X0 + seg * 1.6); }; // the root lies flat in the track on the left, the grip is held flat on the right
    for (let k = 0; k < 14; k++) {
      pin();
      for (let i = 0; i < N - 1; i++) pull(p[i], p[i + 1], seg, .5);
      for (let i = 0; i < N - 2; i++) pull(p[i], p[i + 2], seg * 2, .1);
      for (let i = 0; i < N - 4; i++) pull(p[i], p[i + 4], seg * 4, .03);
      for (let i = 1; i < N - 2; i++) { if (p[i].y < 0) p[i].y = 0; if (p[i].x < X0 - 5) p[i].x = X0 - 5; }
    }
    pin();
  }
  function pull(a, b, d, s) { const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1e-6, m = (l - d) / l * s; a.x += dx * m; a.y += dy * m; b.x -= dx * m; b.y -= dy * m; }

  /* smooth curve through the 20 rubber points, with its normal and the distance left to the free end */
  function build() {
    const c = [], at = (i, k) => p[Math.max(0, Math.min(N - 1, i))][k];
    for (let j = 0; j < M; j++) { const f = j / (M - 1) * (N - 1), i = Math.min(N - 2, f | 0), t = f - i;
      const s = k => { const a = at(i - 1, k), b = at(i, k), q = at(i + 1, k), d = at(i + 2, k); return .5 * (2 * b + (q - a) * t + (2 * a - 5 * b + 4 * q - d) * t * t + (3 * b - a - 3 * q + d) * t * t * t); };
      c.push([s('x'), s('y')]); }
    const len = [0]; for (let j = 1; j < M; j++) len.push(len[j - 1] + Math.hypot(c[j][0] - c[j - 1][0], c[j][1] - c[j - 1][1]));
    let top = 0;
    for (let j = 0, o = 0; j < M; j++) { const a = c[Math.max(0, j - 1)], b = c[Math.min(M - 1, j + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; top = Math.max(top, c[j][1]);
      for (const v of [0, 1]) { mesh[o++] = c[j][0] + 5 * j / (M - 1) + SX * v; mesh[o++] = T - 3 - c[j][1] * .92 - D * v + v; mesh[o++] = nx; mesh[o++] = ny; mesh[o++] = len[j] / len[M - 1]; mesh[o++] = len[M - 1] - len[j]; mesh[o++] = v; } }
    return top;
  }
  function draw() {
    const pw = Math.round(canvas.clientWidth * Math.min(devicePixelRatio || 1, 2)), ph = Math.round(pw * jellyGL.ratio); opt.onValue(shown); if (!pw) return;
    if (canvas.width !== pw) { canvas.width = pw; canvas.height = ph; }
    const top = build(); jellyGL.paint(ctx, pw, ph, mesh, {h: h + 5, x0: X0, top, k: Math.max(0, Math.min(1, (h - LO) / (HI - LO))), dark, depth: D});
  }
  function frame(now) {
    raf = 0; if (canvas.closest('[inert]')) { rest(); draw(); return; }                      // closed or another tab: jump to the end and sleep
    acc += Math.min(.05, (now - last) / 1000); last = now;
    while (acc >= STEP) { step(); acc -= STEP; }
    draw();
    let m = Math.abs(hv) * STEP + Math.abs(target * 100 - shown) * .01; for (const q of p) { m = Math.max(m, Math.abs(q.x - q.fx) || 0, Math.abs(q.y - q.fy) || 0); q.fx = q.x; q.fy = q.y; } // against the last frame: inside a step the pulls never quite cancel
    still = m < .004 ? still + 1 : 0; if (still < 8) raf = requestAnimationFrame(frame);     // sleeps once settled
  }
  rest(); draw();
  new ResizeObserver(() => draw()).observe(canvas);
  let dpr = devicePixelRatio; Notch.on('open', o => { if (o && dpr !== devicePixelRatio) { dpr = devicePixelRatio; draw(); } }); // the notch moved to a sharper screen
  return {
    theme(d) { dark = +d; clearTimeout(tint); if (canvas.closest('[inert]')) tint = setTimeout(draw, 700 + Math.random() * 500); else draw(); }, // hidden sliders repaint one by one after the flip
    set(v) { target = Math.max(0, Math.min(1, v / 100)); if (calm.matches) { rest(); draw(); return; }
      if (canvas.closest('[inert]')) { clearTimeout(later); later = setTimeout(() => { rest(); draw(); }, 120); return; }
      still = 0; if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } },
    stop() { cancelAnimationFrame(raf); raf = 0; }
  };
}

/* Notch wiring: a labelled jelly slider with a native range over the handle's travel. el.set(v) moves it silently.
   Without WebGL the native range simply shows itself. */
{let n=0;
Notch.jelly=({label,min=0,max=100,value,on,out})=>{
 const id='jelly'+n++,e=document.createElement('label');e.className='jelly';e.innerHTML='<span></span><canvas></canvas><input type="range">';
 const [art,cv,i]=e.children;Object.assign(i,{min,max});i.setAttribute('aria-label',label);let s,v=value,txt='';
 const pct=()=>Math.max(0,(v-min)/(max-min)*100),plain=()=>{s=null;e.classList.add('plain')};
 const say=p=>{const t=Math.round(v<min&&p<1?v:min+(max-min)*p/100)+'%';if(t===txt)return;txt=t;art.querySelectorAll('[data-n]').forEach(x=>x.textContent=t);if(out){out.textContent=t;out.classList.toggle('on',p>68)}art.classList.toggle('hid',p>68)};
 Notch.on('dark',dark=>{art.innerHTML=jellyTrack(id,dark);txt='';
  if(s===undefined){s=bindJelly(cv,{value:pct(),dark,onValue:say});if(!s)plain()}else s?.theme(dark);say(pct())});
 e.set=x=>{if(x===v)return;v=x;i.value=x;i.setAttribute('aria-valuetext',Math.round(x)+'%');s?s.set(pct()):say(pct())};
 i.value=v;i.oninput=()=>{v=null;e.set(+i.value);on(+i.value)};return e}}
