/* r12 EFFECTS ONLY. Native Godot owns the original BGM and its controls.
 * This controller never loads, starts, switches or fades JavaScript music. */
(() => {
  'use strict';
  const scriptURL=document.currentScript?.src||location.href;
  const manifestURL=new URL(window.GameAudioConfig?.manifest||'manifest.json',scriptURL);
  const engine=new window.StudioAudio(()=>{}),played={};
  const originalMakeVoice=engine.makeVoice.bind(engine);
  engine.makeVoice=(...args)=>{const v=originalMakeVoice(...args);played[v.asset.id]=(played[v.asset.id]||0)+1;return v;};
  const SFX={click:'click_a',confirm:'confirm_a',back:'back_a',panel:'panel_a',arrange:'arrange_a',remove:'remove_a',diary:'diary_a',next_day:'next_day_a',message:'message_a',warning:'warning_a',payment:'payment_a',rent:'payment_a',salary:'payment_b',wages:'payment_b',phone:'phone_a',share:'confirm_a',computer_open:'r12-computer-open'};
  const WORK=new Set(['office','work','lunch','alert','overtime']);
  let assets=[],byId=new Map(),manifestError='',lastError='';
  let active=false,everActivated=false,hidden=document.hidden,revision=0,timer=null,activation=null;
  let latest=null,fingerprint='',currentRun=null,appliedAmbience=null;
  const arrivals=new Set();
  let prefs={level:35,musicMuted:false,sfxMuted:false,ambienceMuted:false};
  const data=value=>{if(typeof value==='string'){try{return JSON.parse(value);}catch{return null;}}return value&&typeof value==='object'?value:null;};
  const ready=fetch(manifestURL).then(r=>{if(!r.ok)throw Error('manifest HTTP '+r.status);return r.json();}).then(m=>{
    const list=Array.isArray(m)?m:[...(m.assets||[]),...(m.sfx||[])];
    // Do not retain music candidates, even if an older manifest still contains them.
    assets=list.filter(a=>a?.id&&a?.path&&(a.kind==='sfx'||a.kind==='ambience'||a.kind==='foley'||a.id.startsWith('r12-'))).map(a=>({...a,path:new URL(a.path,manifestURL).href}));
    byId=new Map(assets.map(a=>[a.id,a]));return true;
  }).catch(error=>{manifestError=error.message;return false;});
  const fail=error=>{lastError=String(error?.message||error);};
  const allowed=gen=>gen===engine.generation&&active&&!hidden&&!document.hidden;
  const valid=r=>r===revision&&active&&!hidden&&!document.hidden;
  function applyPreferences(){
    // BGM level/musicMuted belong exclusively to native Godot. These buses are independent.
    engine.setVolume('sfx',prefs.sfxMuted?0:.65);
    engine.setVolume('ambience',prefs.ambienceMuted?0:.35);
  }
  function bedFor(snapshot){
    const id=snapshot.scene==='commute'?'r12-subway':WORK.has(snapshot.scene)?'r12-office':null;
    return id?byId.get(id)||null:null;
  }
  function schedule(delay=120){clearTimeout(timer);if(active&&!hidden)timer=setTimeout(()=>apply(revision).catch(fail),delay);}
  async function apply(r){
    await ready;if(!valid(r)||!latest)return;applyPreferences();
    const bed=prefs.ambienceMuted?null:bedFor(latest),id=bed?.id||null;
    if(id===appliedAmbience&&(id===null||engine.lanes.ambience))return;
    appliedAmbience=id;
    try{await engine.transition(bed,'ambience',1,0,true);}catch(error){
      if(valid(r)){fail(error);appliedAmbience=null;await engine.transition(null,'ambience',.25);}
    }
  }
  function cancel(){revision++;clearTimeout(timer);timer=null;engine.stop();appliedAmbience=null;}
  async function activate(){
    if(hidden||document.hidden)return false;everActivated=true;if(activation)return activation;
    const gen=engine.generation;
    activation=(async()=>{try{await engine.unlock();if(!allowedAfterUnlock(gen))return false;active=true;applyPreferences();await ready;if(allowed(gen))schedule(0);return true;}catch(error){fail(error);return false;}finally{activation=null;}})();
    return activation;
  }
  const allowedAfterUnlock=gen=>gen===engine.generation&&!hidden&&!document.hidden;
  function preferences(value){
    const incoming=data(value);if(!incoming)return false;const old={...prefs};prefs={...prefs,...incoming};
    prefs.level=Math.max(0,Math.min(100,Number(prefs.level)||0));
    for(const key of ['musicMuted','sfxMuted','ambienceMuted'])prefs[key]=!!prefs[key];applyPreferences();
    if(prefs.sfxMuted&&!old.sfxMuted)for(const voice of [...engine.voices].filter(v=>v.bus!=='ambience'))engine.retire(voice,.03);
    if(prefs.ambienceMuted&&!old.ambienceMuted){appliedAmbience=null;engine.transition(null,'ambience',.1).catch(fail);}
    if(active)schedule(0);return true;
  }
  function sync(value){
    const incoming=data(value);if(!incoming)return false;
    const snapshot={scene:incoming.scene||'office',state:incoming.state||'normal',ending:incoming.ending||'',place:incoming.place||'',run:incoming.run??'',day:incoming.day??''};
    const next=JSON.stringify(snapshot);if(next===fingerprint)return true;
    const previous=latest;
    if(currentRun!==null&&snapshot.run!==currentRun){cancel();arrivals.clear();}
    currentRun=snapshot.run;latest=snapshot;fingerprint=next;revision++;
    // Arrival is an actual commute→work transition, never initial load or a work rerender.
    if(active&&previous?.scene==='commute'&&previous.run===snapshot.run&&WORK.has(snapshot.scene)){
      const key=JSON.stringify([snapshot.run,snapshot.day]);
      if(!arrivals.has(key)){arrivals.add(key);void cue('computer_open');}
    }
    schedule();return true;
  }
  async function cue(id){
    const gen=engine.generation;
    const canPlay=()=>allowed(gen)&&!prefs.sfxMuted;
    if(!canPlay())return false;await ready;if(!canPlay())return false;
    try{
      // The alert helper's optional duck stage is only in this unused JS music chain;
      // it has no connection to Godot's native BGM player.
      if(id==='alert'){await window.playSceneAlert(engine,assets);return canPlay();}
      let asset=byId.get(SFX[id]);if(!asset)return false;
      if(id==='salary'||id==='wages'){
        await new Promise(resolve=>setTimeout(resolve,400));if(!canPlay())return false;asset={...asset,category:'salary'};
      }
      await engine.oneShot(asset,'sfx',id==='next_day'?350:90);return canPlay();
    }catch(error){fail(error);return false;}
  }
  function reset(){cancel();latest=null;fingerprint='';currentRun=null;arrivals.clear();}
  function background(value){hidden=!!value;if(hidden){cancel();active=false;engine.ctx?.suspend().catch(fail);}}
  function recover(event){if(event.isTrusted&&everActivated&&!active&&!hidden&&!document.hidden)activate();}
  document.addEventListener('visibilitychange',()=>background(document.hidden));
  window.addEventListener('pagehide',()=>background(true));
  window.addEventListener('pointerdown',recover,{capture:true,passive:true});window.addEventListener('keydown',recover,{capture:true});
  window.GameAudio={activate,preferences,sync,cue,reset,background,diagnostics:()=>({active,hidden,effectsOnly:true,scene:latest?.scene,day:latest?.day,manifest:assets.length,manifestError,lastError,prefs:{...prefs},music:null,ambience:engine.lanes.ambience?{id:engine.lanes.ambience.asset.id,ready:!!(engine.lanes.ambience.ready||engine.lanes.ambience.source?.buffer)}:null,played:{...played},arrivalKeys:arrivals.size,...engine.diagnostics()})};
})();
