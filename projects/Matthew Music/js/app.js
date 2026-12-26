
(()=>{
'use strict';

/* ================= constants & state ================= */
const DB_NAME='matthew-music-db', DB_VERSION=1, STORE='tracks';
const KEY={playlists:'mm_playlists',history:'mm_history',session:'mm_last_session',volume:'mm_volume'};
const ZAYCEV_BASE='https://zaycev.net/api/external';
const MATTHEW_MUSIC_API_BASE='https://matthew-music-api.onrender.com';
const ZAYCEV_TTL=25*60*1000;
const FETCH_TIMEOUT=12000;
const REPEAT_LABELS=['Повтор выключен','Повтор одного трека','Повтор всей очереди'];
const SIDEBAR_W=260;

const $=id=>document.getElementById(id);
const audio=$('audio');
const appEl=$('app');

const state={
  db:null,ready:false,dbError:false,
  tracks:[],byId:new Map(),
  playlists:[],history:[],
  songs:[],
  session:null,
  queue:[],queueIndex:-1,
  currentId:null,
  page:'home',playlistId:null,songId:null,
  stack:[{page:'home',playlistId:null,songId:null}],stackPos:0,
  visible:{ids:[],type:'list',name:''},
  search:'',shuffle:false,repeat:0,
};
let cloudFiles=null;
const ephemeral=new Map();   // Zaycev tracks that are not in the library
const objectUrls=new Map();  // track id -> blob URL (created once, revoked on delete)
const zaycev={query:'',status:'idle',results:[],error:'',abort:null,timer:0,cache:new Map()};
const hitmoz={query:'',status:'idle',results:[],error:'',abort:null,timer:0};
let playToken=0,saveTimer=0,toastTimer=0,lastSaveAt=0,sessionDirty=false,sidebarByHover=false;
const hoverCapable=window.matchMedia('(hover:hover) and (pointer:fine)').matches;

/* ================= helpers ================= */
const fmt=s=>{if(!Number.isFinite(s)||s<0)return'0:00';const m=Math.floor(s/60),r=Math.floor(s%60);return m+':'+String(r).padStart(2,'0')};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const plural=(n,one,few,many)=>{const x=n%10,y=n%100;return y>=11&&y<=14?many:x===1?one:x>=2&&x<=4?few:many};
const trackWord=n=>`${n} ${plural(n,'трек','трека','треков')}`;
const makeId=()=>crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2);
const normZyId=v=>{const n=Number(v);return Number.isFinite(n)?n:null};
const durToSec=s=>{const m=String(s||'').match(/^(\d+):(\d{1,2})$/);return m?(+m[1])*60+(+m[2]):0};
const safeImg=u=>typeof u==='string'&&/^https?:\/\//i.test(u)?u:'';
const safeDecode=s=>{try{return decodeURIComponent(s)}catch{return s}};
const isAudioFile=f=>f.type.startsWith('audio/')||/\.(mp3|wav|ogg|m4a|flac|aac|opus)$/i.test(f.name);
const ic=d=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON={
  play:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>',
  playSm:'<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>',
  pause:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>',
  heartFill:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21s-7-4.5-9.5-9A5.5 5.5 0 0112 5.5 5.5 5.5 0 0121.5 12c-2.5 4.5-9.5 9-9.5 9z"/></svg>',
  heart:ic('<path d="M12 21s-7-4.5-9.5-9A5.5 5.5 0 0112 5.5 5.5 5.5 0 0121.5 12c-2.5 4.5-9.5 9-9.5 9z"/>'),
  plus:ic('<path d="M12 5v14M5 12h14"/>'),
  minus:ic('<path d="M5 12h14"/>'),
  check:ic('<path d="M5 12l5 5L20 7"/>'),
  edit:ic('<path d="M4 20h4L19 9l-4-4L4 16z"/>'),
  retry:ic('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'),
  music:ic('<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>'),
  playlist:ic('<path d="M4 6h16M4 12h16M4 18h10"/>'),
  shuffle:ic('<path d="M3 6h3l4 6 4-6h4"/><path d="M3 18h3l4-6 4 6h4"/><path d="M18 3l3 3-3 3M18 15l3 3-3 3"/>'),
  repeat:ic('<path d="M17 2l4 4-4 4"/><path d="M3 11V9a4 4 0 014-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a4 4 0 01-4 4H3"/>'),
  prev:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h2v14H6zM20 5v14l-11-7z"/></svg>',
  next:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16 5h2v14h-2zM4 5v14l11-7z"/></svg>',
};

function notify(msg){
  const el=$('toast');el.textContent=msg;el.classList.add('show');
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2600);
}

/* ================= tracks & library ================= */
function setTracks(list){state.tracks=list;state.byId=new Map(list.map(t=>[t.id,t]))}
function getTrack(id){return state.byId.get(id)||ephemeral.get(id)||null}
function libraryOrder(){return state.tracks.slice().sort((a,b)=>b.addedAt-a.addedAt)}
function replaceTrack(t){setTracks(state.tracks.map(x=>x.id===t.id?t:x))}
function filterTracks(list){
  const q=state.search;if(!q)return list;
  return list.filter(t=>[t.title,t.artist,t.album].some(v=>String(v||'').toLowerCase().includes(q)));
}
function setVisible(ids,type,name){state.visible={ids,type,name}}
function pickMeta(t){return t?{id:t.id,zaycevId:normZyId(t.zaycevId),title:t.title,artist:t.artist,duration:t.duration,cover:t.cover}:null}
function hitmozToTrack(song){
  const rawId=String(song?.id??song?.download??'').trim();if(!rawId)return null;
  let media=safeImg(song?.stream)||safeImg(song?.download);if(!media||!MATTHEW_MUSIC_API_BASE)return null;
  try{const parsed=new URL(media);if(parsed.pathname.endsWith('/stream')&&parsed.searchParams.has('url'))media=parsed.searchParams.get('url')||media}catch{}
  const url=MATTHEW_MUSIC_API_BASE.replace(/\/$/,'')+'/stream?url='+encodeURIComponent(media);
  return{id:'hm_'+rawId,title:String(song.title||'Без названия'),artist:String(song.artist||'Hitmos.fm'),album:'',duration:Number(song.seconds)||durToSec(song.duration),source:'hitmoz',hitmozId:rawId,sourceUrl:media,url,cover:safeImg(song.cover),favorite:false,addedAt:Date.now()};
}
function hitmozSnapshot(t){return t?{id:t.id,hitmozId:t.hitmozId,title:t.title,artist:t.artist,duration:t.duration,stream:t.sourceUrl||t.url,cover:t.cover}:null}
function rehydrateHitmozSnapshot(snap){if(!Array.isArray(snap))return;for(const m of snap){const t=hitmozToTrack({id:m.hitmozId,title:m.title,artist:m.artist,seconds:m.duration,stream:m.stream||m.url,cover:m.cover});if(t&&!state.byId.has(t.id))ephemeral.set(t.id,t)}}
function zaycevToTrack(z){
  const zid=normZyId(z.zaycevId??z.id);
  if(zid==null)return null;
  return{
    id:'zy_'+zid,
    title:z.title||'Без названия',
    artist:z.artist||'Zaycev',
    album:'',
    duration:typeof z.duration==='string'?durToSec(z.duration):(Number(z.duration)||0),
    source:'zaycev',zaycevId:zid,
    cover:z.cover||'',bitrate:z.bitrate||0,
    favorite:false,addedAt:Date.now(),
  };
}
function rehydrateSnapshot(snap){
  if(!Array.isArray(snap))return;
  for(const m of snap){
    const t=zaycevToTrack({zaycevId:m.zaycevId,title:m.title,artist:m.artist,duration:m.duration,cover:m.cover});
    if(t&&!state.byId.has(t.id))ephemeral.set(t.id,t);
  }
}
function pruneEphemeral(){
  const keep=new Set([...state.queue,...zaycev.results.map(t=>t.id),...hitmoz.results.map(t=>t.id),...((state.session&&state.session.ids)||[])]);
  for(const id of [...ephemeral.keys()])if(!keep.has(id))ephemeral.delete(id);
}

