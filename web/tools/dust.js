/* Particle dust drifting on the desktop around the open notch.
   const b = createBackdrop(canvas, {dark, count: 110});
   b.open()               the panel opened: dust is blown outward from the notch
   b.push(x, y, force)    any shove, such as a slider flick or a beat; x and y in CSS px
   b.theme(dark)  b.sleep()   call sleep() when the notch closes, so it costs nothing
   The pointer parts the dust as it passes. */
function createBackdrop(canvas, opt = {}) {
  const ctx = canvas.getContext('2d'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  let dark = !!opt.dark, raf = 0, last = 0, fast = 0, W = 0, H = 0, t = 0, mx = -1e4, my = -1e4;
  let seed = 11; const rnd = () => ((seed = Math.imul(seed ^ seed >>> 15, 2246822519) + 0x6D2B79F5 | 0) >>> 0) / 4294967296;
  let dots = [];
  function size() {
    const dpr = Math.min(devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight; if (w === W && h === H) return; W = w; H = h;
    canvas.width = w * dpr; canvas.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!dots.length) dots = Array.from({length: opt.count || 110}, () => { const z = rnd(); return {x: rnd() * W, y: rnd() * H, vx: 0, vy: 0, z, s: .6 + z * z * 2.4, a: .25 + rnd() * .6, ph: rnd() * 6.28}; });
  }
  function step(dt) {
    t += dt;
    for (const d of dots) {
      const fx = Math.sin(d.y / 90 + t * .35 + d.ph) * 7, fy = Math.cos(d.x / 110 - t * .28 + d.ph) * 6 - 4; // slow rising air
      d.vx += (fx * (.4 + d.z) - d.vx) * 1.5 * dt; d.vy += (fy * (.4 + d.z) - d.vy) * 1.5 * dt;
      const dx = d.x - mx, dy = d.y - my, r2 = dx * dx + dy * dy; if (r2 < 8100) { const r = Math.sqrt(r2) || 1, f = (1 - r / 90) * 520 * dt; d.vx += dx / r * f; d.vy += dy / r * f; }
      d.x += d.vx * dt; d.y += d.vy * dt;
      if (d.x < -6) d.x = W + 6; else if (d.x > W + 6) d.x = -6; if (d.y < -6) d.y = H + 6; else if (d.y > H + 6) d.y = -6;
    }
  }
  function draw() { ctx.clearRect(0, 0, W, H); for (const d of dots) { ctx.globalAlpha = d.a * Math.max(0, Math.min(1, d.x / 40, (W - d.x) / 40, (H - d.y) / 60)) * (.75 + .25 * Math.sin(t + d.ph)); ctx.fillStyle = d.z > .55 ? (dark ? '#F87171' : '#DC2626') : (dark ? '#FEE2E2' : '#FFFFFF'); ctx.beginPath(); ctx.arc(d.x, d.y, d.s, 0, 7); ctx.fill(); } ctx.globalAlpha = 1; }
  function frame(now) { raf = requestAnimationFrame(frame); if (now > fast && !Notch.beat(now)) return; const dt = Math.min(.034, (now - last) / 1000); last = now; step(dt); draw(); } // every frame only while a shove is flying
  function wake() { if (calm.matches) return; if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  const move = e => { const b = canvas.getBoundingClientRect(); mx = e.clientX - b.left; my = e.clientY - b.top; };
  addEventListener('pointermove', move, {passive: true});
  function push(x, y, f) { for (const d of dots) { const dx = d.x - x, dy = d.y - y, r = Math.hypot(dx, dy) || 1, k = f * Math.exp(-r / 220); d.vx += dx / r * k; d.vy += dy / r * k; } fast = performance.now() + 900; wake(); }
  size(); new ResizeObserver(size).observe(canvas); // asking for the size every frame would force a layout
  return {push, open() { wake(); push(W / 2, 0, 620); }, theme(d) { dark = d; draw(); }, sleep() { cancelAnimationFrame(raf); raf = 0; }, destroy() { cancelAnimationFrame(raf); raf = 0; removeEventListener('pointermove', move); }};
}

/* Notch wiring: runs only while the notch is open. It fades out towards the edges of the window, which would otherwise cut it off */
{const cv=document.createElement('canvas');cv.className='d-dust';cv.setAttribute('aria-hidden','true');document.body.prepend(cv);
const dust=createBackdrop(cv,{dark:Notch.get('dark'),count:70});let t,vol=Notch.get('volume');
Notch.on('open',o=>{clearTimeout(t);cv.classList.toggle('d-on',!!o);if(o)dust.open();else t=setTimeout(dust.sleep,500)});
Notch.on('dark',d=>{dust.theme(d);if(Notch.isOpen())dust.push(innerWidth/2,200,420)});
Notch.on('volume',v=>{if(Notch.isOpen()&&Math.abs(v-vol)>2)dust.push(innerWidth/2+(v>vol?-1:1)*340,300,Math.min(160,Math.abs(v-vol)*14));vol=v})}
