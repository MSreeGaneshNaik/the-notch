/* Jelly slider for volume and brightness, rebuilt from the reel Boss chose. The slot and its engraved number are SVG; the rubber, the light it
   catches and the light it throws are a small WebGL mesh drawn at the display's own resolution, on transparency.
   The slot is 186 x 29 units, with UP of headroom for the arch and DOWN below for the thrown light. The rubber and the shaders
   count in the reel's own units ("u"), K to one of these: the slot runs from x = 90 to 1134 and its front lip lies at y = 371. */
const JELLY = {W: 186, T: 29, UP: 44, DOWN: 26, PAD: 12, K: 1044 / 186, LOW: 391, HIGH: 1056, FLOOR: 371};
const jellyTip = v => JELLY.LOW + (JELLY.HIGH - JELLY.LOW) * v / 100; // the end of the strip at a value

/* The rubber: a chain of 24 points in the plane of the strip's front edge (x right, y up from the slot floor).
   The left end is pinned in the slot and can swing; the last few points lie flat in the handle.
   The constants were fitted to the reel. */
const REEL = {x0: 195.59, len: 622.24, ks: 30035, ds: 580, kb: 29046, db: 6.622, hinge: 43459, lean: 3.162, air: 26.594, g: -11497, grip: 32.546, taper: -1.9};
function makeRubber(tip) {
  const P = REEL, N = 24, SUB = 1 / 2400, GRIP = 5;
  const x = new Float64Array(N), y = new Float64Array(N), vx = new Float64Array(N), vy = new Float64Array(N), fx = new Float64Array(N), fy = new Float64Array(N);
  let hx = tip, hv = 0;
  const l = () => P.len / (N - 1);
  function step(target) {          // target: where the end of the strip is held now
    hv = (target - hx) / SUB; hx = target;
    const near = Math.max(0, Math.min(1, (540 - hx) / 150)), lean = P.lean + (1.35 - P.lean) * near * near * (3 - 2 * near);   // squeezed right up, it rises and packs shorter instead of folding back
    const L = l() * (1 - .2 * near); fx.fill(0); fy.fill(0);
    for (let i = 0; i < N - 1; i++) {                       // stretch, with damping along the strip
      const dx = x[i + 1] - x[i], dy = y[i + 1] - y[i], d = Math.hypot(dx, dy) || 1e-6, ux = dx / d, uy = dy / d;
      const f = P.ks * (d - L) + P.ds * ((vx[i + 1] - vx[i]) * ux + (vy[i + 1] - vy[i]) * uy);
      fx[i] += f * ux; fy[i] += f * uy; fx[i + 1] -= f * ux; fy[i + 1] -= f * uy;
    }
    for (let i = 1; i < N - 1; i++) {                       // bending, with its own damping
      const bx = x[i - 1] - 2 * x[i] + x[i + 1], by = y[i - 1] - 2 * y[i] + y[i + 1];
      const wx = vx[i - 1] - 2 * vx[i] + vx[i + 1], wy = vy[i - 1] - 2 * vy[i] + vy[i + 1];
      const k = P.kb * (1 + P.taper * (i / N - .5)), gx = k * bx + P.db * wx, gy = k * by + P.db * wy;
      fx[i - 1] -= gx; fy[i - 1] -= gy; fx[i] += 2 * gx; fy[i] += 2 * gy; fx[i + 1] -= gx; fy[i + 1] -= gy;
    }
    fx[1] += P.hinge * (Math.cos(lean) * L - (x[1] - x[0])); fy[1] += P.hinge * (Math.sin(lean) * L - (y[1] - y[0]));
    for (let i = 1; i < N - GRIP; i++) {
      vx[i] += (fx[i] - P.air * vx[i]) * SUB; vy[i] += (fy[i] - P.air * vy[i] - P.g) * SUB;
      x[i] += vx[i] * SUB; y[i] += vy[i] * SUB;
      if (y[i] < 0) { y[i] = 0; vy[i] *= -.1; vx[i] *= .98; }
    }
    x[0] = P.x0; y[0] = 0;
    for (let i = N - GRIP; i < N; i++) { x[i] = hx - (N - 1 - i) * P.grip; y[i] = 0; vx[i] = hv; vy[i] = 0; }
  }
  /* settled at t, from the same start every time: how it got there must not show */
  function rest(t = hx) { hx = t; hv = 0; vx.fill(0); vy.fill(0); for (let i = 0; i < N; i++) { const s = i / (N - 1); x[i] = P.x0 + (t - P.x0) * s; y[i] = i >= N - GRIP ? 0 : 140 * Math.sin(Math.PI * Math.min(1, s * 1.15)); } for (let i = 0; i < 3000; i++) step(t); }
  return {x, y, N, step, rest, speed: () => Math.max(...vx.map(Math.abs), ...vy.map(Math.abs)), get tip() { return hx; }};
}

/* The strip's one fixed colour, measured from the reel at rest: ub = where the flat grip starts, tip = grip colour, back and front;
   g = 24 colours along the strip by 6 across (front rim, then front edge to back edge), as hex. */
