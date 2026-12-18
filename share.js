// 明示的な操作のときだけ共有を開始する。URL にクエリや進行状況を含めない。
(() => {
    "use strict";
    const triggers = [...document.querySelectorAll("[data-share]")];
    if (!triggers.length) return;
    const tag = name => document.querySelector('meta[property="og:' + name + '"]')?.content;
    const url = new URL(document.querySelector('meta[name="boxel:share"]')?.content || tag("url") || location.href);
    url.search = "";
    url.hash = "";
    if (url.protocol !== "https:" || url.username || url.password) return;
    const title = tag("title") || document.title;
    const text = document.querySelector('meta[name="boxel:message"]')?.content || title;
    const dialog = document.createElement("dialog");
    dialog.className = "trial-share";
    dialog.setAttribute("aria-labelledby", "share-heading");
    dialog.innerHTML = '<header><h2 id="share-heading">体験版をシェア</h2><button type="button" aria-label="閉じる" data-close>×</button></header>' +
        '<p data-message></p><div class="trial-destinations"></div>' +
        '<button type="button" data-native hidden>端末の共有メニュー</button>' +
        '<div class="trial-link"><input aria-label="共有するURL" readonly><button type="button" data-copy>リンクをコピー</button></div>' +
        '<p role="status" aria-live="polite"></p>';
    document.body.append(dialog);
    const el = s => dialog.querySelector(s);
    const field = el("input"), status = el('[role="status"]'), native = el("[data-native]");
    field.value = url.href;
    field.addEventListener("click", () => field.select());
    const services = [
        ["X", "https://twitter.com/intent/tweet", { text, url: url.href }],
        ["LINE", "https://social-plugins.line.me/lineit/share", { url: url.href, text }],
        ["Bluesky", "https://bsky.app/intent/compose", { text: text + "\n" + url.href }]
    ];
    for (const [name, dest, args] of services) {
        const a = document.createElement("a");
        a.href = dest + "?" + new URLSearchParams(args);
        a.rel = "noopener noreferrer";
        a.target = "_blank";
        a.textContent = name;
        a.setAttribute("aria-label", name + " で共有する");
        el(".trial-destinations").append(a);
    }
    el("[data-copy]").addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(url.href);
            status.textContent = "リンクをコピーしました";
        } catch {
            field.focus();
            field.select();
            status.textContent = "選択したURLをコピーしてください";
        }
    });
    native.hidden = typeof navigator.share !== "function";
    native.addEventListener("click", async () => {
        status.textContent = "";
        try { await navigator.share({ title, text, url: url.href }); }
        catch (e) {
            if (e.name !== "AbortError") status.textContent = "共有できませんでした。リンクをコピーできます。";
        }
    });
    for (const button of triggers) {
        button.hidden = false;
        button.setAttribute("aria-haspopup", "dialog");
        button.addEventListener("click", () => {
            status.textContent = "";
            el("[data-message]").textContent = text;
            dialog.showModal();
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
