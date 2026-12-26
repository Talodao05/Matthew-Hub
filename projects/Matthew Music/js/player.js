'use strict';

/* ================= playback ================= */
function audioSource(t){
  if(t.source==='local'){
    if(!objectUrls.has(t.id))objectUrls.set(t.id,URL.createObjectURL(t.blob));
    return objectUrls.get(t.id);
  }
  if(t.source==='zaycev')return zaycevResolveUrl(t.zaycevId);
  return t.url;
}
function revokeUrl(id){
  const u=objectUrls.get(id);
  if(u){URL.revokeObjectURL(u);objectUrls.delete(id)}
}

async function startTrack(id,{seekTo=0}={}){
  const t=getTrack(id);
  if(!t)return false;
  const token=++playToken;
  state.currentId=id;
  pushHistory(id);
  updatePlayerUI();
  let src;
  try{src=await audioSource(t)}
  catch(err){
    if(token!==playToken)return false;
    console.warn(err);
    notify(`Не удалось получить ссылку: ${t.title}`);
    updatePlayerUI();
    return false;
  }
  if(token!==playToken)return false;
  audio.src=src;
  audio.dataset.trackId=id;
  if(seekTo>0){
    audio.addEventListener('loadedmetadata',()=>{
      if(token===playToken&&Number.isFinite(audio.duration))
        audio.currentTime=Math.min(seekTo,Math.max(0,audio.duration-1));
    },{once:true});
  }
  try{await audio.play()}
  catch(err){
    if(token!==playToken||err.name==='AbortError')return false;
    console.warn(err);
    notify('Браузер не запустил воспроизведение');
  }
  return true;
}

function playContext(ids,{type='list',name='',startId=null}={}){
  const list=[...new Set(ids)].filter(id=>getTrack(id));
  if(!list.length){notify('Нет треков для воспроизведения');return}
  let idx=startId?list.indexOf(startId):0;
  if(idx<0)idx=0;
  state.queue=list;state.queueIndex=idx;
  state.session={
    type,name,ids:list.slice(),currentId:list[idx],currentTime:0,updatedAt:Date.now(),
    ...(type==='zaycev'?{snapshot:list.map(id=>pickMeta(getTrack(id)))}:{}),
    ...(type==='hitmoz'?{snapshot:list.map(id=>hitmozSnapshot(getTrack(id)))}:{}),
  };
  saveSessionNow();
  startTrack(list[idx]);
}

async function resumeSession(){
  const s=state.session;
  if(s&&s.type==='zaycev')rehydrateSnapshot(s.snapshot);
  if(s&&s.type==='hitmoz')rehydrateHitmozSnapshot(s.snapshot);
  let ids=[];
  if(s){
    ids=s.type==='library'?libraryOrder().map(t=>t.id):(s.ids||[]).filter(id=>getTrack(id));
  }
  if(!ids.length){
    if(!state.tracks.length){$('fileInput').click();return}
    playContext(libraryOrder().map(t=>t.id),{type:'library',name:'Моя коллекция'});
    return;
  }
  let idx=ids.indexOf(s.currentId);
  if(idx<0)idx=0;
  state.queue=ids;state.queueIndex=idx;
  s.ids=ids;s.type=s.type||'list';
  const seek=Number(s.currentTime)||0;
  startTrack(ids[idx],{seekTo:seek>.5?seek:0});
}

function togglePlay(){
  const loaded=!!state.currentId&&audio.dataset.trackId===state.currentId;
  if(!loaded){
    if(state.currentId)startTrack(state.currentId);
    else resumeSession();
    return;
  }
  if(audio.paused){
    if(audio.ended||(audio.duration&&audio.currentTime>=audio.duration-.25))audio.currentTime=0;
    audio.play().catch(err=>{if(err.name!=='AbortError')notify('Не удалось запустить аудио')});
  }else audio.pause();
}
function playIndex(i){
  state.queueIndex=i;
  startTrack(state.queue[i]);
}
function next(){
  const n=state.queue.length;if(!n)return;
  let i;
  if(state.shuffle&&n>1){do{i=Math.floor(Math.random()*n)}while(i===state.queueIndex)}
  else i=state.queueIndex+1;
  if(i>=n){
    if(state.repeat===2)i=0;
    else{audio.pause();return}
  }
  playIndex(i);
}
function prev(){
  if(audio.currentTime>3){audio.currentTime=0;return}
  if(!state.queue.length)return;
  playIndex(Math.max(0,state.queueIndex-1));
}
function playRow(id){
  if(state.page==='queue'){
    const i=state.queue.indexOf(id);
    if(i>=0){playIndex(i);return}
  }
  const v=state.visible;
  if(v.ids.includes(id))playContext(v.ids,{type:v.type,name:v.name,startId:id});
  else playContext([id],{type:'list',name:getTrack(id)?.title||'Трек',startId:id});
}
function homePlay(){
  if(!state.tracks.length&&!(state.session&&['zaycev','hitmoz'].includes(state.session.type))){$('fileInput').click();return}
  togglePlay();
}
function seekBy(sec){
  if(!Number.isFinite(audio.duration))return;
  audio.currentTime=Math.min(audio.duration,Math.max(0,audio.currentTime+sec));
}
function toggleShuffle(){
  state.shuffle=!state.shuffle;
  notify(state.shuffle?'Перемешивание включено':'Перемешивание выключено');
  updatePlayerUI();
}
function toggleRepeat(){
  state.repeat=(state.repeat+1)%3;
  notify(REPEAT_LABELS[state.repeat]);
  updatePlayerUI();
}
function clearQueue(){
  const cur=state.currentId&&getTrack(state.currentId)?[state.currentId]:[];
  state.queue=cur;state.queueIndex=cur.length?0:-1;
  renderView();
  notify('Очередь очищена');
}

