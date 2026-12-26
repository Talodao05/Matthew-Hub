(() => {
  const canvas = document.getElementById('world');
  const ctx = canvas.getContext('2d');
  const $ = id => document.getElementById(id);
  let w=0,h=0,dpr=1,last=0,paused=false,toastTimer=0;
  const world={width:2400,height:1800};
  const player={x:1200,y:900,r:15,hp:100,maxHp:100,mana:40,maxMana:40,xp:0,level:1,speed:205,attackCd:0,skillCd:0,invuln:0,facing:0};
  const keys=new Set(), enemies=[],particles=[],drops=[];
  let kills=0, joystick={x:0,y:0,active:false}, camera={x:0,y:0};
  const rand=(a,b)=>a+Math.random()*(b-a);
  function resize(){dpr=Math.min(devicePixelRatio||1,2);w=innerWidth;h=innerHeight;canvas.width=Math.floor(w*dpr);canvas.height=Math.floor(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0)}
  addEventListener('resize',resize);resize();
  function spawn(x=rand(150,world.width-150),y=rand(150,world.height-150)){enemies.push({x,y,r:rand(12,17),hp:35,maxHp:35,speed:rand(48,72),hit:0,attack:rand(.4,1.2),seed:rand(0,10)})}
  for(let i=0;i<13;i++)spawn();
  function say(t){const el=$('toast');el.textContent=t;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),1700)}
  function updateHud(){
    $('level').textContent=player.level;$('hp-label').textContent=Math.ceil(player.hp)+' / '+player.maxHp;$('mana-label').textContent=Math.ceil(player.mana)+' / '+player.maxMana;
    $('hp-bar').style.width=(player.hp/player.maxHp*100)+'%';$('mana-bar').style.width=(player.mana/player.maxMana*100)+'%';$('orb-hp').textContent=Math.ceil(player.hp);$('orb-mana').textContent=Math.ceil(player.mana);
    const need=player.level*65;$('xp-bar').style.width=(player.xp/need*100)+'%';$('xp-label').textContent=Math.floor(player.xp/need*100)+'%';$('kills').textContent=kills;
  }
  function burst(x,y,color,n=8){for(let i=0;i<n;i++)particles.push({x,y,vx:rand(-100,100),vy:rand(-100,100),life:rand(.2,.55),max:.55,color})}
  function gainXp(n){player.xp+=n;const need=player.level*65;if(player.xp>=need){player.xp-=need;player.level++;player.maxHp+=12;player.hp=player.maxHp;player.maxMana+=5;player.mana=player.maxMana;$('levelup').classList.remove('hidden');}updateHud()}
  function attack(power=1,range=74,cost=0){
    if(paused)return;if(cost&&player.mana<cost){say('Недостаточно маны');return}
    if(cost)player.mana-=cost;
    let hit=0;for(const e of enemies){const dx=e.x-player.x,dy=e.y-player.y,d=Math.hypot(dx,dy),a=Math.atan2(dy,dx);let da=Math.atan2(Math.sin(a-player.facing),Math.cos(a-player.facing));if(d<range+e.r&&Math.abs(da)<1.25){e.hp-=power*28;e.hit=.18;burst(e.x,e.y,'#d8b77d',5);hit++;if(e.hp<=0){kills++;gainXp(18);if(Math.random()<.3)drops.push({x:e.x,y:e.y,life:18});burst(e.x,e.y,'#a84d42',15)}}}
    for(let i=enemies.length-1;i>=0;i--)if(enemies[i].hp<=0)enemies.splice(i,1);
    if(hit===0)burst(player.x+Math.cos(player.facing)*35,player.y+Math.sin(player.facing)*35,'#d7c08e',3);
    updateHud();
  }
  function useSkill(){if(player.skillCd>0||paused)return;if(player.mana<12){say('Недостаточно маны');return}player.mana-=12;player.skillCd=3.2;for(const e of enemies){if(Math.hypot(e.x-player.x,e.y-player.y)<125){e.hp-=48;burst(e.x,e.y,'#d9b36c',10)}}for(let i=enemies.length-1;i>=0;i--)if(enemies[i].hp<=0){const e=enemies.splice(i,1)[0];kills++;gainXp(18);if(Math.random()<.3)drops.push({x:e.x,y:e.y,life:18})}burst(player.x,player.y,'#d7b66e',28);say('ВИХРЬ ПЕПЛА');updateHud()}
  function potion(){if(player.hp>=player.maxHp){say('Жизнь уже полная');return}player.hp=Math.min(player.maxHp,player.hp+45);say('Зелье восстановило 45 здоровья');updateHud()}
  function step(dt){
    if(paused)return;
    player.attackCd=Math.max(0,player.attackCd-dt);player.skillCd=Math.max(0,player.skillCd-dt);player.invuln=Math.max(0,player.invuln-dt);
    let x=(keys.has('d')||keys.has('arrowright')?1:0)-(keys.has('a')||keys.has('arrowleft')?1:0)+joystick.x;
    let y=(keys.has('s')||keys.has('arrowdown')?1:0)-(keys.has('w')||keys.has('arrowup')?1:0)+joystick.y;
    const len=Math.hypot(x,y);if(len>1){x/=len;y/=len}
    if(len>.05){player.x+=x*player.speed*dt;player.y+=y*player.speed*dt;player.facing=Math.atan2(y,x)}
    player.x=Math.max(30,Math.min(world.width-30,player.x));player.y=Math.max(30,Math.min(world.height-30,player.y));
    for(const e of enemies){const dx=player.x-e.x,dy=player.y-e.y,d=Math.hypot(dx,dy)||1;if(d>26){e.x+=dx/d*e.speed*dt;e.y+=dy/d*e.speed*dt}e.attack-=dt;e.hit=Math.max(0,e.hit-dt);if(d<31&&e.attack<=0&&player.invuln<=0){player.hp=Math.max(0,player.hp-7);player.invuln=.65;e.attack=1.1;burst(player.x,player.y,'#bd5148',5);updateHud();if(player.hp<=0){player.hp=player.maxHp;player.x=1200;player.y=900;kills=Math.max(0,kills-1);say('Ты пал. Пепел возвращает тебя к началу.');updateHud()}}}
    for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt}for(let i=particles.length-1;i>=0;i--)if(particles[i].life<=0)particles.splice(i,1);
    for(const d of drops){d.life-=dt;if(Math.hypot(d.x-player.x,d.y-player.y)<30&&d.life>0){d.life=0;player.mana=Math.min(player.maxMana,player.mana+8);say('Найден осколок маны');updateHud()}}for(let i=drops.length-1;i>=0;i--)if(drops[i].life<=0)drops.splice(i,1);
    if(enemies.length<13&&Math.random()<dt*.35)spawn();
    camera.x=Math.max(0,Math.min(world.width-w,player.x-w/2));camera.y=Math.max(0,Math.min(world.height-h,player.y-h/2));
  }
  function draw(){
    ctx.clearRect(0,0,w,h);ctx.save();ctx.translate(-camera.x,-camera.y);
    ctx.fillStyle='#242622';ctx.fillRect(0,0,world.width,world.height);
    // ashland ground texture
    for(let x=0;x<world.width;x+=90)for(let y=0;y<world.height;y+=90){const n=Math.sin(x*12.3+y*4.7)*.5+.5;ctx.fillStyle=n>.58?'#292a25':'#252722';ctx.fillRect(x+((y*7)%19),y+((x*3)%17),2,2)}
    ctx.strokeStyle='#34352e';ctx.lineWidth=2;for(let x=0;x<=world.width;x+=120){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,world.height);ctx.stroke()}for(let y=0;y<=world.height;y+=120){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(world.width,y);ctx.stroke()}
    // dead trees and stones
    for(let i=0;i<35;i++){let x=(i*317+83)%world.width,y=(i*193+121)%world.height;ctx.strokeStyle='#37332b';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(x,y+18);ctx.lineTo(x+Math.sin(i*8.1)*5,y-20);ctx.lineTo(x-17,y-34);ctx.moveTo(x,y-5);ctx.lineTo(x+18,y-24);ctx.stroke();ctx.fillStyle='#3c3b33';ctx.beginPath();ctx.ellipse(x+25,y+20,14,7,.3,0,Math.PI*2);ctx.fill()}
    for(const d of drops){ctx.fillStyle='#77b5d6';ctx.shadowColor='#6bb9ef';ctx.shadowBlur=14;ctx.beginPath();ctx.arc(d.x,d.y,5,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0}
    for(const e of enemies){ctx.fillStyle='#0008';ctx.beginPath();ctx.ellipse(e.x,e.y+9,e.r*1.1,e.r*.55,0,0,Math.PI*2);ctx.fill();ctx.fillStyle=e.hit>0?'#e2c18a':'#65594a';ctx.beginPath();ctx.arc(e.x,e.y,e.r,0,Math.PI*2);ctx.fill();ctx.fillStyle='#29221e';ctx.beginPath();ctx.arc(e.x-5,e.y-2,2,0,Math.PI*2);ctx.arc(e.x+5,e.y-2,2,0,Math.PI*2);ctx.fill();if(e.hp<e.maxHp){ctx.fillStyle='#151515';ctx.fillRect(e.x-15,e.y-e.r-9,30,3);ctx.fillStyle='#a64c42';ctx.fillRect(e.x-15,e.y-e.r-9,30*e.hp/e.maxHp,3)}}
    // player shadow and cloak
    ctx.fillStyle='#0009';ctx.beginPath();ctx.ellipse(player.x,player.y+11,17,8,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=player.invuln>0?'#e9c99b':'#a58a62';ctx.beginPath();ctx.arc(player.x,player.y,player.r,0,Math.PI*2);ctx.fill();ctx.fillStyle='#28282a';ctx.beginPath();ctx.moveTo(player.x-11,player.y+5);ctx.lineTo(player.x,player.y+22);ctx.lineTo(player.x+12,player.y+5);ctx.closePath();ctx.fill();ctx.strokeStyle='#d5bd8d';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(player.x,player.y);ctx.lineTo(player.x+Math.cos(player.facing)*24,player.y+Math.sin(player.facing)*24);ctx.stroke();
    for(const p of particles){ctx.globalAlpha=Math.max(0,p.life/p.max);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,2.5,0,Math.PI*2);ctx.fill()}ctx.globalAlpha=1;
    ctx.restore();
    // vignette
    const g=ctx.createRadialGradient(w/2,h/2,Math.min(w,h)*.2,w/2,h/2,Math.max(w,h)*.7);g.addColorStop(0,'transparent');g.addColorStop(1,'#05060899');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  }
  function loop(t){const dt=Math.min(.033,(t-last)/1000||0);last=t;step(dt);draw();requestAnimationFrame(loop)}requestAnimationFrame(loop);
  addEventListener('keydown',e=>{const k=e.key.toLowerCase();keys.add(k);if([' ','arrowup','arrowdown','arrowleft','arrowright'].includes(k))e.preventDefault();if(k===' '&&player.attackCd<=0){attack();player.attackCd=.42}if(k==='q')useSkill();if(k==='1')potion();if(k==='escape')togglePause()});
  addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
  canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'){const dx=e.clientX-w/2,dy=e.clientY-h/2;player.facing=Math.atan2(dy,dx);if(player.attackCd<=0){attack();player.attackCd=.42}}});
  $('attack').onclick=()=>{if(player.attackCd<=0){attack();player.attackCd=.42}};$('mobile-hit').onclick=()=>$('attack').click();$('skill-q').onclick=useSkill;$('mobile-skill').onclick=useSkill;$('skill-w').onclick=()=>say('Рывок появится в следующем обновлении');$('potion').onclick=potion;
  $('levelup-close').onclick=()=>$('levelup').classList.add('hidden');
  function togglePause(){paused=!paused;$('pause').classList.toggle('hidden',!paused)}$('pause-btn').onclick=togglePause;$('resume').onclick=togglePause;
  const joy=$('joystick');let joyPid=null;joy.addEventListener('pointerdown',e=>{joyPid=e.pointerId;joy.setPointerCapture(joyPid);joystick.active=true;moveJoy(e)});joy.addEventListener('pointermove',e=>{if(joyPid===e.pointerId)moveJoy(e)});function moveJoy(e){const r=joy.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2,dx=e.clientX-cx,dy=e.clientY-cy,len=Math.hypot(dx,dy),m=Math.min(1,len/37);joystick.x=len?dx/len*m:0;joystick.y=len?dy/len*m:0;joy.querySelector('i').style.transform='translate('+joystick.x*27+'px,'+joystick.y*27+'px)'}function endJoy(){joyPid=null;joystick.x=joystick.y=0;joy.querySelector('i').style.transform=''}joy.addEventListener('pointerup',endJoy);joy.addEventListener('pointercancel',endJoy);
  updateHud();say('Пепельная низина ждёт тебя');
})();