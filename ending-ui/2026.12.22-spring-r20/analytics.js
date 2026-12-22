// The project token is public browser configuration. Never embed a personal API key.
const token = 'phc_mTUzhdNXkWW6kAjzzCV4XpUZ859PGvgd3dt53qrgq57L';
const endpoint = 'https://us.i.posthog.com/i/v0/e/';
const playerKey = 'claude.996.analytics.player';
const pendingPrefix = 'claude.996.analytics.pending.';
const onceKey = 'claude.996.analytics.once';
const maxPending = 512, maxPendingBytes = 256 * 1024, maxAge = 7 * 86400000;
const config = window.SpringAnalyticsConfig || {};
const params = new URLSearchParams(location.search);
const enabled = config.analytics_enabled === true;
// Technical previews never enter the production project.
const qa = ['layoutQA', 'cardqa', 'qa_preview'].some(key => params.has(key));
const aliases = {game_started: 'run_start', game_choice: 'game_action', game_ended: 'run_end'};
const allowed = new Set(('seed command_index branch branch_id parent_run_id source_branch restored_replay evening_model market_model finance_model day after_day phase after_phase event_id command option_index before_stats after_stats stats ending title_id title quarter rank commands status method outcome submission_id rating tags has_message message_length qa_trace qa_preview resumed started history_observed').split(' '));
const memory = new Map();
let player, run, opened = false, flushing = false, timer, failures = 0;
let once = [];
try { once = JSON.parse(localStorage.getItem(onceKey) || '[]'); if (!Array.isArray(once)) once = []; } catch {}
const uuid = () => crypto.randomUUID();
const validId = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

function identity() {
    if (player) return player;
    player = uuid();
    try {
        const saved = localStorage.getItem(playerKey);
        if (validId(saved)) player = saved;
        localStorage.setItem(playerKey, player);
    } catch { /* Storage-disabled browsers retain identity only for this page. */ }
    return player;
}
function envelope(event, fields, id = uuid(), timestamp = new Date().toISOString(), capturedRun = run) {
    const properties = Object.fromEntries(Object.entries(fields).filter(([key]) => allowed.has(key)));
    return {api_key: token, uuid: id, event, timestamp, distinct_id: identity(), properties: {
        ...properties, build_id: config.build_id || 'unknown', version: config.build_id || 'unknown',
        content_rev: config.content_rev ?? null, title_rules: config.title_rules || 'unknown',
        distinct_id: identity(), user_id: identity(), run_id: capturedRun,
        $process_person_profile: false, $geoip_disable: true
    }};
}
async function send(payload, signal) {
    const response = await fetch(endpoint, {method: 'POST', headers: {'Content-Type': 'text/plain'},
        body: JSON.stringify(payload), credentials: 'omit', referrerPolicy: 'no-referrer', signal});
    if (!response.ok) throw new Error('PostHog ingestion failed');
    const result = await response.json();
    // Ingestion acknowledgement alone is not proof of queryable backend storage.
    if (result.status !== 1 && result.status !== 'Ok') throw new Error('PostHog did not acknowledge the event');
}
function remove(id) {
    memory.delete(id);
    try { localStorage.removeItem(pendingPrefix + id); } catch {}
}
function pending() {
    try {
        for (const key of Object.keys(localStorage).filter(key => key.startsWith(pendingPrefix))) {
            try {
                const payload = JSON.parse(localStorage.getItem(key));
                if (!payload || key !== pendingPrefix + payload.uuid || !validId(payload.uuid) || typeof payload.event !== 'string') throw Error('invalid');
                if (!memory.has(payload.uuid)) memory.set(payload.uuid, payload);
            } catch { try { localStorage.removeItem(key); } catch {} }
        }
    } catch {}
    let items = [...memory.values()].filter(payload => {
        const time = Date.parse(payload.timestamp);
        if (!Number.isFinite(time) || Date.now() - time > maxAge) { remove(payload.uuid); return false; }
        return true;
    }).sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
    let bytes = items.reduce((sum, payload) => sum + JSON.stringify(payload).length * 2, 0);
    while (items.length > maxPending || bytes > maxPendingBytes) {
        const item = items.shift(); bytes -= JSON.stringify(item).length * 2; remove(item.uuid);
    }
    return items;
}
function releaseStorage() {
    memory.clear();
    try { for (const key of Object.keys(localStorage).filter(key => key.startsWith(pendingPrefix))) localStorage.removeItem(key); } catch {}
}
function schedule() {
    if (timer || !enabled || qa || !pending().length) return;
    timer = setTimeout(() => { timer = null; void retry(); }, Math.min(60000, 1000 * 2 ** Math.min(failures, 6)));
}
async function retry() {
    if (!enabled || qa || flushing || navigator.onLine === false) return;
    flushing = true;
    try {
        let failed = false;
        while (!failed && navigator.onLine !== false) {
            const batch = pending();
            if (!batch.length) break;
            for (const payload of batch) {
                try { await send(payload, AbortSignal.timeout(15000)); remove(payload.uuid); failures = 0; }
                catch { failures += 1; failed = true; break; }
            }
        }
    } finally { flushing = false; schedule(); }
}
function queue(event, fields, capturedRun = run) {
    if (!enabled || qa || fields.qa_preview || !capturedRun) return;
    const key = capturedRun + ':' + event;
    const unique = ['run_start', 'run_end', 'game_started', 'game_ended'].includes(event);
    if (unique && once.includes(key)) return;
    const payload = envelope(event, fields, uuid(), new Date().toISOString(), capturedRun);
    memory.set(payload.uuid, payload);
    try { localStorage.setItem(pendingPrefix + payload.uuid, JSON.stringify(payload)); } catch { /* Retain memory retry without storage. */ }
    pending();
    if (unique) {
        once.push(key); once = once.slice(-256);
        try { localStorage.setItem(onceKey, JSON.stringify(once)); } catch {}
    }
    void retry();
}
window.SpringAnalytics = {
    releaseStorage,
    currentRun() { return run; },
    resume(id) {
        run = validId(id) ? id : uuid();
        if (!opened) { opened = true; queue('game_open', {resumed: validId(id)}); }
        return run;
    },
    record(event, fields = {}, capturedRun) {
        if (!enabled || qa) return;
        try {
            const properties = typeof fields === 'string' ? JSON.parse(fields) : fields;
            if (!properties || typeof properties !== 'object' || Array.isArray(properties)) return;
            const eventRun = validId(capturedRun) ? capturedRun : run;
            queue(event, properties, eventRun);
            if (aliases[event]) queue(aliases[event], properties, eventRun);
        } catch { /* Analytics must never interrupt a game command. */ }
    },
    feedback(fields, id, signal, timestamp) {
        if (!enabled || qa || fields.qa_preview) return Promise.reject(new Error('Feedback unavailable'));
        return send(envelope('game_feedback', fields, id, timestamp), signal);
    }
};
window.addEventListener('online', () => { failures = 0; void retry(); });
window.addEventListener('pageshow', () => { void retry(); });
if (!enabled) releaseStorage(); else if (!qa) void retry();
