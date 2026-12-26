'use strict';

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
  'analyze-track':el=>analyzeOne(el.dataset.id),
  'analyze-library':()=>analyzeLibrary(),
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
  'song-beat-analyze':()=>analyzeSongBeat(),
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
  if(['bpmMin','bpmMax','keyFilter','analysisStatusFilter'].includes(t.id)){refreshAnalysisResults();return}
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
