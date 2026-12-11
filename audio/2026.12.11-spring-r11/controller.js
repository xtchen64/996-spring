/* Production web adapter. Requires audio-engine.js and scene-alert.js first.
 * Manifests load as lightweight JSON; audio resources begin only after activate(). */
(() => {
  'use strict';
  const scriptURL = document.currentScript?.src || location.href;
  const manifestURL = new URL(window.GameAudioConfig?.manifest || 'manifest.json', scriptURL);
  const engine = new window.StudioAudio(() => {});
  const played={};const originalMakeVoice=engine.makeVoice.bind(engine);
  engine.makeVoice=(...args)=>{const v=originalMakeVoice(...args);v.offset=Number(args[4])||0;played[v.asset.id]=(played[v.asset.id]||0)+1;return v;};
  const positionOf=v=>{if(!v)return 0;if(v.media)return v.media.currentTime||0;
    const duration=Number(v.asset.loopEnd)||v.source?.buffer?.duration||0;
    const elapsed=(v.offset||0)+Math.max(0,(engine.ctx?.currentTime||0)-v.started);
    return duration?elapsed%duration:elapsed;};
  const voiceInfo=v=>v?{id:v.asset?.id,started:v.started,position:positionOf(v),ready:!!(v.ready||v.source?.buffer),gain:v.gain?.gain.value}:null;
  const SFX = {click:'click_a',confirm:'confirm_a',back:'back_a',panel:'panel_a',arrange:'arrange_a',remove:'remove_a',diary:'diary_a',next_day:'next_day_a',message:'message_a',warning:'warning_a',payment:'payment_a',rent:'payment_a',salary:'payment_b',wages:'payment_b',phone:'phone_a',share:'confirm_a'};
  // One original composition, two arrangements. Small UI/scene changes never pick a song.
  const HOME = new Set(['evening','night','personal','sunday','late_night']);
  const WORK = new Set(['office','work','lunch','alert']);
  const MUSIC = {original:'stamp-original',work:'stamp-work',home:'stamp-home'};
  const MIN_DWELL = 20000;
  const SERIOUS = new Set(['collapse','burnout']);
  let assets=[], byId=new Map(), manifest={}, manifestError='', lastError='';
  let active=false, everActivated=false, hidden=document.hidden, revision=0, timer=null;
  let latest=null, fingerprint='', currentFamily=null, changedAt=-Infinity, currentRun=null;
  let activation=null, appliedAmbience=null, sceneGain=null, sceneTone=null;
  let musicalFamily='original', pendingSwitch=null;
  const positions=new Map();
  let prefs={level:35,musicMuted:false,sfxMuted:false,ambienceMuted:false};
  const data=value=>{if(typeof value==='string'){try{return JSON.parse(value);}catch{return null;}}return value&&typeof value==='object'?value:null;};
  const ready=fetch(manifestURL).then(r=>{if(!r.ok)throw Error('manifest HTTP '+r.status);return r.json();}).then(m=>{
    manifest=m;const list=Array.isArray(m)?m:[...(m.assets||[]),...(m.sfx||[])];
    assets=list.filter(a=>a?.id&&a?.path).map(a=>({...a,path:new URL(a.path,manifestURL).href}));
    byId=new Map(assets.map(a=>[a.id,a]));return true;
  }).catch(e=>{manifestError=e.message;return false;});
  function fail(error){lastError=String(error?.message||error);}
  function valid(r){return r===revision&&active&&!hidden&&!document.hidden;}
  function applyPreferences(){
    const level=Math.max(0,Math.min(100,Number(prefs.level)||0))/100;
    engine.setVolume('music',prefs.musicMuted?0:Math.sqrt(level)*.9);
    engine.setVolume('ambience',prefs.ambienceMuted?0:.35);
    engine.setVolume('sfx',prefs.sfxMuted?0:.65);
  }
  function installSceneMix(){
    if(sceneGain)return;
    sceneGain=engine.ctx.createGain();sceneTone=engine.ctx.createBiquadFilter();
    sceneTone.type='lowpass';sceneTone.frequency.value=16000;
    engine.filter.disconnect();engine.filter.connect(sceneTone);sceneTone.connect(engine.stateGain);
    engine.stateGain.disconnect();engine.stateGain.connect(sceneGain);sceneGain.connect(engine.musicDuck);
  }
  function mix(snapshot){
    engine.setState(snapshot.state==='fatigued'?'fatigued':'normal');
    const gain={lunch:.75,night:.65,overtime:.7}[snapshot.scene]??1;
    engine.ramp(sceneGain.gain,gain,1.2);
    engine.ramp(sceneTone.frequency,snapshot.scene==='night'?4500:snapshot.scene==='overtime'?6500:16000,1.2);
  }
  function assetFor(value,kind,theme){
    const id=typeof value==='string'?value:value?.id;
    return byId.get(id)||assets.find(a=>a.kind===kind&&a.theme===theme)||null;
  }
  function desired(snapshot){
    if(snapshot.scene==='ending'&&SERIOUS.has(snapshot.ending))return{family:'silence',music:null,ambience:null,ending:true};
    // Commute, morning, review, overtime and ordinary endings retain the current arrangement.
    const family=musicalFamily;
    return{family,music:byId.get(MUSIC[family])||null,
      ambience:snapshot.scene==='commute'?assetFor(manifest.scenes?.commute?.ambience,'ambience','traffic'):null,ending:false};
  }
  function schedule(delay=200){clearTimeout(timer);if(active&&!hidden)timer=setTimeout(()=>apply(revision).catch(fail),delay);}
  async function apply(r){
    await ready;if(!valid(r)||!latest)return;
    const snapshot=latest, target=desired(snapshot);mix(snapshot);applyPreferences();
    const ambience=prefs.ambienceMuted?null:target.ambience;
    if((ambience?.id||null)!==appliedAmbience||(!ambience&&engine.lanes.ambience)){
      appliedAmbience=ambience?.id||null;
      await engine.transition(ambience,'ambience',target.ending?3:1.2);
      if(!valid(r))return;
    }
    const remaining=MIN_DWELL-(performance.now()-changedAt);
    if(target.family!==currentFamily&&!target.ending&&currentFamily&&currentFamily!=='silence'&&remaining>0){schedule(remaining);return;}
    if(target.family!==currentFamily){
      const music=prefs.musicMuted?null:target.music;
      if(music){
        // Decode before fading the current loop; a failed variant leaves its predecessor playing.
        try{await engine.load(music);}catch(error){
          fail(error);if(!valid(r))return;
          if(!engine.lanes.music){const base=byId.get(MUSIC.original);if(base){await engine.transition(base,'music',1,positions.get(base.id)||0,true);if(valid(r)){currentFamily='original';changedAt=performance.now();}}}
          schedule(15000);return;
        }
        if(!valid(r))return;
        const old=engine.lanes.music;
        if(old&&currentFamily!=='silence'){
          if(pendingSwitch?.family!==target.family){
            const bar=240/(Number(old.asset.bpm)||80),position=positionOf(old);
            const wait=(bar-position%bar)%bar;
            pendingSwitch={family:target.family,due:performance.now()+wait*1000};
          }
          const wait=pendingSwitch.due-performance.now();if(wait>25){schedule(wait);return;}
        }
      }
      const old=engine.lanes.music;
      const oldLength=Number(old?.asset.loopEnd)||old?.source?.buffer?.duration||0;
      const offset=music?(oldLength?positionOf(old)/oldLength*Number(music.loopEnd):positions.get(music.id)||0):0;
      capture();
      await engine.transition(music,'music',target.family==='silence'?3:2.4,offset,true);
      if(!valid(r))return;currentFamily=target.family;changedAt=performance.now();pendingSwitch=null;
    }else{
      pendingSwitch=null;
      if(!prefs.musicMuted&&target.music&&!engine.lanes.music){
        await engine.transition(target.music,'music',1,positions.get(target.music.id)||0,true);if(!valid(r))return;
      }
    }
  }
  function capture(){const voice=engine.lanes.music;if(voice?.asset&&!voice.closed)positions.set(voice.asset.id,positionOf(voice));}
  function cancel(){pendingSwitch=null;revision++;clearTimeout(timer);timer=null;engine.stop();appliedAmbience=null;}
  async function activate(){
    if(hidden||document.hidden)return false;
    everActivated=true;if(activation)return activation;
    if(!active&&latest){currentFamily=null;changedAt=-Infinity;}
    const gen=engine.generation;
    activation=(async()=>{try{await engine.unlock();if(gen!==engine.generation||hidden||document.hidden)return false;installSceneMix();active=true;applyPreferences();await ready;if(gen===engine.generation)schedule(0);return true;}catch(e){fail(e);return false;}finally{activation=null;}})();
    return activation;
  }
  function preferences(value){
    const incoming=data(value);if(!incoming)return false;
    const old={...prefs};prefs={...prefs,...incoming};prefs.level=Math.max(0,Math.min(100,Number(prefs.level)||0));
    for(const key of ['musicMuted','sfxMuted','ambienceMuted'])prefs[key]=!!prefs[key];
    applyPreferences();
    if(prefs.sfxMuted&&!old.sfxMuted){for(const voice of [...engine.voices].filter(v=>!['music','ambience'].includes(v.bus)))engine.retire(voice,.03);}
    if(prefs.musicMuted&&!old.musicMuted){capture();engine.transition(null,'music',.1).catch(fail);}
    if(prefs.ambienceMuted&&!old.ambienceMuted)engine.transition(null,'ambience',.1).catch(fail);
    if(old.musicMuted&&!prefs.musicMuted){currentFamily=null;changedAt=-Infinity;}
    if(active)schedule(0);return true;
  }
  function sync(value){
    const incoming=data(value);if(!incoming)return false;
    const snapshot={scene:incoming.scene||'office',state:incoming.state||'normal',ending:incoming.ending||'',place:incoming.place||'',run:incoming.run??''};
    const next=JSON.stringify(snapshot);if(next===fingerprint)return true;
    if(currentRun!==null&&snapshot.run!==currentRun){capture();cancel();positions.clear();currentFamily=null;changedAt=-Infinity;}
    if(snapshot.scene==='opening')musicalFamily='original';
    else if(HOME.has(snapshot.scene))musicalFamily='home';
    else if(WORK.has(snapshot.scene))musicalFamily='work';
    currentRun=snapshot.run;latest=snapshot;fingerprint=next;revision++;
    // Invalidate a stale loading replacement without stopping the currently playing family.
    engine.epochs.music++;engine.epochs.ambience++;
    for(const voice of [...engine.voices])if(voice.streaming&&!voice.ready)voice.close();
    schedule();return true;
  }
  async function cue(id){
    const gen=engine.generation;
    const allowed=()=>gen===engine.generation&&active&&!hidden&&!document.hidden&&!prefs.sfxMuted;
    if(!allowed())return false;
    await ready;if(!allowed())return false;
    try{
      if(id==='alert'){await window.playSceneAlert(engine,assets);return allowed();}
      let asset=byId.get(SFX[id]);if(!asset)return false;
      if(id==='salary'||id==='wages'){
        await new Promise(resolve=>setTimeout(resolve,400));if(!allowed())return false;
        asset={...asset,category:'salary'};
      }
      await engine.oneShot(asset,'sfx',id==='next_day'?350:90);return allowed();
    }catch(e){fail(e);return false;}
  }
  function reset(){capture();cancel();positions.clear();latest=null;fingerprint='';currentRun=null;currentFamily=null;changedAt=-Infinity;musicalFamily='original';}
  function background(value){
    hidden=!!value;
    if(hidden){capture();cancel();active=false;engine.ctx?.suspend().catch(fail);}
    // Foreground requires activate() or the next trusted pointer/key gesture.
  }
  function recover(event){if(event.isTrusted&&everActivated&&!active&&!hidden&&!document.hidden)activate();}
  document.addEventListener('visibilitychange',()=>background(document.hidden));
  window.addEventListener('pagehide',()=>background(true));
  window.addEventListener('pointerdown',recover,{capture:true,passive:true});window.addEventListener('keydown',recover,{capture:true});
  window.GameAudio={activate,preferences,sync,cue,reset,background,diagnostics:()=>({active,hidden,family:currentFamily,scene:latest?.scene,musicalFamily,pendingFamily:pendingSwitch?.family||null,minDwellMs:MIN_DWELL,manifest:assets.length,manifestError,lastError,prefs:{...prefs},music:voiceInfo(engine.lanes.music),ambience:voiceInfo(engine.lanes.ambience),played:{...played},...engine.diagnostics()})};
})();
