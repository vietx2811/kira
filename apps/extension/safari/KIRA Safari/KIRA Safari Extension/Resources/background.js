import { t } from './i18n';
const pendingCaptureKey = 'pendingCapture';
const captureEndpoint = 'http://127.0.0.1:47653/capture';
const contextEndpoint = 'http://127.0.0.1:47653/context';
const connectionEndpoint = 'http://127.0.0.1:47653/connection';
const pingEndpoint = 'http://127.0.0.1:47653/ping';
const dragWindowPath = 'drag-window.html';
// audit 2026-12-21 §1: a liveness signal for the desktop app's Settings UI
// (not yet consumed anywhere in this extension — the endpoint itself is
// Backend's parallel work). Most of the time KIRA is closed, so a failed
// fetch here is the expected case, not an error: never logged, never
// retried outside the three call sites below.
async function pingApp() {
    try {
        await fetch(pingEndpoint);
    }
    catch {
        // KIRA isn't running. Expected; nothing to report or retry here.
    }
}
chrome.runtime.onStartup.addListener(() => {
    void pingApp();
});
let dragWindowId = null;
let dragWindowOpening = false;
// research 2026-11-09 §5#3: captures that fail because the app is closed
// used to overwrite a single storage slot, so only the LAST one survived —
// everything before it was gone. A bounded queue plus an alarm-driven retry
// means none of them are lost, and they still get sent once the app is back.
// Nothing here lives in a module variable: a service worker (Safari
// especially, per research §6A) can be killed and respawned between any two
// of these steps, so every function re-reads chrome.storage.local fresh.
const pendingQueueKey = 'pendingCaptureQueue';
const maxQueuedCaptures = 50;
const retryAlarmName = 'kira-retry-pending-captures';
async function readQueue() {
    const stored = await chrome.storage.local.get([pendingQueueKey]);
    return stored[pendingQueueKey] ?? [];
}
async function updateBadge(count) {
    await chrome.action?.setBadgeText?.({ text: count > 0 ? String(count) : '' });
}
async function scheduleRetry() {
    chrome.alarms.create(retryAlarmName, { delayInMinutes: 1, periodInMinutes: 2 });
}
async function enqueuePendingCapture(capture) {
    const queue = await readQueue();
    const entry = { id: crypto.randomUUID(), capture, queuedAt: new Date().toISOString() };
    // Oldest dropped first once full — what you captured most recently is more
    // likely still what you're after.
    const next = [...queue, entry].slice(-maxQueuedCaptures);
    await chrome.storage.local.set({ [pendingQueueKey]: next });
    await updateBadge(next.length);
    await scheduleRetry();
}
chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name !== retryAlarmName)
        return;
    void pingApp();
    void flushPendingQueue();
});
async function flushPendingQueue() {
    const queue = await readQueue();
    if (queue.length === 0) {
        await chrome.alarms.clear(retryAlarmName);
        await updateBadge(0);
        return;
    }
    // A single reachability probe first, so a still-closed app doesn't cost a
    // POST per queued item every time this alarm fires.
    const reachable = await fetchCaptureContext();
    if (reachable === null)
        return;
    let stoppedAt = queue.length;
    for (let index = 0; index < queue.length; index += 1) {
        const outcome = await postCaptureResult(queue[index].capture);
        if (outcome.result === 'unreachable') {
            // The app went away again mid-flush — stop, keep this one and
            // everything after it, and let the next alarm tick pick up from here.
            stoppedAt = index;
            break;
        }
        // 'sent' and 'rejected' both drop the entry: a rejected payload is
        // permanently invalid (e.g. a data: URL slipped through some other
        // path), so retrying it forever would never help.
    }
    const remaining = queue.slice(stoppedAt);
    await chrome.storage.local.set({ [pendingQueueKey]: remaining });
    await updateBadge(remaining.length);
    if (remaining.length === 0)
        await chrome.alarms.clear(retryAlarmName);
}
// The service worker's top-level code runs every time it's (re)activated —
// by an event, a message, or the browser restarting — which is exactly when
// a queue left over from before needs its badge and alarm restored.
void (async () => {
    const queue = await readQueue();
    if (queue.length > 0) {
        await updateBadge(queue.length);
        await scheduleRetry();
    }
})();
chrome.runtime.onInstalled.addListener(() => {
    void pingApp();
    chrome.contextMenus.create({
        id: 'kira-copy-image',
        title: t('contextMenuCaptureImage'),
        contexts: ['image'],
    });
    chrome.contextMenus.create({
        id: 'kira-copy-page',
        title: t('contextMenuCapturePage'),
        contexts: ['page'],
    });
});
// research 2026-11-09 §5#2: an embedded (data:/blob:) image right-clicked
// via Chrome's own "Capture Image to KIRA" item used to get sent anyway —
// isCaptureUrl's http(s)-only rule (content.ts) never runs for this path,
// since info.srcUrl comes straight from the browser, not through it.
function isHttpUrl(value) {
    try {
        const url = new URL(value);
        return url.protocol === 'http:' || url.protocol === 'https:';
    }
    catch {
        return false;
    }
}
chrome.contextMenus.onClicked.addListener((info, tab) => {
    const tabTitle = tab?.title?.trim() || 'Untitled';
    const tabUrl = tab?.url || info.pageUrl || '';
    if (info.menuItemId === 'kira-copy-image' && info.srcUrl && !isHttpUrl(info.srcUrl)) {
        // No DOM here to toast with directly — relay to the tab's content
        // script, which is where the user actually right-clicked.
        if (tab?.id !== undefined) {
            void chrome.tabs.sendMessage(tab.id, {
                type: 'kira-show-toast',
                message: t('toastEmbeddedImage'),
            });
        }
        return;
    }
    if (info.menuItemId === 'kira-copy-image' && info.srcUrl) {
        void sendOrStageCapture({
            kiraCapture: 1,
            kind: 'image',
            url: info.srcUrl,
            title: tabTitle,
            source: tabUrl || info.srcUrl,
            pageUrl: tabUrl,
            previewUrl: info.srcUrl,
            capturedAt: new Date().toISOString(),
        }, tab?.id);
        return;
    }
    void buildPageCapture(tab).then((capture) => {
        if (capture)
            void sendOrStageCapture(capture, tab?.id);
    });
});
// research 2026-11-09 §5#5: fires from the OS/browser, not a page, so it only
// ever reaches background.ts — "save hovered image" has to be relayed to the
// tab's content script, which is the only place that knows what's hovered.
chrome.commands.onCommand.addListener((command, tab) => {
    if (command === 'save-page') {
        void buildPageCapture(tab).then((capture) => {
            if (capture)
                void sendOrStageCapture(capture, tab?.id);
        });
        return;
    }
    if (command === 'save-hovered-image' && tab?.id !== undefined) {
        void chrome.tabs.sendMessage(tab.id, { type: 'kira-save-hovered-image' });
    }
});
// research 2026-11-09 §5#7: a page capture used to carry nothing past
// title/URL, so main.tsx rendered it as an image node whose thumbnail was
// the page's own URL — never a real image. Runs inside the tab (this file
// has no DOM of its own), same technique as popup.ts's discoverPageImages.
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
        return result?.result ?? { title: '', description: '', imageUrl: '', canonicalUrl: '' };
    }
    catch {
        return { title: '', description: '', imageUrl: '', canonicalUrl: '' };
    }
}
async function buildPageCapture(tab) {
    const tabUrl = tab?.url || '';
    if (!tabUrl)
        return null;
    const tabTitle = tab?.title?.trim() || 'Untitled';
    const meta = tab?.id !== undefined ? await extractPageMetadata(tab.id) : null;
    const canonicalUrl = meta?.canonicalUrl && isHttpUrl(meta.canonicalUrl) ? meta.canonicalUrl : tabUrl;
    const imageUrl = meta?.imageUrl && isHttpUrl(meta.imageUrl) ? meta.imageUrl : undefined;
    return {
        kiraCapture: 1,
        kind: 'page',
        url: canonicalUrl,
        title: meta?.title || tabTitle,
        source: canonicalUrl,
        imageUrl,
        note: meta?.description || undefined,
        capturedAt: new Date().toISOString(),
    };
}
// Sole owner of traffic to the desktop app: content scripts and extension pages
// ask through here so every request carries the extension's host permissions.
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!isBridgeMessage(message))
        return;
    if (message.type === 'kira-post-capture') {
        const capture = message.capture;
        void postCaptureResult(capture).then(async (outcome) => {
            if (outcome.result === 'unreachable') {
                await enqueuePendingCapture(capture);
                sendResponse({ ok: false, status: 'queued' });
                return;
            }
            sendResponse({
                ok: outcome.result === 'sent',
                status: outcome.result,
                reason: outcome.result === 'rejected' ? outcome.reason : undefined,
            });
        });
        return true;
    }
    if (message.type === 'kira-post-connection') {
        void postConnectionResult(message.connection).then((result) => sendResponse({ ok: result === 'sent' }));
        return true;
    }
    if (message.type === 'kira-get-context') {
        void fetchCaptureContext().then((context) => sendResponse({ ok: context !== null, context }));
        return true;
    }
    if (message.type === 'kira-get-queue-length') {
        void readQueue().then((queue) => sendResponse({ ok: true, queueLength: queue.length }));
        return true;
    }
    if (message.type === 'kira-flush-queue') {
        void flushPendingQueue()
            .then(readQueue)
            .then((queue) => sendResponse({ ok: true, queueLength: queue.length }));
        return true;
    }
    // background.ts only ever sends these two (to a tab's content script) —
    // they're in the union because the type is bidirectional, not because this
    // listener expects to receive them.
    if (message.type === 'kira-show-toast')
        return;
    if (message.type === 'kira-save-hovered-image')
        return;
    void openDragWindow(message.capture)
        .then(() => sendResponse({ ok: true }))
        .catch(() => sendResponse({ ok: false }));
    return true;
});
async function fetchCaptureContext() {
    try {
        const response = await fetch(contextEndpoint);
        if (!response.ok)
            return null;
        return (await response.json());
    }
    catch {
        return null;
    }
}
chrome.windows.onRemoved.addListener((windowId) => {
    if (windowId === dragWindowId)
        dragWindowId = null;
});
// audit 2026-12-21 §2.5: this used to stage `capture` into the single
// pendingCapture slot and openPopup() on EVERY failure, rejected included —
// so a permanently-invalid capture (rejected, never retried) still reopened
// the popup with it, and if the app later came back online the queue would
// also flush it, which combined with the popup's own stale read could send
// the same capture twice. Only 'unreachable' stages anything now; 'rejected'
// just tells the user why, via the tab that triggered the capture.
async function sendOrStageCapture(capture, tabId) {
    const outcome = await postCaptureResult(capture);
    if (outcome.result === 'sent')
        return;
    if (outcome.result === 'unreachable') {
        await enqueuePendingCapture(capture);
        await chrome.storage.local.set({ [pendingCaptureKey]: capture });
        await chrome.action?.openPopup?.();
        if (tabId !== undefined) {
            void chrome.tabs.sendMessage(tabId, { type: 'kira-show-toast', message: t('toastQueued') });
        }
        return;
    }
    if (tabId !== undefined) {
        void chrome.tabs.sendMessage(tabId, {
            type: 'kira-show-toast',
            message: t('toastRejected', [outcome.reason || t('toastRejectedUnknownReason')]),
        });
    }
}
async function openDragWindow(capture) {
    if (dragWindowOpening)
        return;
    dragWindowOpening = true;
    try {
        await chrome.storage.local.set({ [pendingCaptureKey]: capture });
        const windowOptions = {
            width: 520,
            height: 440,
            left: Math.max(40, Math.round((globalThis.screen?.availWidth ?? 1440) / 2 - 260)),
            top: Math.max(40, Math.round((globalThis.screen?.availHeight ?? 900) - 520)),
            focused: true,
        };
        if (dragWindowId !== null) {
            try {
                await chrome.windows.update(dragWindowId, windowOptions);
                return;
            }
            catch {
                dragWindowId = null;
            }
        }
        const created = await chrome.windows.create({
            url: chrome.runtime.getURL(dragWindowPath),
            type: 'popup',
            ...windowOptions,
        });
        dragWindowId = created.id ?? null;
    }
    finally {
        dragWindowOpening = false;
    }
}
function isBridgeMessage(message) {
    if (!message || typeof message !== 'object')
        return false;
    const candidate = message;
    if (candidate.type === 'kira-get-context')
        return true;
    if (candidate.type === 'kira-get-queue-length')
        return true;
    if (candidate.type === 'kira-flush-queue')
        return true;
    if (candidate.type === 'kira-post-connection') {
        return candidate.connection?.service === 'pinterest' && typeof candidate.connection.loggedIn === 'boolean';
    }
    if (candidate.type !== 'kira-post-capture' && candidate.type !== 'kira-open-drag-window')
        return false;
    return candidate.capture?.kiraCapture === 1
        && (candidate.capture.kind === 'image' || candidate.capture.kind === 'page')
        && typeof candidate.capture.url === 'string';
}
// Unlike captures (postCaptureResult + enqueuePendingCapture below), a
// connection-status report that fails to send is never queued and retried:
// it's a "last seen" snapshot, not something the user is waiting on, and
// the extension re-derives it and tries again on its own the next time the
// page's login state changes (see content.ts's reportPinterestLoginSignal).
async function postConnectionResult(connection) {
    try {
        const response = await fetch(connectionEndpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(connection),
        });
        return response.ok ? 'sent' : 'rejected';
    }
    catch {
        return 'unreachable';
    }
}
// Distinguishes "the app is closed" (queue it, retry later) from "the app
// is open and refused this payload" (it always will — don't queue it). The
// desktop app's own 400 body is `{"ok":false,"error":"<reason>"}`
// (lib.rs's validate_capture_payload) — read it back so the user sees why,
// instead of the generic "open KIRA" message a rejection used to share with
// "KIRA is closed" (audit 2026-12-21 §2.5).
async function postCaptureResult(capture) {
    try {
        const response = await fetch(captureEndpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(capture),
        });
        if (response.ok)
            return { result: 'sent' };
        return { result: 'rejected', reason: await readCaptureErrorReason(response) };
    }
    catch {
        return { result: 'unreachable' };
    }
}
async function readCaptureErrorReason(response) {
    try {
        const body = (await response.json());
        return typeof body.error === 'string' ? body.error : undefined;
    }
    catch {
        return undefined;
    }
}
