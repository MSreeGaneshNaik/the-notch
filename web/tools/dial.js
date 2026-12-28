/* Alarm, timer and stopwatch: drag a particle sun over a dotted sky and the digits re-form.
   const d = createTimeDial(canvas, {mode: 'alarm'|'timer'|'stopwatch', value, dark, onChange: v => {}, busy: () => bool});
   value is minutes for alarm (0-1439) and timer (0-60), seconds for the stopwatch.
   While busy() the sun must be dragged to change the value; otherwise a press anywhere moves it there.
   d.set(v)  d.theme(dark)  d.mode('timer', 25)  d.stop()   Size the canvas in CSS, 420 x 236 is the design size.
   Dragging works on the canvas itself; pair it with a visually hidden <input type="range"> for keyboard and VoiceOver.
   `density` scales the 92 000 grains (default 1). The springs run on the graphics chip, and dots are drawn at the display's own
   resolution, so they stay as crisp as vector. Without WebGL 2 the dial is drawn plainly, with the same behaviour. */
const dialGlyphs = {};
function createTimeDial(canvas, opt) {
  const W = 420, H = 236, GROUND = 196, WIDE = [54, 54, 26, 54, 54], calm = matchMedia('(prefers-reduced-motion: reduce)');
  let seed = 7; const rnd = () => ((seed = Math.imul(seed ^ seed >>> 15, 2246822519) + 0x6D2B79F5 | 0) >>> 0) / 4294967296;
  let mode = opt.mode || 'alarm', value = opt.value ?? 480, dark = opt.dark !== false, raf = 0, last = 0, quiet = 0, u = 0.5, su = 0.5, text = '', holding = false, from = null;
  const MAX = () => mode === 'alarm' ? 1435 : 60, SNAP = () => mode === 'alarm' ? 5 : 1;

  /* the sky: a squared-off arch from ground to ground */
  const arc = t => { const a = Math.PI * (1 - t), c = Math.cos(a), s = Math.sin(a), e = 0.62; return [W / 2 + Math.sign(c) * Math.pow(Math.abs(c), e) * 176, GROUND - 6 - Math.pow(s, e) * 160]; };

  /* grains, in buffer order: 61 sky dots, the ground, the sun, five digits, the grab ring.
     spot: x y vx vy. trait: home x y (sun: place in the disc; ground: its dune wave and a random), random, kind (0 sky, 1 ground, 2 sun, 3 ring, 4-8 digit) */
  const d = opt.density || 1, LAND = Math.round(22500 * d), SUN = Math.round(12300 * d), SIZES = WIDE.map(w => Math.round((w > 30 ? 13350 : 3600) * d));
  const FREE = 61 + LAND, FIRST = SIZES.map((_, i) => FREE + SUN + SIZES.slice(0, i).reduce((a, b) => a + b, 0)), RING = FIRST[4] + SIZES[4], N = RING + 1;
  const spot = new Float32Array(N * 4), trait = new Float32Array(N * 4), put = (i, x, y, a, b, r, kind) => { spot[i * 4] = x; spot[i * 4 + 1] = y; trait.set([a, b, r, kind], i * 4); };
  for (let i = 0; i < 61; i++) { const [x, y] = arc(i / 60); put(i, x, y, i % 10 ? 0 : 1, 0, .5, 0); }
  for (let i = 61; i < FREE; i++) { const x = rnd() * W, z = Math.pow(rnd(), 1.5); put(i, x, GROUND + 1 + z * (H - GROUND - 2), Math.sin(x / 46 + z * 5) * .5 + Math.sin(x / 19 - z * 9) * .28, rnd(), rnd(), 1); }
  for (let i = FREE; i < FIRST[0]; i++) { const a = rnd() * 6.283, q = rnd(), r = q < .14 ? 1 + Math.pow(rnd(), 2.5) * .5 : q < .3 ? 1 : Math.sqrt(rnd()); put(i, 0, 0, Math.cos(a) * r, Math.sin(a) * r, rnd(), 2); } // a loose corona around a full disc
  put(RING, 0, 0, 0, 0, .5, 3);

  function glyph(ch, slot) { // random points inside a character, a few of them blown off its edge
    const n = SIZES[slot], w = WIDE[slot], key = ch + n; if (dialGlyphs[key]) return dialGlyphs[key];
    const S = 3, c = document.createElement('canvas'); c.width = w * S; c.height = 92 * S; const g = c.getContext('2d', {willReadFrequently: true});
    g.font = `700 ${84 * S}px -apple-system,BlinkMacSystemFont,"SF Pro Display",Inter,system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(ch, w * S / 2, 76 * S);
    const px = g.getImageData(0, 0, c.width, c.height).data, ink = [], out = new Float32Array(n * 2); for (let i = 0; i < c.width * c.height; i++) if (px[i * 4 + 3] > 128) ink.push(i);
    for (let i = 0; i < n; i++) { const at = ink[rnd() * ink.length | 0], far = rnd() < .1 ? 5 * rnd() * rnd() : 0, a = rnd() * 6.283; out[i * 2] = (at % c.width + rnd()) / S - w / 2 + Math.cos(a) * far; out[i * 2 + 1] = ((at / c.width | 0) + rnd()) / S + Math.sin(a) * far; }
    return dialGlyphs[key] = out;
  }
  // five characters fit: from 100 minutes on, hours and minutes, which stop at 99:59
  const label = () => { let v = mode === 'timer' ? Math.ceil(value * 60 - .001) : Math.floor(value + .001), pad = n => String(n).padStart(2, '0'); if (v >= 6000) v = Math.min(5999, Math.floor(v / 60)); return pad(Math.floor(v / 60)) + ':' + pad(v % 60); };
  const kicks = new Float32Array(5);
  function write(s, kick) {
    let x = W / 2 - 121;
    for (let i = 0; i < 5; i++) {
      const cx = x + WIDE[i] / 2; x += WIDE[i]; if (s[i] === text[i]) continue;
      const pts = glyph(s[i], i), from = FIRST[i], n = SIZES[i]; for (let j = 0; j < n; j++) { const k = (from + j) * 4; trait[k] = cx + pts[j * 2]; trait[k + 1] = 66 + pts[j * 2 + 1]; trait[k + 2] ||= rnd(); trait[k + 3] = 4 + i; }
      kicks[i] = kick; if (gl) { gl.bindBuffer(gl.ARRAY_BUFFER, traits); gl.bufferSubData(gl.ARRAY_BUFFER, from * 16, trait, from * 4, n * 4); }
    }
    text = s;
  }
  const place = () => mode === 'stopwatch' ? (value % 60) / 60 : Math.min(1, value / (mode === 'alarm' ? 1440 : 60));
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  function heat() { // red at the horizon, pink overhead; the alarm's night hours turn it into a moon
    const up = Math.pow(Math.sin(Math.PI * su), .7), day = mix(dark ? [220, 38, 38] : [248, 113, 113], dark ? [252, 165, 165] : [220, 38, 38], up);
    if (mode !== 'alarm') return day; const night = Math.max(0, Math.min(1, (Math.abs(su - .5) - .23) / .05)); return mix(day, dark ? [255, 245, 245] : [127, 29, 29], night);
  }

  const gl = canvas.getContext('webgl2', {premultipliedAlpha: true, antialias: false, powerPreference: 'low-power'}), ctx = gl ? null : canvas.getContext('2d');
  let traits, move, paint, spots, now = 0;
  function start() { // two programs: one moves the grains on the chip, one paints them
    const make = (vs, fs, out) => {
      const p = gl.createProgram(), add = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, '#version 300 es\nprecision highp float;\n' + src); gl.compileShader(o); gl.attachShader(p, o); };
      add(gl.VERTEX_SHADER, 'in vec4 spot,trait;float hash(float n){return fract(sin(n*91.345+3.7)*47453.5453);}\n' + vs); add(gl.FRAGMENT_SHADER, fs);
      gl.bindAttribLocation(p, 0, 'spot'); gl.bindAttribLocation(p, 1, 'trait'); if (out) gl.transformFeedbackVaryings(p, [out], gl.INTERLEAVED_ATTRIBS); gl.linkProgram(p);
      const at = {}; return {p, u: n => at[n] ??= gl.getUniformLocation(p, n)};
    };
    move = make(`uniform vec2 sun;uniform float dt,snap,salt,kick[5];out vec4 next;
void main(){vec2 x=spot.xy,v=spot.zw,home=trait.xy;float k=170.,c=17.;
 if(trait.w<2.5){home=sun+trait.xy*23.;k=260.+trait.z*520.;c=1.7*sqrt(k);} // looser grains trail behind the drag
 else{float f=kick[int(trait.w-3.5)],a=hash(trait.z+salt)*6.283;v+=f*(50.+hash(trait.z*7.+salt)*210.)*vec2(cos(a),sin(a));}
 for(int i=0;i<2;i++){v+=((home-x)*k-v*c)*dt;x+=v*dt;}
 next=snap>.5?vec4(home,0.,0.):vec4(x,v);}`, 'void main(){}', 'next');
    paint = make(`uniform vec2 sun;uniform vec3 heat,ink,glint;uniform float k,grab;out vec4 col;out float size,ring;
void main(){vec2 p=spot.xy;float a=0.,s=1.,h=hash(trait.z+.31);vec3 c=ink;ring=0.;
 if(trait.w<.5){a=trait.x>.5?.8:.5;s=trait.x>.5?2.4:1.1;if(distance(p,sun)<31.)a=0.;}
 else if(trait.w<1.5){float b=min(3.,floor((.5+trait.x-abs(p.x-sun.x)/${W}.*.55+(p.y<${GROUND + 3}.?.5:0.)+trait.y*.4)*3.));c=heat;a=(b<0.?0.:.09+b*.2)*(.45+h*.8);s=.45+h*h*.55;}
 else if(trait.w<2.5){c=mix(heat,glint,h*h*.6);a=p.y<${GROUND}.?.35+.6*h:0.;s=.5+trait.z*.5;}
 else if(trait.w<3.5){p=sun;c=glint.r>.95&&ink.r>.9?vec3(1.):ink;a=.9;s=grab;ring=1.2*k;}
 else{c=mix(ink,heat,h*h*.7);a=.4+.58*trait.z;s=.45+h*.5;}
 size=s*k;col=vec4(c*a,a);gl_Position=a>0.?vec4(p/vec2(${W / 2}.,-${H / 2}.)+vec2(-1.,1.),0.,1.):vec4(2.,2.,2.,1.);gl_PointSize=size+1.;}`,
    'in vec4 col;in float size,ring;out vec4 o;void main(){float d=length(gl_PointCoord-.5)*(size+1.),a=clamp(size*.5+.5-d,0.,1.);if(ring>0.)a*=clamp(d-(size*.5-ring)+.5,0.,1.);o=col*a;}');
    traits = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, traits); gl.bufferData(gl.ARRAY_BUFFER, trait, gl.DYNAMIC_DRAW);
    spots = [0, 1].map(() => { const buf = gl.createBuffer(), vao = gl.createVertexArray(), tf = gl.createTransformFeedback(); gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, spot, gl.DYNAMIC_COPY); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.enableVertexAttribArray(0);
      gl.bindBuffer(gl.ARRAY_BUFFER, traits); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0); gl.enableVertexAttribArray(1); gl.bindBuffer(gl.ARRAY_BUFFER, null);
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, tf); gl.bindBufferRange(gl.TRANSFORM_FEEDBACK_BUFFER, 0, buf, FREE * 16, (RING - FREE) * 16); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null); return {vao, tf}; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  function step(dt, snap) {
    if (!snap) su += (u - su) * (1 - Math.exp(-dt * 22)); if (!gl) return;
    gl.useProgram(move.p); gl.uniform2fv(move.u('sun'), arc(su)); gl.uniform1f(move.u('dt'), dt / 2); gl.uniform1f(move.u('snap'), +!!snap); gl.uniform1f(move.u('salt'), rnd()); gl.uniform1fv(move.u('kick'), kicks); kicks.fill(0);
    gl.bindVertexArray(spots[now].vao); now ^= 1; gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, spots[now].tf); gl.enable(gl.RASTERIZER_DISCARD);
    gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, FREE, RING - FREE); gl.endTransformFeedback();
    gl.disable(gl.RASTERIZER_DISCARD); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
  }
  function draw() {
    const dpr = Math.min(devicePixelRatio || 1, 3), k = (canvas.clientWidth || W) / W * dpr, w = Math.round(W * k), h = Math.round(H * k), c = heat(), ink = dark ? [255, 245, 245] : [127, 29, 29], [cx, cy] = arc(su);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    if (gl) {
      const rgb = (n, v) => gl.uniform3f(paint.u(n), v[0] / 255, v[1] / 255, v[2] / 255);
      gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(paint.p); gl.uniform2f(paint.u('sun'), cx, cy); rgb('heat', c); rgb('ink', ink); rgb('glint', dark ? [255, 226, 226] : [127, 29, 29]);
      gl.uniform1f(paint.u('k'), k); gl.uniform1f(paint.u('grab'), holding ? 17.2 : 13.2); gl.bindVertexArray(spots[now].vao); gl.drawArrays(gl.POINTS, 0, N); return;
    }
    ctx.setTransform(k, 0, 0, k, 0, 0); ctx.clearRect(0, 0, W, H); ctx.fillStyle = `rgb(${c})`; ctx.fillRect(0, GROUND, W, 1.2); ctx.beginPath(); ctx.arc(cx, cy, 23, 0, 7); ctx.fill();
    ctx.fillStyle = `rgb(${ink})`; ctx.font = '700 84px -apple-system,Inter,system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.fillText(text, W / 2, 142);
  }
  function frame(t) { raf = 0; const dt = Math.max(0, Math.min(.034, (t - last) / 1000)); last = t; step(dt); draw(); quiet = Math.abs(u - su) > 3e-4 || holding ? 0 : quiet + dt; if (quiet < 1.4) raf = requestAnimationFrame(frame); } // the slowest spring is still after 1.4 s
  function wake() { quiet = 0; if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  function settle() { su = u; kicks.fill(0); step(0, true); draw(); }
  function set(v, from) { value = v; u = place(); const s = label(); if (s !== text) write(s, calm.matches ? 0 : 1); if (calm.matches) settle(); else wake(); if (from) opt.onChange && opt.onChange(v); }
  function drag(e) { // nearest spot on the arch to the pointer
    const b = canvas.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * W, y = (e.clientY - b.top) / b.height * H; let best = 0, bd = 1e9;
    for (let i = 0; i <= 240; i++) { const q = arc(i / 240), d = (q[0] - x) ** 2 + (q[1] - y) ** 2; if (d < bd) { bd = d; best = i / 240; } }
    set(Math.min(MAX(), Math.round(best * (mode === 'alarm' ? 1440 : 60) / SNAP()) * SNAP()), true);
  }
  canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown', e => { if (mode === 'stopwatch') return; from = opt.busy?.() ? e : null;
    if (from) { const b = canvas.getBoundingClientRect(), [x, y] = arc(su); if (Math.hypot((e.clientX - b.left) / b.width * W - x, (e.clientY - b.top) / b.height * H - y) > 36) return; }
    holding = true; canvas.setPointerCapture(e.pointerId); if (from) wake(); else drag(e); });
  canvas.addEventListener('pointermove', e => { if (!holding || from && Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) < 4) return; from = null; drag(e); }); // a shaky click is not a drag
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { holding = false; wake(); });
  canvas.addEventListener('webglcontextlost', e => e.preventDefault()); canvas.addEventListener('webglcontextrestored', () => { start(); settle(); });
  if (gl) start(); u = place(); write(label(), 0); settle();
  return {
    set, theme(d) { dark = d; draw(); }, mode(m, v) { mode = m; set(v); }, stop() { cancelAnimationFrame(raf); raf = 0; }
  };
}
