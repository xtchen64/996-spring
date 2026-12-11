/* Standalone narrative ALERT director. Licensed recorded Foley only.
 * Parent keeps home/family notifications on their single quiet phone cue.
 * Return resolves after the second alert pulse; no game hooks are installed here.
 */
(() => {
  const runs = new WeakMap();
  window.playSceneAlert = async function playSceneAlert(engine, assets) {
    const previous = runs.get(engine) || 0;
    const gen = engine.generation, token = previous + 1;
    runs.set(engine, token);
    const requested = performance.now();
    const current = () => engine.generation === gen && runs.get(engine) === token && !document.hidden;
    const all = Array.isArray(assets) ? assets : assets?.assets || [];
    const knock = all.find(a => a.id === 'warning_a');
    const vibration = all.find(a => a.id === 'message_a');
    if (!knock) throw Error('ALERT requires approved warning_a Foley.');
    if (document.hidden) return { played:0, canceled:true };
    if (previous && engine.ctx) {
      clearTimeout(engine.duckTimer);
      engine.ramp(engine.musicDuck.gain, 1, .06);
    }
    await engine.unlock();
    if (!current()) return { played:0, canceled:true };
    const [knockBuffer, vibrationBuffer] = await Promise.all([
      engine.load(knock), vibration ? engine.load(vibration) : Promise.resolve(null)
    ]);
    if (!current() || performance.now() - requested > 1500) return { played:0, canceled:true };
    const start = engine.ctx.currentTime;
    // Independent duck stage preserves music volume and a zero/muted music bus.
    clearTimeout(engine.duckTimer);
    engine.ramp(engine.musicDuck.gain, .2, .07);
    engine.duckTimer = setTimeout(() => {
      if (current()) engine.ramp(engine.musicDuck.gain, 1, .65);
    }, 520);

    function pulse(asset, buffer, multiplier, seconds, ceilingDb) {
      if (!current()) return;
      const active = [...engine.voices].filter(v => !['music','ambience'].includes(v.bus) && !v.ending);
      if (active.length >= 5) engine.retire(active[0], .02);
      const voice = engine.makeVoice(asset, buffer, 'stinger', false, 0, .006);
      const peakDb = Number(asset.peakDb ?? asset.peak_db);
      const ceiling = Number.isFinite(peakDb) ? 10 ** ((ceilingDb - peakDb) / 20) : 1;
      const gain = Math.min(engine.normalize(asset, 'stinger') * multiplier, ceiling);
      const now = engine.ctx.currentTime;
      engine.ramp(voice.gain.gain, gain, .006);
      voice.gain.gain.setValueAtTime(gain, now + Math.max(.008, seconds - .025));
      voice.gain.gain.linearRampToValueAtTime(0, now + seconds);
      // Use only the first physical tap from warning_a's existing two-tap recording.
      // This avoids stacking its built-in second tap into four overlapping knocks.
      voice.source.stop(now + seconds + .005);
    }
    if (vibrationBuffer) pulse(vibration, vibrationBuffer, .18, .13, -24);
    pulse(knock, knockBuffer, 1.3, .14, -8);
    await new Promise(resolve => setTimeout(resolve, 180));
    if (!current()) return { played:1, canceled:true };
    pulse(knock, knockBuffer, 1.3, .14, -8);
    return { played:2, canceled:false, spacingMs:180, duck:.2, started:start };
  };
})();
