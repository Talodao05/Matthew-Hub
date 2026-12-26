'use strict';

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
