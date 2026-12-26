'use strict';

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
          ${beat?'<div class="beat-analysis"><div><span class="muted small">BPM</span><strong>'+(beat.bpm||'—')+'</strong></div><div><span class="muted small">Тональность</span><strong>'+esc(beat.keyShort||'—')+'</strong></div></div>':''}
          ${beat&&!(beat.bpm&&beat.musicalKey)&&beat.source==='local'?'<button class="btn btn-ghost" style="width:100%;margin:8px 0" data-action="song-beat-analyze">Определить BPM и тональность</button>':''}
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
  const songId=s.id;
  const added=await importFiles([file]);
  if(!added.length)return;
  s.beatId=added[0].id;s.updatedAt=Date.now();
  saveSongs();
  renderView();
  notify('Бит добавлен. Определяю BPM и тональность…');
  try{
    const result=await analyzeTrack(added[0]);
    if(state.songId===songId)renderView();
    notify('Бит проанализирован: '+(result.bpm?result.bpm+' BPM':'BPM не определён')+' · '+(result.keyShort||'тональность не определена'));
  }catch(err){
    console.warn(err);
    if(state.songId===songId)renderView();
    notify('Бит загружен, но анализ не выполнен: '+(err.message||'ошибка'));
  }
}
async function analyzeSongBeat(){
  const s=currentSong(),beat=s?.beatId?getTrack(s.beatId):null;
  if(!beat)return;
  try{
    notify('Анализирую бит…');
    const result=await analyzeTrack(beat);
    renderView();
    notify('Результат: '+(result.bpm?result.bpm+' BPM':'BPM не определён')+' · '+(result.keyShort||'тональность не определена'));
  }catch(err){
    console.warn(err);
    notify(err.message||'Не удалось проанализировать бит');
  }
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
      case'analysis':v.innerHTML=renderAnalysis();break;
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
