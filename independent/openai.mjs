import { HttpError, requireThat } from './core.mjs';

export function createOpenAI({apiKey=process.env.OPENAI_API_KEY,model=process.env.OPENAI_MODEL||'chat-latest',fetcher=fetch}={}){
  return async ({instructions,input,schema,name='nexora_result',maxTokens=800})=>{
    requireThat(typeof apiKey==='string'&&apiKey.trim().length>0,503,'OpenAI is not configured on the server.');
    const payload={model,instructions,input,store:false,max_output_tokens:maxTokens};
    if(schema)payload.text={format:{type:'json_schema',name,schema,strict:true}};
    let response;
    try{response=await fetcher('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(25000)});}
    catch{throw new HttpError(503,'OpenAI is temporarily unavailable. Do not delay professional or emergency care.');}
    if(!response.ok)throw new HttpError(response.status===429?429:503,'OpenAI request unavailable. Do not delay professional or emergency care.');
    let data;try{data=await response.json();}catch{throw new HttpError(503,'OpenAI returned an unreadable response.');}
    const parts=Array.isArray(data.output)?data.output.flatMap(item=>item?.type==='message'&&Array.isArray(item.content)?item.content:[]):[];
    if(parts.some(p=>p?.type==='refusal'))return {refused:true};
    const answer=parts.filter(p=>p?.type==='output_text'&&typeof p.text==='string').map(p=>p.text).join('\n').trim();
    requireThat(data.status==='completed'&&answer.length>0&&answer.length<=20000,503,'No complete AI answer was returned. Please seek professional guidance.');
    if(!schema)return {answer};
    try{return {value:JSON.parse(answer)};}catch{throw new HttpError(503,'Invalid structured AI response.');}
  };
}