const DYE = {ub: 0.872, tip: 'd39973d98e53',
  g: ['585252645e60787274868080b0a19cc7b4adcabaadd5c2b3c8af9bb49c84a28367996c45925e399654248f511e984b1592431a8c3a1584300e7b270d71200b661d0c7a220c9a3c18',
      'b6a9a6b6a9a6b6a9a6b6a9a6b6a9a6cabbb3d1c7bedbcec5e0d4c8e8d8c6e9d9c9eedbcaecdcbfeed8b6eed4a9ebca8deab773e0a356d08132ba6122ac4e1da94a1ca142199d3c18',
      'b5acaab5acaab5acaab5acaab5acaac7bdb4d9cdcce0d7d4e6d9d0e8d9cbe5d5c3e7cfb3e6cdabe9cda4eccb9deec68bebbb76e4a556d68833ba5d22a5451b9b3a18963417933116',
      'b7b1b2b7b1b2b7b1b2b7b1b2b7b1b2ccc2c1ded4d3e1d6d5e1d2c9dfccbbddc8aedbbe9cdab78fdcb182ddaf75e3b06de6a95ae19943d57f2fba5b239e3d198f2d148528138a2a14',
      'bab6babab6babab6babab6babab6bac7c2bfd9d3d3dbd0ccd2c3b9d0bba8ceb59ccdad8dd0a77ecea06fd29a5bd49448d48b39d27f2dc76a27af4d1f9435167f2210761910872913',
      'b7b2b8b7b2b8b7b2b8b7b2b8b7b2b8c9c4c9d7d0d3d8cfcbccbab0c7ae9fc7a98fc3a583c69e74cb9868ca9051cb8b3fcf852fd0772bc56225a8431c872c126f130b69120b832617']};
/* Ten shapes measured from the reel. f = [end of the strip, height of the crest, where the crest sits along the strip 0..1];
   bend = how far the measured strip sits from the simulated one, x then y, at 25 points along it. Shape only: they carry no colour. */
const POSES = [
  {t: 0.10, f: [710,131.485,0.221], bend: [[-23.6,-6.6,-3.2,-8.2,-11.7,-10.8,-9,-7.9,-7.4,-7.3,-7.1,-7.1,-6.8,-6.3,-5.7,-4.9,-3.9,-2.8,-2.1,-1.6,-1.2,-0.9,-0.6,-0.3,0],[0,7.8,9.7,11.8,13.8,12.3,8.1,4.3,2.4,0.3,-0.7,-1.6,-1.6,-1.3,-1.1,-0.4,0.5,1.6,2.1,2.2,1.1,0.4,0.7,0.5,0]]},
  {t: 1.47, f: [900,97.949,0.21], bend: [[-15.6,6.9,10.1,10,10.2,10,9.5,9,8.5,7.9,7.2,6.3,5.6,4.7,3.9,2.9,1.9,1.2,1,1.4,1.7,1.4,0.9,0.5,0],[0.1,0.2,-0.7,-1.5,-3.1,-4.2,-4,-3.9,-4,-5.2,-6.4,-7.8,-9,-10.3,-11.4,-13,-14.5,-15.1,-13.7,-7.6,-1.3,0,0,0.3,0]]},
  {t: 1.60, f: [1030,64.27,0.296], bend: [[4.4,13.7,14.7,14.1,13.2,12.3,11.5,10.7,10,9.4,8.7,8,7.3,6.6,5.6,4.7,3.7,2.9,2.6,2.5,2.5,2,1.3,0.7,0],[0.5,-12.9,-16.7,-16.8,-15.9,-14.6,-13.4,-12.1,-11.6,-11,-11.1,-11.1,-11.4,-11.6,-13,-14.5,-15.8,-16.3,-14.1,-8.7,-2.5,-0.1,0,0,0]]},
  {t: 1.72, f: [1056,48.675,0.363], bend: [[4.4,8.1,8.2,7.6,6.8,6.3,5.8,5.4,5.1,4.8,4.4,4.1,3.6,3.1,2.5,1.7,0.9,0.6,0.6,0.8,1,0.9,0.6,0.3,0],[0,-12,-13.6,-12,-9.8,-8.1,-6.6,-5.6,-4.9,-5.2,-5.6,-6.5,-7.7,-9.9,-12,-14.8,-17,-17.2,-14.6,-8.5,-2.6,-0.1,0,0,0]]},
  {t: 1.90, f: [991,49.927,0.37], bend: [[4.4,7.6,6.7,5.3,4.2,3.4,3.1,3,3.1,3.1,3.1,2.9,2.4,1.7,0.8,-0.4,-1.5,-2.3,-2,-1.1,-0.5,-0.2,-0.2,-0.1,0],[0,-4.1,-1.1,4.2,9.1,13.5,16,17.5,17.7,17,15,11.8,7.5,2.6,-2.6,-8,-12.8,-16,-14,-7.4,-1.6,0,0,0,0]]},
  {t: 2.05, f: [836,74.382,0.352], bend: [[-7.6,5.8,4.8,1.5,-1,-2.2,-2.5,-2.1,-1.4,-0.5,0.4,1.1,1.3,0.8,-0.5,-2.3,-4.4,-6.3,-6.7,-5.3,-3.8,-2.8,-1.9,-0.9,0],[0.3,-2.9,1,8.5,16.2,22.4,27.3,30.4,32.8,33.9,33.7,31.6,28,22.3,15.9,9.2,3.2,-2,-4.5,-2.3,0,0,0,0,0]]},
  {t: 2.17, f: [644,132.036,0.432], bend: [[-17.6,5.2,11.7,9.5,4.8,1.4,-1.1,-2.2,-3.2,-3.6,-4.2,-4.9,-5.6,-5.8,-4.2,-0.4,6.4,12.9,15.8,10.8,4.3,2.3,1.5,0.7,0],[0.1,2,0.6,1.6,4.9,8.1,10.7,11.3,11.7,9.3,7.7,6.3,6.1,7.5,11.6,16.5,21.6,25.3,26.9,20.8,7.2,1.4,0.1,0,0]]},
  {t: 2.30, f: [523,184.41,0.286], bend: [[-20.6,-1,9.7,12.3,11.1,8.9,9.1,9.8,9.4,7.6,4.7,1.9,1.4,4.7,11,17.7,22.2,25.6,25.7,20.1,14.1,10,6.7,3.3,0],[2.1,6.6,5.6,2.5,-0.5,-3.5,-8.2,-14.5,-20.5,-25.6,-28.2,-26.9,-20.7,-12.2,-3.9,2.3,6.6,10.6,13.6,11.8,3.6,0.2,0,0,0]]},
  {t: 2.43, f: [508,189.96,0.126], bend: [[-27.6,-13.4,-4.9,-3.3,-3.9,-3.6,-0.1,5,7.9,7.3,5.1,4,4.8,6.7,7.7,9.5,11.6,14,15,13.7,10.8,8,5.4,2.7,0],[0,5.8,7.1,5.1,2.2,-0.7,-5.9,-15.1,-25.8,-32.6,-32.7,-28.4,-22.8,-17.3,-13.6,-9.8,-6,-1.8,1.9,3.4,0.6,0,0,0,0]]},
  {t: 2.70, f: [608,150.579,0.075], bend: [[-35.6,-25.9,-21.4,-22.1,-25.9,-25.1,-18.5,-14.6,-13.6,-13.5,-13.4,-12.9,-11.8,-10.7,-8.9,-6.9,-4.7,-2.7,-1.2,-0.5,-0.2,-0.2,-0.1,-0.1,0],[0,10.3,14.4,14.6,14.1,11.5,0.9,-9.4,-15.4,-18,-18.1,-17,-15.2,-13.5,-11.1,-8.7,-6,-3.4,-1.3,0,0.4,0.1,0,0,0]]}
];

