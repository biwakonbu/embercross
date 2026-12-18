// 通常戦闘時と同じ順で BGM と効果音を合成してからピークを抑える。
// preview_audio.cjs がゲーム本体の BattleMix と波形を比較する。
window.BoxelSound.previewMix = ctx => {
    const music = ctx.createGain();
    music.gain.value = 0.58;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -8;
    limiter.knee.value = 7;
    limiter.ratio.value = 10;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.14;
    const trim = ctx.createGain();
    trim.gain.value = 0.795;
    music.connect(limiter);
    limiter.connect(trim).connect(ctx.destination);
    // 戦闘曲の前後には MP3 の継ぎ目用の余白がある。
    return { music, sfx: limiter, loopStart: 0.168, loopEnd: 40.168 };
};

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
    let ctx, mix, idle;
    const interrupted = () => document.hidden || videos.some(v => !v.paused && !v.ended);

    function paint(track) {
        const { button, input, voice } = track;
        button.disabled = !input.valueAsNumber;
        button.setAttribute("aria-pressed", String(!!voice));
        button.setAttribute("aria-label", track.music
            ? (voice ? "サイトのBGMを停止" : "サイトでBGMを再生")
            : (voice ? "効果音の試聴を停止" : "効果音を試聴"));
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
            voice.source.stop(immediate || ctx.state !== "running" ? now : now + 0.015);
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
            mode: "same-origin", credentials: "omit", signal: AbortSignal.timeout?.(track.music ? 15000 : 5000)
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
        voice.timeout = setTimeout(failed, track.music ? 15500 : 5500);
        try {
            clearTimeout(idle);
            ctx ??= new (window.AudioContext || window.webkitAudioContext)();
            // 端末の再生許可を得るため、最初の await より前に開始する。
            const ready = ctx.resume();
            // 独自のミックスを持つゲームでは音量を個別に変えた後に合成する。
            mix ??= BoxelSound.previewMix?.(ctx) ?? { music:ctx.destination, sfx:ctx.destination };
            track.clip ??= fetchClip(track).catch(error => {
                track.clip = null;
                throw error;
            });
            const [buffer] = await Promise.all([track.clip, ready]);
            // 読み込み中に別の操作があったら、前の試聴を再開しない。
            if (track.voice !== voice) return;
            if (!track.input.valueAsNumber || (!track.music && interrupted())) {
                stop(track);
                return;
            }
            clearTimeout(voice.timeout);
            const source = ctx.createBufferSource();
            source.buffer = buffer;
            const fade = ctx.createGain(), level = ctx.createGain();
            const now = ctx.currentTime;
            fade.gain.setValueAtTime(0, now);
            if (track.music) {
                // ループ自体は Web Audio に任せる。音量変更や効果音で曲頭に戻さない。
                source.loop = true;
                source.loopStart = mix.loopStart ?? 0;
                source.loopEnd = mix.loopEnd ?? buffer.duration;
                fade.gain.linearRampToValueAtTime(1, now + 0.25);
            } else {
                const length = Math.min(4, buffer.duration);
                fade.gain.linearRampToValueAtTime(1, now + Math.min(0.005, length / 4));
                fade.gain.setValueAtTime(1, now + length - Math.min(0.04, length / 4));
                fade.gain.linearRampToValueAtTime(0, now + length);
            }
            level.gain.value = master * track.input.valueAsNumber / 100;
            source.connect(fade).connect(level).connect(track.music ? mix.music : mix.sfx);
            source.onended = () => {
                source.disconnect();
                fade.disconnect();
                level.disconnect();
                if (track.voice === voice) {
                    voice.source = null;
                    stop(track);
                }
            };
            if (track.music) source.start(now, source.loopStart);
            else source.start(now, 0, Math.min(4, buffer.duration));
            Object.assign(voice, { source, fade, level });
        } catch {
            failed();
        }
    }

    function preview(only) {
        status.textContent = "";
        const changed = only ? [only] : tracks;
        if (document.hidden) return;
        if (changed.some(t => t.input.valueAsNumber)) {
            for (const v of videos) if (!v.paused) v.pause();
        }
        for (const t of changed) {
            if (t.input.valueAsNumber) listen(t);
            else stop(t);
        }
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
    // PV やタブの切り替えでは曲の位置を維持し、短い合図は持ち越さない。
    function syncPlayback() {
        if (!ctx) return;
        if (interrupted()) {
            for (const t of tracks) if (!t.music) stop(t, true);
            ctx.suspend().catch(silence);
        } else if (tracks.some(t => t.voice)) {
            ctx.resume().catch(silence);
        }
    }
    // タッチ操作が終わるまで再生を許可しない端末でも再試行する。
    panel.addEventListener("touchend", syncPlayback, { passive:true });
    for (const v of videos) {
        for (const event of ["play", "pause", "ended"]) v.addEventListener(event, syncPlayback);
    }
    document.addEventListener("visibilitychange", syncPlayback);
    document.querySelectorAll("[data-launch]").forEach(el => el.addEventListener("click", silence));
    window.addEventListener("pagehide", silence);
    window.addEventListener("pageshow", () => tracks.forEach(paint));
})();
