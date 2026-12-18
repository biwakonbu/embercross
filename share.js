// 明示的な操作のときだけ共有を開始する。生成時に指定した画像の版だけを引き継ぐ。
(() => {
    "use strict";
    const triggers = [...document.querySelectorAll("[data-share]")];
    if (!triggers.length) return;
    const tag = name => document.querySelector('meta[property="og:' + name + '"]')?.content;
    const configured = document.querySelector('meta[name="boxel:share"]')?.content;
    const url = new URL(configured || tag("url") || location.href);
    const version = configured && url.searchParams.get("card");
    url.search = "";
    url.hash = "";
    if (/^[a-f0-9]{12}$/.test(version || "")) url.searchParams.set("card", version);
    if (url.protocol !== "https:" || url.username || url.password) return;
    const title = tag("title") || document.title;
    const text = document.querySelector('meta[name="boxel:message"]')?.content.trim() || title;
    const message = text + "\n" + url.href;
    const dialog = document.createElement("dialog");
    dialog.className = "trial-share";
    dialog.setAttribute("aria-labelledby", "share-heading");
    dialog.innerHTML = '<header><h2 id="share-heading">体験版をシェア</h2><button type="button" aria-label="閉じる" data-close>×</button></header>' +
        '<textarea data-message readonly rows="4" aria-label="共有する本文とリンク"></textarea>' +
        '<div class="trial-destinations"></div>' +
        '<div class="trial-options"><button type="button" data-copy-message>本文とリンクをコピー</button>' +
        '<button type="button" data-copy>リンクをコピー</button></div>' +
        '<button type="button" data-native hidden>端末の共有メニュー</button>' +
        '<p role="status" aria-live="polite"></p>';
    document.body.append(dialog);
    const el = s => dialog.querySelector(s);
    const field = el("[data-message]"), status = el('[role="status"]'), native = el("[data-native]");
    field.value = message;
    const services = [
        ["X", "https://twitter.com/intent/tweet"],
        ["LINE", "https://line.me/R/share"],
        ["Bluesky", "https://bsky.app/intent/compose"]
    ];
    for (const [name, dest] of services) {
        const a = document.createElement("a");
        a.href = dest + "?text=" + encodeURIComponent(message);
        a.rel = "noopener noreferrer";
        a.target = "_blank";
        a.textContent = name;
        a.setAttribute("aria-label", name + " で共有する");
        el(".trial-destinations").append(a);
    }
    async function copy(value, confirmation) {
        try {
            await navigator.clipboard.writeText(value);
            status.textContent = confirmation;
        } catch {
            field.focus();
            field.setSelectionRange(message.length - value.length, message.length);
            status.textContent = "選択した内容をコピーしてください";
        }
    }
    el("[data-copy]").addEventListener("click", () => copy(url.href, "リンクをコピーしました"));
    el("[data-copy-message]").addEventListener("click", () => copy(message, "本文とリンクをコピーしました"));
    native.hidden = typeof navigator.share !== "function";
    native.addEventListener("click", async () => {
        status.textContent = "";
        try { await navigator.share({ title, text: message }); }
        catch (e) {
            if (e.name !== "AbortError") status.textContent = "共有できませんでした。リンクをコピーできます。";
        }
    });
    for (const button of triggers) {
        button.hidden = false;
        button.setAttribute("aria-haspopup", "dialog");
        button.addEventListener("click", () => {
            status.textContent = "";
            dialog.showModal();
            field.setSelectionRange(0, 0);
            field.scrollTop = 0;
        });
    }
    dialog.addEventListener("keydown", e => e.stopPropagation());
    el("[data-close]").addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", e => {
        if (e.target !== dialog) return;
        const b = dialog.getBoundingClientRect();
        if (e.clientX < b.left || e.clientX >= b.right || e.clientY < b.top || e.clientY >= b.bottom)
            dialog.close();
    });
})();