/* the slot, straight as the rest of the app: its outline, and its floor, which lies a little lower and to the left under the lip */
const jellySlot = `float ss(float a,float b,float x){return smoothstep(a,b,x);}
float slot(vec2 p){return length(p-vec2(clamp(p.x,171.4,1052.6),291.3))-81.4;}
float ground(vec2 p){return slot(p-vec2(-7.,18.));}`;
/* what the strip does to the light around it: shade where it rises and where the grip rests, a bright floor under the arch,
   and the colour it throws down and to the right across the panel */
const jellyLight = `#version 300 es
precision highp float;in vec2 q;out vec4 o;uniform vec3 pool;uniform float tip,valley,base,dark;uniform vec4 view;uniform sampler2D thrown;
${jellySlot}
float blob(vec2 d){return exp(-dot(d,d));}
vec4 castAt(float x,float w){vec4 s=vec4(0.);for(int i=-4;i<=4;i++){float k=float(i)/4.;s+=texture(thrown,vec2((x+k*w)/1400.,.5))*(1.-abs(k)*.8);}return s/5.4;}
void main(){vec4 c=vec4(0.);
 #define ADD(col,al) {float k_=clamp(al,0.,1.);c=vec4(col,1.)*k_+c*(1.-k_);}
 float d=slot(q),in_=ss(1.,-1.,d),fl=in_*ss(1.4,-1.4,ground(q)),r=max(q.x-1052.6,0.),k=q.y-(291.3+sqrt(max(81.4*81.4-r*r,0.)));
 vec3 shade=mix(vec3(.36,.12,.11),vec3(0.),dark);
 ADD(shade,in_*mix(.3,.5,dark)*exp(-max(q.x-base,0.)/38.)*ss(base-44.,base+22.,q.x)*ss(200.,300.,q.y))
 ADD(shade,fl*mix(.34,.55,dark)*blob((q-vec2(tip-20.,365.))/vec2(52.,20.)))
 ADD(mix(vec3(1.),vec3(1.,.72,.45),dark),fl*mix(.8,.16,dark)*pool.z*blob((q-pool.xy)*mat2(.97,.24,-.24,.97)/vec2(150.,58.)))
 ADD(vec3(1.,.55,.24),fl*mix(.34,.30,dark)*blob((q-vec2(tip+14.,365.))/vec2(74.,34.)))
 ADD(vec3(1.,.62,.34),fl*mix(.30,.16,dark)*blob((q-vec2(tip+40.,341.))/vec2(150.,90.)))
 if(k>-4.&&d>-1.){k=max(k,0.);vec4 s=castAt(q.x-k*.56,5.+k*.16);vec3 t=s.rgb/max(s.a,.001);
  float a=clamp(s.a*(.62*exp(-k/70.)+.3)*ss(135.,40.,k),0.,1.),g=q.x-tip-58.-k*.95,h=exp(-g*g/3000.)*exp(-k/46.)*ss(1260.,1130.,q.x)*ss(300.,350.,q.y);
  vec3 dye=mix(vec3(1.,.9,.84),vec3(1.,.56,.24),ss(.93,.70,t.b));   // milky rubber throws hardly any colour, amber rubber a lot
  ADD(dye,(1.-in_)*a*mix(.72,.34,dark))
  ADD(vec3(1.,.55,.22),(1.-in_)*h*mix(.5,.36,dark)) }
 vec2 e=(q-view.xy)/view.zw;c*=ss(1.,.9,e.y)*ss(1.,.95,e.x)*ss(0.,.05,e.x);
 c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/110.*step(.004,c.a);o=clamp(c,0.,1.);}`;
