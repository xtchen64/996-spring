/* Audition-only adapter. No game state, save keys, analytics or external requests. */
class StudioAudio {
  constructor(status) {
    this.status=status; this.ctx=null; this.cache=new Map(); this.pending=new Map();
    this.voices=new Set(); this.lanes={}; this.epochs={music:0,ambience:0};
    this.generation=0; this.cooldowns=new Map(); this.volumes={music:.65,ambience:.35,sfx:.65};
    this.state='normal'; this.duckTimer=null; this.loadedBytes=0; this.maxBytes=48*1024*1024;
  }
  async unlock(){
    if(!this.ctx){
      this.ctx=new (window.AudioContext||window.webkitAudioContext)();
      this.master=this.ctx.createGain(); this.master.gain.value=.72;this.master.channelCount=this.mono?1:2;this.master.channelCountMode='explicit';this.master.connect(this.ctx.destination);
      this.buses={};
      for(const name of ['music','ambience','sfx','foley','stinger']){
        const g=this.ctx.createGain();g.gain.value=this.volumes[name]??this.volumes.sfx;g.connect(this.master);this.buses[name]=g;
      }
      this.filter=this.ctx.createBiquadFilter();this.filter.type='lowpass';this.filter.frequency.value=16000;
      this.stateGain=this.ctx.createGain();this.musicDuck=this.ctx.createGain();this.filter.connect(this.stateGain);this.stateGain.connect(this.musicDuck);this.musicDuck.connect(this.buses.music);
    }
    if(this.ctx.state!=='running')await this.ctx.resume();
    if(this.ctx.state!=='running')throw Error('浏览器尚未允许声音，请再次点击开启试听。');
    return this.ctx;
  }
  ramp(param,value,seconds=.08){const t=this.ctx.currentTime;if(param.cancelAndHoldAtTime)param.cancelAndHoldAtTime(t);else{const old=param.value;param.cancelScheduledValues(t);param.setValueAtTime(old,t);}param.linearRampToValueAtTime(value,t+seconds);}
  setVolume(bus,v){this.volumes[bus]=v;if(!this.ctx)return;for(const b of bus==='sfx'?['sfx','foley','stinger']:[bus])this.ramp(this.buses[b].gain,v);}
  setMono(on){this.mono=on;if(!this.ctx)return;this.master.channelCount=on?1:2;this.master.channelCountMode='explicit';}
  setState(state){
    this.state=state;if(!this.ctx)return;
    const cutoff={normal:16000,fatigued:3200,pressure:6500,relaxed:12000}[state]||16000;
    this.ramp(this.filter.frequency,cutoff,1.4);
    this.ramp(this.stateGain.gain,{normal:1,fatigued:.76,pressure:.5,relaxed:.94}[state]??1,1.4);
  }
  duck(){if(!this.ctx)return;clearTimeout(this.duckTimer);this.ramp(this.musicDuck.gain,.4,.18);this.duckTimer=setTimeout(()=>{if(this.ctx)this.ramp(this.musicDuck.gain,1,1.6);},1700);}
  async load(asset){
    const path=asset.path;
    if(this.cache.has(path)){const b=this.cache.get(path);this.cache.delete(path);this.cache.set(path,b);return b;}
    if(this.pending.has(path))return this.pending.get(path);
    const p=(async()=>{
      const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),18000);
      try{
        const r=await fetch(path,{signal:controller.signal});if(!r.ok)throw Error('HTTP '+r.status);
        const bytes=await r.arrayBuffer(),buffer=await this.ctx.decodeAudioData(bytes);
        const size=buffer.length*buffer.numberOfChannels*4;
        while(this.loadedBytes+size>this.maxBytes&&this.cache.size){const [key,b]=this.cache.entries().next().value;this.cache.delete(key);this.loadedBytes-=b.length*b.numberOfChannels*4;}
        if(size<=this.maxBytes){this.cache.set(path,buffer);this.loadedBytes+=size;}
        return buffer;
      }finally{clearTimeout(timeout);}
    })();
    this.pending.set(path,p);try{return await p;}finally{this.pending.delete(path);}
  }
  normalize(asset,bus){
    // Match candidate RMS within a bounded range; no pitch/time changes.
    const rms=Number(asset.rmsDb??asset.rms_db),target=bus==='music'?-24:bus==='ambience'?-34:-32;
    if(!Number.isFinite(rms))return bus==='music'?.65:bus==='ambience'?.35:.7;
    let g=Math.min(2,Math.max(.02,10**((target-rms)/20)));
    const peak=Number(asset.peakDb??asset.peak_db);if(Number.isFinite(peak))g=Math.min(g,10**((-5-peak)/20));
    return g;
  }
  makeVoice(asset,buffer,bus,loop,offset=0,fade=.03){
    const source=this.ctx.createBufferSource(),gain=this.ctx.createGain();source.buffer=buffer;source.loop=loop;
    if(loop){source.loopStart=Number(asset.loopStart)||0;source.loopEnd=Math.min(Number(asset.loopEnd)||buffer.duration,buffer.duration);}
    gain.gain.value=0;source.connect(gain);gain.connect(bus==='music'?this.filter:this.buses[bus]);
    const voice={source,gain,bus,asset,started:this.ctx.currentTime,ending:false};this.voices.add(voice);
    source.onended=()=>{this.voices.delete(voice);source.disconnect();gain.disconnect();if(this.lanes[bus]===voice)delete this.lanes[bus];};
    source.start(0,Math.max(0,Math.min(offset,buffer.duration-.001)));this.ramp(gain.gain,this.normalize(asset,bus),fade);
    return voice;
  }
  retire(voice,seconds=.06){
    if(!voice||voice.ending)return;voice.ending=true;
    if(voice.streaming){
      if(!voice.ready){voice.close();return;}
      this.ramp(voice.gain.gain,0,seconds);voice.retireTimer=setTimeout(()=>voice.close(),seconds*1000+20);return;
    }
    this.ramp(voice.gain.gain,0,seconds);try{voice.source.stop(this.ctx.currentTime+seconds+.02);}catch{}
  }
  async streamTransition(asset,bus,seconds,offset,loop,epoch,gen){
    const valid=()=>epoch===this.epochs[bus]&&gen===this.generation&&!document.hidden;
    if(!valid())return;
    // Keep one current voice plus at most one loading/replacement voice per bus.
    for(const v of [...this.voices].filter(v=>v.bus===bus)){
      if(v.streaming&&(!v.ready||v.ending))v.close();
      else if(v.ending){try{v.source.stop();}catch{}}
    }
    const media=new Audio();media.preload='none';media.loop=false;
    const source=this.ctx.createMediaElementSource(media),gain=this.ctx.createGain();gain.gain.value=0;
    source.connect(gain);gain.connect(bus==='music'?this.filter:this.buses[bus]);
    const voice={source,gain,bus,asset,media,streaming:true,ready:false,ending:false,closed:false,started:this.ctx.currentTime};
    voice.close=()=>{
      if(voice.closed)return;voice.closed=true;clearTimeout(voice.retireTimer);clearTimeout(voice.loadTimer);
      media.onended=media.onerror=media.onloadedmetadata=media.ontimeupdate=null;
      media.pause();media.removeAttribute('src');media.load();source.disconnect();gain.disconnect();this.voices.delete(voice);
      if(this.lanes[bus]===voice)delete this.lanes[bus];
    };
    this.voices.add(voice);this.lanes[bus]=voice;
    media.onloadedmetadata=()=>{if(!valid())return;const start=Math.max(0,Number(asset.loopStart)||0);const seek=Math.max(start,Number(offset)||0);if(seek>0&&seek<media.duration)media.currentTime=seek;};
    media.ontimeupdate=()=>{
      if(!loop||!voice.ready||voice.ending||voice.closed||voice.looping||this.lanes[bus]!==voice||gen!==this.generation||document.hidden)return;
      const end=Math.min(Number(asset.loopEnd)||media.duration,media.duration),start=Number(asset.loopStart)||0;
      const overlap=Math.min(Number(asset.crossfadeSeconds)||2,Math.max(.1,(end-start)/2));
      if(end>start&&end-media.currentTime<=overlap){
        voice.looping=true;
        // Same-family sync may advance the epoch while this voice is still valid.
        // Loop from the CURRENT epoch rather than the one captured at its original start.
        this.streamTransition(asset,bus,overlap,start,true,this.epochs[bus],this.generation).catch(error=>{
          if(gen===this.generation&&!document.hidden)this.status('循环加载失败：'+error.message);
        });
      }
    };
    media.onended=()=>voice.close();
    media.onerror=()=>{if(voice.ready&&valid())this.status('音频加载失败：'+(asset.label||asset.id));if(voice.ready)voice.close();};
    media.src=asset.path;this.status('正在加载：'+(asset.label||asset.id));
    const timeout=new Promise((_,reject)=>{voice.loadTimer=setTimeout(()=>reject(Error('音频加载超时')),18000);});
    try{
      voice.promise=Promise.race([media.play(),timeout]);await voice.promise;clearTimeout(voice.loadTimer);
      if(!valid()||voice.closed){voice.close();return;}
      for(const v of [...this.voices].filter(v=>v.bus===bus&&v!==voice))this.retire(v,seconds);
      voice.ready=true;this.lanes[bus]=voice;this.ramp(gain.gain,this.normalize(asset,bus),seconds);
      this.setState(this.state);this.status('正在试听：'+(asset.label||asset.id));
    }catch(error){voice.close();if(valid())throw error;}
  }
  async oneShot(asset,bus='sfx',cooldown=90){
    if(!asset)return;const gen=this.generation;await this.unlock();if(gen!==this.generation||document.hidden)return;const key=asset.category||asset.id,now=performance.now();
    if(now-(this.cooldowns.get(key)||-1000)<cooldown)return;this.cooldowns.set(key,now);
    const requested=performance.now();const b=await this.load(asset);
    if(gen!==this.generation||document.hidden||performance.now()-requested>1500)return;
    const all=[...this.voices].filter(v=>!['music','ambience'].includes(v.bus)&&!v.ending);
    if(all.length>=5)this.retire(all[0],.02);
    this.makeVoice(asset,b,bus,false);
  }
  async transition(asset,bus='music',seconds=2,offset=0,loop=true,sync=false){
    const existing=this.lanes[bus];
    if(asset&&existing?.streaming&&existing.asset.id===asset.id&&!existing.ending&&!existing.closed){await this.unlock();return existing.promise;}
    const epoch=++this.epochs[bus],gen=this.generation;
    if(!asset){for(const voice of [...this.voices].filter(v=>v.bus===bus))this.retire(voice,seconds);delete this.lanes[bus];return;}
    await this.unlock();if(epoch!==this.epochs[bus]||gen!==this.generation||document.hidden)return;
    if(this.lanes[bus]?.asset.id===asset.id&&!this.lanes[bus].ending)return;
    if(asset.streaming===true)return this.streamTransition(asset,bus,seconds,offset,loop,epoch,gen);
    this.status('正在加载：'+(asset.label||asset.id));
    const buffer=await this.load(asset);
    if(epoch!==this.epochs[bus]||gen!==this.generation||document.hidden)return;
    // At most one outgoing and one incoming loop per bus, even under rapid input.
    const outgoing=[...this.voices].filter(v=>v.bus===bus);
    for(const v of outgoing){if(v.ending){if(v.streaming)v.close();else{try{v.source.stop();}catch{}}}else this.retire(v,seconds);}
    if(bus==='music'&&sync&&asset.bpm===76){this.musicAnchor??=this.ctx.currentTime;offset=(this.ctx.currentTime-this.musicAnchor)%(Number(asset.loopEnd)||buffer.duration);}
    this.lanes[bus]=this.makeVoice(asset,buffer,bus,loop,offset,seconds);
    this.setState(this.state);this.status('正在试听：'+(asset.label||asset.id));
  }
  stop(){
    this.generation++;this.epochs.music++;this.epochs.ambience++;clearTimeout(this.duckTimer);this.musicAnchor=null;
    for(const v of [...this.voices]){
      if(v.ending){if(v.streaming)v.close();else{try{v.source.stop(this.ctx.currentTime+.02);}catch{}}}
      else this.retire(v,.03);
    }this.lanes={};this.cooldowns.clear();
    if(this.ctx){this.ramp(this.buses.music.gain,this.volumes.music,.1);this.ramp(this.musicDuck.gain,1,.1);}
  }
  diagnostics(){return{context:this.ctx?.state||'未开启',voices:this.voices.size,loops:Object.fromEntries(Object.entries(this.lanes).map(([k,v])=>[k,v.asset.id])),cacheMB:+(this.loadedBytes/1024/1024).toFixed(1),cached:this.cache.size,pending:this.pending.size,state:this.state};}
}
window.StudioAudio=StudioAudio;