/* ================= IndexedDB ================= */
function openDB(){
  return new Promise((resolve,reject)=>{
    if(!('indexedDB' in window)){reject(new Error('IndexedDB недоступна'));return}
    const req=indexedDB.open(DB_NAME,DB_VERSION);
    req.onupgradeneeded=()=>{
      const d=req.result;
      if(!d.objectStoreNames.contains(STORE)){const s=d.createObjectStore(STORE,{keyPath:'id'});s.createIndex('addedAt','addedAt')}
    };
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
    req.onblocked=()=>reject(new Error('База данных заблокирована'));
  });
}
function dbGetAll(){
  return new Promise((res,rej)=>{
    if(!state.db)return rej(new Error('Нет хранилища'));
    const r=state.db.transaction(STORE,'readonly').objectStore(STORE).getAll();
    r.onsuccess=()=>res(r.result||[]);r.onerror=()=>rej(r.error);
  });
}
/* ops: [{put:track}] | [{del:id}] — resolves only when the transaction is committed */
function dbWrite(ops){
  return new Promise((res,rej)=>{
    if(!state.db)return rej(new Error('Нет хранилища'));
    const tx=state.db.transaction(STORE,'readwrite');
    const s=tx.objectStore(STORE);
    for(const op of ops){if('put' in op)s.put(op.put);else s.delete(op.del)}
    tx.oncomplete=()=>{window.dispatchEvent(new Event('mm-db-change'));res()};
    tx.onerror=()=>rej(tx.error);
    tx.onabort=()=>rej(tx.error||new Error('Транзакция прервана'));
  });
}
async function loadLibrary(){
  const raw=await dbGetAll();
  const list=[];
  for(const t of raw){
    if(!t||!t.id)continue;
    if(t.source==='zaycev'){
      if(normZyId(t.zaycevId)==null)continue;
      if(t.album==='Zaycev')t.album='';
    }
    t.favorite=!!t.favorite;
    t.addedAt=Number(t.addedAt)||0;
    list.push(t);
  }
  setTracks(list);
}

/* ================= local settings & session ================= */
async function exportCloudLibrary(user){
  const tracks=[];
  for(const track of state.tracks){
    const {blob,...meta}=track;
    let cloudPath=track.cloudPath||null;
    if(blob instanceof Blob&&!cloudPath){cloudPath=await cloudFiles.uploadCloudFile(user.id,'music',track.id,blob,blob.type||'application/octet-stream');const saved={...track,cloudPath};await dbWrite([{put:saved}]);replaceTrack(saved)}
    tracks.push({...meta,cloudPath});
  }
  return {schema:1,tracks};
}
async function importCloudLibrary(extra,user,{initial=false}={}){
  if(!extra||extra.schema!==1||!Array.isArray(extra.tracks))return;
  const localTracks=initial?state.tracks.slice():[];
  const incoming=[];
  for(const raw of extra.tracks){
    if(!raw||typeof raw.id!=='string')continue;
    const track={...raw};
    if(raw.cloudPath){
      const blob=await cloudFiles.downloadCloudFile(raw.cloudPath);
      track.blob=blob;
    }
    incoming.push(track);
  }
  if(initial){
    const merged=new Map(incoming.map(t=>[t.id,t]));
    for(const local of localTracks){
      const remote=merged.get(local.id);
      if(!remote){merged.set(local.id,local);continue;}
      const localTime=Number(local.updatedAt||local.addedAt)||0;
      const remoteTime=Number(remote.updatedAt||remote.addedAt)||0;
      if(local.source==='local'&&local.blob instanceof Blob || localTime>=remoteTime){
        merged.set(local.id,{...remote,...local,cloudPath:remote.cloudPath||local.cloudPath||null});
      }
    }
    incoming.splice(0,incoming.length,...merged.values());
    const remotePlaylists=readJSON(KEY.playlists,[]);
    const playlists=new Map((Array.isArray(remotePlaylists)?remotePlaylists:[]).map(p=>[p.id,p]));
    state.playlists.forEach(p=>playlists.set(p.id,p));
    state.playlists=[...playlists.values()];savePlaylists();
    const remoteHistory=readJSON(KEY.history,[]);
    state.history=[...new Set([...(state.history||[]),...(Array.isArray(remoteHistory)?remoteHistory:[])])].slice(0,100);
    writeJSON(KEY.history,state.history);
    const remoteSongs=readJSON(SONGS_KEY,[]);
    const songs=new Map((Array.isArray(remoteSongs)?remoteSongs:[]).map(song=>[song.id,song]));
    state.songs.forEach(song=>{const remote=songs.get(song.id);if(!remote||(Number(song.updatedAt)||0)>=(Number(remote.updatedAt)||0))songs.set(song.id,song)});
    state.songs=[...songs.values()];saveSongs();
    const remoteSession=readJSON(KEY.session,null);
    if(!state.session||(remoteSession&&Number(remoteSession.updatedAt)>Number(state.session.updatedAt)))state.session=remoteSession;
    if(state.session)writeJSON(KEY.session,state.session);
    localStorage.setItem(KEY.volume,String(audio.volume));
  }
  const ids=new Set(incoming.map(t=>t.id));
  const ops=state.tracks.filter(t=>!ids.has(t.id)).map(t=>({del:t.id}));
  incoming.forEach(t=>ops.push({put:t}));
  await dbWrite(ops);
  for(const id of [...objectUrls.keys()])revokeUrl(id);
  await loadLibrary();
}

function readJSON(key,fallback){
  try{const v=JSON.parse(localStorage.getItem(key)??'null');return v??fallback}catch{return fallback}
}
function writeJSON(key,val){
  try{localStorage.setItem(key,JSON.stringify(val));return true}
  catch(err){console.warn(err);notify('Не удалось сохранить данные — не хватает места в браузере');return false}
}
function loadLocal(){
  const pl=readJSON(KEY.playlists,[]);
  state.playlists=Array.isArray(pl)
    ?pl.filter(p=>p&&typeof p.id==='string'&&typeof p.name==='string')
       .map(p=>({id:p.id,name:p.name,ids:Array.isArray(p.ids)?p.ids.filter(x=>typeof x==='string'):[]}))
    :[];
  const h=readJSON(KEY.history,[]);state.history=Array.isArray(h)?h:[];
  const s=readJSON(KEY.session,null);
  state.session=(s&&typeof s==='object'&&Array.isArray(s.ids))?s:null;
  const stored=localStorage.getItem(KEY.volume);
  const vol=stored==null?.8:Number(stored);
  audio.volume=Number.isFinite(vol)?Math.min(1,Math.max(0,vol)):.8;
  $('volume').value=audio.volume;
}
function savePlaylists(){writeJSON(KEY.playlists,state.playlists)}
function pushHistory(id){
  state.history=[id,...state.history.filter(x=>x!==id)].slice(0,100);
  writeJSON(KEY.history,state.history);
}
function saveSessionNow(){
  if(!state.session)return;
  const s=state.session;
  s.currentId=state.currentId;
  s.currentTime=audio.currentTime||0;
  s.updatedAt=Date.now();
  writeJSON(KEY.session,s);
  lastSaveAt=Date.now();sessionDirty=false;
}
function scheduleSessionSave(){
  sessionDirty=true;
  if(Date.now()-lastSaveAt>3000){saveSessionNow();return}
  if(!saveTimer)saveTimer=setTimeout(()=>{saveTimer=0;if(sessionDirty)saveSessionNow()},3000);
}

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

