// The project token is public browser configuration. Never embed a personal API key.
const token = 'phc_mTUzhdNXkWW6kAjzzCV4XpUZ859PGvgd3dt53qrgq57L';
const endpoint = 'https://us.i.posthog.com/i/v0/e/';
const playerKey = 'claude.996.analytics.player';
const pendingPrefix = 'claude.996.analytics.pending.';
const inFlight = new Set();
const maxPending = 512, maxPendingBytes = 256 * 1024, maxAge = 7 * 86400000;
const config = window.SpringAnalyticsConfig || {};
const enabled = config.analytics_enabled === true;
const qa = new URLSearchParams(location.search).has('layoutQA') || new URLSearchParams(location.search).has('cardqa');
let player;
let run;

function identity() {
    if (player) return player;
    player = crypto.randomUUID();
    try {
        player = localStorage.getItem(playerKey) || player;
        localStorage.setItem(playerKey, player);
    } catch { /* Play remains available with storage disabled. */ }
    return player;
}

function envelope(event, properties, uuid, timestamp) {
    return {api_key: token, uuid, event, timestamp: timestamp || new Date().toISOString(),
        properties: {build_id: config.build_id || "unknown", content_rev: config.content_rev ?? null, title_rules: config.title_rules || "unknown", ...properties, distinct_id: identity(), run_id: run, $process_person_profile: false}};
}

async function send(payload, signal) {
    const response = await fetch(endpoint, {method: 'POST', headers: {'Content-Type': 'text/plain'},
        body: JSON.stringify(payload), credentials: 'omit', signal});
    if (!response.ok) throw new Error('PostHog ingestion failed');
    const result = await response.json();
    if (result.status !== 1 && result.status !== 'Ok') throw new Error('PostHog did not acknowledge the event');
}

async function deliver(payload) {
    if (inFlight.has(payload.uuid)) return;
    inFlight.add(payload.uuid);
    try {
        await send(payload, AbortSignal.timeout(15000));
        localStorage.removeItem(pendingPrefix + payload.uuid);
    } catch { /* Retry persisted events with the same UUID after reconnect or reload. */ }
    finally { inFlight.delete(payload.uuid); }
}

function pending() {
    const items = [];
    try {
        for (const key of Object.keys(localStorage).filter(key => key.startsWith(pendingPrefix))) {
            try {
                const raw = localStorage.getItem(key), payload = JSON.parse(raw);
                const time = Date.parse(payload.timestamp);
                if (!payload.uuid || !payload.event || !Number.isFinite(time) || Date.now() - time > maxAge) {
                    localStorage.removeItem(key); continue;
                }
                items.push({key, payload, size: (key.length + raw.length) * 2});
            } catch { try { localStorage.removeItem(key); } catch {} }
        }
        items.sort((a, b) => Date.parse(a.payload.timestamp) - Date.parse(b.payload.timestamp));
        let bytes = items.reduce((sum, item) => sum + item.size, 0);
        while (items.length > maxPending || bytes > maxPendingBytes) {
            const item = items.shift(); bytes -= item.size; localStorage.removeItem(item.key);
        }
    } catch { /* Storage may be unavailable. */ }
    return items;
}

function releaseStorage() {
    try { for (const key of Object.keys(localStorage).filter(key => key.startsWith(pendingPrefix))) localStorage.removeItem(key); } catch {}
}

function retry() {
    if (!enabled || qa) return;
    for (const item of pending()) void deliver(item.payload);
}

window.SpringAnalytics = {
    releaseStorage,
    resume(id) { run = id || crypto.randomUUID(); return run; },
    record(event, fields) {
        if (!enabled || qa) return;
        const properties = JSON.parse(fields);
        if (properties.qa_preview) return;
        const payload = envelope(event, properties, crypto.randomUUID());
        pending();
        try { localStorage.setItem(pendingPrefix + payload.uuid, JSON.stringify(payload)); }
        catch { /* Free analytics space first; the game save always takes priority. */ releaseStorage(); }
        pending();
        void deliver(payload);
    },
    feedback(fields, uuid, signal, timestamp) {
        if (!enabled || qa || fields.qa_preview) return Promise.reject(new Error('QA feedback is not sent'));
        return send(envelope('game_feedback', fields, uuid, timestamp), signal);
    }
};
window.addEventListener('online', retry);
retry();
