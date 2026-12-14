import {Browser} from '@capacitor/browser';
const origin=new URL(import.meta.env.VITE_NEXORA_ORIGIN);
const target=new URL('/app/',origin);
document.getElementById('open').addEventListener('click',async()=>{try{await Browser.open({url:target.href});}catch{document.getElementById('status').textContent='Unable to open NEXORA. Check the configured deployment and connection.';}});