const jellyVS = `#version 300 es
in vec2 pos;in vec3 at,lit3;out vec3 a,li;out vec2 q;uniform vec4 view;void main(){a=at;li=lit3;q=pos;gl_Position=vec4((pos-view.xy)/view.zw*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);}`;
const jellyBody = `#version 300 es
precision highp float;in vec3 a,li;in vec2 q;out vec4 o;       // a = (0..1 along the strip, u to its end, u from its front edge)
uniform sampler2D grid;uniform vec3 tipB,tipF;uniform float ub,fold,len,night;const float B=143.;
${jellySlot}
vec3 g(int x,int y){return texelFetch(grid,ivec2(clamp(x,0,23),y),0).rgb;}
vec4 w(float t){float t2=t*t,t3=t2*t;return vec4(-.5*t3+t2-.5*t,1.5*t3-2.5*t2+1.,-1.5*t3+2.*t2+.5*t,.5*t3-.5*t2);}
vec3 row(float u,int y){float x=u*24.-.5;int i=int(floor(x));vec4 k=w(x-float(i));return g(i-1,y)*k.x+g(i,y)*k.y+g(i+1,y)*k.z+g(i+2,y)*k.w;}
vec3 face(float u,float v){float y=clamp((v-.13)/.1825,0.,4.);int j=int(floor(y));vec4 k=w(y-float(j));
 return row(u,1+clamp(j-1,0,4))*k.x+row(u,1+clamp(j,0,4))*k.y+row(u,1+clamp(j+1,0,4))*k.z+row(u,1+clamp(j+2,0,4))*k.w;}
/* distance in from the outline; the end is rounded more at the front than at the back */
float inset(float e,float b){float v=b/B;bool f=b<77.;vec2 r=f?vec2(80.,77.):vec2(58.,66.);float h=f?b:B-b;
 if(e<r.x&&h<r.y){vec2 q=1.-vec2(e,h)/r;float l=length(q);vec2 n=q/r;return (1.-l)*l/max(length(n),1e-5);}
 return min(h,e);}
void main(){float u=max(a.x,0.),e=a.y,b=a.z,v=b/B,d=inset(e,b),fw=fwidth(d)+1e-4;
 vec3 c=clamp(face(min(u/ub,1.),v),0.,1.);
 vec3 tip=mix(tipF,tipB,smoothstep(.1,.75,v));
 c=mix(c,tip,smoothstep(ub-.02,ub+.016,u-(v-.5)*.012));
 float hot=smoothstep(.12,.45,c.r-c.b),end=smoothstep(92.,60.,e);
 /* rim: a dark band with a bright line where it meets the face; around the grip it glows */
 vec3 dark=row(min(u/ub,.99),0),lit=mix(vec3(.97,.90,.84),mix(vec3(.96,.70,.36),vec3(.85,.33,.09),smoothstep(.55,.95,u)),hot);
 float turn=smoothstep(fold*.75,fold*1.5+.02,u);
 vec3 glow=mix(vec3(.55,.17,.04),vec3(.98,.80,.30),smoothstep(.0,.07,v)*smoothstep(.30,.12,v));
 glow=mix(glow,vec3(.90,.32,.10),smoothstep(.13,.34,v));glow=mix(glow,vec3(.70,.17,.05),smoothstep(.55,.86,v));
 float side=mix(9.5,14.5,smoothstep(.1,.4,v))*mix(1.,.1,smoothstep(.50,.95,v)),wide=mix(10.*(1.-smoothstep(.5,.6,v)),side,end);
 float in_=d/max(wide,.01);
 vec3 rim=mix(mix(dark*1.12,dark*.9,in_),mix(glow*1.06,glow*.8,smoothstep(.1,1.,in_)),end);
 rim=mix(rim,lit,turn*(1.-hot)*(1.-end)*.55*smoothstep(1.,.2,abs(in_-.45)*2.));
 c=mix(c,rim,smoothstep(fw*.7,-fw*.7,d-wide)*step(.02,wide));
 c=mix(c,lit,turn*mix(.6,.38,hot)*(1.-end)*smoothstep(1.2+fw*.5,0.,abs(d-wide-.6))*step(v,.5));
 /* back edge catches the light */
 float back=smoothstep(4.2,1.6,d)*step(.5,v)*mix(1.,smoothstep(.74,.94,v),smoothstep(75.,30.,e));
 vec3 edge=mix(vec3(.96,.93,.90),mix(vec3(.96,.70,.32),vec3(.72,.22,.05),smoothstep(.62,.85,u/ub)),hot);
 edge=mix(edge,vec3(1.,.91,.83),smoothstep(ub-.01,ub+.02,u));c=mix(c,edge,back*.85);
 float al=smoothstep(0.,fw*1.2,d);
 /* the dye above never changes; only the light does. li = how much light the surface catches, how far light travels
    through the rubber, and the gloss, each compared with the strip at rest */
 c=pow(max(c,vec3(.004)),vec3(li.y))*li.x;c+=vec3(1.,.95,.88)*li.z*(.35+.65*smoothstep(0.,.8,v))*(1.-smoothstep(ub-.03,ub,u));
 c=clamp(c,0.,1.);
 /* at night the milky end lets the dark floor through; the orange stays as it is */
 c*=mix(1.,mix(.5,1.,smoothstep(.12,.62,u)),night);al*=mix(1.,mix(.6,1.,smoothstep(.0,.55,u)),night);
 /* the root: a sheet lying in the slot, clear where it starts, so it grows out of the floor without an edge */
 float s=a.x*len;al*=smoothstep(-34.,96.,s)*mix(1.,smoothstep(1.,-1.5,ground(q)),smoothstep(12.,-12.,s));
 if(s<130.&&q.y>296.)al*=smoothstep(.6,-.8,slot(q));                 // never past the slot's front lip
 c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/200.;
 o=vec4(c,1.)*al;}`;

