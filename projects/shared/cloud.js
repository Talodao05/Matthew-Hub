import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm';

const URL='https://ysmkqidndlduvqvhgnik.supabase.co';
const KEY='sb_publishable_BzFU94yQeqqdFKEyV8PLlA_SvG_z58-';
const client=createClient(URL,KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
let cloudSignedIn=false;
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));

function mountDialog(){
 if(document.querySelector('#mcloud-back'))return;
 const style=document.createElement('style');
 style.textContent=`
 #mcloud-back{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:18px;background:#000b;backdrop-filter:blur(14px)}
 #mcloud-card{width:min(390px,100%);padding:24px;border-radius:18px;background:#17191d;color:#f2f3f5;border:1px solid #ffffff22;box-shadow:0 24px 80px #000b;font:14px/1.5 system-ui}
 #mcloud-card h2{font-size:20px;margin:0 0 7px}#mcloud-card p{font-size:12px;color:#a8adb6;margin:0 0 15px}
 #mcloud-card label{display:block;font-size:12px;margin:12px 0 5px;color:#ddd}
 #mcloud-card input{display:block;width:100%;box-sizing:border-box;padding:11px;border:1px solid #ffffff28;border-radius:9px;background:#0d0f12;color:#fff;font:inherit}
 #mcloud-card .mc-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:16px}
 #mcloud-card button{padding:10px;border-radius:9px;border:1px solid #ffffff2a;background:#30343b;color:#fff;font:600 13px system-ui;cursor:pointer}
 #mcloud-card button.primary{background:#e8e9ec;color:#15171a}
 #mcloud-msg{min-height:18px;margin:12px 0 0!important;color:#b5dc83!important}
 #mcloud-user{font-size:11px;color:#a8adb6;margin-top:12px;overflow-wrap:anywhere}
 #mcloud-logout{width:100%;margin-top:10px}
 #mcloud-back[hidden]{display:none}
 #mcloud-account{font:12px system-ui;padding:6px 10px;border:1px solid #ffffff28;border-radius:8px;background:#ffffff0c;color:inherit;cursor:pointer}
 `;
 document.head.append(style);
 const back=document.createElement('div');back.id='mcloud-back';
 back.innerHTML='<section id="mcloud-card"><h2>MATTHEW CLOUD</h2><p>Один аккаунт для всех приложений Matthew. Введи почту и пароль, чтобы синхронизировать сохранение.</p><label for="mcloud-email">Электронная почта</label><input id="mcloud-email" type="email" autocomplete="email" placeholder="you@example.com"><label for="mcloud-password">Пароль</label><input id="mcloud-password" type="password" autocomplete="current-password" placeholder="Минимум 8 символов"><div class="mc-actions"><button class="primary" id="mcloud-login">Войти</button><button id="mcloud-signup">Создать аккаунт</button></div><p id="mcloud-msg" aria-live="polite"></p><div id="mcloud-user"></div><button id="mcloud-logout" hidden>Выйти из аккаунта</button></section>';
 document.body.append(back);
 const account=document.createElement('button');account.id='mcloud-account';account.textContent='◉ Cloud';
 const header=document.querySelector('.topbar,header');
 if(header)header.append(account);else document.body.append(account);
 account.onclick=()=>{back.hidden=false;document.querySelector('#mcloud-logout').hidden=!cloudSignedIn;};
 document.querySelector('#mcloud-login').onclick=async()=>{
  const email=document.querySelector('#mcloud-email').value.trim(),password=document.querySelector('#mcloud-password').value;
  if(!email||!password){document.querySelector('#mcloud-msg').textContent='Введи почту и пароль.';return}
  setBusy(true);document.querySelector('#mcloud-msg').textContent='Входим…';
  const {error}=await client.auth.signInWithPassword({email,password});
  setBusy(false);if(error)document.querySelector('#mcloud-msg').textContent=error.message;
 };
 document.querySelector('#mcloud-signup').onclick=async()=>{
  const email=document.querySelector('#mcloud-email').value.trim(),password=document.querySelector('#mcloud-password').value;
  if(!email||!password){document.querySelector('#mcloud-msg').textContent='Введи почту и пароль.';return}
  if(password.length<8){document.querySelector('#mcloud-msg').textContent='Пароль должен быть не короче 8 символов.';return}
  setBusy(true);document.querySelector('#mcloud-msg').textContent='Создаю аккаунт…';
  const {data,error}=await client.auth.signUp({email,password});setBusy(false);
  if(error)document.querySelector('#mcloud-msg').textContent=error.message;
  else if(!data.session)document.querySelector('#mcloud-msg').textContent='Проверь почту: нужно подтвердить адрес, затем войти.';
 };
 document.querySelector('#mcloud-logout').onclick=async()=>{await client.auth.signOut();document.querySelector('#mcloud-msg').textContent='Ты вышел из аккаунта.';};
 function setBusy(value){['mcloud-login','mcloud-signup'].forEach(id=>document.getElementById(id).disabled=value)}
 return {back};
}

