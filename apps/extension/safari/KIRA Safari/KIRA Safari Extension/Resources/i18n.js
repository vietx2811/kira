// Thin wrapper over chrome.i18n.getMessage: the extension's standard locale
// negotiation (_locales/<lang>/messages.json) picks the catalog nearest the
// browser's own UI language, falling back to manifest.json's default_locale
// (en) when nothing matches — this is how copy ends up in one language
// without the extension tracking the desktop app's own language setting.
export function t(key, substitutions) {
    return chrome.i18n.getMessage(key, substitutions) || key;
}
// Fills every `data-i18n*` attribute under `root` from the active locale, so
// a static HTML file (popup.html, drag-window.html) stays declarative
// instead of growing a bespoke render pass just to swap strings in.
// `data-i18n` sets textContent; `data-i18n-placeholder` / `data-i18n-title`
// / `data-i18n-aria-label` set the matching attribute instead.
export function applyI18n(root = document) {
    for (const element of root.querySelectorAll('[data-i18n]')) {
        const key = element.dataset.i18n;
        if (key)
            element.textContent = t(key);
    }
    for (const element of root.querySelectorAll('[data-i18n-placeholder]')) {
        const key = element.dataset.i18nPlaceholder;
        if (key)
            element.placeholder = t(key);
    }
    for (const element of root.querySelectorAll('[data-i18n-title]')) {
        const key = element.dataset.i18nTitle;
        if (key)
            element.title = t(key);
    }
    for (const element of root.querySelectorAll('[data-i18n-aria-label]')) {
        const key = element.dataset.i18nAriaLabel;
        if (key)
            element.setAttribute('aria-label', t(key));
    }
}
