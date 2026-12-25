import { connectCloud } from '../../shared/cloud.js?v=0.1.3';

await connectCloud({
 appId:'ferm',
 storageKeys:['matthew-ferm-save-v1','matthew-ferm-save-backup-v1'],
 onStatus:message=>{const el=document.querySelector('#cloud-status');if(el)el.textContent=message;}
});
await import('./app.js?v=0.1.3');
