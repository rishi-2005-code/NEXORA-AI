import { Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription } from '@/components/ui/dialog';
import { useAuth } from '@/lib/AuthContext';
import { Link } from 'react-router-dom';
import { useState } from 'react';
export default function SettingsDialog({open,onClose,theme,toggleTheme}){
 const {user,logout}=useAuth(),[error,setError]=useState('');
 return <Dialog open={open} onOpenChange={onClose}><DialogContent className="bg-neutral-950 text-white"><DialogHeader><DialogTitle>Independent account</DialogTitle><DialogDescription>{user?.email} · {user?.role}</DialogDescription></DialogHeader>{toggleTheme&&<button type="button" className="rounded border border-neutral-700 p-3" onClick={toggleTheme}>Theme preference: {theme}</button>}<Link to="/migration" onClick={onClose}>Import or export fictional records</Link><p className="text-sm">Contact your deployment administrator for account recovery or deletion. No automatic deletion is claimed.</p>{error&&<p role="alert">{error}</p>}<button className="rounded bg-[#418E66] p-3" onClick={async()=>{try{await logout();}catch(e){setError(e.message);}}}>Sign out</button></DialogContent></Dialog>;
}
