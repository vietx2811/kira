import { applyI18n, t } from './i18n';
const pendingCaptureKey = 'pendingCapture';
const kindNode = document.getElementById('capture-kind');
const titleNode = document.getElementById('capture-title');
const sourceNode = document.getElementById('capture-source');
const previewNode = document.getElementById('capture-preview');
const copyButton = document.getElementById('copy-capture');
const statusNode = document.getElementById('status');
const imageSection = document.getElementById('image-section');
const imageGrid = document.getElementById('image-grid');
const toggleImagesButton = document.getElementById('toggle-images');
const minWidthInput = document.getElementById('min-width');
const minHeightInput = document.getElementById('min-height');
const formatFilterInput = document.getElementById('format-filter');
const tagsInput = document.getElementById('capture-tags');
const noteInput = document.getElementById('capture-note');
const unavailableNode = document.getElementById('app-unavailable');
const queueRow = document.getElementById('queue-row');
const queueStatusNode = document.getElementById('queue-status');
const flushQueueButton = document.getElementById('flush-queue');
let currentCapture = null;
let imageCandidates = [];
let selectedImageUrls = new Set();
applyI18n(document);
void initializePopup();
void refreshQueueStatus();
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && document.body.classList.contains('is-kira-unavailable')) {
        void initializePopup();
    }
});
async function initializePopup() {
    document.body.classList.add('is-checking-kira');
    const available = await isKiraAvailable();
    document.body.classList.toggle('is-kira-unavailable', !available);
    unavailableNode.hidden = available;
    document.body.classList.remove('is-checking-kira');
    if (!available)
        return;
    await loadCapture();
}
async function isKiraAvailable() {
    const response = await sendBridgeMessage({ type: 'kira-get-context' });
    return response?.ok === true;
}
copyButton.addEventListener('click', async () => {
    const captures = selectedCaptures();
    if (captures.length === 0)
        return;
    const sent = await sendCapturesToKira(captures);
    if (sent === captures.length) {
        statusNode.textContent = sent === 1 ? t('popupSentOne') : t('popupSentMany', [String(sent)]);
        return;
    }
    try {
        await navigator.clipboard.writeText(captures.map((capture) => JSON.stringify(capture)).join('\n'));
        statusNode.textContent = t('popupUnavailableCopied');
    }
    catch {
        statusNode.textContent = t('popupUnavailableOnly');
    }
});
flushQueueButton.addEventListener('click', async () => {
    flushQueueButton.disabled = true;
    const response = await sendBridgeMessage({ type: 'kira-flush-queue' });
    flushQueueButton.disabled = false;
    statusNode.textContent = response?.queueLength === 0 ? t('popupQueueSentAll') : t('popupQueueStillWaiting');
    await refreshQueueStatus();
});
async function refreshQueueStatus() {
    const response = await sendBridgeMessage({ type: 'kira-get-queue-length' });
    const length = response?.queueLength ?? 0;
    queueRow.hidden = length === 0;
    queueStatusNode.textContent = t('popupQueueStatus', [String(length)]);
}
toggleImagesButton.addEventListener('click', () => {
    const filteredImages = filteredImageCandidates();
    if (filteredImages.every((image) => selectedImageUrls.has(image.url))) {
        selectedImageUrls = new Set();
    }
    else {
        selectedImageUrls = new Set(filteredImages.map((image) => image.url));
    }
    renderImageCandidates();
});
minWidthInput.addEventListener('input', renderImageCandidates);
minHeightInput.addEventListener('input', renderImageCandidates);
formatFilterInput.addEventListener('change', renderImageCandidates);
// audit 2026-12-21 §2.5: pendingCapture used to never get cleared here, so
// re-opening the popup after one failed capture kept showing that same
// stale image forever, and a second "Send to KIRA" click on it could queue
// a duplicate. It's a one-shot handoff (set by background.ts's
// sendOrStageCapture / openDragWindow when a capture needs somewhere to go)
// — read it once, then clear it, so the NEXT popup open falls back to
// whatever tab is actually active.
async function loadCapture() {
    const stored = await chrome.storage.local.get([pendingCaptureKey]);
    if (stored.pendingCapture)
        await chrome.storage.local.remove([pendingCaptureKey]);
    currentCapture = stored.pendingCapture ?? (await captureActiveTab());
    imageCandidates = await discoverPageImages();
    selectedImageUrls = new Set(currentCapture?.kind === 'image' ? [currentCapture.url] : imageCandidates.slice(0, 3).map((image) => image.url));
    renderCapture(currentCapture);
    renderImageCandidates();
}
// research 2026-11-09 §5#7: matches background.ts's context-menu page
// capture — og:image becomes the thumbnail instead of the page's own URL,
// og:title/description refine the title/note, canonical refines the URL.
async function extractPageMetadata(tabId) {
    try {
        const [result] = await chrome.scripting.executeScript({
            target: { tabId },
            func: () => {
                const byProperty = (property) => document.querySelector(`meta[property="${property}"]`)?.getAttribute('content')?.trim() || '';
                const byName = (name) => document.querySelector(`meta[name="${name}"]`)?.getAttribute('content')?.trim() || '';
                return {
                    title: byProperty('og:title') || document.title || '',
                    description: byProperty('og:description') || byName('description') || '',
                    imageUrl: byProperty('og:image') || '',
                    canonicalUrl: document.querySelector('link[rel="canonical"]')?.getAttribute('href')?.trim() || '',
                };
            },
        });
        return result?.result ?? null;
    }
    catch {
        return null;
    }
}
function isHttpUrl(value) {
    try {
        const url = new URL(value);
        return url.protocol === 'http:' || url.protocol === 'https:';
    }
    catch {
        return false;
    }
}
async function captureActiveTab() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.url)
        return null;
    const meta = tab.id !== undefined ? await extractPageMetadata(tab.id) : null;
    const canonicalUrl = meta?.canonicalUrl && isHttpUrl(meta.canonicalUrl) ? meta.canonicalUrl : tab.url;
    const imageUrl = meta?.imageUrl && isHttpUrl(meta.imageUrl) ? meta.imageUrl : undefined;
    return {
        kiraCapture: 1,
        kind: 'page',
        url: canonicalUrl,
        title: meta?.title || tab.title?.trim() || 'Untitled',
        source: canonicalUrl,
        imageUrl,
        note: meta?.description || undefined,
        capturedAt: new Date().toISOString(),
    };
}
function renderCapture(capture) {
    if (!capture) {
        copyButton.disabled = true;
        titleNode.textContent = t('popupNoActiveTab');
        sourceNode.textContent = '';
        statusNode.textContent = t('popupOpenPageFirst');
        return;
    }
    kindNode.textContent = capture.kind === 'image' ? t('popupKindImage') : t('popupKindPage');
    titleNode.textContent = capture.title;
    sourceNode.textContent = capture.source;
    copyButton.disabled = false;
    statusNode.textContent = t('popupReady');
    if (capture.previewUrl) {
        previewNode.hidden = false;
        previewNode.src = capture.previewUrl;
    }
    else {
        previewNode.hidden = true;
        previewNode.removeAttribute('src');
    }
}
function renderImageCandidates() {
    const filteredImages = filteredImageCandidates();
    imageSection.hidden = imageCandidates.length === 0;
    imageGrid.innerHTML = '';
    toggleImagesButton.textContent = filteredImages.length > 0 && filteredImages.every((image) => selectedImageUrls.has(image.url)) ? t('popupSelectNone') : t('popupSelectAll');
    for (const image of filteredImages) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = selectedImageUrls.has(image.url) ? 'image-option is-selected' : 'image-option';
        button.ariaLabel = image.alt || image.url;
        button.title = `${image.width}x${image.height}`;
        button.dataset.meta = `${image.width}x${image.height} ${image.format.toUpperCase()}`;
        button.addEventListener('click', () => {
            if (selectedImageUrls.has(image.url)) {
                selectedImageUrls.delete(image.url);
            }
            else {
                selectedImageUrls.add(image.url);
            }
            renderImageCandidates();
        });
        const img = document.createElement('img');
        img.src = image.url;
        img.alt = '';
        button.append(img);
        imageGrid.append(button);
    }
    statusNode.textContent = filteredImages.length === imageCandidates.length
        ? t('popupReady')
        : t('popupImagesAfterFilters', [String(filteredImages.length), String(imageCandidates.length)]);
}
function toClipboardPayload(capture) {
    return {
        kiraCapture: 1,
        kind: capture.kind,
        url: capture.url,
        title: capture.title,
        source: capture.source,
        pageUrl: capture.pageUrl,
        tags: captureTags(),
        note: captureNote(),
        capturedAt: capture.capturedAt,
    };
}
function selectedCaptures() {
    if (!currentCapture)
        return [];
    const tags = captureTags();
    const note = captureNote();
    const imageCaptures = filteredImageCandidates()
        .filter((image) => selectedImageUrls.has(image.url))
        .map((image) => ({
        kiraCapture: 1,
        kind: 'image',
        url: image.url,
        title: image.alt || currentCapture?.title || t('popupPageImageFallbackTitle'),
        source: currentCapture?.source || currentCapture?.url || image.url,
        pageUrl: currentCapture?.url,
        tags,
        note,
        capturedAt: new Date().toISOString(),
    }));
    if (imageCaptures.length > 0)
        return imageCaptures;
    return [toClipboardPayload(currentCapture)];
}
async function sendCapturesToKira(captures) {
    let sent = 0;
    for (const capture of captures) {
        if (await sendCaptureToKira(capture))
            sent += 1;
    }
    return sent;
}
async function sendCaptureToKira(capture) {
    const response = await sendBridgeMessage({ type: 'kira-post-capture', capture });
    return response?.ok === true;
}
// The service worker is the only place that talks to the desktop app.
async function sendBridgeMessage(message) {
    try {
        return (await chrome.runtime.sendMessage(message));
    }
    catch {
        return null;
    }
}
async function discoverPageImages() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id)
        return [];
    try {
        const [result] = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: () => Array.from(document.images)
                .map((image) => ({
                url: image.currentSrc || image.src,
                width: image.naturalWidth,
                height: image.naturalHeight,
                alt: image.alt || image.title || '',
                format: (() => {
                    const url = image.currentSrc || image.src;
                    let path = '';
                    try {
                        path = new URL(url, location.href).pathname.toLowerCase();
                    }
                    catch {
                        path = url.toLowerCase();
                    }
                    if (path.includes('.png'))
                        return 'png';
                    if (path.includes('.webp'))
                        return 'webp';
                    if (path.includes('.gif'))
                        return 'gif';
                    if (path.includes('.svg'))
                        return 'svg';
                    if (path.includes('.jpg') || path.includes('.jpeg'))
                        return 'jpg';
                    return image.currentSrc?.startsWith('data:image/')
                        ? image.currentSrc.slice('data:image/'.length).split(';')[0].replace('jpeg', 'jpg')
                        : 'jpg';
                })(),
            }))
                // research 2026-11-09 §5#2: unlike content.ts/drag-window.ts this
                // list had no protocol filter at all, so a data:-only image could
                // be picked here and silently fail app-side. Simply never listing
                // it (like a size/format filter) needs no separate message — the
                // Alt+right-click and context-menu paths toast because the user
                // acted on one specific image; here they'd never see it to begin
                // with, same as an image below the size floor.
                .filter((image) => image.url
                && (image.url.startsWith('http://') || image.url.startsWith('https://'))
                && image.width >= 160
                && image.height >= 120)
                .slice(0, 20),
        });
        return dedupeImages(result?.result ?? []);
    }
    catch {
        return [];
    }
}
function dedupeImages(images) {
    const seen = new Set();
    return images.filter((image) => {
        if (seen.has(image.url))
            return false;
        seen.add(image.url);
        return true;
    });
}
function filteredImageCandidates() {
    const minWidth = Number(minWidthInput.value) || 0;
    const minHeight = Number(minHeightInput.value) || 0;
    const format = formatFilterInput.value;
    return imageCandidates.filter((image) => image.width >= minWidth
        && image.height >= minHeight
        && (format === 'all' || image.format === format));
}
function captureTags() {
    return tagsInput.value
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean)
        .slice(0, 12);
}
function captureNote() {
    return noteInput.value.trim() || undefined;
}
