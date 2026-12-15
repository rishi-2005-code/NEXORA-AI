import {phrases,destinations,resolveCommand,limitMessage} from '/accessibility/tools.mjs';
const $=id=>document.getElementById(id);
const audio=$('audio-status'),status=$('recognition-status'),lang=$('language'),message=$('message'),display=$('display'),caption=$('caption');
let active=null,epoch=0,listenTimer=null,audioEpoch=0;
function stopAudio(){audioEpoch++;window.speechSynthesis?.cancel();}
const say=(text,language='en-IN')=>{
 if(!('speechSynthesis' in window)){audio.textContent='Speech playback unavailable. Use your screen reader or the displayed text.';return;}
 const voice=speechSynthesis.getVoices().find(v=>v.localService===true&&v.lang.toLowerCase().split('-')[0]===language.split('-')[0]);
 if(!voice){audio.textContent='No compatible local voice available. Use your screen reader or the displayed text.';return;}
 stopListening();stopAudio();const attempt=audioEpoch;const utterance=new SpeechSynthesisUtterance(text);utterance.voice=voice;utterance.lang=language;utterance.onend=()=>{if(attempt===audioEpoch)audio.textContent='Audio finished.';};utterance.onerror=()=>{if(attempt===audioEpoch)audio.textContent='Audio stopped or unavailable.';};speechSynthesis.speak(utterance);audio.textContent='Reading aloud.';
};
for(const [id,cls] of [['contrast','high-contrast'],['large','large-text']])$(id).addEventListener('click',()=>{const on=document.documentElement.classList.toggle(cls);$(id).setAttribute('aria-pressed',String(on));});
$('read').addEventListener('click',()=>say('NEXORA Accessibility Centre. Indian Sign Language resources and interpreter directory. Two way communication board. Voice navigation with destination confirmation. Optional local speech to text. Screen reader and keyboard help.'));
$('stop-speech').addEventListener('click',()=>{stopAudio();audio.textContent='Audio stopped.';});
function show(text){const v=limitMessage(text);message.value=v;display.textContent=v||'Choose a phrase or type a message.';display.lang=lang.value;}
function renderPhrases(){$('phrases').replaceChildren();for(const p of phrases[lang.value]){const button=document.createElement('button');button.type='button';button.lang=lang.value;button.textContent=p;button.addEventListener('click',()=>show(p));$('phrases').append(button);}}
lang.addEventListener('change',()=>{stopAudio();show('');renderPhrases();audio.textContent='Message language changed.';});
// Do not let pending speech recognition overwrite text a user has begun editing.
for(const id of ['command','caption'])$(id).addEventListener('input',()=>{if(active||listenTimer!==null)stopListening();else epoch++;});renderPhrases();
$('show').addEventListener('click',()=>show(message.value));
$('speak-message').addEventListener('click',()=>{show(message.value);if(message.value)say(message.value,lang.value);});
$('clear').addEventListener('click',()=>{show('');stopAudio();audio.textContent='Message cleared.';message.focus();});
for(const d of destinations){const li=document.createElement('li'),link=document.createElement('a');link.href=d.href;link.textContent=d.label;li.append(link,document.createTextNode(' — say “'+d.command+'”'));$('destinations').append(li);}
function selectDestination(value){const found=resolveCommand(value),link=$('open-destination');link.hidden=!found;link.href=found?.href||'/app/';link.textContent=found?'Open '+found.label:'Open selected destination';$('command-result').textContent=found?'Destination selected: '+found.label+'. Activate the link to continue.':'Command not recognized. Choose a listed destination.';}
$('find-command').addEventListener('click',()=>selectDestination($('command').value));
$('command').addEventListener('input',()=>{$('open-destination').hidden=true;$('command-result').textContent='';});
$('command').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();selectDestination(e.currentTarget.value);}});
const ctor=()=>window.SpeechRecognition||window.webkitSpeechRecognition;
function localConstructor(){const C=ctor();if(!C||typeof C.available!=='function'||typeof C.install!=='function')return null;try{return 'processLocally' in new C()?C:null;}catch{return null;}}
const unavailable='On-device speech recognition is not supported here. No cloud fallback. Use the text controls or your device accessibility tools.';
const localOptions=()=>({langs:[$('recognition-language').value],processLocally:true});
async function check(install=false){const attempt=epoch,options=localOptions();const C=localConstructor();if(!C){status.textContent=unavailable;return;}try{const result=await C.available(options);if(attempt!==epoch||document.hidden)return;if(install&&result==='downloadable'){status.textContent='Downloading browser language pack…';const ok=await C.install(options);if(attempt!==epoch||document.hidden)return;status.textContent=ok?'Local language pack ready. Microphone is off.':'Language pack could not be installed.';}else status.textContent=result==='available'?'Local recognition ready. Microphone is off.':result==='downloadable'?'Language pack available to download.':result==='downloading'?'Language pack is downloading.':'Selected local language is unavailable.';}catch{if(attempt===epoch)status.textContent='Local speech support could not be checked. Microphone is off.';}}
function stopListening(){epoch++;if(listenTimer!==null){clearTimeout(listenTimer);listenTimer=null;}if(active){const r=active;active=null;r.onresult=null;r.onerror=null;r.onend=null;try{r.abort();}catch{}}status.textContent='Microphone off.';}
async function listen(mode){stopListening();stopAudio();const C=localConstructor();if(!C){status.textContent=unavailable;return;}const attempt=epoch,options=localOptions();try{const ready=await C.available(options);if(attempt!==epoch||document.hidden)return;if(ready!=='available'){status.textContent='Local language pack is not ready. Check support or download it first.';return;}const recognition=new C();recognition.processLocally=true;if(recognition.processLocally!==true){status.textContent=unavailable;return;}recognition.lang=options.langs[0];recognition.continuous=false;recognition.interimResults=false;recognition.maxAlternatives=1;active=recognition;recognition.onresult=e=>{if(active!==recognition)return;const text=limitMessage(e.results[0]?.[0]?.transcript||'');if(mode==='command'){$('command').value=Array.from(text).slice(0,80).join('');selectDestination($('command').value);}else caption.value=text;status.textContent='Phrase captured locally. Review the result.';};recognition.onerror=()=>{if(active===recognition){if(listenTimer!==null)clearTimeout(listenTimer);listenTimer=null;active=null;status.textContent='Recognition stopped or unavailable. Use text instead.';}};recognition.onend=()=>{if(active===recognition){if(listenTimer!==null)clearTimeout(listenTimer);listenTimer=null;active=null;status.textContent='Microphone off. Review the result.';}};recognition.start();if(active===recognition)listenTimer=setTimeout(()=>{if(active===recognition){stopListening();status.textContent='Listening timed out. Microphone off.';}},15000);status.textContent='Listening locally for one short phrase. Stop microphone at any time.';}catch{if(attempt===epoch){active=null;status.textContent='Microphone not available or permission denied. Use text instead.';}}}
$('check-local').addEventListener('click',()=>{stopListening();check();});
$('install-local').addEventListener('click',()=>{stopListening();check(true);});
$('listen-command').addEventListener('click',()=>listen('command'));
$('listen-caption').addEventListener('click',()=>listen('caption'));
$('stop-listening').addEventListener('click',stopListening);
$('recognition-language').addEventListener('change',stopListening);
$('use-caption').addEventListener('click',()=>{stopListening();stopAudio();const text=limitMessage(caption.value);if(!text){status.textContent='Enter or transcribe a phrase first.';caption.focus();return;}lang.value=$('recognition-language').value==='hi-IN'?'hi-IN':'en-IN';renderPhrases();show(text);status.textContent='Transcript copied to the communication board on this page only.';message.focus();});
$('clear-caption').addEventListener('click',()=>{stopListening();caption.value='';caption.focus();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopListening();stopAudio();}});
window.addEventListener('pagehide',()=>{stopListening();stopAudio();message.value='';caption.value='';$('command').value='';display.textContent='Choose a phrase or type a message.';$('open-destination').hidden=true;$('command-result').textContent='';});
