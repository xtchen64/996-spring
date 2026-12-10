/* Production web adapter. Requires audio-engine.js and scene-alert.js first.
 * Manifests load as lightweight JSON; audio resources begin only after activate(). */
(() => {
  'use strict';
  const scriptURL = document.currentScript?.src || location.href;
  const manifestURL = new URL(window.GameAudioConfig?.manifest || 'manifest.json', scriptURL);
  const engine = new window.StudioAudio(() => {});
  const played={};const originalMakeVoice=engine.makeVoice.bind(engine);
  engine.makeVoice=(...args)=>{const v=originalMakeVoice(...args);played[v.asset.id]=(played[v.asset.id]||0)+1;return v;};
  const voiceInfo=v=>v?{id:v.asset?.id,started:v.started,position:v.media?.currentTime||0,ready:!!v.ready,gain:v.gain?.gain.value}:null;
  const SFX = {click:'click_a',confirm:'confirm_a',back:'back_a',panel:'panel_a',arrange:'arrange_a',remove:'remove_a',diary:'diary_a',next_day:'next_day_a',message:'message_a',warning:'warning_a',payment:'payment_a',rent:'payment_a',salary:'payment_b',wages:'payment_b',phone:'phone_a',share:'confirm_a'};
  const SCENES = {opening:'opening',morning:'evening',commute:'commute',office:'office',lunch:'office',alert:'office',overtime:'office',evening:'evening',night:'evening',personal:'evening',sunday:'sunday',review:'review'};
  const ENDINGS = {promoted:'warm',continue:'routine',missed:'sparse',quit:'open',complaint:'sparse',pip:'sparse',evicted:'sparse',founder:'open',freedom:'warm'};
  const SERIOUS = new Set(['collapse','burnout']);
  let assets=[], byId=new Map(), manifest={}, manifestError='', lastError='';
  let active=false, everActivated=false, hidden=document.hidden, revision=0, timer=null;
  let latest=null, fingerprint='', currentFamily=null, changedAt=-Infinity, currentRun=null;
  let activation=null, appliedAmbience=null, sceneGain=null, sceneTone=null;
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
    if(snapshot.scene==='ending'){
      if(SERIOUS.has(snapshot.ending))return{family:'silence',music:null,ambience:null,ending:true};
      const family=ENDINGS[snapshot.ending]||'sparse';
      return{family:'ending-'+family,music:assetFor(manifest.endingFamilies?.[family],'ending',family),ambience:null,ending:true};
    }
    const family=SCENES[snapshot.scene]||'office';
    const config=manifest.scenes?.[snapshot.scene==='morning'?'evening':snapshot.scene]||manifest.scenes?.[family]||{};
    return{family,music:assetFor(config.music||config.musicId,'music',family),ambience:snapshot.scene==='commute'?assetFor(config.ambience||config.ambienceId,'ambience','traffic'):null,ending:false};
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
    const remaining=6000-(performance.now()-changedAt);
    if(target.family!==currentFamily&&!target.ending&&snapshot.scene!=='alert'&&currentFamily&&remaining>0){schedule(remaining);return;}
    if(target.family!==currentFamily){
      capture();
      const music=prefs.musicMuted?null:target.music;
      const offset=music?positions.get(music.id)||0:0;
      await engine.transition(music,'music',target.family==='silence'?3:2,offset,!target.ending);
      if(!valid(r))return;currentFamily=target.family;changedAt=performance.now();
    }else if(!target.ending&&!prefs.musicMuted&&target.music&&!engine.lanes.music){
      await engine.transition(target.music,'music',1,positions.get(target.music.id)||0,!target.ending);if(!valid(r))return;
    }
  }
  function capture(){const voice=engine.lanes.music;if(voice?.asset&&voice.media&&!voice.closed)positions.set(voice.asset.id,voice.media.currentTime||0);}
  function cancel(){revision++;clearTimeout(timer);timer=null;engine.stop();appliedAmbience=null;}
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
  function reset(){capture();cancel();positions.clear();latest=null;fingerprint='';currentRun=null;currentFamily=null;changedAt=-Infinity;}
  function background(value){
    hidden=!!value;
    if(hidden){capture();cancel();active=false;engine.ctx?.suspend().catch(fail);}
    // Foreground requires activate() or the next trusted pointer/key gesture.
  }
  function recover(event){if(event.isTrusted&&everActivated&&!active&&!hidden&&!document.hidden)activate();}
  document.addEventListener('visibilitychange',()=>background(document.hidden));
  window.addEventListener('pagehide',()=>background(true));
  window.addEventListener('pointerdown',recover,{capture:true,passive:true});window.addEventListener('keydown',recover,{capture:true});
  window.GameAudio={activate,preferences,sync,cue,reset,background,diagnostics:()=>({active,hidden,family:currentFamily,scene:latest?.scene,manifest:assets.length,manifestError,lastError,prefs:{...prefs},music:voiceInfo(engine.lanes.music),ambience:voiceInfo(engine.lanes.ambience),played:{...played},...engine.diagnostics()})};
})();