function jellyTrack(id, dark) {
  const c = dark ? {wall: '#050506', top: '#0c0d0f', mid: '#16171a', low: '#26282d', side: .5, rim: '#ffffff24', num: '#b8a2a4', cut: '#000', shade: '#000'} : {wall: '#cf9696', top: '#dda9a9', mid: '#f3c9c9', low: '#fde2e2', side: .3, rim: '#ffffff', num: '#7f1d1d', cut: '#ffffffb0', shade: '#5b1a1a'};
  return `<svg aria-hidden="true" viewBox="0 -28 186 57"><defs>
<linearGradient id="${id}a" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${c.top}"/><stop offset=".22" stop-color="${c.mid}"/><stop offset="1" stop-color="${c.low}"/></linearGradient>
<linearGradient id="${id}b"><stop stop-color="${c.shade}" stop-opacity="${c.side}"/><stop offset=".08" stop-color="${c.shade}" stop-opacity="${c.side * .6}"/><stop offset=".2" stop-color="${c.shade}" stop-opacity="0"/></linearGradient><clipPath id="${id}d"><rect width="186" height="29" rx="14.500"/></clipPath>
<linearGradient id="${id}c" x1="0" y1="0" x2="0" y2="1"><stop offset=".3" stop-color="${c.rim}" stop-opacity="0"/><stop offset="1" stop-color="${c.rim}"/></linearGradient></defs>
<rect x="-.7" y="-.5" width="187.400" height="30.500" rx="15.200" fill="url(#${id}c)"/>
<rect width="186" height="29" rx="14.500" fill="${c.wall}"/><rect x="-1.250" y="3.200" width="186" height="29" rx="14.500" fill="url(#${id}a)" clip-path="url(#${id}d)"/><rect width="186" height="29" rx="14.500" fill="url(#${id}b)"/>
<g text-anchor="end" style="font:500 15px 'DIN Condensed','Avenir Next Condensed','Roboto Condensed','Arial Narrow',-apple-system,sans-serif"><text x="173.500" y="20.600" fill="${c.cut}" data-n></text><text x="173.500" y="20" fill="${c.num}" data-n></text></g></svg>`;
}

/* one WebGL surface, compiled once at load, paints every slider; each slider keeps a plain canvas that receives the picture.
   So the shape and the light are worked out in one set of buffers too: `paint` runs from start to end for one slider at a time */