export async function uploadCloudFile(userId,appId,fileId,blob,contentType='application/octet-stream'){
 const path=String(userId)+'/'+String(appId)+'/'+String(fileId).replace(/[^a-zA-Z0-9_-]/g,'_');
 const {error}=await client.storage.from('matthew-cloud').upload(path,blob,{upsert:true,contentType,cacheControl:'3600'});
 if(error)throw error;
 return path;
}
export async function downloadCloudFile(path){
 const {data,error}=await client.storage.from('matthew-cloud').download(path);
 if(error)throw error;
 return data;
}

export async function connectCloud({appId,storageKeys,onStatus=()=>{},exportExtra=null,importExtra=null,extraEventName=null}){
 const {back}=mountDialog();
 const msg=document.querySelector('#mcloud-msg');
 const email=document.querySelector('#mcloud-email');
 const userLabel=document.querySelector('#mcloud-user');
 const logout=document.querySelector('#mcloud-logout');
 let user=null,updatedAt=0,pending=false,saveTimer=null,applying=false,readyResolve;
 const ready=new Promise(resolve=>readyResolve=resolve);
 const readLocal=()=>Object.fromEntries(storageKeys.map(k=>[k,localStorage.getItem(k)]).filter(([,v])=>v!==null));
 const writeLocal=values=>{
  applying=true;
  try{for(const key of storageKeys){if(typeof values?.[key]==='string')localStorage.setItem(key,values[key]);}}
  finally{applying=false}
 };
 async function save(){
  if(!user||!pending)return;
  pending=false;
  const stamp=new Date().toISOString();
  let extra;
  try{if(exportExtra)extra=await exportExtra(user);}
  catch(error){pending=true;onStatus('Ошибка подготовки данных для облака');console.error(error);return}
  const payload={schema:2,keys:readLocal()};
  if(extra!==undefined)payload.extra=extra;
  const {error}=await client.from('app_sync').upsert({user_id:user.id,app_id:appId,data:payload,updated_at:stamp},{onConflict:'user_id,app_id'});
  if(error){pending=true;onStatus('Ошибка облачного сохранения');console.error(error);return}
  updatedAt=Date.parse(stamp)||Date.now();onStatus('Облако синхронизировано');
 }
 function schedule(){
  if(applying||!user)return;
  pending=true;
  if(saveTimer)clearTimeout(saveTimer);
  saveTimer=setTimeout(()=>save().catch(console.error),900);
 }
 const original=Storage.prototype.setItem;
 if(!Storage.prototype.__mcloudWrapped){
  Storage.prototype.setItem=function(key,value){
   original.call(this,key,value);
   if(this===localStorage&&storageKeys.includes(String(key)))window.dispatchEvent(new Event('mcloud-local-change'));
  };
  Storage.prototype.__mcloudWrapped=true;
 }
 window.addEventListener('mcloud-local-change',schedule);
 if(extraEventName)window.addEventListener(extraEventName,schedule);
 async function applyRow(row,initial=false){
  writeLocal(row.data?.keys||{});
  if(importExtra&&row.data&&Object.prototype.hasOwnProperty.call(row.data,'extra')){
   applying=true;
   try{await importExtra(row.data.extra,user,{initial});}
   finally{applying=false}
  }else if(exportExtra){schedule()}
  updatedAt=Date.parse(row.updated_at)||0;
 }
 async function load(){
  const {data:row,error}=await client.from('app_sync').select('data,updated_at').eq('user_id',user.id).eq('app_id',appId).maybeSingle();
  if(error)throw error;
  if(row){await applyRow(row,true);onStatus('Облако загружено');}
  else{pending=true;await save();onStatus('Создана первая облачная копия');}
 }
 async function acceptSession(session){
  user=session?.user||null;
  cloudSignedIn=!!user;
  if(!user){userLabel.textContent='';logout.hidden=true;back.hidden=false;readyResolve(false);onStatus('Нужен вход в Matthew Cloud');return}
  email.value=user.email||'';userLabel.textContent='Аккаунт: '+(user.email||'');logout.hidden=false;back.hidden=true;
  try{await load();readyResolve(true)}catch(error){onStatus('Ошибка загрузки облака');msg.textContent=error.message;back.hidden=false;readyResolve(false);console.error(error)}
 }
 const {data:{session}}=await client.auth.getSession();
 if(session)await acceptSession(session);
 else await new Promise(resolve=>{
  const sub=client.auth.onAuthStateChange((_event,next)=>{
   if(next?.user){sub.data.subscription.unsubscribe();acceptSession(next).then(resolve)}
  });
  back.hidden=false;
 });
 if(!user)await ready;
 if(user){
  const {data:{subscription}}=client.auth.onAuthStateChange((_event,next)=>{
   if(!next?.user){user=null;cloudSignedIn=false;back.hidden=false;logout.hidden=true;onStatus('Вышел из Matthew Cloud')}
  });
  setInterval(async()=>{
   if(!user||pending||saveTimer||document.hidden)return;
   const {data:row,error}=await client.from('app_sync').select('data,updated_at').eq('user_id',user.id).eq('app_id',appId).maybeSingle();
   if(error||!row)return;
   const remote=Date.parse(row.updated_at)||0;
   if(remote>updatedAt){await applyRow(row);onStatus('Получены изменения с другого устройства');window.location.reload();}
  },30000);
 }
 return {user,signOut:()=>client.auth.signOut(),ready};
}
