(function () {
  'use strict';

  var doc = document;
  var video = doc.querySelector('[data-pv]');
  var startBtn = doc.querySelector('[data-pv-start]');
  var fallback = doc.querySelector('[data-pv-fallback]');
  var playLinks = doc.querySelectorAll('[data-pv-play]');
  var goLink = doc.querySelector('[data-go]');
  var enterHint = doc.querySelector('[data-enter-hint]');

  var setup = doc.querySelector("[data-trial-settings]");
  /* ---- 戦闘PV:押されたときだけ読み込んで再生する ---- */

  function showFallback() {
    if (fallback) fallback.hidden = false;
    if (startBtn) startBtn.hidden = true;
  }

  function playPv() {
    if (!video) return;
    var result;
    try {
      result = video.play();
    } catch (err) {
      showFallback();
      return;
    }
    if (result && typeof result.catch === 'function') {
      result.catch(function (err) {
        if (err && err.name === 'NotSupportedError') showFallback();
      });
    }
  }

  if (video) {
    // PV は独立した音量で始め、再生中のユーザー調整を上書きしない。
    try { video.volume = 0.6; } catch (err) {}
    if (startBtn) {
      startBtn.hidden = false;
      startBtn.addEventListener('click', function () {
        playPv();
        video.focus();
      });
      video.addEventListener('play', function () {
        startBtn.hidden = true;
      });
    }

    // ほかの画面やゲームへ移った後に、背後で音だけ鳴り続けないようにする。
    function stopPv() {
      if (!doc.pictureInPictureElement && !video.paused) video.pause();
    }
    doc.addEventListener('visibilitychange', function () {
      if (doc.hidden) stopPv();
    });
    window.addEventListener('pagehide', stopPv);

    // 最後の source まで失敗したら、直接開くリンクを出す
    var sources = video.querySelectorAll('source');
    if (sources.length) {
      sources[sources.length - 1].addEventListener('error', showFallback);
    }

    // ヒーローの小窓から来たときは、そのまま再生を始める
    Array.prototype.forEach.call(playLinks, function (link) {
      link.addEventListener('click', playPv);
    });

    // 画面の外へ出たら止める(全画面・ピクチャインピクチャ中は除く)
    if ('IntersectionObserver' in window) {
      var observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting || video.paused) return;
          if (doc.pictureInPictureElement === video) return;
          if (doc.fullscreenElement === video || video.webkitDisplayingFullscreen) return;
          video.pause();
        });
      }, { threshold: 0 });
      observer.observe(video);
    }
  }

  /* ---- タイトル画面と同じく、Enter で出撃 ---- */

  if (goLink) {
    if (enterHint) enterHint.hidden = false;

    doc.addEventListener('keydown', function (event) {
      if (event.key !== 'Enter' || event.repeat || event.isComposing || event.defaultPrevented) return;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;

      // 何かにフォーカスがあるときは、その要素の操作を優先する
      var active = doc.activeElement;
      if (active && active !== doc.body && active !== doc.documentElement && !(setup && active.type === "range" && setup.contains(active))) return;

      // 出撃ボタンが見えているときだけ有効
      var rect = goLink.getBoundingClientRect();
      if (rect.bottom <= 0 || rect.top >= window.innerHeight) return;

      event.preventDefault();
      goLink.click();
    });
  }
})();
