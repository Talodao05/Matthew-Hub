'use strict';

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
