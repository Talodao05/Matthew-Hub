'use strict';

/* ================= BPM & musical key analysis ================= */
const KEY_NAMES=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
const KEY_PROFILES={
  major:[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88],
  minor:[6.33,2.68,3.52,5.38,2.60,3.53,2.54,4.75,3.98,2.69,3.34,3.17],
};
let analysisRunning=false;

function fft(re,im){
  const n=re.length;
  for(let i=1,j=0;i<n;i++){
    let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;
    if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]]}
  }
  for(let len=2;len<=n;len<<=1){
    const a=-2*Math.PI/len,wr0=Math.cos(a),wi0=Math.sin(a);
    for(let i=0;i<n;i+=len){
      let wr=1,wi=0;
      for(let j=0;j<len/2;j++){
        const u=i+j,v=i+j+len/2,vr=re[v]*wr-im[v]*wi,vi=re[v]*wi+im[v]*wr;
        re[v]=re[u]-vr;im[v]=im[u]-vi;re[u]+=vr;im[u]+=vi;
        const next=wr*wr0-wi*wi0;wi=wr*wi0+wi*wr0;wr=next;
      }
    }
  }
}
function correlation(a,b){
  const ma=a.reduce((x,y)=>x+y,0)/a.length,mb=b.reduce((x,y)=>x+y,0)/b.length;
  let num=0,da=0,db=0;
  for(let i=0;i<a.length;i++){const x=a[i]-ma,y=b[i]-mb;num+=x*y;da+=x*x;db+=y*y}
  return num/Math.sqrt((da||1)*(db||1));
}
function detectKey(samples,rate){
  const size=8192,hop=Math.floor(rate*.5),re=new Float32Array(size),im=new Float32Array(size),chroma=new Float64Array(12);
  let frames=0;
  for(let start=0;start+size<samples.length;start+=hop){
    let energy=0;
    for(let i=0;i<size;i++){const w=.5-.5*Math.cos(2*Math.PI*i/(size-1));re[i]=samples[start+i]*w;im[i]=0;energy+=re[i]*re[i]}
    if(energy<.0005)continue;
    fft(re,im);
    const frame=new Float64Array(12);
    for(let bin=2;bin<size/2;bin++){
      const f=bin*rate/size;if(f<45||f>2500)continue;
      const midi=69+12*Math.log2(f/440),note=Math.round(midi),c=(note%12+12)%12;
      const cents=Math.abs(midi-note);
      if(cents<.5){
        const mag=Math.hypot(re[bin],im[bin]);
        frame[c]+=mag*(1-.5*cents)/Math.sqrt(f/110);
      }
    }
    const total=frame.reduce((x,y)=>x+y,0);
    if(total<1e-8)continue;
    for(let i=0;i<12;i++)chroma[i]+=frame[i]/total;
    frames++;
  }
  if(frames<4||chroma.every(x=>x===0))return null;
  const mean=chroma.reduce((a,b)=>a+b,0)/12;
  const normalized=chroma.map(x=>x-mean);
  let best=null,second=-Infinity;
  for(let root=0;root<12;root++)for(const mode of ['major','minor']){
    const profile=KEY_PROFILES[mode].map((_,i)=>KEY_PROFILES[mode][(i-root+12)%12]);
    const score=correlation(normalized,profile);
    if(!best||score>best.score){second=best?.score??-Infinity;best={root,mode,score}}
    else if(score>second)second=score;
  }
  if(!best||best.score<.08)return null;
  const modeName=best.mode==='major'?'major':'minor';
  const keyName=KEY_NAMES[best.root];
  return {key:keyName+' '+modeName,keyShort:keyName+' '+modeName,confidence:Math.round(Math.max(0,best.score)*100),modeConfidence:Math.round(Math.max(0,best.score-second)*100)};
}
function detectBpm(samples,rate){
  const hop=256,size=1024,env=[];
  let previous=0;
  for(let start=0;start+size<samples.length;start+=hop){
    let low=0,mid=0,high=0;
    for(let i=0;i<size;i++){
      const x=samples[start+i],w=.5-.5*Math.cos(2*Math.PI*i/(size-1)),v=x*w;
      const band=i%3;
      if(band===0)low+=v*v;else if(band===1)mid+=v*v;else high+=v*v;
    }
    const rms=Math.sqrt((low+mid+high)/size);
    env.push(Math.max(0,rms-previous));previous=rms;
  }
  if(env.length<100)return null;
  const mean=env.reduce((a,b)=>a+b,0)/env.length;
  const onset=env.map(x=>Math.max(0,x-mean));
  const frameRate=rate/hop,minLag=Math.floor(frameRate*60/200),maxLag=Math.ceil(frameRate*60/55);
  const scores=new Float64Array(maxLag+1);
  let max=0;
  for(let lag=minLag;lag<=maxLag;lag++){
    let score=0,energy=0;
    for(let i=lag;i<onset.length;i++){score+=onset[i]*onset[i-lag];energy+=onset[i]*onset[i]}
    scores[lag]=score/Math.max(1,energy);
    if(scores[lag]>max)max=scores[lag];
  }
  if(max<1e-5)return null;
  let bestLag=0,bestScore=-Infinity;
  for(let lag=minLag;lag<=maxLag;lag++){
    // A real beat normally repeats across multiple bars. Reward its subdivisions
    // lightly, but keep the fundamental pulse more important than its multiples.
    const score=scores[lag]+.32*(scores[lag*2]||0)+.14*(scores[lag*3]||0)+.06*(scores[lag*4]||0);
    if(score>bestScore){bestScore=score;bestLag=lag}
  }
  if(!bestLag)return null;
  // Parabolic interpolation reduces quantization error from the analysis hop.
  const left=scores[bestLag-1]||0,center=scores[bestLag],right=scores[bestLag+1]||0;
  const denom=left-2*center+right;
  const offset=Math.abs(denom)>1e-12?.5*(left-right)/denom:0;
  let bpm=60*frameRate/(bestLag+Math.max(-.5,Math.min(.5,offset)));
  while(bpm<70)bpm*=2;
  while(bpm>180)bpm/=2;
  return Math.round(bpm);
}

