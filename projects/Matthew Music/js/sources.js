'use strict';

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
