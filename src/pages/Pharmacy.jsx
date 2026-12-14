import { useEffect,useState } from 'react';
import { nexora } from '@/api/nexoraClient';
export default function Pharmacy(){
 const [rows,setRows]=useState([]),[medicine,setMedicine]=useState(''),[quantity,setQuantity]=useState(1),[subject,setSubject]=useState('human'),[error,setError]=useState('');
 const load=()=>nexora.entities.Order.list().then(setRows).catch(e=>setError(e.message));
 useEffect(()=>{load();},[]);
 async function save(e){e.preventDefault();try{await nexora.entities.Order.create({medicine,quantity:Number(quantity),subject,status:'draft'});setMedicine('');await load();}catch(e){setError(e.message);}}
 return <section className="p-5 space-y-4"><h1 className="text-xl font-bold">Pharmacy draft records</h1><p>Fictional records only; no prescription upload, purchase, payment or dispatch.</p><form className="space-y-3" onSubmit={save}><select className="bg-neutral-900 p-2" value={subject} onChange={e=>setSubject(e.target.value)}><option>human</option><option>pet</option></select><label className="block">Fictional item<input className="bg-neutral-900 p-2 w-full" required value={medicine} onChange={e=>setMedicine(e.target.value)}/></label><label>Quantity<input className="bg-neutral-900 p-2" type="number" min="1" max="100" value={quantity} onChange={e=>setQuantity(e.target.value)}/></label><button className="block bg-[#418E66] p-2 rounded">Save draft</button></form>{error&&<p role="alert">{error}</p>}{rows.map(x=><p key={x.id}>{x.medicine} · {x.quantity} · draft</p>)}</section>;
}
