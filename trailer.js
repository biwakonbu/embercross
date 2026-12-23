// 再生の要求と音量は既存のプレイヤーに任せる。通信が遅い初回だけ冒頭で先読みする。
(() => {
  const video=document.querySelector('#trailer video[data-start-buffer]');
  if (!video) return;
  const target=Number(video.dataset.startBuffer);
  const maxWait=Number(video.dataset.startLimitMs);
  if (![target,maxWait].every(n=>n>0 && Number.isFinite(n))) return;
  const normalWait=Math.min(maxWait,target*1000+750);
  const status=document.createElement('span');
  status.className='trailer-status';
  status.setAttribute('role','status');
  video.after(status);

  video.addEventListener('play',()=>{
    const untouched=()=>!video.paused && !video.seeking && video.currentTime===0 &&
      !document.hidden && !video.error && video.playbackRate===1 && video.defaultPlaybackRate===1;
    if (!untouched() || video.readyState>=3) return;

    const scope=new AbortController();
    const options={signal:scope.signal};
    const start=performance.now();
    let held=false,awaitingMotion=false;
    let ahead=0,updated=start,stalled=false;
    const buffered=()=>{
      const ranges=video.buffered;
      if (!ranges.length || ranges.start(0)>0.05) return false;
      const seconds=ranges.end(0),now=performance.now();
      if (seconds>=video.duration) return true;
      if (seconds<=ahead) return false;
      ahead=seconds;
      updated=now;
      // 可変ビットレートの冒頭では、ブラウザが示す先読み秒数が実際より長いことがある。
      const elapsed=(now-start)/1000;
      return stalled || (seconds>=1 && seconds>=2*elapsed) ||
        (seconds>=target && elapsed>=Math.min(1.5,target));
    };
    function finish() {
      scope.abort();
      clearTimeout(check);
      clearTimeout(label);
      clearTimeout(limit);
      status.textContent='';
      // ユーザーが変更した速度には触れない。解除時に play() を呼ばない。
      if (held && video.playbackRate===0) video.playbackRate=1;
    }
    function release() {
      if (!held || video.playbackRate!==0 || !status.textContent || video.currentTime>0) return finish();
      // Safari では等速に戻した後も、ブラウザ側の読み込みが続くことがある。
      // 再生を待たせる処理はここで終え、案内だけを映像の開始まで残す。
      clearTimeout(limit);
      held=false;
      awaitingMotion=true;
      video.playbackRate=1;
    }
    // 速い回線では速度を一度も変更しない。動き出した映像は途中で止めない。
    const check=setTimeout(()=>{
      if (!untouched() || buffered() || video.readyState>=3) return finish();
      try { video.playbackRate=0; } catch { return finish(); }
      held=video.playbackRate===0;
      if (!held) {
        // 速度が下限値に丸められる環境では標準再生に戻す。
        if (video.playbackRate!==1) video.playbackRate=1;
        finish();
      }
    },400);
    const label=setTimeout(()=>{
      if (held) status.textContent='再生を準備中';
    },700);
    // 冒頭が一部だけ届いて進捗が止まった場合は、次の受信を一度だけ待つ。
    let limit=setTimeout(()=>{
      const now=performance.now();
      if (maxWait>normalWait && held && ahead>0 && now-updated>=750) {
        stalled=true;
        if (!buffered()) {
          limit=setTimeout(release,Math.max(0,maxWait-(now-start)));
          return;
        }
      }
      release();
    },normalWait);
    for (const event of ['loadeddata','progress','canplay']) {
      video.addEventListener(event,()=>{
        if (video.currentTime>0) return finish();
        if (!awaitingMotion && (buffered() || (!held && video.readyState>=3))) release();
      },options);
    }
    video.addEventListener('timeupdate',()=>{
      if (video.currentTime>0) finish();
    },options);
    video.addEventListener('ratechange',()=>{
      if (awaitingMotion && video.playbackRate===1) return;
      if (!held || video.playbackRate!==0) finish();
    },options);
    for (const event of ['pause','seeking','abort','error','emptied','ended']) {
      video.addEventListener(event,finish,options);
    }
    document.addEventListener('visibilitychange',finish,options);
    window.addEventListener('pagehide',finish,options);
  },{once:true});
})();