/* ================= Zaycev ================= */
async function zfetch(url,opts={},signal){
  const ctrl=new AbortController();
  const onAbort=()=>ctrl.abort();
  signal?.addEventListener('abort',onAbort,{once:true});
  const timer=setTimeout(()=>ctrl.abort(),FETCH_TIMEOUT);
  try{return await fetch(url,{...opts,signal:ctrl.signal})}
  catch(err){
    if(signal?.aborted)throw err;
    if(ctrl.signal.aborted)throw new Error('Превышено время ожидания');
    throw err;
  }finally{
    clearTimeout(timer);
    signal?.removeEventListener('abort',onAbort);
  }
}
async function zaycevGetStreaming(id){
  const cached=zaycev.cache.get(id);
  if(cached&&Date.now()-cached.at<ZAYCEV_TTL)return cached.streaming;
  const r=await zfetch(`${ZAYCEV_BASE}/track/filezmeta`,{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({trackIds:[id],subscription:null}),
  });
  if(!r.ok)throw new Error('filezmeta HTTP '+r.status);
  const data=await r.json();
  const rec=(data?.tracks||[]).find(x=>normZyId(x.id)===id)||(data?.tracks||[])[0];
  const streaming=rec?.streaming;
  if(!streaming)throw new Error('Нет streaming-токена');
  zaycev.cache.set(id,{streaming,at:Date.now()});
  return streaming;
}
async function zaycevResolveUrl(rawId){
  const id=normZyId(rawId);
  if(id==null)throw new Error('Некорректный zaycevId');
  const fetchPlay=async streaming=>{
    const r=await zfetch(`${ZAYCEV_BASE}/track/play/${streaming}`);
    if(r.status===403||r.status===404){const e=new Error('play HTTP '+r.status);e.retryable=true;throw e}
    if(!r.ok)throw new Error('play HTTP '+r.status);
    let data;try{data=await r.json()}catch{throw new Error('Некорректный JSON от play')}
    if(!data||typeof data.url!=='string'||!/^https?:\/\//.test(data.url)){const e=new Error('Нет url в ответе play');e.retryable=true;throw e}
    return data.url;
  };
  const streaming=await zaycevGetStreaming(id);
  try{return await fetchPlay(streaming)}
  catch(err){
    if(!err.retryable)throw err;
    zaycev.cache.delete(id);
    return await fetchPlay(await zaycevGetStreaming(id));
  }
}
/* ================= Hitmos.fm ================= */
async function hitmozSearch(q,signal){if(!MATTHEW_MUSIC_API_BASE)throw new Error('Matthew Music API ещё не развёрнут');const url=`${MATTHEW_MUSIC_API_BASE.replace(/\/$/,'')}/hitmos/search?q=${encodeURIComponent(q)}&limit=24`;const r=await zfetch(url,{},signal);let data={};try{data=await r.json()}catch{}if(!r.ok)throw new Error(data.detail||'HTTP '+r.status);if(data?.success===false)throw new Error(data.error||'Hitmos.fm отклонил запрос');return(Array.isArray(data?.songs)?data.songs:[]).map(hitmozToTrack).filter(Boolean)}
async function hitmozSearchRun(raw){const q=String(raw||'').trim();clearTimeout(hitmoz.timer);hitmoz.query=q;if(hitmoz.abort){hitmoz.abort.abort();hitmoz.abort=null}if(q.length<2){hitmoz.status='idle';hitmoz.results=[];renderHitmozResults();pruneEphemeral();return}const ctrl=new AbortController();hitmoz.abort=ctrl;hitmoz.status='loading';renderHitmozResults();try{const list=await hitmozSearch(q,ctrl.signal);if(hitmoz.abort!==ctrl)return;hitmoz.results=list;for(const t of list)ephemeral.set(t.id,t);hitmoz.status=list.length?'ok':'empty';pruneEphemeral()}catch(err){if(err.name==='AbortError'||hitmoz.abort!==ctrl)return;console.warn(err);hitmoz.results=[];hitmoz.status='error';hitmoz.error=err.message||'Ошибка сети'}finally{if(hitmoz.abort===ctrl)hitmoz.abort=null}renderHitmozResults()}
function hitmozTable(list){return `<div class="table-wrap"><table class="track-table"><thead><tr><th>#</th><th>Трек</th><th>Длительность</th><th></th></tr></thead><tbody>${list.map((t,i)=>{const saved=state.byId.get(t.id);return `<tr data-hrow="${esc(t.id)}"><td class="num">${i+1}</td><td><div class="track-name">${coverHTML(t,'mini-cover')}<div class="track-text"><div class="track-primary">${esc(t.title)}</div><div class="track-secondary">${esc(t.artist)}</div></div></div></td><td class="col-dur">${fmt(t.duration)}</td><td class="actions"><button class="icon-btn ${saved?.favorite?'liked':''}" data-action="hitmoz-favorite" data-id="${esc(t.id)}" title="${saved?.favorite?'Убрать из избранного':'В избранное'}" aria-label="${saved?.favorite?'Убрать из избранного':'В избранное'}">${saved?.favorite?ICON.heartFill:ICON.heart}</button></td></tr>`}).join('')}</tbody></table></div>`}
function renderHitmozResults(){const box=$('hitmozResults');if(!box)return;switch(hitmoz.status){case'loading':box.innerHTML='<div class="skeleton-list">'+('<div class="skeleton skeleton-row"></div>'.repeat(4))+'</div>';break;case'error':{const ligaUrl='https://web.hitmos.ru/mp3/'+encodeURIComponent(hitmoz.query||'');box.innerHTML='<div class="notice notice-error"><span>Не удалось получить список треков Hitmos.fm через API. '+esc(hitmoz.error)+'</span><a class="btn" href="'+esc(ligaUrl)+'" target="_blank" rel="noopener noreferrer">Открыть поиск на Hitmos.fm</a><button class="btn" data-action="hitmoz-retry">'+ICON.retry+'<span>Повторить</span></button></div>';break}case'empty':box.innerHTML=emptyState('Ничего не найдено','Попробуй другой запрос.');break;case'ok':box.innerHTML=hitmozTable(hitmoz.results);break;default:box.innerHTML='<p class="hint">Введи минимум два символа — результаты появятся сами.</p>'}}
function playHitmozResult(id){const list=hitmoz.results.map(t=>t.id);const t=getTrack(id);if(!t)return;playContext(list.includes(id)?list:[id],{type:'hitmoz',name:'Hitmos.fm: '+(hitmoz.query||t.title),startId:id})}
async function toggleHitmozFavorite(id){const saved=state.byId.get(id);if(saved){await toggleFavorite(id);return}const src=hitmoz.results.find(t=>t.id===id)||getTrack(id);if(!src){notify('Трек не найден');return}const track={...src,addedAt:Date.now(),favorite:true};try{await dbWrite([{put:track}])}catch(err){console.warn(err);notify('Не удалось добавить в избранное');return}setTracks([...state.tracks,track]);renderView();notify('Добавлено в избранное')}

const GENIUS_ARTIST_URL='https://genius.com/artists/Arlekin-40-000';
const geniusAlbums=[["unreleased demo 2024","Paul Calder & ARLEKIN 40 000","https://genius.com/albums/Paul-calder-and-arlekin-40-000/Unreleased-demo-2024","2026"],["The Bloody Excellence","KSA KSA KSA, ARLEKIN 40 000 & NOIRNOVEL","https://genius.com/albums/Ksa-ksa-ksa-arlekin-40-000-and-noirnovel/The-bloody-excellence","2026"],["FINANCIAL RELIGION","V1ALG0D & ARLEKIN 40 000","https://genius.com/albums/V1alg0d-and-arlekin-40-000/Financial-religion","2026"],["cathedral.exe","ARLEKIN 40 000 & TENOIA","https://genius.com/albums/Arlekin-40-000-and-tenoia/Cathedral-exe","2026"],["LIFE IS NOT IMMORTALITY","DECEASED44 & ARLEKIN 40 000","https://genius.com/albums/Deceased44-and-arlekin-40-000/Life-is-not-immortality","2026"],["HELL’S PARADISE 3","DATA404 & ARLEKIN 40 000","https://genius.com/albums/Data404-and-arlekin-40-000/Hells-paradise-3","2025"],["MONTANA","ARLEKIN 40 000 & ANONYMOUS EMBER","https://genius.com/albums/Arlekin-40-000-and-anonymous-ember/Montana","2024"],["03:14","ARLEKIN 40 000","https://genius.com/albums/Arlekin-40-000/03-14","2024"],["This Game Will Never End vol. 3","ARLEKIN 40 000","https://genius.com/albums/Arlekin-40-000/This-game-will-never-end-vol-3","2024"],["FROM LAUGHTER TO OBLIVION","ARLEKIN 40 000 & DATA404","https://genius.com/albums/Arlekin-40-000-and-data404/From-laughter-to-oblivion","2024"],["XMAS SWAG","ARLEKIN 40 000 & PAUL CALDER","https://genius.com/albums/Arlekin-40-000-and-paul-calder/Xmas-swag","2023"],["HELL’S PARADISE 2","DATA404 & ARLEKIN 40 000","https://genius.com/albums/Data404-and-arlekin-40-000/Hells-paradise-2","2023"],["HARLEQUIN FRIENDS LIFESTYLE MIX VOL. 1","DATA404 & ARLEKIN 40 000","https://genius.com/albums/Data404-and-arlekin-40-000/Harlequin-friends-lifestyle-mix-vol-1","2023"],["The Harlequin Chronicles","ARLEKIN 40 000","https://genius.com/albums/Arlekin-40-000/The-harlequin-chronicles","2023"],["Pleasure Worldwide 2D","ARLEKIN 40 000","https://genius.com/albums/Arlekin-40-000/Pleasure-worldwide-2d","2023"],["ALMIGHTY DESTINY","ARLEKIN 40 000","https://genius.com/albums/Arlekin-40-000/Almighty-destiny","2022"],["This Game Will Never End vol.2","ARLEKIN 40 000","https://genius.com/albums/Arlekin-40-000/This-game-will-never-end-vol-2","2022"],["HELL’S PARADISE","DATA404 & ARLEKIN 40 000","https://genius.com/albums/Data404-and-arlekin-40-000/Hells-paradise","2022"],["This Game Will Never End vol. 1","ARLEKIN 40 000","https://genius.com/albums/Arlekin-40-000/This-game-will-never-end-vol-1","2022"],["devil may cry 2!","ARLEKIN 40 000","https://genius.com/albums/Arlekin-40-000/Devil-may-cry-2","2022"],["devil may cry!","ARLEKIN 40 000","https://genius.com/albums/Arlekin-40-000/Devil-may-cry","2021"],["MESSIAH","ARLEKIN 40 000","https://genius.com/artists/Arlekin-40-000",""]];
const geniusSongs=[["HOLY GRAIL CAVALLI","DATA404 & ARLEKIN 40 000","https://genius.com/Data404-and-arlekin-40-000-holy-grail-cavalli-lyrics"],["KAXАНТИП 2К22","ARLEKIN 40 000 & pharmacy (RUS)","https://genius.com/Arlekin-40-000-and-pharmacy-rus-kaxan-222-lyrics"],["FRIDAY 13TH","DATA404 & ARLEKIN 40 000","https://genius.com/Data404-and-arlekin-40-000-friday-13th-lyrics"],["IM FINE","DATA404 & ARLEKIN 40 000","https://genius.com/Data404-and-arlekin-40-000-im-fine-lyrics"],["EUROVISION","DATA404 & ARLEKIN 40 000","https://genius.com/Data404-and-arlekin-40-000-eurovision-lyrics"],["SwagFollowMyGain","AMNESIA (RUS) & ARLEKIN 40 000","https://genius.com/Amnesia-rus-and-arlekin-40-000-swagfollowmygain-lyrics"],["EVILSHIT","ARLEKIN 40 000 & DATA404","https://genius.com/Arlekin-40-000-and-data404-evilshit-lyrics"],["NightClub 3000","DATA404 & ARLEKIN 40 000","https://genius.com/Data404-and-arlekin-40-000-nightclub-3000-lyrics"],["DJ FLOW","ARLEKIN 40 000 & Anonymous Ember","https://genius.com/Arlekin-40-000-and-anonymous-ember-dj-flow-lyrics"],["In Da Dance","ARLEKIN 40 000","https://genius.com/Arlekin-40-000-in-da-dance-lyrics"],["PRESIDENT","ARLEKIN 40 000 & DATA404","https://genius.com/Arlekin-40-000-and-data404-president-lyrics"],["«Маленький принц»","ARLEKIN 40 000","https://genius.com/Arlekin-40-000-the-little-prince-lyrics"],["P2P","ARLEKIN 40 000, DATA404 & Lottery Billz","https://genius.com/Arlekin-40-000-data404-and-lottery-billz-p2p-lyrics"],["OBLIVION","ARLEKIN 40 000 & PHENO (RUS)","https://genius.com/Arlekin-40-000-and-pheno-rus-oblivion-lyrics"],["HELL’S PARADISE","DATA404 & ARLEKIN 40 000","https://genius.com/Data404-and-arlekin-40-000-hells-paradise-lyrics"],["DANCECOCACOLA","DATA404 & ARLEKIN 40 000","https://genius.com/Data404-and-arlekin-40-000-dancecocacola-lyrics"],["PHANTOM","DATA404 & ARLEKIN 40 000","https://genius.com/Data404-and-arlekin-40-000-phantom-lyrics"],["TROUBLES","DATA404, ARLEKIN 40 000, FiNNA (UKR) & 7wizard","https://genius.com/Data404-arlekin-40-000-finna-ukr-and-7wizard-troubles-lyrics"],["KINGDOM","DATA404 & ARLEKIN 40 000","https://genius.com/Data404-and-arlekin-40-000-kingdom-lyrics"]];
let currentArtistProfile='ARLEKIN 40 000';
function isArlekinArtist(name){return /arlekin/i.test(String(name||''))}
function artistButton(name){const artist=String(name||'Неизвестный исполнитель').trim();return '<button class="artist-link-btn" data-action="open-artist" data-artist="'+esc(artist)+'">'+esc(artist)+'</button>'}
function renderArtist(){
 const artist=currentArtistProfile||'Неизвестный исполнитель';
 const norm=x=>String(x||'').toLocaleLowerCase().replace(/[^\\p{L}\\p{N}]+/gu,' ').trim();
 const key=norm(artist);
 const tracks=[...hitmoz.results,...state.tracks].filter((t,i,all)=>norm(t.artist)===key&&all.findIndex(x=>x.id===t.id)===i);
 const cover=tracks.find(t=>t.cover)?.cover||'';
 const avatar=cover?'<img class="artist-avatar" src="'+esc(cover)+'" alt="'+esc(artist)+'">':'<div class="artist-avatar artist-avatar-fallback">'+esc(artist.slice(0,1).toUpperCase())+'</div>';
 const bio=isArlekinArtist(artist)?'Российский трэп-исполнитель из Краснокаменска, участник объединения ARLEKIN MUSIC.':'Профиль артиста Matthew Music. Доступные релизы собраны из результатов поиска Hitmos.';
 const songs=tracks.map((t,i)=>'<div class="artist-song"><div class="artist-card-track">'+coverHTML(t,'mini-cover')+'<div><strong>'+esc(t.title)+'</strong><div class="artist-sub">'+esc(t.album||artist)+(t.duration?' · '+fmt(t.duration):'')+'</div></div></div><button class="btn" data-action="artist-play" data-id="'+esc(t.id)+'">Играть</button></div>').join('');
 const discography=tracks.length?'<section class="card artist-discography"><div class="artist-section-title">Дискография <span>'+tracks.length+'</span></div>'+songs+'</section>':'<section class="card"><p class="muted">Поищи этого артиста через Hitmos, чтобы загрузить его доступные треки.</p></section>';
 return pageHead(esc(artist),'Профиль артиста')+'<section class="card artist-hero">'+avatar+'<div class="artist-hero-copy"><div class="eyebrow">АРТИСТ</div><h2>'+esc(artist)+'</h2><p>'+esc(bio)+'</p><div class="artist-sub">'+tracks.length+' треков в доступных результатах Hitmos</div></div></section><h2>Дискография</h2>'+discography;
}

async function playGeniusSong(index){const s=geniusSongs[index];if(!s)return;try{const results=await hitmozSearch(s[0]);const normalize=x=>String(x||'').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();const title=normalize(s[0]);const matches=results.filter(t=>normalize(t.title)===title&&isArlekinArtist(t.artist));if(matches.length!==1){notify(matches.length?'Нашлось несколько совпадений — уточни поиск в Hitmos.fm':'Точного совпадения в Hitmos.fm не найдено');return}const t=matches[0];ephemeral.set(t.id,t);hitmoz.results=results;playContext(results.map(x=>x.id),{type:'hitmoz',name:'Hitmos.fm: '+s[0],startId:t.id})}catch(err){notify('Не удалось проверить Hitmos.fm: '+(err.message||'ошибка'))}}
/* ================= rendering ================= */
const pageHead=(title,sub,actions='')=>`
  <header class="page-head">
    <div><div class="eyebrow">MATTHEW MUSIC</div><h1>${title}</h1>${sub?`<p class="sub">${sub}</p>`:''}</div>
    ${actions?`<div class="head-actions">${actions}</div>`:''}
  </header>`;
const emptyState=(title,desc,action='')=>`
  <div class="empty">
    <div class="empty-icon">${ICON.music}</div>
    <strong>${title}</strong>
    <p>${desc}</p>
    ${action?`<div>${action}</div>`:''}
  </div>`;
const loadingBlock=()=>`<div class="skeleton-list">${'<div class="skeleton skeleton-row"></div>'.repeat(6)}</div>`;

function trackTable(list,{playlistId=null}={}){
  const rows=list.map((t,i)=>{
    const playing=t.id===state.currentId;
    const inLib=state.byId.has(t.id);
    const src=t.source==='url'?'Интернет':t.source==='zaycev'?'Zaycev':'Локальный файл';
    const idAttr=esc(t.id);
    return `<tr data-row="${idAttr}" data-idx="${i+1}" class="${playing?'is-playing':''}">
      <td class="num">${playing?ICON.playSm:i+1}</td>
      <td><div class="track-name">${coverHTML(t,'mini-cover')}<div class="track-text"><div class="track-primary">${esc(t.title)}</div><div class="track-secondary">${esc(t.artist||'Неизвестный исполнитель')}</div></div></div></td>
      <td class="col-album">${esc(t.album||'—')}</td>
      <td class="col-src">${src}</td>
      <td class="col-dur">${t.duration?fmt(t.duration):'—'}</td>
      <td class="actions">
        ${playlistId?`<button class="icon-btn danger" data-action="playlist-remove" data-id="${idAttr}" data-pid="${esc(playlistId)}" title="Убрать из плейлиста" aria-label="Убрать из плейлиста">${ICON.minus}</button>`:''}
        ${inLib?`<button class="icon-btn ${t.favorite?'liked':''}" data-action="fav" data-id="${idAttr}" title="Избранное" aria-label="Избранное">${t.favorite?ICON.heartFill:ICON.heart}</button>
        <button class="icon-btn" data-action="edit-track" data-id="${idAttr}" title="Редактировать" aria-label="Редактировать">${ICON.edit}</button>`:''}
      </td>
    </tr>`;
  }).join('');
  return `<div class="table-wrap"><table class="track-table">
    <thead><tr><th>#</th><th>Название</th><th class="col-album">Альбом</th><th class="col-src">Источник</th><th class="col-dur">Длит.</th><th></th></tr></thead>
    <tbody>${rows}</tbody></table></div>`;
}

function renderHome(){
  return `
  <section class="home" id="home">
    <div class="home-cover" id="homeCover"></div>
    <div class="home-info">
      <div class="home-artist" id="homeArtist"></div>
      <div class="home-title-row">
        <div class="home-title" id="homeTitle"></div>
        <button class="home-title-like" id="homeLike" data-action="home-like" aria-label="В избранное" disabled>${ICON.heart}</button>
      </div>
    </div>
    <div class="home-controls">
      <button class="home-side" id="homeShuffle" data-action="shuffle" aria-label="Перемешать">${ICON.shuffle}</button>
      <button class="home-side" data-action="prev" aria-label="Назад">${ICON.prev}</button>
      <button class="home-play" id="homePlay" data-action="home-play" aria-label="Воспроизвести">${ICON.play}</button>
      <button class="home-side" data-action="next" aria-label="Вперёд">${ICON.next}</button>
      <button class="home-side" id="homeRepeat" data-action="repeat" aria-label="Повтор">${ICON.repeat}</button>
    </div>
    <div class="home-progress">
      <span id="homeCurrentTime">0:00</span>
      <input class="range" id="homeSeek" type="range" min="0" max="1000" value="0" aria-label="Перемотка">
      <span id="homeDuration">0:00</span>
    </div>
  </section>`;
}

function renderLibrary(){
  const all=libraryOrder();
  const list=filterTracks(all);
  const q=state.search;
  setVisible(list.map(t=>t.id),q?'list':'library',q?`Поиск: ${q}`:'Моя коллекция');
  const head=pageHead('Моя музыка',trackWord(all.length),
    `<button class="btn btn-primary" data-action="import">${ICON.plus}<span>Импортировать</span></button>`);
  const drop=`<div class="drop-zone" id="dropZone">
    <b>Перетащи аудиофайлы сюда</b>
    <span class="small">или выбери файлы либо целую папку на устройстве</span>
    <div class="drop-actions">
      <button class="btn" data-action="import">Выбрать файлы</button>
      <button class="btn" data-action="import-folder">Выбрать папку</button>
    </div></div>`;
  let body='';
  if(all.length)body=list.length?trackTable(list):emptyState('Ничего не найдено','Попробуй другой запрос.');
  return head+drop+body;
}
function renderFavorites(){
  const all=state.tracks.filter(t=>t.favorite);
  const list=filterTracks(all);
  setVisible(list.map(t=>t.id),'list','Избранное');
  const head=pageHead('Избранное',trackWord(list.length));
  if(!all.length)return head+emptyState('Пока нет избранного','Нажми на сердечко у трека, чтобы сохранить его здесь.');
  if(!list.length)return head+emptyState('Ничего не найдено','Попробуй другой запрос.');
  return head+trackTable(list);
}
function renderPlaylists(){
  const head=pageHead('Мои плейлисты','Твои подборки и миксы',
    `<button class="btn btn-primary" data-action="new-playlist">${ICON.plus}<span>Создать плейлист</span></button>`);
  if(!state.playlists.length)return head+emptyState('Плейлистов пока нет','Создай первую подборку под своё настроение.',
    `<button class="btn btn-primary" data-action="new-playlist">Создать плейлист</button>`);
  return head+`<div class="tiles">${state.playlists.map(p=>`
    <button class="tile" data-action="open-playlist" data-id="${esc(p.id)}">
      <span class="cover" style="display:grid">${ICON.playlist}</span>
      <span class="tile-title" style="display:block">${esc(p.name)}</span>
      <span class="tile-sub" style="display:block">${trackWord(p.ids.length)}</span>
    </button>`).join('')}</div>`;
}
function renderPlaylistPage(){
  const p=state.playlists.find(x=>x.id===state.playlistId);
  if(!p){state.page='playlists';state.playlistId=null;return renderPlaylists()}
  const list=p.ids.map(getTrack).filter(Boolean);
  setVisible(list.map(t=>t.id),'list',p.name);
  const pid=esc(p.id);
  const head=pageHead(esc(p.name),trackWord(list.length),`
    <button class="btn btn-ghost" data-action="rename-playlist" data-id="${pid}">Переименовать</button>
    <button class="btn btn-ghost btn-danger" data-action="delete-playlist" data-id="${pid}">Удалить</button>`);
  const tb=`<div class="toolbar">
    <button class="btn btn-primary" data-action="playlist-play" data-id="${pid}" ${list.length?'':'disabled'}>${ICON.play}<span>Слушать всё</span></button>
    <button class="btn btn-ghost" data-action="add-to-playlist" data-id="${pid}">${ICON.plus}<span>Добавить треки</span></button>
  </div>`;
  return head+tb+(list.length?trackTable(list,{playlistId:p.id}):emptyState('Плейлист пуст','Добавь в него треки из библиотеки.'));
}
function renderSearch(){
  const head=pageHead('Поиск','Поиск музыки в Hitmos.fm');
  return head+`<section class="card"><p class="muted small">Введи название трека или исполнителя в верхней строке поиска.</p><div id="hitmozResults"></div></section>`;
}
function renderQueue(){
  const list=state.queue.map(getTrack).filter(Boolean);
  setVisible(list.map(t=>t.id),'list','Очередь');
  const head=pageHead('Очередь',trackWord(list.length),
    list.length?`<button class="btn btn-ghost" data-action="clear-queue">Очистить</button>`:'');
  return head+(list.length?trackTable(list):emptyState('Очередь пуста','Запусти любой трек — здесь появятся следующие.'));
}

/* ---------- songwriting views ---------- */
function renderSongs(){
  const n=state.songs.length;
  const head=pageHead('Написание песни',`${n} ${plural(n,'песня','песни','песен')}`,
    `<button class="btn btn-primary" data-action="new-song">${ICON.plus}<span>Новая песня</span></button>`);
  if(!n)return head+emptyState('Песен пока нет','Создай первую песню, выбери бит и пиши текст под музыку.',
    `<button class="btn btn-primary" data-action="new-song">Новая песня</button>`);
  const sorted=state.songs.slice().sort((a,b)=>b.updatedAt-a.updatedAt);
  return head+`<div class="tiles">${sorted.map(s=>{
    const beat=s.beatId?getTrack(s.beatId):null;
    return `<button class="tile" data-action="open-song" data-id="${esc(s.id)}">
      <span class="cover" style="display:grid">${ICON.edit}</span>
      <span class="tile-title" style="display:block">${esc(s.title||'Без названия')}</span>
      <span class="tile-sub" style="display:block">${beat?'Бит: '+esc(beat.title):'Без бита'} · ${songStats(s.lyrics).lines} стр.</span>
    </button>`;}).join('')}</div>`;
}

function renderSongEditor(){
  const s=currentSong();
  if(!s){state.page='songs';state.songId=null;return renderSongs()}
  setVisible([],'list',s.title||'Песня');
  const beat=s.beatId?getTrack(s.beatId):null;
  const options=`<option value="">— без бита —</option>`+libraryOrder().map(t=>
    `<option value="${esc(t.id)}"${t.id===s.beatId?' selected':''}>${esc(t.title)}${t.artist?' — '+esc(t.artist):''}</option>`
  ).join('');
  return `
  <section class="song-editor">
    <header class="page-head song-head">
      <div class="song-head-main">
        <div class="eyebrow">НАПИСАНИЕ ПЕСНИ</div>
        <input class="song-title" data-song-field="title" value="${esc(s.title)}" maxlength="120" placeholder="Название песни" aria-label="Название песни">
        <p class="sub" id="songStats">${esc(statsText(s.lyrics))}</p>
      </div>
      <div class="head-actions"><span class="small muted" id="songStatus">Сохранено</span></div>
    </header>
    <div class="song-layout">
      <div>
        <textarea class="lyrics" data-song-field="lyrics" placeholder="Начни писать. Включи бит справа и пиши под него…" spellcheck="true" aria-label="Текст песни">${esc(s.lyrics)}</textarea>
      </div>
      <aside class="song-side">
        <section class="card">
          <h2>Бит</h2>
          <div class="beat-name" title="${esc(beat?.title||'')}">${beat?esc(beat.title):'Бит не выбран'}</div>
          ${s.beatId&&!beat?'<p class="hint">Бит удалён из библиотеки. Выбери другой.</p>':''}
          <div class="beat-actions">
            <button class="btn btn-primary" id="songBeatPlay" data-action="song-beat-play"></button>
            <button class="btn btn-ghost" id="songLoop" data-action="song-loop" title="Повторять бит">${ICON.repeat}<span>Цикл</span></button>
          </div>
          <label class="field">Бит из библиотеки
            <select class="select" data-song-field="beat">${options}</select>
          </label>
          <button class="btn" style="margin-top:12px;width:100%" data-action="song-beat-upload">${ICON.plus}<span>Загрузить новый бит</span></button>
        </section>
        <section class="card">
          <h2>Песня</h2>
          <div class="beat-actions">
            <button class="btn" data-action="song-copy">Копировать текст</button>
            <button class="btn" data-action="song-export">Скачать .txt</button>
            <button class="btn btn-ghost btn-danger" data-action="delete-song" data-id="${esc(s.id)}">Удалить</button>
          </div>
        </section>
      </aside>
    </div>
  </section>`;
}

/* ---------- songwriting logic ---------- */
const SONGS_KEY='mm_songs';
let songsReady=false,songSaveTimer=0;

function loadSongs(){
  const raw=readJSON(SONGS_KEY,[]);
  state.songs=Array.isArray(raw)
    ?raw.filter(x=>x&&typeof x.id==='string').map(x=>({
        id:x.id,title:String(x.title??''),
        beatId:typeof x.beatId==='string'?x.beatId:null,
        lyrics:String(x.lyrics??''),
        createdAt:Number(x.createdAt)||0,updatedAt:Number(x.updatedAt)||0}))
    :[];
  songsReady=true;
}
function saveSongs(){return writeJSON(SONGS_KEY,state.songs)}
function setSongStatus(t){const el=$('songStatus');if(el)el.textContent=t}
function flushSongSave(){
  if(!songsReady||!songSaveTimer)return;
  clearTimeout(songSaveTimer);songSaveTimer=0;
  saveSongs();
}
function exportSongText(){
  const s=currentSong();
  if(!s||!s.lyrics.trim()){notify('Текст пока пуст');return}
  const name=(s.title||'Песня').replace(/[\\/:*?"<>|]+/g,'_').trim()||'Песня';
  const blob=new Blob([(s.title?s.title+'\n\n':'')+s.lyrics],{type:'text/plain;charset=utf-8'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url;a.download=name+'.txt';
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  notify('Файл подготовлен');
}
function queueSongSave(){
  setSongStatus('Сохраняю…');
  clearTimeout(songSaveTimer);
  songSaveTimer=setTimeout(()=>setSongStatus(saveSongs()?'Сохранено':'Не сохранено'),400);
}
function currentSong(){return state.songs.find(s=>s.id===state.songId)||null}
function songStats(text){
  const str=String(text??'');
  const lines=str.split('\n').filter(l=>l.trim()).length;
  const words=(str.match(/[\p{L}\p{N}'’-]+/gu)||[]).length;
  return{lines,words};
}
function statsText(text){
  const {lines,words}=songStats(text);
  return `${lines} ${plural(lines,'строка','строки','строк')} · ${words} ${plural(words,'слово','слова','слов')}`;
}
function createSong(){
  const now=Date.now();
  const s={id:makeId(),title:'',beatId:null,lyrics:'',createdAt:now,updatedAt:now};
  state.songs.unshift(s);
  saveSongs();
  navigate('song',{songId:s.id});
}
function deleteSong(id){
  const s=state.songs.find(x=>x.id===id);if(!s)return;
  if(!confirm(`Удалить песню «${s.title||'Без названия'}»? Бит останется в библиотеке.`))return;
  state.songs=state.songs.filter(x=>x.id!==id);
  saveSongs();
  navigate('songs');
  notify('Песня удалена');
}
function onSongField(el){
  const s=currentSong();if(!s)return;
  const f=el.dataset.songField;
  if(f==='beat'){
    s.beatId=el.value||null;s.updatedAt=Date.now();
    saveSongs();renderView();
    return;
  }
  if(f==='title')s.title=el.value.slice(0,120);
  if(f==='lyrics'){
    s.lyrics=el.value;
    const st=$('songStats');if(st)st.textContent=statsText(s.lyrics);
  }
  s.updatedAt=Date.now();
  queueSongSave();
}
function updateSongUI(){
  const btn=$('songBeatPlay');if(!btn)return;
  const s=currentSong();
  const beat=s&&s.beatId?getTrack(s.beatId):null;
  const playing=!!beat&&state.currentId===beat.id&&!audio.paused;
  btn.innerHTML=(playing?ICON.pause:ICON.play)+`<span>${playing?'Пауза':'Слушать бит'}</span>`;
  btn.disabled=!beat;
  const loop=$('songLoop');if(loop)loop.classList.toggle('is-on',state.repeat===1);
}
function playSongBeat(){
  const s=currentSong();if(!s)return;
  const beat=s.beatId?getTrack(s.beatId):null;
  if(!beat){notify('Сначала выбери или загрузи бит');return}
  if(state.currentId===beat.id){togglePlay();return}
  playContext([beat.id],{type:'list',name:'Бит: '+(s.title||'песня'),startId:beat.id});
}
function toggleSongLoop(){
  state.repeat=state.repeat===1?0:1;
  notify(state.repeat===1?'Бит будет повторяться':'Повтор выключен');
  updatePlayerUI();
}
async function onBeatFile(file){
  const s=currentSong();
  if(!s||!file)return;
  const added=await importFiles([file]);
  if(!added.length)return;
  s.beatId=added[0].id;s.updatedAt=Date.now();
  saveSongs();
  renderView();
  notify('Бит добавлен к песне');
}
async function copySongLyrics(){
  const s=currentSong();
  if(!s||!s.lyrics.trim()){notify('Текст пока пуст');return}
  try{await navigator.clipboard.writeText(s.lyrics);notify('Текст скопирован')}
  catch{notify('Не удалось скопировать')}
}

function renderView(resetScroll=false){
  const v=$('view');
  const main=$('main');
  main.classList.toggle('is-home',state.page==='home');
  if(resetScroll)main.scrollTop=0;
  if(!state.ready&&!state.dbError){
    v.innerHTML=loadingBlock();
  }else{
    switch(state.page){
      case'library':v.innerHTML=renderLibrary();break;
      case'favorites':v.innerHTML=renderFavorites();break;
      case'playlists':v.innerHTML=renderPlaylists();break;
      case'playlist':v.innerHTML=renderPlaylistPage();break;
      case'search':v.innerHTML=renderSearch();break;
       case'artist':v.innerHTML=renderArtist();break;
      case'queue':v.innerHTML=renderQueue();break;
      case'songs':v.innerHTML=renderSongs();break;
      case'song':v.innerHTML=renderSongEditor();break;
      default:v.innerHTML=renderHome();
    }
  }
  updateNav();
  $('libraryCount').textContent=trackWord(state.tracks.length);
  if(state.page==='search')renderHitmozResults();
  bindDropZone();
  const back=$('backBtn'),fwd=$('forwardBtn');
  if(back)back.disabled=state.stackPos<=0;
  if(fwd)fwd.disabled=state.stackPos>=state.stack.length-1;
  updatePlayerUI();
}
function updateNav(){
  const active={playlist:'playlists',song:'songs'}[state.page]||state.page;
  document.querySelectorAll('[data-action="nav"]').forEach(b=>{
    const on=b.dataset.page===active;
    b.classList.toggle('active',on);
    if(b.classList.contains('nav-btn'))b.setAttribute('aria-current',on?'page':'false');
  });
}
function bindDropZone(){
  const dz=$('dropZone');if(!dz)return;
  dz.addEventListener('dragover',e=>{e.preventDefault();dz.classList.add('drag')});
  dz.addEventListener('dragleave',()=>dz.classList.remove('drag'));
  dz.addEventListener('drop',e=>{
    e.preventDefault();dz.classList.remove('drag');
    if(e.dataTransfer)importFiles([...e.dataTransfer.files]);
  });
}

/* ================= navigation ================= */
function navigate(page,{playlistId=null,songId=null,push=true}={}){
  flushSongSave();
  state.page=page;state.playlistId=playlistId;state.songId=songId;
  if(push){
    state.stack=state.stack.slice(0,state.stackPos+1);
    state.stack.push({page,playlistId,songId});
    state.stackPos=state.stack.length-1;
  }
  closeSidebar();
  renderView(true);
}
function goStack(delta){
  const pos=state.stackPos+delta;
  if(pos<0||pos>=state.stack.length)return;
  flushSongSave();
  state.stackPos=pos;
  const e=state.stack[pos];
  state.page=e.page;state.playlistId=e.playlistId;state.songId=e.songId??null;
  renderView(true);
}
function openSidebar(by='click'){appEl.classList.add('sidebar-open');sidebarByHover=by==='hover'}
function closeSidebar(){appEl.classList.remove('sidebar-open');sidebarByHover=false}

/* ================= modals ================= */
let lastFocus=null;
function openModal(html){
  lastFocus=document.activeElement;
  $('modal').innerHTML=html;
  $('modalBack').classList.add('show');
  const f=$('modal').querySelector('input,button.btn-primary,button');
  if(f)f.focus();
}
function closeModal(){
  $('modalBack').classList.remove('show');
  $('modal').innerHTML='';
  if(lastFocus&&lastFocus.focus)lastFocus.focus();
  lastFocus=null;
}
function openEditTrack(id){
  const t=state.byId.get(id);if(!t)return;
  openModal(`
    <form data-form="edit-track" data-id="${esc(id)}">
      <h3>Информация о треке</h3>
      <label>Название<input name="title" value="${esc(t.title)}" required maxlength="200"></label>
      <label>Исполнитель<input name="artist" value="${esc(t.artist||'')}" maxlength="200"></label>
      <label>Альбом<input name="album" value="${esc(t.album||'')}" placeholder="Оставь пустым, если это сингл" maxlength="200"></label>
      <label>Обложка (URL изображения)<input name="cover" type="url" value="${esc(t.cover||'')}" placeholder="https://..."></label>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost btn-danger" data-action="delete-track" data-id="${esc(id)}">Удалить</button>
        <span class="spacer"></span>
        <button type="button" class="btn btn-ghost" data-action="modal-close">Отмена</button>
        <button class="btn btn-primary" type="submit">Сохранить</button>
      </div>
    </form>`);
}
async function saveTrackEdit(form){
  const id=form.dataset.id;
  const t=state.byId.get(id);
  if(!t){closeModal();return}
  const fd=new FormData(form);
  const title=String(fd.get('title')||'').trim();
  if(!title){notify('Укажи название трека');return}
  const updated={...t,title,
    artist:String(fd.get('artist')||'').trim(),
    album:String(fd.get('album')||'').trim(),
    cover:String(fd.get('cover')||'').trim()};
  try{await dbWrite([{put:updated}])}
  catch(err){console.warn(err);notify('Не удалось сохранить изменения');return}
  replaceTrack(updated);
  closeModal();renderView();notify('Изменения сохранены');
}
async function deleteTrack(id){
  const t=state.byId.get(id);if(!t)return;
  if(!confirm(`Удалить «${t.title}» из библиотеки?`))return;
  try{await dbWrite([{del:id}])}
  catch(err){console.warn(err);notify('Не удалось удалить трек');return}

  if(state.currentId===id){
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    audio.dataset.trackId='';
    state.currentId=null;
  }
  revokeUrl(id);
  setTracks(state.tracks.filter(x=>x.id!==id));
  state.playlists.forEach(p=>{p.ids=p.ids.filter(x=>x!==id)});
  savePlaylists();

  const qi=state.queue.indexOf(id);
  if(qi>=0){
    state.queue.splice(qi,1);
    if(qi<state.queueIndex)state.queueIndex--;
    else if(qi===state.queueIndex)state.queueIndex=Math.min(state.queueIndex,state.queue.length-1);
  }
  if(state.session){
    state.session.ids=(state.session.ids||[]).filter(x=>x!==id);
    if(state.session.currentId===id){state.session.currentId=null;state.session.currentTime=0}
    saveSessionNow();
  }
  closeModal();
  renderView();
  notify('Трек удалён');
}
async function toggleFavorite(id){
  const t=state.byId.get(id);if(!t)return;
  const updated={...t,favorite:!t.favorite};
  try{await dbWrite([{put:updated}])}
  catch(err){console.warn(err);notify('Не удалось обновить избранное');return}
  replaceTrack(updated);
  renderView();
}
function openNewPlaylist(){
  openModal(`
    <form data-form="new-playlist">
      <h3>Новый плейлист</h3>
      <label>Название<input name="name" maxlength="60" required placeholder="Например, NIGHT DRIVE" autocomplete="off"></label>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" data-action="modal-close">Отмена</button>
        <button class="btn btn-primary" type="submit">Создать</button>
      </div>
    </form>`);
}
function openRenamePlaylist(el){
  const p=state.playlists.find(x=>x.id===el.dataset.id);if(!p)return;
  openModal(`
    <form data-form="rename-playlist" data-id="${esc(p.id)}">
      <h3>Переименовать плейлист</h3>
      <label>Название<input name="name" maxlength="60" required value="${esc(p.name)}" autocomplete="off"></label>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" data-action="modal-close">Отмена</button>
        <button class="btn btn-primary" type="submit">Сохранить</button>
      </div>
    </form>`);
}
function deletePlaylist(el){
  const p=state.playlists.find(x=>x.id===el.dataset.id);if(!p)return;
  if(!confirm(`Удалить плейлист «${p.name}»? Треки останутся в библиотеке.`))return;
  state.playlists=state.playlists.filter(x=>x.id!==p.id);
  savePlaylists();
  navigate('playlists');
  notify('Плейлист удалён');
}
function openAddToPlaylist(el){
  const p=state.playlists.find(x=>x.id===el.dataset.id);if(!p)return;
  const avail=libraryOrder().filter(t=>!p.ids.includes(t.id));
  if(!avail.length){notify(state.tracks.length?'Все треки уже в плейлисте':'В библиотеке пока нет треков');return}
  openModal(`
    <form data-form="add-to-playlist" data-id="${esc(p.id)}">
      <h3>Добавить треки</h3>
      <div class="check-list">${avail.map(t=>`
        <label class="check-row">
          <input type="checkbox" name="ids" value="${esc(t.id)}">
          <span class="ck-title">${esc(t.title)}</span>
          <span class="muted small">${esc(t.artist||'')}</span>
        </label>`).join('')}</div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" data-action="modal-close">Отмена</button>
        <button class="btn btn-primary" type="submit">Добавить</button>
      </div>
    </form>`);
}
function playPlaylist(el){
  const p=state.playlists.find(x=>x.id===el.dataset.id);if(!p)return;
  const ids=p.ids.filter(id=>getTrack(id));
  if(!ids.length){notify('Плейлист пуст');return}
  playContext(ids,{type:'list',name:p.name});
}
function removeFromPlaylist(el){
  const p=state.playlists.find(x=>x.id===el.dataset.pid);if(!p)return;
  p.ids=p.ids.filter(x=>x!==el.dataset.id);
  savePlaylists();
  renderView();
  notify('Трек убран из плейлиста');
}

/* ================= import & URLs ================= */
async function importFiles(files){
  const audioFiles=files.filter(isAudioFile);
  if(!audioFiles.length){notify('Аудиофайлы не найдены');return []}
  const base=Date.now();
  const added=audioFiles.map((f,i)=>({
    id:makeId(),title:f.name.replace(/\.[^.]+$/,'')||'Без названия',artist:'',album:'',
    duration:0,source:'local',blob:f,cover:'',favorite:false,addedAt:base+i,
  }));
  try{await dbWrite(added.map(t=>({put:t})))}
  catch(err){console.warn(err);notify('Не удалось сохранить файлы — возможно, закончилось место');return []}
  setTracks([...state.tracks,...added]);
  renderView();
  notify(`Добавлено треков: ${added.length}`);
  return added;
}
/* ================= event handling ================= */
const actions={
  'nav':el=>navigate(el.dataset.page),
  'menu':()=>appEl.classList.contains('sidebar-open')?closeSidebar():openSidebar('click'),
  'menu-close':()=>closeSidebar(),
  'back':()=>goStack(-1),
  'forward':()=>goStack(1),
  'toggle':()=>togglePlay(),
  'prev':()=>prev(),
  'next':()=>next(),
  'shuffle':()=>toggleShuffle(),
  'repeat':()=>toggleRepeat(),
  'home-play':()=>homePlay(),
  'like-current':()=>{if(state.currentId)toggleHitmozFavorite(state.currentId)},
    'home-like':()=>{if(state.currentId)toggleHitmozFavorite(state.currentId)},
  'import':()=>$('fileInput').click(),
  'import-folder':()=>$('folderInput').click(),
  'new-playlist':()=>openNewPlaylist(),
  'open-playlist':el=>navigate('playlist',{playlistId:el.dataset.id}),
  'rename-playlist':el=>openRenamePlaylist(el),
  'delete-playlist':el=>deletePlaylist(el),
  'add-to-playlist':el=>openAddToPlaylist(el),
  'playlist-play':el=>playPlaylist(el),
  'playlist-remove':el=>removeFromPlaylist(el),
  'fav':el=>toggleFavorite(el.dataset.id),
  'edit-track':el=>openEditTrack(el.dataset.id),
  'delete-track':el=>deleteTrack(el.dataset.id),
  'clear-queue':()=>clearQueue(),
    'hitmoz-favorite':el=>toggleHitmozFavorite(el.dataset.id),
  'hitmoz-retry':()=>hitmozSearchRun(hitmoz.query),
   'open-artist':el=>{currentArtistProfile=el.dataset.artist||'Неизвестный исполнитель';navigate('artist')},
   'artist-play':el=>playHitmozResult(el.dataset.id),
   'genius-play':el=>playGeniusSong(Number(el.dataset.index)),
      'modal-close':()=>closeModal(),
  'new-song':()=>createSong(),
  'open-song':el=>navigate('song',{songId:el.dataset.id}),
  'delete-song':el=>deleteSong(el.dataset.id),
  'song-beat-play':()=>playSongBeat(),
  'song-loop':()=>toggleSongLoop(),
  'song-beat-upload':()=>$('beatInput').click(),
  'song-copy':()=>copySongLyrics(),
  'song-export':()=>exportSongText(),
};

function onClick(e){
  if(e.target===$('modalBack')){closeModal();return}
  const el=e.target.closest('[data-action]');
  if(el){
    const fn=actions[el.dataset.action];
    if(fn)fn(el,e);
    return;
  }
  const hr=e.target.closest('[data-hrow]');if(hr){playHitmozResult(hr.dataset.hrow);return}
  const zr=e.target.closest('[data-zrow]');
  if(zr){playZaycevResult(Number(zr.dataset.zrow));return}
  const row=e.target.closest('[data-row]');
  if(row)playRow(row.dataset.row);
}

const formHandlers={
          'edit-track':f=>saveTrackEdit(f),
  'new-playlist':f=>{
    const name=String(new FormData(f).get('name')||'').trim();
    if(!name){notify('Укажи название');return}
    state.playlists.push({id:makeId(),name,ids:[]});
    savePlaylists();closeModal();navigate('playlists');
    notify('Плейлист создан');
  },
  'rename-playlist':f=>{
    const p=state.playlists.find(x=>x.id===f.dataset.id);
    const name=String(new FormData(f).get('name')||'').trim();
    if(!p)return closeModal();
    if(!name){notify('Укажи название');return}
    p.name=name;savePlaylists();closeModal();renderView();
    notify('Плейлист переименован');
  },
  'add-to-playlist':f=>{
    const p=state.playlists.find(x=>x.id===f.dataset.id);
    if(!p)return closeModal();
    const ids=new FormData(f).getAll('ids').map(String);
    if(!ids.length){notify('Выбери хотя бы один трек');return}
    p.ids=[...new Set([...p.ids,...ids])];
    savePlaylists();closeModal();renderView();
    notify('Треки добавлены');
  },
};

function onSubmit(e){
  const f=e.target;
  const kind=f.dataset&&f.dataset.form;
  if(!kind)return;
  e.preventDefault();
  const fn=formHandlers[kind];
  if(fn)fn(f);
}

function onInput(e){
  const t=e.target;
  if(t.dataset&&t.dataset.songField){onSongField(t);return}
  if(t.id==='search'){hitmoz.query=t.value;if(state.page!=='search')navigate('search');clearTimeout(hitmoz.timer);hitmoz.timer=setTimeout(()=>hitmozSearchRun(t.value),400);return}
  if(t.id==='seek'||t.id==='homeSeek'){
    if(Number.isFinite(audio.duration)&&audio.duration>0)audio.currentTime=audio.duration*Number(t.value)/1000;
    updateProgress();
    return;
  }
  if(t.id==='volume'){
    audio.volume=Number(t.value);
    localStorage.setItem(KEY.volume,String(audio.volume));
  }
}

function onKeydown(e){
  if(e.key==='Enter'&&e.target.id==='search'){e.preventDefault();clearTimeout(hitmoz.timer);hitmozSearchRun(e.target.value);return}
  if(e.key==='Escape'){
    if($('modalBack').classList.contains('show')){closeModal();return}
    if(appEl.classList.contains('sidebar-open')){closeSidebar();return}
    return;
  }
  if($('modalBack').classList.contains('show'))return;
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  const tag=e.target.tagName||'';
  if(/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(tag)||e.target.isContentEditable)return;
  switch(e.code){
    case'Space':e.preventDefault();togglePlay();break;
    case'ArrowRight':e.preventDefault();if(e.shiftKey)next();else seekBy(5);break;
    case'ArrowLeft':e.preventDefault();if(e.shiftKey)prev();else seekBy(-5);break;
  }
}

/* ================= init ================= */
function bindGlobalEvents(){
  document.addEventListener('click',onClick);
  document.addEventListener('submit',onSubmit);
  document.addEventListener('input',onInput);
  document.addEventListener('keydown',onKeydown);
  document.addEventListener('error',e=>{
    if(e.target instanceof HTMLImageElement){
      const fb=document.createElement('span');
      fb.className='fb';fb.innerHTML=ICON.music;
      e.target.replaceWith(fb);
    }
  },true);
  // stop the browser from opening dropped files outside the drop zone
  window.addEventListener('dragover',e=>e.preventDefault());
  window.addEventListener('drop',e=>{if(!e.target.closest?.('#dropZone'))e.preventDefault()});

  $('fileInput').addEventListener('change',e=>{importFiles([...e.target.files]);e.target.value=''});
  $('folderInput').addEventListener('change',e=>{importFiles([...e.target.files]);e.target.value=''});
  $('beatInput').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';onBeatFile(f)});

  // hover-to-open sidebar on desktop (edge of the screen)
  document.addEventListener('mousemove',e=>{
    if(!hoverCapable||window.innerWidth<=720)return;
    const open=appEl.classList.contains('sidebar-open');
    if(!open&&e.clientX<12)openSidebar('hover');
    else if(open&&sidebarByHover&&e.clientX>SIDEBAR_W+40)closeSidebar();
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape')closeSidebar()},true);

  audio.addEventListener('timeupdate',()=>{
    updateProgress();
    if(!audio.paused)scheduleSessionSave();
  });
  audio.addEventListener('loadedmetadata',()=>{
    const id=audio.dataset.trackId;
    const t=id?getTrack(id):null;
    if(t&&Number.isFinite(audio.duration)&&audio.duration>0&&Math.round(t.duration||0)!==Math.round(audio.duration)){
      t.duration=audio.duration;
      if(state.byId.has(t.id))dbWrite([{put:t}]).catch(console.warn);
    }
    updateProgress();
  });
  audio.addEventListener('play',()=>{updatePlayerUI();scheduleSessionSave()});
  audio.addEventListener('pause',()=>{updatePlayerUI();saveSessionNow()});
  audio.addEventListener('ended',()=>{
    if(state.repeat===1){audio.currentTime=0;audio.play().catch(()=>{})}
    else next();
  });
  audio.addEventListener('error',()=>{
    if(!audio.getAttribute('src'))return;
    notify('Не удалось загрузить аудио');
    updatePlayerUI();
  });

  if('mediaSession' in navigator){
    const h=(a,fn)=>{try{navigator.mediaSession.setActionHandler(a,fn)}catch{}};
    h('play',()=>togglePlay());h('pause',()=>togglePlay());
    h('previoustrack',()=>prev());h('nexttrack',()=>next());
  }

  window.addEventListener('pagehide',()=>{
    if(state.session)saveSessionNow();
    if(songsReady){clearTimeout(songSaveTimer);saveSongs()}
  });
  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState==='hidden'){
      if(state.session)saveSessionNow();
      if(songsReady){clearTimeout(songSaveTimer);saveSongs()}
    }
  });
}

async function init(){
  bindGlobalEvents();
  try{
    state.db=await openDB();
    loadLocal();loadSongs();
    await loadLibrary();
    cloudFiles=await import('../../shared/cloud.js?v=0.1.8');
    await cloudFiles.connectCloud({
      appId:'music',
      storageKeys:['mm_playlists','mm_history','mm_last_session','mm_volume','mm_songs'],
      exportExtra:exportCloudLibrary,
      importExtra:importCloudLibrary,
      extraEventName:'mm-db-change',
      onStatus:message=>{let el=$('mmCloudStatus');if(!el){el=document.createElement('span');el.id='mmCloudStatus';el.className='app-version';document.querySelector('.side-foot')?.append(el)}el.textContent=message;}
    });
    loadLocal();loadSongs();await loadLibrary();
    state.ready=true;
  }catch(err){
    console.error(err);
    if(!state.db){state.dbError=true;state.ready=true;notify('Хранилище недоступно — библиотека не сохранится между сессиями')}
    else notify('Matthew Cloud: '+(err.message||'ошибка синхронизации'));
  }
  state.ready=true;renderView();
  if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
}

init();
})();