const jellies = []; // every painted slider, in the page or not: a lost context leaves them all plain
const jellyGL = (() => {
  const {W, T, UP, DOWN, PAD, K, FLOOR} = JELLY, canvas = document.createElement('canvas'), gl = canvas.getContext('webgl2', {premultipliedAlpha: true, antialias: true}); if (!gl) return null;
  const make = (vs, fs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); }
    ['pos', 'at', 'lit3'].forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    const u = {}; return {p, u: n => u[n] ??= gl.getUniformLocation(p, n)}; };
  const light = make(jellyVS, jellyLight), body = make(jellyVS, jellyBody); if (!light || !body) return null;
  const view = [90 - PAD * K, 209.9 - UP * K, (W + PAD * 2) * K, (UP + T + DOWN) * K], [x, y, w, h] = view;
  const M = 240, ROOT = 22, G = M + ROOT, CAST = 256, mesh = new Float32Array(G * 3 * 8), index = new Uint16Array((G - 1) * 12), castD = new Float32Array(CAST * 4);
  const bytes = t => Uint8Array.from(t.match(/../g), v => parseInt(v, 16)), dye = bytes(DYE.g.join('')), tint = Float32Array.from(bytes(DYE.tip), v => v / 255), grid = new Float32Array(24 * 6 * 4).fill(1);
  for (let i = 0; i < 144; i++) for (let k = 0; k < 3; k++) grid[i * 4 + k] = dye[i * 3 + k] / 255;
  const tex = (unit, filter, tw, th) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, tw, th); };
  tex(0, gl.NEAREST, 24, 6); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 24, 6, gl.RGBA, gl.FLOAT, grid); tex(1, gl.LINEAR, CAST, 1);
  const lines = data => { const v = gl.createVertexArray(), buffer = gl.createBuffer(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    [[0, 2, 0], [1, 3, 8], [2, 3, 20]].forEach(([i, n, o]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 32, o); }); return [v, buffer]; };
  const [quadV] = lines(new Float32Array([[x, y], [x + w, y], [x, y + h], [x + w, y + h]].flatMap(p => [...p, 0, 0, 0, 0, 0, 0]))), [stripV, stripB] = lines(mesh);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index.byteLength, gl.DYNAMIC_DRAW);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  canvas.addEventListener('webglcontextlost', () => jellies.forEach(e => e.classList.add('plain')));

  /* one lamp, high and a little to the left, as in the reel. For a point of the strip: the light it catches, the way
     light has to go through the rubber (longer when it slants, shorter when the strip is stretched thin), and the gloss */
  const LAMP = [-.42, .908], HALF = [-.3, .954], rest = []; let restLen = 1;
  function raw(i, g) { const a = Math.max(0, i - 4), b = Math.min(g - 1, i + 4), dx = gx[b] - gx[a], dy = gy[b] - gy[a], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, d = Math.max(0, nx * LAMP[0] + ny * LAMP[1]), h = Math.max(0, nx * HALF[0] + ny * HALF[1]);
    return [.70 + .30 * d, 1 / (.6 + .4 * d), .10 * h ** 18]; }
  const out = [1, 1, 0];
  function lit(i, g, u) { const r = raw(i, g); if (!rest.length) return r; const s = Math.max(0, Math.min(1, u)) * (rest.length - 1), k = Math.min(rest.length - 2, Math.floor(s)), t = s - k, q = j => rest[k][j] + (rest[k + 1][j] - rest[k][j]) * t;
    const e = Math.log(r[0] / q(0)); out[0] = Math.exp(e > 0 ? .1 * Math.tanh(e / .1) : .26 * Math.tanh(e / .26)); out[1] = 1 + .14 * Math.tanh((r[1] / q(1) * (restLen / len) ** .25 - 1) / .14); out[2] = r[2] - q(2); return out; }
  /* smooth curve through the chain, evenly spaced along its length */
  const cx = new Float64Array(M), cy = new Float64Array(M), arc = new Float64Array(M), gx = new Float64Array(G), gy = new Float64Array(G), gu = new Float64Array(G), near = new Float64Array(POSES.length),
    mid = (a, i, t) => { const p = a[Math.max(0, i - 1)], q = a[i], r = a[i + 1], s = a[Math.min(24, i + 2)]; return q + .5 * t * (r - p + t * (2 * p - 5 * q + 4 * r - s + t * (3 * (q - r) + s - p))); }, fx = [], fy = [], fs = [], look = {pool: [0, 0, 0]}; let len = 1, crest = 0, count = 0;
  function curve(rub) {
    const {x, y, N} = rub, F = 8; let n = 0; const at = (a, i) => a[Math.max(0, Math.min(N - 1, i))], cr = (a, i, t) => { const p = at(a, i - 1), q = at(a, i), r = at(a, i + 1), s = at(a, i + 2); return q + .5 * t * (r - p + t * (2 * p - 5 * q + 4 * r - s + t * (3 * (q - r) + s - p))); };
    for (let i = 0; i < N - 1; i++) for (let k = 0; k < F; k++) { fx[n] = cr(x, i, k / F); fy[n++] = Math.max(0, cr(y, i, k / F)); } fx[n] = x[N - 1]; fy[n++] = y[N - 1];
    fs[0] = 0; for (let i = 1; i < n; i++) fs[i] = fs[i - 1] + Math.hypot(fx[i] - fx[i - 1], fy[i] - fy[i - 1]); len = fs[n - 1];
    let j = 0; crest = 0; for (let i = 0; i < M; i++) { const s = len * i / (M - 1); while (j < n - 2 && fs[j + 1] < s) j++; const t = (s - fs[j]) / (fs[j + 1] - fs[j] || 1); cx[i] = fx[j] + (fx[j + 1] - fx[j]) * t; cy[i] = fy[j] + (fy[j + 1] - fy[j]) * t; if (cy[i] > cy[crest]) crest = i; }
    /* which measured poses is this shape nearest to? they set its last bit of bend */
    const f = [rub.tip, cy[crest], (cx[crest] - cx[0]) / Math.max(60, rub.tip - cx[0])]; let W = 0;
    POSES.forEach((p, i) => { const a = (f[0] - p.f[0]) / 85, b = (f[1] - p.f[1]) / 24, c = (f[2] - p.f[2]) / .1, q = a * a + b * b + c * c; W += near[i] = Math.exp(-.5 * q) + 1e-3 / (1 + q * q); });
    const sure = Math.min(1, W / .35) * Math.max(0, Math.min(1, (rub.tip - 400) / 100)); for (let i = 0; i < POSES.length; i++) near[i] /= W;
    for (let i = 0; i < M; i++) { const s = i / (M - 1) * 24, k = Math.min(23, Math.floor(s)), t = s - k; let dx = 0, dy = 0;
      POSES.forEach((p, n) => { dx += near[n] * mid(p.bend[0], k, t); dy += near[n] * mid(p.bend[1], k, t); }); cx[i] += dx * sure; cy[i] = Math.max(0, cy[i] + dy * sure); }
    arc[0] = 0; crest = 0; for (let i = 1; i < M; i++) { arc[i] = arc[i - 1] + Math.hypot(cx[i] - cx[i - 1], cy[i] - cy[i - 1]); if (cy[i] > cy[crest]) crest = i; } len = arc[M - 1];
    let k = 1; while (k < crest && cx[k + 1] - cx[k] < .5 * (arc[k + 1] - arc[k])) k++; look.fold = k > 2 ? arc[k] / len : 0; if (k <= 2) k = 0;
    /* the root: the strip does not start at a line. It lies along the slot floor from the left end, then sweeps up into the riser */
    let c = 1; while (c < M / 3 && arc[c] < 52) c++;
    const tx = cx[c + 1] - cx[c - 1], ty = Math.max(.01, cy[c + 1] - cy[c - 1]), ax = cx[0] - 74, px = Math.max(ax + 26, Math.min(cx[0] + 16, cx[c] - cy[c] * tx / ty));
    let g = 0; for (let i = 0; i < ROOT; i++) { const t = i / ROOT, w = 1 - t; gx[g] = w * w * ax + 2 * w * t * px + t * t * cx[c]; gy[g++] = t * t * cy[c]; }
    gu[ROOT] = arc[c]; for (let i = c; i < M; i++) { gx[g] = cx[i]; gy[g] = cy[i]; gu[g++] = arc[i]; }
    for (let i = ROOT - 1; i >= 0; i--) gu[i] = gu[i + 1] - Math.hypot(gx[i + 1] - gx[i], gy[i + 1] - gy[i]);
    const top = crest + ROOT - c, turn = k > c ? k + ROOT - c : 0; look.base = px;
    /* three lines of points: front edge, inner side of the rim, back edge */
    const E = 7; let o = 0;
    for (let i = 0; i < g; i++) { const a = Math.max(0, i - 1), b = Math.min(g - 1, i + 1), dx = gx[b] - gx[a], dy = gy[b] - gy[a], l = Math.hypot(dx, dy) || 1, nx = -dy / l * 8, ny = -dx / l * 8, u = gu[i] / len;
      const X = gx[i] + Math.max(0, -nx) + E * Math.max(0, u) ** 9, Y = FLOOR - gy[i] + 2, e = len - gu[i], sk = (5 + (X - 170) * .02) / 143, L = lit(i, g, u);
      for (const [b_, w] of [[0, 0], [8, 1], [143, 1]]) { mesh[o++] = X + nx * w + (b_ - 8 * w) * sk; mesh[o++] = Y + ny * w - (b_ - 8 * w); mesh[o++] = u; mesh[o++] = e; mesh[o++] = b_; mesh[o++] = L[0]; mesh[o++] = L[1]; mesh[o++] = L[2]; } }
    /* paint from both ends towards the crest, so an overhang always covers what is under it */
    o = 0; const quad = (i, r) => { const a = i * 3 + r, b = a + 3; index[o++] = a; index[o++] = b; index[o++] = a + 1; index[o++] = b; index[o++] = b + 1; index[o++] = a + 1; };
    for (let i = g - 2; i >= Math.max(top, turn); i--) { quad(i, 0); quad(i, 1); }
    for (let i = 0; i < turn; i++) quad(i, 1); for (let i = 0; i < turn; i++) quad(i, 0);        // the riser's rim lies over its face
    for (let i = turn; i < top; i++) { quad(i, 0); quad(i, 1); }
    count = o; return g;
  }
  /* the light on the slot floor and the plate, from where the strip is now */
  function shade(rub) {
    /* light carried through the strip, gathered by where it lands along the front edge */
    castD.fill(0); let vx = rub.tip;
    for (let i = 0; i < M; i++) if (cy[i] < 9 && i > crest) { vx = cx[i]; break; }
    const low = Math.max(0, Math.min(1, (92 - cy[crest]) / 40)), sm = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
    for (let j = 0, i = 0; j < CAST; j++) { const x = (j + .5) / CAST * 1400; while (i < M - 2 && cx[i + 1] < x) i++;
      const inside = x > cx[0] && x < rub.tip ? 1 : 0, u = arc[i] / len, amber = sm(.2, .46, u), edge = vx + 58 - 46 * low;
      const touch = sm(vx - 34, vx - 14, x) * sm(edge + 8, edge - 8, x), arch = inside * sm(edge + 8, edge - 8, x) * Math.exp(-cy[i] / 85) * (.2 + 1.1 * low * amber), a = Math.max(touch, arch), q = (1 - amber) * (1 - touch);
      castD[j * 4] = a * (1.1 - .11 * q); castD[j * 4 + 1] = a * (.84 + .1 * q); castD[j * 4 + 2] = a * (.66 + .27 * q); castD[j * 4 + 3] = a; }
    look.vx = vx; const gap = vx - look.base;                    // the bright patch under the arch opens and closes with it
    look.pool[0] = look.base + gap * .6; look.pool[1] = FLOOR - cy[crest] * .6; look.pool[2] = sm(230, 430, gap);
  }
  /* remember how the lamp falls on the strip at rest, at 48% as in the reel, which is where its colour was measured */
  { const r = makeRubber(jellyTip(48)); r.rest(); const g = curve(r), all = []; for (let i = 0; i < g; i++) all.push([gu[i] / len, raw(i, g)]); let k = 0; restLen = len;
    for (let j = 0; j <= 100; j++) { const u = j / 100; while (k < g - 2 && all[k + 1][0] < u) k++; const t = Math.max(0, Math.min(1, (u - all[k][0]) / (all[k + 1][0] - all[k][0] || 1))); rest.push(all[k][1].map((q, n) => q + (all[k + 1][1][n] - q) * t)); } }

  return {lost: () => gl.isContextLost(), ratio: h / w, paint(ctx, pw, ph, rub, dark) {
    curve(rub); shade(rub);
    if (canvas.width < pw || canvas.height < ph) { canvas.width = Math.max(canvas.width, pw); canvas.height = Math.max(canvas.height, ph); }
    gl.viewport(0, canvas.height - ph, pw, ph); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, CAST, 1, gl.RGBA, gl.FLOAT, castD);
    gl.useProgram(light.p); gl.bindVertexArray(quadV); let u = light.u;
    gl.uniform4fv(u('view'), view); gl.uniform3fv(u('pool'), look.pool); gl.uniform1f(u('tip'), rub.tip); gl.uniform1f(u('valley'), look.vx); gl.uniform1f(u('base'), look.base); gl.uniform1f(u('dark'), dark); gl.uniform1i(u('thrown'), 1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.useProgram(body.p); gl.bindVertexArray(stripV); u = body.u; gl.bindBuffer(gl.ARRAY_BUFFER, stripB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, mesh); gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, index);
    gl.uniform4fv(u('view'), view); gl.uniform1i(u('grid'), 0); gl.uniform3fv(u('tipB'), tint.subarray(0, 3)); gl.uniform3fv(u('tipF'), tint.subarray(3)); gl.uniform1f(u('ub'), DYE.ub); gl.uniform1f(u('fold'), look.fold); gl.uniform1f(u('len'), len); gl.uniform1f(u('night'), dark);
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
    ctx.clearRect(0, 0, pw, ph); ctx.drawImage(canvas, 0, 0, pw, ph, 0, 0, pw, ph);
  }};
})();