/* ---------- progress & UI sync ---------- */
function updateProgress(){
  const d=audio.duration,c=audio.currentTime,ok=Number.isFinite(d)&&d>0;
  const val=ok?Math.round(c/d*1000):0;
  for(const [seekId,curId,durId] of [['seek','currentTime','duration'],['homeSeek','homeCurrentTime','homeDuration']]){
    const s=$(seekId);
    if(s){if(document.activeElement!==s)s.value=val;s.style.setProperty("--progress",`${val/10}%`)}
    const cur=$(curId);if(cur)cur.textContent=fmt(c);
    const du=$(durId);if(du)du.textContent=ok?fmt(d):'0:00';
  }
}
function coverImg(t){
  const src=safeImg(t?.cover);
  return src?`<img src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:'';
}
function coverHTML(t,cls){return `<div class="${cls}">${coverImg(t)||ICON.music}</div>`}

function updatePlayerUI(){
  const t=state.currentId?getTrack(state.currentId):null;
  const playing=!!t&&!audio.paused;
  $('nowTitle').textContent=t?t.title:'Ничего не играет';
  $('nowArtist').innerHTML=t?artistButton(t.artist):'Выбери трек, чтобы начать';
  $('nowCover').innerHTML=coverImg(t)||ICON.music;
  const pb=$('playBtn');
  pb.innerHTML=playing?ICON.pause:ICON.play;
  pb.setAttribute('aria-label',playing?'Пауза':'Воспроизвести');
  const like=$('likeCurrent');
  const inLib=!!t&&state.byId.has(t.id);
  like.innerHTML=(state.byId.get(t?.id)?.favorite||t?.favorite)?ICON.heartFill:ICON.heart;
  like.classList.toggle('liked',!!(state.byId.get(t?.id)?.favorite||t?.favorite));
  like.disabled=!t;
  $('shuffleBtn').classList.toggle('active',state.shuffle);
  $('repeatBtn').classList.toggle('active',state.repeat>0);
  $('repeatBtn').title=REPEAT_LABELS[state.repeat];
  appEl.classList.toggle('no-player',state.page==='home');
  updateHomeUI();
  updateRowHighlight();
  updateProgress();
  updateMediaSession(t);
  updateSongUI();
}
function updateHomeUI(){
  const root=$('home');if(!root)return;
  const t=state.currentId?getTrack(state.currentId):null;
  const playing=!!t&&!audio.paused;
  const hasTracks=state.tracks.length>0;
  root.classList.toggle('is-active',!!t);
  $('homeArtist').innerHTML=t?artistButton(t.artist):'';
  const saved=t?state.byId.get(t.id):null;
  const homeLike=$('homeLike');
  homeLike.innerHTML=saved?.favorite?ICON.heartFill:ICON.heart;
  homeLike.classList.toggle('liked',!!saved?.favorite);
  homeLike.disabled=!t;
  homeLike.setAttribute('aria-label',saved?.favorite?'Убрать из избранного':'В избранное');
  $('homeArtist').textContent=t?(t.artist||'Неизвестный исполнитель'):'';
  $('homeTitle').textContent=t?t.title:'';
  $('homeCover').innerHTML=coverImg(t)||ICON.music;
  const hp=$('homePlay');
  const needsFile=!hasTracks&&!(state.session&&['zaycev','hitmoz'].includes(state.session.type));
  hp.innerHTML=needsFile?ICON.plus:playing?ICON.pause:ICON.play;
  hp.setAttribute('aria-label',needsFile?'Добавить музыку':playing?'Пауза':'Воспроизвести');
  $('homeShuffle').classList.toggle('active',state.shuffle);
  $('homeRepeat').classList.toggle('active',state.repeat>0);
}
function updateRowHighlight(){
  document.querySelectorAll('tr[data-row]').forEach(tr=>{
    const on=tr.dataset.row===state.currentId;
    tr.classList.toggle('is-playing',on);
    const n=tr.querySelector('.num');
    if(n)n.innerHTML=on?ICON.playSm:tr.dataset.idx;
  });
}
function updateMediaSession(t){
  if(!('mediaSession' in navigator)||!t||typeof MediaMetadata==='undefined')return;
  try{
    const src=safeImg(t.cover);
    navigator.mediaSession.metadata=new MediaMetadata({
      title:t.title,artist:t.artist||'',album:t.album||'',
      artwork:src?[{src}]:[],
    });
  }catch{}
}
