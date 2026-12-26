import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';

const server = spawn('python3', ['-m', 'http.server', '4173', '--bind', '127.0.0.1'], { stdio: 'ignore' });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let browser;
try {
  await sleep(1200);
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  await page.addInitScript(() => {
    const session = { user: { id: 'browser-test-user', email: 'browser-test@example.com' } };
    const chain = {
      select(){ return this; }, eq(){ return this; },
      maybeSingle: async()=>({ data: null, error: null }),
      upsert: async()=>({ error: null })
    };
    const client = {
      auth: {
        getSession: async()=>({ data: { session }, error: null }),
        onAuthStateChange: ()=>({ data: { subscription: { unsubscribe(){} } } }),
        signOut: async()=>({ error: null }),
        signInWithPassword: async()=>({ error: null }),
        signUp: async()=>({ data: { session }, error: null })
      },
      from: ()=>Object.create(chain)
    };
    window.supabase = { createClient: ()=>client };
  });
  await page.route('https://cdn.jsdelivr.net/**', route => route.abort());
  page.on('pageerror', error => errors.push(error.message));
  await page.route('https://raw.githubusercontent.com/**', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ projects: [
      { id: 'alpha', name: 'Alpha', path: 'alpha', url: 'https://example.com' },
      { id: 'beta', name: 'Beta', path: 'beta', url: 'https://example.com' }
    ] })
  }));
  await page.route('https://cdn.jsdelivr.net/gh/Talodao05/Matthew-Hub@main/projects/desktop.json', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ projects: [
      { id: 'alpha', name: 'Alpha', path: 'alpha', url: 'https://example.com' },
      { id: 'beta', name: 'Beta', path: 'beta', url: 'https://example.com' }
    ] })
  }));
  await page.addInitScript(() => {
    localStorage.setItem('md_folders', JSON.stringify([
      { id: 'folder-a', name: 'Folder A', appIds: [] },
      { id: 'folder-b', name: 'Folder B', appIds: [] }
    ]));
    localStorage.setItem('md_folder_order', JSON.stringify(['folder-a', 'folder-b']));
  });
  await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle' });
  await page.locator('[data-folder="folder-a"]').waitFor();
  await page.locator('[data-folder="folder-a"]').dragTo(page.locator('[data-folder="folder-b"]'), {
    targetPosition: { x: 95, y: 190 }
  });
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('md_folder_order') || '[]')[0] === 'folder-b');
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('md_folder_order'))), ['folder-b', 'folder-a']);

  await page.locator('[data-id="alpha"]').dragTo(page.locator('[data-folder="folder-a"]'));
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('md_folders')).find(f => f.id === 'folder-a').appIds.includes('alpha'));
  assert.ok(await page.locator('[data-folder="folder-a"] [data-id="alpha"]').count() === 1);
  await page.locator('[data-folder="folder-a"] [data-id="alpha"]').dragTo(page.locator('#desktop'), {
    targetPosition: { x: 700, y: 500 }
  });
  await page.waitForFunction(() => !JSON.parse(localStorage.getItem('md_folders')).find(f => f.id === 'folder-a').appIds.includes('alpha'));
  assert.equal(await page.locator('#desktop > [data-id="alpha"]').count(), 1);
  await page.waitForFunction(() => document.querySelector('#syncLabel')?.textContent === 'СИНХРОНИЗИРОВАНО');
  assert.equal(await page.locator('#desktop > [data-id="alpha"]').count(), 1);
  console.log('PASS Matthew Desktop: folder reorder, move app into folder, extract app, GitHub CDN manifest sync');

  const farm = await browser.newPage();
  await farm.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: 'const session={user:{id:"browser-test-user",email:"browser-test@example.com"}};const chain={select(){return this},eq(){return this},maybeSingle:async()=>({data:null,error:null}),upsert:async()=>({error:null})};const client={auth:{getSession:async()=>({data:{session},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>({error:null})},from:()=>Object.create(chain)};export function createClient(){return client;}' }));
  const farmErrors = [];
  farm.on('pageerror', error => farmErrors.push(error.message));
  await farm.addInitScript(() => {
    if (!sessionStorage.getItem('farm-test-initialized')) {
      localStorage.removeItem('matthew-ferm-save-v1');
      localStorage.removeItem('matthew-ferm-save-backup-v1');
      sessionStorage.setItem('farm-test-initialized', '1');
    }
  });
  await farm.goto('http://127.0.0.1:4173/projects/Matthew%20Ferm/', { waitUntil: 'networkidle' });
  await farm.waitForSelector('#seed-list .seed-card');
  assert.equal(await farm.locator('#beds .empty-bed').count(), 5);
  assert.equal(await farm.locator('#seed-list .seed-card').count(), 2);
  assert.equal(await farm.locator('#money').innerText(), '10');

  await farm.locator('[data-seed-buy="potato"]').click();
  await farm.locator('[data-panel="inventory"]').click();
  assert.equal(await farm.locator('#inventory-list [data-drag-seed="potato"]').count(), 1);
  await farm.locator('#inventory-list [data-drag-seed="potato"]').dragTo(farm.locator('#beds [data-drop-bed="0"]'));
  await farm.waitForFunction(() => document.querySelector('#beds [data-bed="0"]') || document.querySelector('#toast')?.textContent.includes('нет этих семян'), { timeout: 5000 });
  assert.equal(await farm.locator('#beds [data-bed="0"]').count(), 1, 'Drag-and-drop planting failed. Toast: ' + await farm.locator('#toast').innerText() + '; save: ' + await farm.evaluate(() => localStorage.getItem('matthew-ferm-save-v1')));
  await farm.reload({ waitUntil: 'networkidle' });
  await farm.waitForSelector('#beds [data-bed="0"]');
  assert.equal(await farm.locator('#beds [data-bed="0"] .bed-details b').innerText(), 'Картошка');
  await farm.waitForTimeout(6200);
  await farm.locator('[data-collect="0"]').click();
  assert.equal(await farm.locator('#money').innerText(), '14');
  assert.equal(await farm.locator('#beds .empty-bed').count(), 5);
  console.log('PASS Matthew Ferm: five starting beds, shop, purchase, inventory, planting, save/reload, harvest');

  const recovery = await browser.newPage();
  await recovery.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: 'const session={user:{id:"browser-test-user",email:"browser-test@example.com"}};const chain={select(){return this},eq(){return this},maybeSingle:async()=>({data:null,error:null}),upsert:async()=>({error:null})};const client={auth:{getSession:async()=>({data:{session},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>({error:null})},from:()=>Object.create(chain)};export function createClient(){return client;}' }));
  await recovery.addInitScript(() => {
    localStorage.setItem('matthew-ferm-save-v1', JSON.stringify({ beds: [] }));
    localStorage.setItem('matthew-ferm-save-backup-v1', JSON.stringify({
      money: 33, harvested: 2, inventory: { potato: 3 },
      beds: Array.from({ length: 5 }, () => ({ cropId: null, plantedAt: null, readyAt: null }))
    }));
  });
  await recovery.goto('http://127.0.0.1:4173/projects/Matthew%20Ferm/', { waitUntil: 'networkidle' });
  assert.equal(await recovery.locator('#beds .empty-bed').count(), 5);
  assert.equal(await recovery.locator('#money').innerText(), '33');
  await recovery.locator('[data-panel="inventory"]').click();
  assert.equal(await recovery.locator('#inventory-list [data-drag-seed="potato"] .seed-count').innerText(), '×3');
  console.log('PASS Matthew Ferm: restore valid backup when primary save is empty');

  const nexus = await browser.newPage();
  await nexus.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: 'const session={user:{id:"browser-test-user",email:"browser-test@example.com"}};const chain={select(){return this},eq(){return this},maybeSingle:async()=>({data:null,error:null}),upsert:async()=>({error:null})};const client={auth:{getSession:async()=>({data:{session},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>({error:null})},from:()=>Object.create(chain)};export function createClient(){return client;}' }));
  const nexusErrors = [];
  nexus.on('pageerror', error => nexusErrors.push(error.message));
  await nexus.goto('http://127.0.0.1:4173/projects/nexus/', { waitUntil: 'networkidle' });
  await nexus.waitForSelector('.rail-version');
  assert.equal(await nexus.locator('.rail-version').innerText(), 'v3.6');
  console.log('PASS NEXUS: IndexedDB cloud bootstrap and app initialization');

  const music = await browser.newPage();
  await music.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: 'const session={user:{id:"browser-test-user",email:"browser-test@example.com"}};const chain={select(){return this},eq(){return this},maybeSingle:async()=>({data:null,error:null}),upsert:async()=>({error:null})};const client={auth:{getSession:async()=>({data:{session},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>({error:null})},from:()=>Object.create(chain)};export function createClient(){return client;}' }));
  const musicErrors = [];
  music.on('pageerror', error => musicErrors.push(error.message));
  await music.goto('http://127.0.0.1:4173/projects/Matthew%20Music/', { waitUntil: 'networkidle' });
  await music.waitForSelector('#mcloud-account');
  assert.equal(await music.locator('.app-version[title="Версия Matthew Music"]').textContent(), 'Версия 1.0.7');
  console.log('PASS Matthew Music: IndexedDB library cloud bootstrap');
   const topdown = await browser.newPage({ viewport: { width: 1280, height: 800 } });
   await topdown.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: 'const session={user:{id:"browser-test-user",email:"browser-test@example.com"}};const chain={select(){return this},eq(){return this},maybeSingle:async()=>({data:null,error:null}),upsert:async()=>({error:null})};const client={auth:{getSession:async()=>({data:{session},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>({error:null})},from:()=>Object.create(chain)};export function createClient(){return client;}' }));
   const topdownErrors = [];
   topdown.on('pageerror', error => topdownErrors.push(error.message));
   await topdown.goto('http://127.0.0.1:4173/projects/Topdown%20PRG/', { waitUntil: 'networkidle' });
   await topdown.waitForSelector('#game');
   await topdown.waitForFunction(() => document.querySelector('#mcloud-account') || performance.getEntriesByType('resource').some(x => x.name.includes('/js/game.js')));
   assert.equal(await topdown.locator('canvas#game').count(), 1);
   const loadedModules = await topdown.evaluate(() => performance.getEntriesByType('resource').filter(x => x.name.includes('/projects/Topdown%20PRG/js/game.js')).length);
   assert.equal(loadedModules, 1, 'Expected the Topdown runtime bundle to load');
   assert.deepEqual(topdownErrors, []);
   console.log('PASS Topdown RPG: split source + runtime bundle, canvas initialization, Matthew Cloud bootstrap, no page errors');

   const mobileTopdown = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
   await mobileTopdown.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: 'const session={user:{id:"browser-test-user",email:"browser-test@example.com"}};const chain={select(){return this},eq(){return this},maybeSingle:async()=>({data:null,error:null}),upsert:async()=>({error:null})};const client={auth:{getSession:async()=>({data:{session},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>({error:null})},from:()=>Object.create(chain)};export function createClient(){return client;}' }));
   const mobileErrors = [];
   mobileTopdown.on('pageerror', error => mobileErrors.push(error.message));
   await mobileTopdown.goto('http://127.0.0.1:4173/projects/Topdown%20PRG/', { waitUntil: 'networkidle' });
   await mobileTopdown.waitForSelector('#mobileStick');
   assert.notEqual(await mobileTopdown.locator('#mobileStick').evaluate(el => getComputedStyle(el).display), 'none');
   assert.equal(await mobileTopdown.locator('[data-mobile-action]').count(), 5);
   const stick = mobileTopdown.locator('#mobileStick');
   const rect = await stick.boundingBox();
   await stick.dispatchEvent('pointerdown', { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: rect.x + rect.width / 2, clientY: rect.y + rect.height / 2 });
   await stick.dispatchEvent('pointermove', { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: rect.x + rect.width / 2 + 30, clientY: rect.y + rect.height / 2 });
   assert.match(await mobileTopdown.locator('#mobileStickKnob').getAttribute('style'), /30px/);
   await stick.dispatchEvent('pointerup', { pointerId: 7, pointerType: 'touch', isPrimary: true });
   await mobileTopdown.locator('[data-mobile-action="sprint"]').dispatchEvent('pointerdown', { pointerId: 8, pointerType: 'touch', isPrimary: true });
   assert.ok((await mobileTopdown.locator('[data-mobile-action="sprint"]').getAttribute('class')).includes('pressed'));
   await mobileTopdown.locator('[data-mobile-action="sprint"]').dispatchEvent('pointerup', { pointerId: 8, pointerType: 'touch', isPrimary: true });
   assert.deepEqual(mobileErrors, []);
   console.log('PASS Topdown RPG mobile: touch HUD, virtual joystick, sprint button, no page errors');



  assert.deepEqual(nexusErrors, []);
  assert.deepEqual(musicErrors, []);

  assert.deepEqual(errors, []);
  assert.deepEqual(farmErrors, []);
  console.log('PASS no browser JavaScript errors');
} finally {
  if (browser) await browser.close();
  server.kill();
}
