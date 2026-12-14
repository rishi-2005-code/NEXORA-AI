export async function request(path,body){
 const response=await fetch('/api/'+path,{credentials:'same-origin',...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
 let data;try{data=await response.json();}catch{data={error:'Independent backend unavailable'};}
 if(!response.ok){const e=new Error(data.error||'Request failed');e.status=response.status;throw e;}return data;
}
const entity=kind=>({list:(_sort,limit=100)=>request('personal/list',{kind,limit}),filter:(filter,_sort,limit=100)=>request('personal/list',{kind,filter,limit}),create:data=>request('personal/create',{kind,data}),update:(id,data)=>request('personal/update',{kind,id,data}),delete:id=>request('personal/delete',{kind,id})});
export const nexora={entities:Object.fromEntries(['Household','MedicalID','Appointment','Vital','CareLink','BloodDonor','Responder','Order','AyushRecord'].map(k=>[k,entity(k)])),auth:{me:()=>request('me'),login:(email,password,otp)=>request('login',{email,password,otp}),logout:()=>request('logout',{})}};
