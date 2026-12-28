/* Light/dark button: a glass pill where the sun is eclipsed and comes out as the moon. Pure SVG.
   host.innerHTML = toggleMarkup('mode');
   const t = bindToggle(host.querySelector('svg'), {dark: false, onFlip: dark => {}});  t.set(true)
   onFlip fires as the eclipse starts, which is when the panel should cross-fade. viewBox 140 x 60. */
function toggleMarkup(id) {
  const st = (o, c, a = 1) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"></stop>`;
  const rays = (r1, r2) => Array.from({length: 8}, (_, i) => { const a = i * Math.PI / 4, c = Math.cos(a), s = Math.sin(a), n = v => v.toFixed(2); return `M${n(c * r1)} ${n(s * r1)}L${n(c * r2)} ${n(s * r2)}`; }).join('');
  return `<svg aria-hidden="true" viewBox="0 0 140 60" style="display: block; width: 100%; overflow: visible">
<defs>
<linearGradient id="${id}-dp" x1="0" y1="0" x2="1" y2="1">${st(0, '#F3CFCF', .75)}${st(.55, '#FFF5F5', .85)}${st(1, '#FEE2E2', .7)}</linearGradient>
<linearGradient id="${id}-np" x1="0" y1="1" x2="1" y2="0">${st(0, '#5C4648', .75)}${st(.45, '#0F0E0E', .92)}${st(1, '#1C1A19', .85)}</linearGradient>
<linearGradient id="${id}-dt" x1="0" y1="0" x2="0" y2="1">${st(0, '#F5C6C6')}${st(.3, '#FFECEC')}${st(1, '#FBD5D5')}</linearGradient>
<linearGradient id="${id}-nt" x1="0" y1="0" x2="0" y2="1">${st(0, '#4A4043')}${st(.35, '#151313')}${st(.8, '#0D0C0C')}${st(1, '#4A2226')}</linearGradient>
<linearGradient id="${id}-rim" x1="0" y1="0" x2="1" y2="1">${st(0, '#FFFFFF', .95)}${st(.35, '#FFFFFF', .35)}${st(.7, '#FFFFFF', .3)}${st(1, '#FCA5A5', 1)}</linearGradient>
<linearGradient id="${id}-low" x1="0" y1="0" x2="1" y2="1">${st(.5, '#7F1D1D', 0)}${st(.85, '#F87171', .9)}${st(1, '#7F1D1D', .2)}</linearGradient>
<radialGradient id="${id}-glow">${st(.42, '#F87171', .55)}${st(.6, '#DC2626', .18)}${st(1, '#DC2626', 0)}</radialGradient>
<radialGradient id="${id}-spark">${st(0, '#FFFFFF')}${st(.25, '#FEE2E2', .8)}${st(1, '#F87171', 0)}</radialGradient>
<radialGradient id="${id}-sheen" cx=".5" cy="1" r=".9">${st(0, '#FCA5A5', .5)}${st(1, '#FCA5A5', 0)}</radialGradient>
</defs>
<rect x=".5" y=".5" width="139" height="59" rx="29.500" fill="url(#${id}-dp)"></rect>
<rect data-t="night" x=".5" y=".5" width="139" height="59" rx="29.500" fill="url(#${id}-np)"></rect>
<rect x=".5" y=".5" width="139" height="59" rx="29.500" fill="none" stroke="url(#${id}-rim)"></rect>
<rect data-t="dayline" x=".5" y=".5" width="139" height="59" rx="29.500" fill="none" stroke="#B97A7A" stroke-opacity=".45" stroke-width=".6"></rect>
<path data-t="moonline" transform="translate(103 30)" d="M1 -6.600A6.600 6.600 0 1 0 6.600 1A5.400 5.400 0 0 1 1 -6.600Z" fill="none" stroke="#944040" stroke-width="1" stroke-linejoin="round"></path>
<g data-t="sunline" transform="translate(37 30)" fill="none" stroke="#D9C2C4" stroke-width="1" stroke-linecap="round"><circle r="2.900"></circle><path d="${rays(4.7, 6.2)}"></path></g>
<g data-t="thumb">
<rect x="0" y="4" width="66" height="52" rx="26" fill="url(#${id}-dt)"></rect>
<g data-t="nthumb"><rect x="0" y="4" width="66" height="52" rx="26" fill="url(#${id}-nt)"></rect><ellipse cx="46" cy="49" rx="19" ry="7" fill="url(#${id}-sheen)" transform="rotate(-18 46 49)"></ellipse></g>
<path d="M8 21C13 11 22 8 33 8S53 11 58 21" fill="none" stroke="#FFFFFF" stroke-opacity=".28" stroke-width="2.400" stroke-linecap="round"></path>
<rect x=".5" y="4.500" width="65" height="51" rx="25.500" fill="none" stroke="url(#${id}-rim)" stroke-width="1.100"></rect>
<rect x="1.300" y="5.300" width="63.400" height="49.400" rx="24.700" fill="none" stroke="url(#${id}-low)" stroke-width=".9"></rect>
<g transform="translate(33 30)">
<circle data-t="glow" r="19" fill="url(#${id}-glow)"></circle>
<path data-t="rays" d="${rays(7.3, 9.6)}" fill="none" stroke-width="1.500" stroke-linecap="round"></path>
<circle data-t="disc" r="4.700"></circle>
<path data-t="ring" fill-rule="evenodd" d=""></path>
<g data-t="spark" transform="translate(6.300 -6.300)"><circle r="4.200" fill="url(#${id}-spark)"></circle><path d="M0 -5Q.35 -.35 5 0Q.35 .35 0 5Q-.35 .35 -5 0Q-.35 -.35 0 -5Z" fill="#FFF5F5"></path></g>
</g></g>
</svg>`;
}
function bindToggle(svg, opt) {
  const el = {}; svg.querySelectorAll('[data-t]').forEach(n => { el[n.dataset.t] = n; });
  const MS = 1100, calm = matchMedia('(prefers-reduced-motion: reduce)');
  let p = opt.dark ? 1 : 0, goal = p, raf = 0, last = 0, side = !!opt.dark;
  const ss = (a, b) => { const t = Math.max(0, Math.min(1, (p - a) / (b - a))); return t * t * (3 - 2 * t); }, lerp = (a, b, t) => a + (b - a) * t, f = n => n.toFixed(2);
  const rgb = (a, b, t) => `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t)))})`;
  /* A disc with a second disc cut out of it. Centered, it is the eclipse ring; slid up and right, it is the crescent. */
  function cut(R, r, d) {
    const k = Math.SQRT1_2, ring = (c, q) => `M${f(c - q)} ${f(-c)}a${f(q)} ${f(q)} 0 1 0 ${f(2 * q)} 0a${f(q)} ${f(q)} 0 1 0 ${f(-2 * q)} 0Z`;
    if (d <= R - r + .01) return ring(0, R) + ring(d * k, r);
    const a = (d * d + R * R - r * r) / (2 * d), b = Math.sqrt(Math.max(0, R * R - a * a));
    const x1 = (a - b) * k, y1 = -(a + b) * k, x2 = (a + b) * k, y2 = -(a - b) * k;
    return `M${f(x1)} ${f(y1)}A${f(R)} ${f(R)} 0 ${a > 0 ? 1 : 0} 0 ${f(x2)} ${f(y2)}A${f(r)} ${f(r)} 0 ${d - a > 0 ? 0 : 1} 1 ${f(x1)} ${f(y1)}Z`;
  }
  function draw() {
    const night = ss(.24, .42), gold = ss(.28, .38), open = ss(.74, .97), o = (n, v) => el[n].setAttribute('opacity', f(v));
    const x = lerp(4, 70, lerp(p, ss(0, 1), .6)), squash = Math.sin(Math.PI * p) * .03;
    el.thumb.setAttribute('transform', `translate(${f(x - 33 * squash)} 0) scale(${f(1 + squash)} 1)`);
    o('night', night); o('nthumb', night); o('dayline', 1 - night); o('moonline', 1 - ss(0, .24)); o('sunline', ss(.8, 1));
    const R = lerp(lerp(4.7, 8.9, ss(0, .4)), 8.4, open);
    el.disc.setAttribute('r', f(R - .2)); el.disc.setAttribute('fill', rgb([127, 29, 29], [14, 12, 11], night)); o('disc', 1 - ss(.8, .97));
    el.rays.setAttribute('transform', `scale(${f(lerp(1, 1.24, ss(0, .28)) * lerp(1, .8, ss(.3, .44)))})`); el.rays.setAttribute('stroke', rgb([127, 29, 29], [248, 113, 113], gold)); o('rays', 1 - ss(.34, .45));
    el.ring.setAttribute('d', cut(R, lerp(R - .75, 7.6, open), lerp(0, 5.9, open))); el.ring.setAttribute('fill', rgb([248, 113, 113], [255, 245, 245], ss(.7, .88))); o('ring', gold);
    o('glow', gold * (1 - ss(.72, .92))); const sp = ss(.42, .54) * (1 - ss(.62, .76)); o('spark', sp);
    el.spark.setAttribute('transform', `translate(6.200 -6.200) scale(${f(.4 + sp * .8)})`);
    if ((p > .28) !== side) { side = p > .28; opt.onFlip && opt.onFlip(side); }
  }
  function frame(now) {
    raf = 0; const dt = Math.min(50, now - last) / MS; last = now; p = goal > p ? Math.min(goal, p + dt) : Math.max(goal, p - dt);
    draw(); if (p !== goal) raf = requestAnimationFrame(frame);
    else if (opt.onFlip) opt.onFlip(side);   // turned round before the flip: the other button may have switched meanwhile
  }
  draw();
  return {
    set(dark) { goal = dark ? 1 : 0; if (calm.matches) { p = goal; draw(); return; } if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }, // tap again midway and it runs back
    stop() { cancelAnimationFrame(raf); raf = 0; }, seek(v) { p = goal = v; draw(); }
  };
}

/* Notch wiring: one in the panel header, one in Switches, both on key `dark` */
{let n=0;
Notch.modeButton=()=>{const b=document.createElement('button');b.className='mode';b.setAttribute('role','switch');b.setAttribute('aria-label','Dark mode');
 b.innerHTML=toggleMarkup('mode'+n++);const t=bindToggle(b.firstChild,{dark:Notch.get('dark'),onFlip:d=>Notch.set('dark',d)});
 b.onclick=()=>{const d=b.getAttribute('aria-checked')!=='true';b.setAttribute('aria-checked',d);t.set(d)};
 Notch.on('dark',d=>{b.setAttribute('aria-checked',d);t.set(d)});return b};
document.querySelector('#panel header').append(Notch.modeButton())}
