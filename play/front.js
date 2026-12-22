(() => {
  const $ = id => document.getElementById(id);
  const canvas = document.querySelector('canvas');
  const banner = $('banner'), hint = $('instruction');
  const pad = n => String(Math.floor(n)).padStart(2,'0');
  const touch = matchMedia('(pointer:coarse)');
  const text = (node,s) => {if (node.textContent!==s) node.textContent=s;};
  window.externalArmor=matchMedia('(max-aspect-ratio:4/5) and (min-height:511px)');
  let last='',commanded=null,round,target,until;
  const sight=$('sight');
  const portrait=matchMedia('(max-aspect-ratio:4/5)');
  // 作戦目標は常に残す。通常の選択枠を使う前だけ、指示可能な1機を示す。
  function teach(g,enabled,project) {
    if (round!==g) { round=g; target=null; until=Infinity; }
    if (g.focus || target && g.q>5) until=0;
    if (!enabled || portrait.matches || g.boss || g.time>=until || g.q>5) return false;
    const available=u=>{
      if (!u.red || u.hp<=0 || u.air || Math.hypot(g.hero.x-u.x,g.hero.y-u.y)>=685) return false;
      const {x,y}=project(u);
      if (x<70 || x>884 || y<112 || y>398) return false;
      return !g.particles.some(p=>p.kind==='fire' && p.t<p.life*.7 && Math.hypot(p.x-u.x,p.y-u.y)<p.size+30);
    };
    if (!target) {
      // 自動照準と異なる敵を選べる時だけ、照準の切り替えを教える。
      const auto=g.choose(g.hero,685);
      if (!auto || !available(auto)) return false;
      target=g.units.find(u=>u!==auto && available(u));
      if (!target) return false;
      until=g.time+2.5;
    } else if (!available(target)) {
      until=0;
      return false;
    }
    const {x,y}=project(target);
    sight.style.left='calc(var(--field-x) + var(--field-w) * '+x/960+')';
    sight.style.top='calc(var(--field-y) + var(--field-h) * '+y/540+')';
    return true;
  }
  function recharge(id,left,duration) {
    const button=$(id);
    const fraction=Math.min(1,Math.max(0,1-left/duration)).toFixed(3);
    if (left>0) {
      if (button.style.getPropertyValue('--charge')!==fraction) button.style.setProperty('--charge',fraction);
    } else if (button.style.getPropertyValue('--charge')) button.style.removeProperty('--charge');
  }
  window.markOrder=round=>{commanded=round;};
  addEventListener('keydown',e=>{
    if(/^Key[AWSD]$|^Arrow/.test(e.code) && canvas.dataset.stage==='playing') commanded='keys';
  });
  const resize = () => {
    const {left,top,width,height}=canvas.getBoundingClientRect();
    // 警告と敵ゲージの間に収まるかを、余白を除いた描画幅で決める。
    banner.dataset.layout=width>=960?'large':width>=550?'compact':top>=42?'above':'narrow';
    const atDevicePixel=x=>Math.round(x*devicePixelRatio)/devicePixelRatio+'px';
    banner.style.setProperty('--edge',atDevicePixel(left+width*.012));
    banner.style.setProperty('--inset',atDevicePixel(top+width*.008));
    for(const el of [banner,hint,sight]) {
      el.style.setProperty('--field-x',left+'px');
      el.style.setProperty('--field-y',top+'px');
      el.style.setProperty('--field-w',width+'px');
      el.style.setProperty('--field-h',height+'px');
    }
  };
  new ResizeObserver(resize).observe(canvas);
  addEventListener('resize',resize);
  resize();
  window.updateSortie = (g,mode,project) => {
    const seconds = Math.floor(g.end||g.time);
    const {hp,maxhp}=g.hero;
    const message=g.tipUntil>g.time ? g.tip : '';
    const active=mode==='playing';
    if (!active && mode!=='paused') commanded=null;
    const guided=commanded===g || commanded==='keys';
    if (active && window.externalArmor.matches) {
      recharge('primary',g.q,7);
      recharge('secondary',g.e,12);
    }
    const focus=teach(g,active && guided && !message,project);
    if (sight.hidden===focus) sight.hidden=!focus;
    const key=[focus,mode,hp,maxhp,seconds,message,!!g.boss,touch.matches,portrait.matches,guided].join('/');
    if (key===last) return;
    last=key;
    const order = mode==='victory' ? '空中巡洋艦を撃墜' : mode==='defeat' ? '防衛線を突破された' :
      g.boss && mode!=='demo' ? '灯塔を守れ　主砲に注意' : '東の空中巡洋艦を撃て';
    // 縦画面では盤面内の小さい戦績を作戦欄にも出す。集計対象と端数は終了画面に合わせる。
    if (portrait.matches && (mode==='victory' || mode==='defeat')) {
      const count=g.units.filter(u=>u.red && u.hp===0).length;
      text($('objective'),(mode==='victory'?'防衛成功':'防衛失敗')+'　撃破数 '+count);
      text($('clock'),'経過 '+g.end.toFixed(1)+'秒');
    } else {
      text($('objective'),order);
      text($('clock'),mode==='demo'?'演習':pad(seconds/60)+':'+pad(seconds%60));
    }
    text($('hp-value'),Math.max(0,hp)+'');
    $('hp-fill').style.width=Math.min(100,Math.max(0,hp/maxhp*100))+'%';
    banner.dataset.alert=hp<=150?'yes':'no';
    hint.hidden=!active||(!message && !focus && (guided||seconds>=5));
    const aim=touch.matches?'まず赤い印をタップで集中攻撃':'まず赤い印をクリックで集中攻撃';
    text(hint,message||(focus?aim:touch.matches?'地面をタップで移動':'地面をクリックか WASD で移動'));
  };
})();
