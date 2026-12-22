// 各コマは同じピボットから描いた別の3D姿勢。表示密度が変わったら必要分だけ再選択する。
(() => {
  const tiers = {"carrier":[2,3,5,7,9,15],"mail":[4,8,12,16,22,32,42],"lamp":[4,8,12,16,22]}; // build.cjs が frames.cjs から差し込む。
  const surface = document.querySelector('[data-production]');
  const harbor = surface.dataset.production === 'harbor';
  const actor = surface.querySelector('.actor');
  const companion = surface.querySelector('.companion');
  const scene = surface.querySelector('.scene');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const metrics = getComputedStyle(surface);
  const knob = name => Number(metrics.getPropertyValue('--' + name));
  let started, raf, tier = 0, sideTier = 0, revision = 0;
  let ready = false, rise = 0, resting = false;
  const frames = harbor ? [
    [0,'perch'], [320,'step'], [405,'brace'], [462,'lift'], [535,'open'],
    [640,'reach'], [730,'beat'], [818,'coast'], [903,'land'], [1022,'perch']
  ] : [
    [0,155],[210,154],[324,152],[410,149],[495,146],[580,143],
    [678,140],[760,138],[854,136],[965,135],[1098,134],[1250,135]
  ];
  function asset(name, scale) { return './art/' + name + '-' + scale + '.png'; }
  function density(size, cell, choices) {
    const need = size * devicePixelRatio / cell;
    return choices.find(n => n >= need) || choices.at(-1);
  }
  function pose(name) {
    const file = asset(name, tier);
    if (actor.getAttribute('src') !== file) actor.src = file;
  }
  function draw(t) {
    const elapsed = resting || still.matches ? 2200 : Math.max(0, t - started);
    pose(frames.findLast(([ms]) => ms <= elapsed)[1]);
    if (harbor) {
      const flight = Math.max(0, Math.min(1,(elapsed - 462) / 440));
      const y = Math.sin(flight * Math.PI);
      actor.style.translate = '0 ' + (-y * rise).toFixed(2) + 'px';
      const beam = Math.max(0, Math.min(1,(elapsed - 880) / 220));
      surface.style.setProperty('--beam', String(beam));
    } else {
      const u = Math.min(1, elapsed / 1300);
      const shift = Math.pow(1-u, 2);
      actor.style.translate = (shift*13).toFixed(2)+'% '+(-shift*6).toFixed(2)+'%';
    }
    if (elapsed < 1350) raf = requestAnimationFrame(draw);
    else resting = true;
  }
  function begin() {
    cancelAnimationFrame(raf);
    resting = false;
    started = performance.now();
    draw(started);
  }
  function layout() {
    if (harbor) {
      const {width,height} = surface.getBoundingClientRect();
      const fit = Math.max(width/640,height/320);
      const [x,y] = getComputedStyle(scene).objectPosition.split(' ').map(parseFloat);
      const dx = (width-640*fit)*x/100, dy = (height-320*fit)*y/100;
      function place(el,cx,cy,w,h) {
        Object.assign(el.style, {left:dx+cx*fit+'px',top:dy+cy*fit+'px',width:w*fit+'px',height:h*fit+'px'});
      }
      const k = knob('bird-size');
      place(actor,knob('bird-x')-37*k,knob('bird-y')-61*k,74*k,76*k);
      place(companion,547-41*2,215-67*2,164,168);
      place(surface.querySelector('.lantern'),604-42,254-53-42,84,84);
      rise = fit * knob('leap');
    }
    const w = actor.getBoundingClientRect().width;
    const next = harbor ? density(w,74,tiers.mail) : density(w,228,tiers.carrier);
    const side = harbor ? density(companion.getBoundingClientRect().width,82,tiers.lamp) : 0;
    if (next === tier && side === sideTier) return;
    tier = next;
    sideTier = side;
    const id = ++revision;
    const files = new Set(frames.map(([,name]) => asset(name,tier)));
    if (companion) files.add(asset('beacon',side));
    if (still.matches) {
      files.clear();
      files.add(asset(frames.at(-1)[1],tier));
      if (companion) files.add(asset('beacon',side));
    }
    if (harbor) files.add('./art/pier.png');
    const queue = Array.from(files, url => {
      const img = new Image();
      img.src = url;
      return img.decode();
    });
    Promise.all(queue).then(() => {
      if (id !== revision) return;
      if (harbor) {
        scene.src = './art/pier.png';
        companion.src = asset('beacon',side);
      }
      surface.dataset.loaded = 'yes';
      if (!ready) begin();
      else {
        cancelAnimationFrame(raf);
        draw(performance.now());
      }
      ready = true;
    }).catch(() => {
      if (id === revision) surface.dataset.loaded = 'fallback';
    });
  }
  new ResizeObserver(layout).observe(surface);
  addEventListener('resize', layout);
  still.addEventListener('change', () => { tier=0;ready=false;layout(); });
  layout();
  const action = document.querySelector(harbor ? '#play a.play' : '[data-go]');
  function replay() {
    if (ready && resting && !still.matches) begin();
  }
  action.addEventListener('focus', e => { if (e.target.matches(':focus-visible')) replay(); });
  action.addEventListener('pointerenter', e => { if (e.pointerType==='mouse') replay(); });
})();
