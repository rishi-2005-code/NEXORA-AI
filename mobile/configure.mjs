import {writeFileSync} from 'node:fs';
const url=new URL(process.env.VITE_NEXORA_ORIGIN||'');
if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||url.pathname!=='/'||url.hostname.endsWith('.base44.app')||url.hostname==='base44.app'||url.hostname==='base44.com'||url.hostname.endsWith('.base44.com'))throw Error('Use an independent HTTPS origin, without a path or credentials');
const appId=process.env.IOS_BUNDLE_ID||'com.nexora.ai';
if(!/^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(appId))throw Error('Invalid bundle ID');
writeFileSync('capacitor.config.json',JSON.stringify({appId,appName:'NEXORA AI',webDir:'mobile-dist'},null,2));