function detectBpmSpectralFlux(samples,rate){
  const size=2048,hop=512,bins=size/2,re=new Float32Array(size),im=new Float32Array(size);
  const previous=new Float32Array(bins),onset=[];
  for(let start=0;start+size<=samples.length;start+=hop){
    for(let i=0;i<size;i++){
      re[i]=samples[start+i]*(.5-.5*Math.cos(2*Math.PI*i/(size-1)));
      im[i]=0;
    }
    fft(re,im);
    let flux=0,total=0;
    for(let bin=2;bin<bins;bin++){
      const mag=Math.hypot(re[bin],im[bin]);
      const weight=bin<12?.35:bin<90?1:bin<350?.8:.45;
      flux+=Math.max(0,mag-previous[bin])*weight;
      total+=mag*weight;
      previous[bin]=mag;
    }
    onset.push(flux/Math.max(total,1e-8));
  }
  if(onset.length<Math.floor(rate/hop*8))return null;
  const mean=onset.reduce((sum,value)=>sum+value,0)/onset.length;
  for(let i=0;i<onset.length;i++)onset[i]=Math.max(0,onset[i]-mean);
  const frameRate=rate/hop,minLag=Math.floor(frameRate*60/200),maxLag=Math.ceil(frameRate*60/55);
  const scores=new Float64Array(maxLag+1);
  for(let lag=minLag;lag<=maxLag;lag++){
    let dot=0,left=0,right=0;
    for(let i=lag;i<onset.length;i++){
      const x=onset[i],y=onset[i-lag];
      dot+=x*y;left+=x*x;right+=y*y;
    }
    scores[lag]=dot/Math.sqrt(Math.max(left*right,1e-16));
  }
  let bestLag=0,bestScore=-Infinity;
  for(let lag=minLag;lag<=maxLag;lag++){
    const score=scores[lag]+.28*(scores[lag*2]||0)+.12*(scores[lag*3]||0)+.04*(scores[lag*4]||0);
    if(score>bestScore){bestScore=score;bestLag=lag}
  }
  if(!bestLag||bestScore<.015)return null;
  const left=scores[bestLag-1]||0,center=scores[bestLag],right=scores[bestLag+1]||0;
  const denom=left-2*center+right;
  const offset=Math.abs(denom)>1e-12?.5*(left-right)/denom:0;
  let bpm=60*frameRate/(bestLag+Math.max(-.5,Math.min(.5,offset)));
  while(bpm<70)bpm*=2;
  while(bpm>180)bpm/=2;
  return Number.isFinite(bpm)?Math.round(bpm):null;
}
function detectFallbackBpm(samples,rate){
  const segmentLength=Math.min(samples.length,rate*45);
  const offsets=samples.length<=segmentLength?[0]:[0,Math.floor((samples.length-segmentLength)/2),samples.length-segmentLength];
  const estimates=[];
  for(const offset of [...new Set(offsets)]){
    const segment=samples.subarray(offset,offset+segmentLength);
    const bpm=detectBpmSpectralFlux(segment,rate)||detectBpm(segment,rate);
    if(bpm)estimates.push(bpm);
  }
  return estimates.length?Math.round(median(estimates)):null;
}

