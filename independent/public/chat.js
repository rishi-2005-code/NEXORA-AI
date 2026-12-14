const $=id=>document.getElementById(id);
const status=text=>{$('status').textContent=text;};
const api=async(path,body)=>{
 const r=await fetch('/api/'+path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const data=await r.json();if(!r.ok)throw Error(data.error||'Request failed');return data;
};
let history=[],generation=0,busy=false;
const subject=new URLSearchParams(location.search).get('subject');
if(subject==='pet')$('subject').value='pet';
function reset(){generation++;history=[];$('messages').replaceChildren();$('message').value='';$('consent').checked=false;}
function line(label,text){const a=document.createElement('article'),h=document.createElement('strong'),p=document.createElement('p');h.textContent=label;p.textContent=text;p.style.whiteSpace='pre-wrap';a.append(h,p);$('messages').append(a);}
async function check(){await api('me');$('login').hidden=true;$('chat').hidden=false;}
$('signin').addEventListener('submit',async e=>{e.preventDefault();try{await api('login',Object.fromEntries(new FormData(e.target)));e.target.reset();await check();status('Signed in.');}catch(e){status(e.message);}});
$('signout').addEventListener('click',async()=>{try{await api('logout',{});reset();$('chat').hidden=true;$('login').hidden=false;status('Signed out.');}catch(e){status(e.message);}});
$('subject').addEventListener('change',()=>{reset();status('New subject conversation.');});
$('clear').addEventListener('click',()=>{reset();status('Conversation cleared.');});
$('send').addEventListener('submit',async e=>{
 e.preventDefault();if(busy||!$('consent').checked)return;
 const message=$('message').value.trim();if(!message)return;
 const mode=$('subject').value, current=generation;busy=true;$('submit').disabled=true;
 line('You',message);$('message').value='';status('Requesting OpenAI response…');
 try{
  const result=await api('medical/chat',{subject:mode,message,history:history.slice(-8),consent:true,synthetic:true});
  if(current!==generation)return;
  line('NEXORA · OpenAI',result.answer);
  history=[...history,{role:'user',content:message},{role:'assistant',content:result.answer.slice(0,3000)}].slice(-8);status('');
 }catch(e){if(current===generation){status(e.message);$('message').value=message;}}
 finally{busy=false;$('submit').disabled=false;}
});
check().catch(()=>{});
