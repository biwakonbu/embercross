// 姿勢は3D撮影したコマを選ぶ。移動と灯りは同じ再生時計から描画ごとに求める。
(() => {
  const tiers = {"carrier":[2,3,5,7,9,15],"mail":[4,8,12,16,22,32,42],"lamp":[4,8,12,16,22],"angles":[150,149,148,147,146,145,144,143,142,141,140,139,138,137,136,135,134],"cue":[[0,"perch"],[110,"wing1"],[165,"wing2"],[211,"wing3"],[255,"wing4"],[294,"wing5"],[332,"wing6"],[370,"wing7"],[408,"wing8"],[445,"wing9"],[482,"wing10"],[519,"wing11"],[556,"wing12"],[594,"wing13"],[631,"wing14"],[666,"wing15"],[697,"wing16"],[728,"wing17"],[759,"wing18"],[790,"wing19"],[821,"wing20"],[852,"wing21"],[887,"wing22"],[928,"wing23"],[975,"wing24"],[1015,"wing25"],[1053,"wing26"],[1090,"wing27"],[1125,"wing28"],[1159,"wing29"],[1195,"wing30"],[1233,"wing31"],[1277,"wing32"],[1326,"perch"]]}; // build.cjs が原画の倍率・方位・羽ばたきの時刻表を差し込む。
  const surface = document.querySelector('[data-production]');
  const harbor = surface.dataset.production === 'harbor';
  const actor = surface.querySelector('.actor');
  const companion = surface.querySelector('.companion');
  const scene = surface.querySelector('.scene');
  const lamp = surface.querySelector('.lantern');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const quiet = () => still.matches || navigator.connection?.saveData;
  const names = harbor ? tiers.cue.slice(0,-1).map(row => row[1]) : tiers.angles;
  const home = harbor ? 'perch' : 135;
  const duration = harbor ? tiers.cue.at(-1)[0] : 1340;
  const clamp = x => Math.max(0,Math.min(1,x));
  const smooth = x => x*x*(3-2*x);
  const pulse = x => Math.sin(Math.PI*clamp(x))**2;
  const asset = (name,level) => './art/'+name+'-'+level+'.webp';
  let visible=true, raf=0, previous, interval=0, elapsed=0, replaying=false;
  let rise=0, revision=0, requested='', current, ready=false;
  function density(size,cell,choices) {
    const need=size*devicePixelRatio/cell;
    return choices.find(n=>n>=need) || choices.at(-1);
  }
  function pose(name,x,y,beam) {
    const image=current.frames.get(name);
    if (image && actor.src!==image.src) {
      actor.src=image.src;
      if (current.large && elapsed<duration) {
        const reverse=!harbor && replaying && elapsed<duration/2;
        const next=names[names.indexOf(name)+(reverse?-1:1)] ?? home;
        current.frames.get(next)?.decode().catch(()=>{});
      }
    }
    if (harbor) {
      actor.style.translate='0 '+y.toFixed(2)+'px';
      lamp.style.opacity=beam.toFixed(3);
    } else actor.style.translate=x.toFixed(2)+'% '+y.toFixed(2)+'%';
  }
  function draw() {
    if (!current) return;
    if (quiet() || elapsed>=duration) return pose(home,0,0,1);
    if (harbor) {
      const name=tiers.cue.findLast(([time])=>time<=elapsed)[1];
      const takeoff=365,landing=1087,air=landing-takeoff;
      const lift=Math.sin(Math.PI*clamp((elapsed-takeoff)/air));
      // 接地する前後の速度を跳躍の両端につなぐ。身を縮める区間は短くする。
      const bend=(ms,length)=>Math.PI/air*ms*(1-clamp(ms/length))**2;
      const crouch=bend(Math.max(0,takeoff-elapsed),202)+bend(Math.max(0,elapsed-landing),162);
      const shine=smooth(clamp((elapsed-947)/264));
      const fade=replaying ? 1-smooth(clamp(elapsed/155)) : 0;
      pose(name,0,(crouch-lift)*rise,shine+fade);
    } else {
      // 再演は静止していた位置と方位から始める。初回の画面外寄りの位置へ飛ばさない。
      const t=elapsed/duration;
      const turn=pulse(t);
      const entry=1-(1-clamp(t/.83))**2;
      const [start]=tiers.angles, end=tiers.angles.at(-1);
      const angle=replaying ? home+7*turn : start+(end-start)*entry+(home-end)*smooth(clamp((t-.83)/.17));
      const shift=replaying ? 3.8*turn : 11*(1-entry);
      pose(Math.round(angle),shift,-shift*.46-.8*turn);
    }
  }
  function tick(now) {
    raf=0;
    if (previous!==undefined) {
      const delta=Math.max(0,now-previous);
      // 一時停止分を復帰の1コマに詰めない。低い更新頻度が続く場合はその間隔に追従する。
      elapsed+=Math.min(delta,Math.max(1000/30,2*interval));
      interval=delta;
    }
    previous=now;
    draw();
    schedule();
  }
  function schedule() {
    const moving=ready && visible && !document.hidden && !quiet() && elapsed<duration;
    surface.toggleAttribute('data-moving',moving);
    if (moving && !raf) raf=requestAnimationFrame(tick);
    if (!moving) {
      cancelAnimationFrame(raf);
      raf=0;
      previous=undefined;
      interval=0;
    }
  }
  function load(url,priority='auto') {
    const img=new Image();
    img.decoding='async';
    img.fetchPriority=priority;
    return new Promise((resolve,reject)=>{
      img.onload=()=>resolve(img);
      img.onerror=()=>reject(Error(url));
      img.src=url;
    });
  }
  // まず最初の絵を出す。倍率を切り替えるときは背景、相棒と主役が揃うまで旧版を保つ。
  async function prepare(id,level,side,rest) {
    const first=rest ? home : names[0];
    const start=async url=>{
      const img=await load(url,'high');
      await img.decode();
      return img;
    };
    const initial=Promise.all([start(asset(first,level)),
      harbor && start('./art/pier.webp'),harbor && start(asset('beacon',side))]);
    // 低優先度で通信を重ねても、最初の表示は各姿勢の到着を待たない。
    const extras=rest ? [] : names.filter(n=>n!==first);
    const pending=Promise.allSettled(extras.map(name=>load(asset(name,level),'low')));
    const [lead,back,other]=await initial;
    if(id!==revision) return;
    const frames=new Map([[first,lead]]);
    const bytes=lead.naturalWidth*lead.naturalHeight*4;
    const warm=Math.max(2,Math.floor(40*1024*1024/bytes));
    const show=()=>{
      if (harbor) {
        if (scene.src!==back.src) scene.src=back.src;
        companion.src=other.src;
      }
      current={frames,large:warm<names.length};
      draw();
      surface.dataset.visible='yes';
    };
    if (!current || rest) show();
    if (!rest) {
      // 高密度の全コマを同時に復号すると1GBを超えることがある。小さな先読み範囲を保つ。
      const loaded=await pending;
      if(id!==revision) return;
      for(const [i,result] of loaded.entries()){
        if(result.status==='rejected') throw result.reason;
        frames.set(extras[i],result.value);
      }
      await Promise.all(names.slice(1,warm).map(name=>frames.get(name).decode()));
      if(id!==revision) return;
      show();
    }
    ready=!rest;
    surface.dataset.loaded='yes';
    schedule();
  }
  function layout() {
    let width,side=0;
    if (harbor) {
      const r=surface.getBoundingClientRect();
      const fit=Math.max(r.width/640,r.height/320);
      const [x,y]=getComputedStyle(scene).objectPosition.split(' ').map(parseFloat);
      const dx=(r.width-640*fit)*x/100,dy=(r.height-320*fit)*y/100;
      const style=getComputedStyle(surface);
      const knob=name=>Number(style.getPropertyValue('--'+name));
      function place(el,cx,cy,w,h) {
        Object.assign(el.style,{left:dx+cx*fit+'px',top:dy+cy*fit+'px',width:w*fit+'px',height:h*fit+'px'});
      }
      const k=knob('bird-size');
      place(actor,knob('bird-x')-37*k,knob('bird-y')-61*k,74*k,76*k);
      place(companion,547-41*2,215-67*2,164,168);
      place(lamp,604-42,254-53-42,84,84);
      rise=fit*knob('leap');
      width=74*k*fit;
      side=density(164*fit,82,tiers.lamp);
    } else width=actor.getBoundingClientRect().width;
    const level=harbor ? density(width,74,tiers.mail) : density(width,228,tiers.carrier);
    const rest=!!quiet();
    const key=[level,side,rest].join('/');
    if (!width || key===requested) return;
    requested=key;
    const id=++revision;
    if (rest) {
      elapsed=duration;
      schedule();
      draw();
    }
    surface.dataset.loaded='pending';
    prepare(id,level,side,rest).catch(()=>{
      if(id!==revision)return;
      // 欠落時にも現在の絵を隠さず、停止姿勢は既存の透過 PNG でも読めるようにする。
      if(!current || !ready) {
        ready=false;
        elapsed=duration;
        if(harbor) {
          scene.src='./art/pier.png';
          companion.src='./art/beacon-'+side+'.png';
          lamp.style.opacity='1';
        }
        actor.src='./art/'+home+'-'+level+'.png';
        actor.style.translate='0 0';
        surface.dataset.visible='yes';
      }
      surface.dataset.loaded='fallback';
      schedule();
    });
  }
  new ResizeObserver(layout).observe(surface);
  new IntersectionObserver(([e])=>{ visible=e.isIntersecting; schedule(); }).observe(surface);
  addEventListener('resize',layout);
  document.addEventListener('visibilitychange',schedule);
  still.addEventListener('change',layout);
  layout();
  const action=document.querySelector(harbor ? '#play a.play' : '[data-go]');
  function replay() {
    if(!ready || elapsed<duration || quiet())return;
    elapsed=0;
    replaying=true;
    schedule();
  }
  action.addEventListener('focus',e=>{if(e.target.matches(':focus-visible'))replay();});
  action.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')replay();});
})();