/* Essentia.js (AGPL-3.0): loaded on demand; audio stays on this device. */
const ESSENTIA_VERSION='0.1.3';
let essentiaPromise=null;
function loadAnalysisScript(src){
  return new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src=src;script.async=true;
    script.onload=resolve;script.onerror=()=>reject(new Error('Не удалось загрузить модуль Essentia.js'));
    document.head.appendChild(script);
  });
}
async function getEssentia(){
  if(!essentiaPromise){
    essentiaPromise=(async()=>{
      const base='https://cdn.jsdelivr.net/npm/essentia.js@'+ESSENTIA_VERSION+'/dist/';
      await loadAnalysisScript(base+'essentia-wasm.web.min.js');
      await loadAnalysisScript(base+'essentia.js-core.js');
      if(typeof window.EssentiaWASM!=='function'||typeof window.Essentia!=='function')throw new Error('Essentia.js не инициализировалась');
      const wasm=await window.EssentiaWASM();
      return new window.Essentia(wasm);
    })().catch(err=>{essentiaPromise=null;throw err});
  }
  return essentiaPromise;
}
function normalizeEssentiaBpm(value){
  let bpm=Number(value);
  if(!Number.isFinite(bpm)||bpm<=0)return null;
  while(bpm<70)bpm*=2;
  while(bpm>180)bpm/=2;
  return Math.round(bpm);
}
function validBpm(value){
  const bpm=Number(value);
  return Number.isFinite(bpm)&&bpm>=35&&bpm<=280?bpm:null;
}
function releaseEssentiaResult(result){
  if(!result)return;
  for(const value of Object.values(result)){
    try{value?.delete?.()}catch(_){}
  }
}
function median(values){
  const sorted=values.filter(Number.isFinite).sort((a,b)=>a-b);
  if(!sorted.length)return null;
  const middle=Math.floor(sorted.length/2);
  return sorted.length%2?sorted[middle]:(sorted[middle-1]+sorted[middle])/2;
}
function estimateEssentiaBpm(essentia,samples,rate){
  const segmentLength=Math.min(samples.length,rate*45);
  const offsets=samples.length<=segmentLength?[0]:[0,Math.max(0,Math.floor((samples.length-segmentLength)/2)),samples.length-segmentLength];
  const estimates=[];
  for(const offset of [...new Set(offsets)]){
    const chunk=samples.subarray(offset,offset+segmentLength);
    if(chunk.length<rate*10)continue;
    const signal=essentia.arrayToVector(chunk);
    let rhythm=null,percival=null;
    try{
      try{
        rhythm=essentia.RhythmExtractor2013(signal,208,'multifeature',40);
        const rhythmBpm=validBpm(rhythm?.bpm);
        if(rhythmBpm)estimates.push(normalizeEssentiaBpm(rhythmBpm));
      }catch(err){console.warn('RhythmExtractor2013 failed:',err)}
      // RhythmExtractor2013 can return no tempo on sparse or syncopated material.
      // PercivalBpmEstimator is an independent Essentia tempo estimator.
      if(!rhythm||!validBpm(rhythm.bpm)){
        try{
          percival=essentia.PercivalBpmEstimator(signal,1024,2048,128,128,208,50,rate);
          const percivalBpm=validBpm(percival?.bpm);
          if(percivalBpm)estimates.push(normalizeEssentiaBpm(percivalBpm));
        }catch(err){console.warn('PercivalBpmEstimator failed:',err)}
      }
    }finally{
      releaseEssentiaResult(rhythm);
      releaseEssentiaResult(percival);
      try{signal.delete?.()}catch(_){}
    }
  }
  return normalizeEssentiaBpm(median(estimates));
}
async function analyzeWithEssentia(samples,rate){
  const essentia=await getEssentia();
  const signal=essentia.arrayToVector(samples);
  let keyResult=null;
  try{
    const bpm=estimateEssentiaBpm(essentia,samples,rate);
    keyResult=essentia.KeyExtractor(signal,true,4096,2048,36,3500,60,40,0.0001,'bgate',rate);
    const tonic=String(keyResult.key||'').trim();
    const scale=String(keyResult.scale||'').toLowerCase().trim();
    const musicalKey=tonic&&['major','minor'].includes(scale)?tonic+' '+scale:null;
    const confidence=Number(keyResult.strength);
    return {
      bpm,
      key:musicalKey,
      keyShort:musicalKey,
      confidence:Number.isFinite(confidence)?Math.round(Math.max(0,Math.min(1,confidence))*100):0,
      engine:'Essentia.js '+ESSENTIA_VERSION
    };
  }finally{
    releaseEssentiaResult(keyResult);
    try{signal.delete?.()}catch(_){}
  }
}
async function analyzeTrack(track){
  if(!track||!(track.blob instanceof Blob))throw new Error('Доступен анализ только для локальных аудиофайлов');
  const AudioCtx=window.AudioContext||window.webkitAudioContext;
  if(!AudioCtx)throw new Error('Web Audio API не поддерживается');
  const ctx=new AudioCtx();
  try{
    const buffer=await ctx.decodeAudioData(await track.blob.arrayBuffer());
    const rate=44100,length=Math.floor(buffer.duration*rate);
    if(length<rate*8)throw new Error('Трек слишком короткий для анализа (нужно хотя бы 8 секунд)');
    const mono=new Float32Array(length),channels=buffer.numberOfChannels;
    for(let i=0;i<length;i++){
      const pos=i*buffer.sampleRate/rate,index=Math.floor(pos),frac=pos-index;let value=0;
      for(let ch=0;ch<channels;ch++){const data=buffer.getChannelData(ch);value+=(data[index]||0)*(1-frac)+(data[Math.min(index+1,data.length-1)]||0)*frac}
      mono[i]=value/channels;
    }
    let result;
    let essentiaFailed=false;
    try{
      result=await analyzeWithEssentia(mono,rate);
    }catch(err){
      essentiaFailed=true;
      console.warn('Essentia.js unavailable; using built-in analyzer:',err);
      result={bpm:null,key:null,keyShort:null,confidence:0,engine:'Встроенный анализатор'};
    }
    // A successful key estimate does not guarantee that the rhythm algorithm
    // returned a tempo. Always run the independent local BPM fallback if needed.
    if(!result.bpm){
      const fallbackRate=22050,fallbackLength=Math.floor(buffer.duration*fallbackRate),fallback=new Float32Array(fallbackLength);
      for(let i=0;i<fallbackLength;i++){
        const pos=i*buffer.sampleRate/fallbackRate,index=Math.floor(pos),frac=pos-index;let value=0;
        for(let ch=0;ch<channels;ch++){const data=buffer.getChannelData(ch);value+=(data[index]||0)*(1-frac)+(data[Math.min(index+1,data.length-1)]||0)*frac}
        fallback[i]=value/channels;
      }
      const fallbackBpm=detectFallbackBpm(fallback,fallbackRate);
      if(fallbackBpm)result.bpm=fallbackBpm;
      if(essentiaFailed){
        const fallbackKey=detectKey(fallback,fallbackRate);
        result.key=fallbackKey?.key||null;
        result.keyShort=fallbackKey?.keyShort||null;
        result.confidence=fallbackKey?.confidence||0;
      }
      result.engine=result.bpm?(essentiaFailed?'Встроенный анализатор':'Essentia.js + локальный BPM fallback'):result.engine;
    }
    if(!result.bpm&&!result.key)throw new Error('Не удалось определить BPM и тональность');
    const updated={...track,bpm:result.bpm||null,musicalKey:result.key||null,keyShort:result.keyShort||result.key||null,keyConfidence:result.confidence||0,analysisEngine:result.engine,analyzedAt:Date.now()};
    await dbWrite([{put:updated}]);replaceTrack(updated);return updated;
  }finally{ctx.close().catch(()=>{})}
}
function analysisRows(list){
  if(!list.length)return emptyState('Ничего не найдено','Измени фильтры или добавь локальные аудиофайлы.');
  return '<div class="table-wrap"><table class="track-table analysis-table"><thead><tr><th>#</th><th>Трек</th><th>BPM</th><th>Тональность</th><th>Действие</th></tr></thead><tbody>'+
    list.map((t,i)=>'<tr data-row="'+esc(t.id)+'" data-idx="'+(i+1)+'"><td class="num">'+(i+1)+'</td><td><div class="track-primary">'+esc(t.title)+'</div><div class="track-secondary">'+esc(t.artist||'Локальный файл')+'</div></td><td class="analysis-value">'+(t.bpm||'—')+'</td><td class="analysis-value">'+esc(t.keyShort||'—')+'</td><td><button class="btn btn-ghost" data-action="analyze-track" data-id="'+esc(t.id)+'">'+(t.analyzedAt?'Повторить':'Анализировать')+'</button></td></tr>').join('')+
    '</tbody></table></div>';
}
function renderAnalysis(){
  const all=libraryOrder(),analyzed=all.filter(t=>t.bpm||t.musicalKey).length;
  const keyOptions=KEY_NAMES.flatMap(k=>'<option value="'+k+' major">'+k+' major</option><option value="'+k+' minor">'+k+' minor</option>').join('');
  return pageHead('BPM и тональность',analyzed+' из '+all.length+' треков проанализировано',
    '<button class="btn btn-primary" data-action="analyze-library" '+(analysisRunning?'disabled':'')+'>Анализировать библиотеку</button>')+
    '<section class="card analysis-controls"><div class="analysis-filter">'+
    '<label class="field">BPM от<input id="bpmMin" class="analysis-input" type="number" min="40" max="240" placeholder="100"></label>'+
    '<label class="field">BPM до<input id="bpmMax" class="analysis-input" type="number" min="40" max="240" placeholder="160"></label>'+
    '<label class="field">Тональность<select id="keyFilter" class="select"><option value="">Любая</option>'+keyOptions+'</select></label>'+
    '<label class="field">Статус<select id="analysisStatusFilter" class="select"><option value="all">Все треки</option><option value="analyzed">С анализом</option><option value="pending">Без анализа</option></select></label>'+
    '</div><p class="hint" id="analysisProgress">'+(analysisRunning?'Идёт анализ…':'Essentia.js анализирует локальные файлы прямо в браузере; аудио никуда не отправляется. Библиотека: AGPL-3.0 · <a href="https://github.com/MTG/essentia.js" target="_blank" rel="noopener">исходный код Essentia.js</a> · <a href="https://github.com/Talodao05/Matthew-Hub" target="_blank" rel="noopener">исходный код Matthew Music</a>.')+'</p></section>'+
    '<div id="analysisResults">'+analysisRows(all)+'</div>';
}
function refreshAnalysisResults(){
  const root=$('analysisResults');if(!root)return;
  const min=Number($('bpmMin')?.value)||0,max=Number($('bpmMax')?.value)||Infinity,key=$('keyFilter')?.value||'',status=$('analysisStatusFilter')?.value||'all';
  const list=libraryOrder().filter(t=>(!min||(t.bpm&&t.bpm>=min))&&(!Number.isFinite(max)||(t.bpm&&t.bpm<=max))&&(!key||t.musicalKey===key)&&(status==='all'||(status==='analyzed'?!!(t.bpm||t.musicalKey):!(t.bpm||t.musicalKey))));
  root.innerHTML=analysisRows(list);
}
async function analyzeOne(id){
  const track=state.byId.get(id);if(!track)return;
  const progress=$('analysisProgress');if(progress)progress.textContent='Анализирую: '+track.title;
  try{const result=await analyzeTrack(track);notify('Готово: '+(result.bpm||'—')+' BPM · '+(result.keyShort||'тональность не определена'))}
  catch(err){console.warn(err);notify(err.message||'Ошибка анализа')}
  refreshAnalysisResults();if(progress)progress.textContent='Анализ завершён. Результаты сохранены в библиотеке.';
}
async function analyzeLibrary(){
  if(analysisRunning)return;
  const list=libraryOrder().filter(t=>t.source==='local'&&t.blob instanceof Blob&&!(t.bpm&&t.musicalKey));
  if(!list.length){notify('Нет локальных треков без анализа');return}
  analysisRunning=true;renderView();let done=0,failed=0;
  const progress=$('analysisProgress');
  for(const track of list){
    if(progress)progress.textContent='Анализ '+(done+failed+1)+' из '+list.length+': '+track.title;
    try{await analyzeTrack(track);done++}catch(err){console.warn(err);failed++}
    refreshAnalysisResults();
  }
  analysisRunning=false;renderView();notify('Анализ завершён: '+done+' успешно, '+failed+' пропущено');
}
