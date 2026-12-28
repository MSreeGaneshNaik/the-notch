/* The opening: when the app starts, dust from the desktop is drawn into the notch, spells The Notch and is breathed in.
   const s = createStardust(canvas);  s.draw(t, {w, h, top, isle, dark, wide})
   t      seconds since the start. Every frame is worked out from t alone; from 0 back and from s.secs on it is exactly the resting notch
   w h    the notch's own size, top its distance from the top of the screen (an island hangs 3px lower), wide the CSS px that fit across the canvas
   All vector: the name is a set of outlines, and the shape and each grain are drawn from their formula at the display's own resolution. No pictures.
   The graphics chip moves the grains, so the page itself only counts time. Needs WebGL 2, which every supported Mac has; null without it. */
function createStardust(canvas) {
  // "The Notch" in Inter Display Bold (SIL Open Font License), outlines in CSS px around the middle of the word
  const NAME = 'M-128.5 -12.7H-116.6V19.6H-108.5V-12.7H-96.6V-19.6H-128.5ZM-84.9 4.2C-84.9 -0.2 -82.6 -2.1 -79.4 -2.1C-76.2 -2.1 -74.3 -0.1 -74.3 3.6V19.6H-66.6V2.2C-66.6 -4.8 -70.4 -8.8 -76.3 -8.8C-80.2 -8.8 -83 -7.1 -84.9 -4V-19.6H-92.7V19.6H-84.9ZM-48.3 20.3C-41.6 20.3 -36.2 16.4 -35.2 10.9H-42.3C-43 13.1 -45.1 14.4 -48.1 14.4C-52.2 14.4 -54.6 11.8 -54.7 7.7H-34.9V5.6C-34.9 -2.9 -40.4 -8.8 -48.6 -8.8C-56.6 -8.8 -62.3 -2.7 -62.3 5.7C-62.3 14.2 -56.8 20.3 -48.3 20.3ZM-54.6 2.7C-54.2 -0.8 -51.9 -2.9 -48.4 -2.9C-44.9 -2.9 -42.6 -0.8 -42.2 2.7ZM-19 19.6H-10.9V1.4C-10.9 -0.3 -10.9 -3.6 -11 -7.7C-8.8 -3.7 -6.8 -0.3 -5.7 1.5L5.8 19.6H14.3V-19.6H6.2V-0.2C6.2 1.5 6.3 4.7 6.4 7.7C4.8 4.9 3.1 1.9 2.2 0.4L-10.4 -19.6H-19ZM32.9 20.3C41.4 20.3 47.1 14.5 47.1 5.7C47.1 -3 41.4 -8.8 32.9 -8.8C24.5 -8.8 18.8 -3 18.8 5.7C18.8 14.5 24.5 20.3 32.9 20.3ZM32.9 14C29.1 14 26.6 10.9 26.6 5.7C26.6 0.6 29.2 -2.5 32.9 -2.5C36.7 -2.5 39.2 0.6 39.2 5.7C39.2 10.9 36.7 14 32.9 14ZM67.4 -8.2H61.7V-15.8H53.9V-8.2H49.1V-2.1H53.9V12.3C53.9 17.3 56.7 19.6 62.8 19.6H67.4V13.6H64.4C62.3 13.6 61.7 12.9 61.7 11V-2.1H67.4ZM83.6 20.3C91 20.3 96.4 15.6 96.7 9.2H89.1C88.6 12.1 86.9 14 83.7 14C79.8 14 77.5 10.8 77.5 5.7C77.5 0.7 79.8 -2.6 83.7 -2.6C86.8 -2.6 88.8 -0.6 89.2 2.2H96.7C96.2 -4.3 91 -8.8 83.6 -8.8C75.3 -8.8 69.6 -2.9 69.6 5.7C69.6 14.4 75.2 20.3 83.6 20.3ZM108.6 4.2C108.6 -0.2 110.9 -2.1 114.1 -2.1C117.3 -2.1 119.2 -0.1 119.2 3.6V19.6H126.9V2.2C126.9 -4.8 123.1 -8.8 117.2 -8.8C113.3 -8.8 110.5 -7.1 108.6 -4V-19.6H100.8V19.6H108.6Z';
  const SECS = 3.9, SIDE = 135, UP = 21, STEP = 1.05, SEED = 9;
  const gl = canvas.getContext('webgl2', {premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance'}); if (!gl) return null;

  const clamp = v => Math.max(0, Math.min(1, v)), spring = (t, resp, z) => { if (t <= 0) return 0; const w = 6.2832 / resp, d = w * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w * t) * (Math.cos(d * t) + z * w / d * Math.sin(d * t)); };

  /* grains: home x y, start x y, two randoms, delay. One in each cell of a fine grid, so the letters fill evenly */
  let seed = SEED; const rnd = () => ((seed = Math.imul(seed ^ seed >>> 15, 2246822519) + 0x6D2B79F5 | 0) >>> 0) / 4294967296;
  const path = new Path2D(NAME), pen = document.createElement('canvas').getContext('2d'), list = [];
  for (let y = -UP; y < UP; y += STEP) for (let x = -SIDE; x < SIDE; x += STEP) {
    const px = x + rnd() * STEP, py = y + rnd() * STEP; if (!pen.isPointInPath(path, px, py)) continue;
    const a = rnd() * 6.2832, d = 170 + rnd() * 230; list.push(px, py, Math.cos(a) * d * 1.25, Math.abs(Math.sin(a)) * d * .85, rnd(), rnd(), rnd() * .5 + (px + SIDE) / (2 * SIDE) * .28);
  }
  const N = list.length / 7;

  /* the notch's outline as a distance: below 0 inside. Square at the top with small flares, or round all over for an island */
  const SHAPE = `uniform vec4 body;uniform float flare,k,wide,tall,big,glow,t;uniform bool isle,dark;
float shape(vec2 p,float flare){float x=abs(p.x),w=body.x*.5,h=body.y,r=body.z;p.y-=body.w;
 if(isle){vec2 q=abs(vec2(x,p.y-h*.5))-vec2(w,h*.5)+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
 vec2 q=vec2(x-w,p.y-h)+r;float d=length(max(q,0.))+min(max(q.x,q.y),0.)-r;
 if(flare>.1){vec2 e=vec2(x-w,p.y);d=min(d,max(max(flare-distance(e,vec2(flare)),-e.x-1.),max(e.x,e.y)-flare));}
 return d;}
`;
  let stage, dust;
  const start = () => {
    const make = (vs, fs) => { const p = gl.createProgram(); for (const [kind, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const o = gl.createShader(kind); gl.shaderSource(o, '#version 300 es\nprecision highp float;\n' + src); gl.compileShader(o); gl.attachShader(p, o); }
      ['home', 'from', 'luck', 'wait'].forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); const at = {}; return {p, u: n => at[n] ??= gl.getUniformLocation(p, n)}; };
    stage = make('void main(){gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,0.,1.);}', SHAPE + `out vec4 o;
void main(){vec2 p=vec2(gl_FragCoord.x/k-wide*.5,tall-gl_FragCoord.y/k);float d=shape(p,flare),s=clamp(.68-shape(p-vec2(0.,14.),0.)/40.,0.,1.);s=s*s*(3.-2.*s);
 float g=max(0.,1.-length(p-vec2(0.,body.w+body.y))/250.),n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5; // a grain of noise keeps the glow free of bands
 vec4 c=vec4(.863,.149,.149,1.)*glow*g*g*g;c=c*(1.-.3*big*s*s)+vec4(0.,0.,0.,.3*big*s*s);c=max(c+n/255.*step(.002,c.a),0.);
 o=mix(c,vec4(0.,0.,0.,1.),clamp(.5-d*k,0.,1.));}`);
    dust = make(SHAPE + `in vec2 home,from,luck;in float wait;out vec4 col;out float size;
vec3 hue(float h){return h<.25?vec3(.973,.443,.443):h<.5?vec3(.988,.647,.647):h<.75?vec3(.996,.886,.886):vec3(1.,.961,.961);}
void main(){float q=clamp((t-.08-wait)/1.05,0.,1.),e=q*q*q*(q*(q*6.-15.)+10.),g=clamp((t-2.66-luck.x*.24)/.44,0.,1.);g=g*g*g;
 float a=(1.-e)*1.5,cs=cos(a),sn=sin(a),z=luck.x;vec2 v=from*(1.-e);float dy=v.y*cs+v.x*sn*.5;
 vec2 p=home+vec2(0.,body.w+72.)+vec2(v.x*cs-v.y*sn*.5,sqrt(dy*dy+400.)-20.)+vec2(sin(t*2.4+z*30.),cos(t*2.1+z*41.))*.3*e;
 p=mix(p,vec2(home.x*.05,body.w+15.),g);
 float s=(.95+luck.y*.75)*(1.-g*.5),in_=clamp(.5-shape(p,0.)/6.,0.,1.),shine=exp(-pow((home.x-mix(-200.,200.,clamp((t-1.85)/.75,0.,1.)))/22.,2.))*e;
 vec3 c=mix(dark?mix(vec3(.973,.443,.443),vec3(.996,.886,.886),z*z):mix(vec3(.498,.114,.114),vec3(.863,.149,.149),z),hue(fract(z*7.)),in_);c=mix(c,vec3(1.),shine);
 float o=smoothstep(0.,.16,q)*(1.-smoothstep(.8,1.,g))*mix(.85,1.,e)*clamp((wide*.5-abs(p.x))/50.,0.,1.)*clamp((tall-p.y)/60.,0.,1.);
 size=s*k;col=vec4(c*o,o);gl_Position=o>0.?vec4(p.x/wide*2.,1.-p.y/tall*2.,0.,1.):vec4(2.,2.,2.,1.);gl_PointSize=size+1.5;}`,
    'in vec4 col;in float size;out vec4 o;void main(){o=col*clamp(size*.5+.5-length(gl_PointCoord-.5)*(size+1.5),0.,1.);}');
    dust.vao = gl.createVertexArray(); gl.bindVertexArray(dust.vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.STATIC_DRAW);
    [[2, 0], [2, 8], [2, 16], [1, 24]].forEach(([n, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 28, at); }); gl.bindVertexArray(null);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  };
  start(); canvas.addEventListener('webglcontextlost', e => e.preventDefault()); canvas.addEventListener('webglcontextrestored', start);

  function draw(t, g) {
    const W = canvas.clientWidth, H = canvas.clientHeight, dpr = Math.min(devicePixelRatio || 1, 3), cw = Math.round(W * dpr), ch = Math.round(H * dpr); if (!cw) return;
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    const wide = g.wide || W, k = cw / wide, on = t > 0 && t < SECS, rest = v => (v = clamp((t - SECS + .4) / .4), v * v * (3 - 2 * v)); // over the last moments the shape eases onto the real notch, so nothing jumps
    const to = (v, big, a, b, r1, r2) => on ? v + (big - v) * (spring(t - a, r1, .74) - spring(t - b, r2, .84)) * (1 - rest()) : v;
    const w = to(g.w, 356, .1, 3.08, .6, .4), h = to(g.h, 116, .16, 3.1, .62, .4), grown = clamp((h - g.h) / 60), r = g.isle ? Math.min(h / 2, g.h / 2 + (h - g.h) * .24) : Math.min(28, 11 + Math.max(0, h - g.h) * .3);
    gl.viewport(0, 0, cw, ch); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    const set = p => { gl.useProgram(p.p); gl.uniform4f(p.u('body'), w, h, r, g.top || 0); gl.uniform1i(p.u('isle'), +!!g.isle); gl.uniform1i(p.u('dark'), +!!g.dark);
      for (const [n, v] of [['flare', Math.max(0, Math.min(10, (w - g.w) / 3))], ['k', k], ['wide', wide], ['tall', ch / k], ['big', grown], ['glow', on ? .3 * clamp((t - .1) / .6) * (1 - clamp((t - 2.95) / .45)) : 0], ['t', t]]) gl.uniform1f(p.u(n), v); };
    gl.bindVertexArray(null); set(stage); gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (on) { set(dust); gl.bindVertexArray(dust.vao); gl.drawArrays(gl.POINTS, 0, N); }
  }
  return {secs: SECS, grains: N, draw, free() { gl.getExtension('WEBGL_lose_context')?.loseContext(); }};
}