function bindJelly(canvas, opt) {
  if (!jellyGL || jellyGL.lost()) return null;
  jellies.push(canvas.parentNode);
  const {LOW, HIGH} = JELLY, STEP = 1 / 2400, ctx = canvas.getContext('2d'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  let dark = +opt.dark, later = 0, tint = 0, goal = jellyTip(opt.value ?? 50), tip = goal, tv = 0, held = false, shown, raf = 0, last = 0, acc = 0, still = 0, rub = makeRubber(tip);
  const at = () => (tip - LOW) / (HIGH - LOW) * 100;
  function rest() { tip = goal; tv = 0; shown = at(); rub.rest(tip); }
  /* the same small steps at 60, 90 and 120 fps */
  function advance(dt) {
    for (acc += dt; acc >= STEP; acc -= STEP) {
      if (held) tip += (goal - tip) * (1 - Math.exp(-STEP / .016));                           // under the finger
      else { tv += ((goal - tip) * 260 - tv * 27) * STEP; tip += tv * STEP; }                 // clicks, keys and the Mac glide
      rub.step(tip);
    }
    if (held) tv = 0; shown += (at() - shown) * (1 - Math.exp(-dt / .07));                    // the number trails the hand
  }
  function draw() {
    const pw = Math.round(canvas.clientWidth * Math.min(devicePixelRatio || 1, 2)), ph = Math.round(pw * jellyGL.ratio); opt.onValue(shown); if (!pw) return;
    if (canvas.width !== pw) { canvas.width = pw; canvas.height = ph; }
    jellyGL.paint(ctx, pw, ph, rub, dark);
  }
  function frame(now) {
    raf = 0; if (canvas.closest('[inert]')) { rest(); draw(); return; }                       // closed or another tab: jump to the end and sleep
    advance(Math.min(.04, (now - last) / 1000)); last = now; draw();
    still = Math.max(rub.speed() * .02, Math.abs(goal - tip), Math.abs(at() - shown) * .2) < .04 ? still + 1 : 0;
    if (still < 8) raf = requestAnimationFrame(frame);                                        // sleeps once settled
  }
  rest(); draw();
  new ResizeObserver(() => draw()).observe(canvas);
  let dpr = devicePixelRatio; Notch.on('open', o => { if (o && dpr !== devicePixelRatio) { dpr = devicePixelRatio; draw(); } }); // the notch moved to a sharper screen
  return {
    theme(d) { dark = +d; clearTimeout(tint); if (canvas.closest('[inert]')) tint = setTimeout(draw, 700 + Math.random() * 500); else draw(); }, // hidden sliders repaint one by one after the flip
    set(v, hand) { goal = jellyTip(Math.max(0, Math.min(100, v))); held = !!hand; if (calm.matches) { rest(); draw(); return; }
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
 e.set=x=>{if(x===v)return;v=x;i.value=x;i.setAttribute('aria-valuetext',Math.round(x)+'%');s?s.set(pct(),i.matches(':active')):say(pct())};
 i.value=v;i.oninput=()=>{v=null;e.set(+i.value);on(+i.value)};return e}}
