// 紹介ページ専用。音量の保存とゲームへの引き継ぎは volume.js に任せる。
(() => {
    "use strict";
    const panel = document.querySelector("[data-trial-settings]");
    if (!panel) return;
    const status = panel.querySelector("[data-audition-status]");
    const master = Number(panel.dataset.previewGain || 1);
    const tracks = [...panel.querySelectorAll("[data-audition]")].map(button => {
        const key = button.dataset.audition;
        return { button, input: panel.querySelector('[data-channel="' + key + '"]'),
            name: key === "music" ? "BGM" : "効果音", music: key === "music" };
    });
    const videos = [...document.querySelectorAll("video")];
    let ctx, idle;

    function paint(track) {
        const { button, input, voice } = track;
        button.disabled = !input.valueAsNumber;
        button.setAttribute("aria-pressed", String(!!voice));
        button.setAttribute("aria-label", track.name + (voice ? "の試聴を停止" : "を試聴"));
        button.title = button.disabled ? "音量を上げると試聴できます" : button.getAttribute("aria-label");
    }

    function stop(track, immediate = false) {
        const voice = track.voice;
        if (!voice) return;
        track.voice = null;
        clearTimeout(voice.timeout);
        if (voice.source) {
            const now = ctx.currentTime;
            const gain = voice.fade.gain;
            const current = gain.value;
            gain.cancelScheduledValues(now);
            gain.setValueAtTime(current, now);
            gain.linearRampToValueAtTime(0, now + 0.015);
            voice.source.stop(immediate ? now : now + 0.015);
        }
        paint(track);
        if (ctx && !tracks.some(t => t.voice)) {
            clearTimeout(idle);
            idle = setTimeout(() => ctx.suspend().catch(() => {}), 60);
        }
    }

    function silence() {
        tracks.forEach(t => stop(t, true));
    }

    async function fetchClip(track) {
        const response = await fetch(track.button.dataset.src, {
            mode: "same-origin", credentials: "omit", signal: AbortSignal.timeout?.(5000)
        });
        if (!response.ok) throw Error("Missing preview");
        return ctx.decodeAudioData(await response.arrayBuffer());
    }

    // スライダーの移動中は同じ音源のゲインだけを更新する。
    async function listen(track) {
        if (track.voice) {
            track.voice.level?.gain.setTargetAtTime(master * track.input.valueAsNumber / 100, ctx.currentTime, 0.008);
            return;
        }
        const voice = {};
        track.voice = voice;
        paint(track);
        const failed = () => {
            if (track.voice !== voice) return;
            stop(track, true);
            status.textContent = track.name + "を試聴できません。音量の設定はできます。";
        };
        voice.timeout = setTimeout(failed, 5500);
        try {
            clearTimeout(idle);
            ctx ??= new (window.AudioContext || window.webkitAudioContext)();
            // 端末の再生許可を得るため、最初の await より前に開始する。
            const ready = ctx.resume();
            track.clip ??= fetchClip(track).catch(error => {
                track.clip = null;
                throw error;
            });
            const [buffer] = await Promise.all([track.clip, ready]);
            // 読み込み中に別の操作があったら、前の試聴を再開しない。
            if (track.voice !== voice) return;
            if (document.hidden || !track.input.valueAsNumber || videos.some(v => !v.paused)) {
                stop(track);
                return;
            }
            clearTimeout(voice.timeout);
            const source = ctx.createBufferSource();
            source.buffer = buffer;
            const fade = ctx.createGain(), level = ctx.createGain();
            const now = ctx.currentTime, length = Math.min(4, buffer.duration);
            fade.gain.setValueAtTime(0, now);
            fade.gain.linearRampToValueAtTime(1, now + Math.min(track.music ? 0.08 : 0.005, length / 4));
            fade.gain.setValueAtTime(1, now + length - Math.min(track.music ? 0.19 : 0.04, length / 4));
            fade.gain.linearRampToValueAtTime(0, now + length);
            level.gain.value = master * track.input.valueAsNumber / 100;
            source.connect(fade).connect(level).connect(ctx.destination);
            source.onended = () => {
                source.disconnect();
                fade.disconnect();
                level.disconnect();
                if (track.voice === voice) {
                    voice.source = null;
                    stop(track);
                }
            };
            source.start(now, 0, length);
            Object.assign(voice, { source, fade, level });
        } catch {
            failed();
        }
    }

    function preview(only) {
        status.textContent = "";
        const selected = tracks.filter(t => (!only || only === t) && t.input.valueAsNumber > 0);
        if (!selected.length || document.hidden) return silence();
        for (const v of videos) if (!v.paused) v.pause();
        for (const t of tracks) if (!selected.includes(t)) stop(t);
        for (const t of selected) listen(t);
    }

    for (const track of tracks) {
        paint(track);
        track.input.addEventListener("input", () => {
            paint(track);
            preview(track);
        });
        track.button.addEventListener("click", () => track.voice ? stop(track) : preview(track));
    }
    panel.querySelector("[data-mute]").addEventListener("click", () => {
        tracks.forEach(paint);
        preview();
    });
    // タッチ操作の終了時に初めて再生を許可するブラウザーがある。
    panel.addEventListener("touchend", () => {
        if (ctx?.state === "suspended" && tracks.some(t => t.voice)) ctx.resume().catch(() => {});
    }, { passive:true });
    videos.forEach(v => v.addEventListener("play", silence));
    document.querySelectorAll("[data-launch], [data-pv-play], [data-share]").forEach(el =>
        el.addEventListener("click", silence));
    document.addEventListener("visibilitychange", () => { if (document.hidden) silence(); });
    window.addEventListener("pagehide", silence);
    window.addEventListener("pageshow", () => tracks.forEach(paint));
    if ("IntersectionObserver" in window) {
        new IntersectionObserver(entries => {
            if (!entries[entries.length - 1].isIntersecting) silence();
        }).observe(panel);
    }
})();
