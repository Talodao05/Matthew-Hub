'use strict';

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
