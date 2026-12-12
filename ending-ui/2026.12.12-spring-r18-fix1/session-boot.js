// A fresh manifest checks stale HTML; versioned game assets keep their existing cache.
(() => {
  const current = window.GameBuildId;
  window.GameReleaseReady = (async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    try {
      const response = await fetch(new URL('release.json', location.href), {cache:'no-store',signal:controller.signal});
      if (!response.ok) return;
      const manifest = await response.json();
      const latest = manifest?.build_id;
      if (typeof latest !== 'string' || !/^[a-zA-Z0-9._-]{1,100}$/.test(latest) || latest === current) return;
      const next = new URL(location.href);
      // One cache-busted hop only. Never clear a save or loop when a CDN is late.
      if (next.searchParams.get('_release') === latest) return;
      next.searchParams.set('_release', latest);
      location.replace(next.href);
      await new Promise(() => {});
    } catch { /* Offline/check failure: the cached game and save remain usable. */ }
    finally { clearTimeout(timeout); }
  })();
  window.addEventListener('pageshow', event => {
    if (event.persisted) location.reload();
  });
})();
