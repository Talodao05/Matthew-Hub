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
