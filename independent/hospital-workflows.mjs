import { randomUUID } from 'node:crypto';
import { requireThat,clean } from './core.mjs';
const now=()=>new Date().toISOString();
const clinical=['admin','clinician','nurse'];
const billing=['admin','billing','operations'];
const lab=['admin','clinician','lab'];
const rad=['admin','clinician','radiology'];
const allowed=(a,roles)=>requireThat(a&&roles.includes(a.role),403,'Permission denied');
const money=n=>{requireThat(Number.isSafeInteger(n)&&n>0&&n<=10000000000,400,'Use positive integer paise');return n;};
export function hospitalWorkflows(store){
 const db=store.db;
 db.exec(`
 CREATE TABLE IF NOT EXISTS hospital_notes(id TEXT PRIMARY KEY,org TEXT NOT NULL,patient_id TEXT NOT NULL,author TEXT NOT NULL,body TEXT NOT NULL,state TEXT NOT NULL,created_at TEXT NOT NULL,signed_at TEXT,FOREIGN KEY(org,patient_id) REFERENCES patients(org,id));
 CREATE TABLE IF NOT EXISTS diagnostic_orders(id TEXT PRIMARY KEY,org TEXT NOT NULL,patient_id TEXT NOT NULL,kind TEXT NOT NULL,label TEXT NOT NULL,state TEXT NOT NULL,report TEXT,report_author TEXT,created_at TEXT NOT NULL,verified_at TEXT,FOREIGN KEY(org,patient_id) REFERENCES patients(org,id));
 CREATE TABLE IF NOT EXISTS invoices(id TEXT PRIMARY KEY,org TEXT NOT NULL,patient_id TEXT NOT NULL,label TEXT NOT NULL,amount_paise INTEGER NOT NULL CHECK(amount_paise>0),created_at TEXT NOT NULL,UNIQUE(org,id),FOREIGN KEY(org,patient_id) REFERENCES patients(org,id));
 CREATE TABLE IF NOT EXISTS invoice_payments(id TEXT PRIMARY KEY,org TEXT NOT NULL,invoice_id TEXT NOT NULL,reference TEXT NOT NULL,amount_paise INTEGER NOT NULL CHECK(amount_paise>0),created_at TEXT NOT NULL,UNIQUE(org,reference),FOREIGN KEY(org,invoice_id) REFERENCES invoices(org,id));
 CREATE TABLE IF NOT EXISTS insurance_claims(id TEXT PRIMARY KEY,org TEXT NOT NULL,invoice_id TEXT NOT NULL,reference TEXT NOT NULL,state TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(org,reference),FOREIGN KEY(org,invoice_id) REFERENCES invoices(org,id));
 `);
 const get=(s,...a)=>db.prepare(s).get(...a),all=(s,...a)=>db.prepare(s).all(...a),run=(s,...a)=>db.prepare(s).run(...a);
 const atomic=fn=>{db.exec('BEGIN IMMEDIATE');try{const x=fn();db.exec('COMMIT');return x;}catch(e){db.exec('ROLLBACK');throw e;}};
 const patient=(a,id)=>{const p=get("SELECT * FROM patients WHERE org=? AND id=? AND subject='human'",a.org,id);requireThat(p,404,'Human patient not found');return p;};
 const record=(a,action,id)=>store.audit(a,action,id);
 const createNote=(a,b)=>atomic(()=>{allowed(a,clinical);patient(a,b.patientId);const id=randomUUID();run("INSERT INTO hospital_notes VALUES(?,?,?,?,?,'draft',?,NULL)",id,a.org,b.patientId,a.id,clean(b.body,4000),now());record(a,'note.create',id);return {id};});
 const signNote=(a,b)=>atomic(()=>{allowed(a,['admin','clinician']);const row=get('SELECT * FROM hospital_notes WHERE org=? AND id=?',a.org,b.id);requireThat(row,404,'Note not found');requireThat(row.author===a.id&&row.state==='draft',409,'Only the draft author can sign');run("UPDATE hospital_notes SET state='signed',signed_at=? WHERE org=? AND id=?",now(),a.org,b.id);record(a,'note.sign',b.id);return {state:'signed'};});
 const createDiagnostic=(a,b)=>atomic(()=>{allowed(a,['admin','clinician']);patient(a,b.patientId);requireThat(['lab','radiology'].includes(b.kind),400,'Invalid diagnostic kind');const id=randomUUID();run("INSERT INTO diagnostic_orders VALUES(?,?,?,?,?,'ordered',NULL,NULL,?,NULL)",id,a.org,b.patientId,b.kind,clean(b.label),now());record(a,b.kind+'.order',id);return {id};});
 const advanceDiagnostic=(a,b)=>atomic(()=>{const q=get('SELECT * FROM diagnostic_orders WHERE org=? AND id=?',a.org,b.id);requireThat(q,404,'Order not found');allowed(a,q.kind==='lab'?lab:rad);const next={ordered:'received',received:'reported',reported:'verified'}[q.state];requireThat(next&&next===b.state,409,'Invalid diagnostic state transition');if(next==='reported'){run('UPDATE diagnostic_orders SET state=?,report=?,report_author=? WHERE org=? AND id=?',next,clean(b.report,4000),a.id,a.org,q.id);}else if(next==='verified'){allowed(a,q.kind==='lab'?['admin','clinician']:['admin','clinician','radiology']);requireThat(q.report_author!==a.id,409,'A different reviewer must verify the report');run('UPDATE diagnostic_orders SET state=?,verified_at=? WHERE org=? AND id=?',next,now(),a.org,q.id);}else run('UPDATE diagnostic_orders SET state=? WHERE org=? AND id=?',next,a.org,q.id);record(a,q.kind+'.'+next,q.id);return {state:next};});
 const createInvoice=(a,b)=>atomic(()=>{allowed(a,billing);patient(a,b.patientId);const id=randomUUID();run('INSERT INTO invoices VALUES(?,?,?,?,?,?)',id,a.org,b.patientId,clean(b.label),money(b.amountPaise),now());record(a,'invoice.create',id);return {id};});
 const invoice=(a,id)=>{const i=get('SELECT * FROM invoices WHERE org=? AND id=?',a.org,id);requireThat(i,404,'Invoice not found');return i;};
 const pay=(a,b)=>atomic(()=>{allowed(a,billing);const i=invoice(a,b.invoiceId),amount=money(b.amountPaise),reference=clean(b.reference,100),existing=get('SELECT * FROM invoice_payments WHERE org=? AND reference=?',a.org,reference);if(existing){requireThat(existing.invoice_id===i.id&&existing.amount_paise===amount,409,'Payment reference conflict');return {id:existing.id,duplicate:true};}const paid=get('SELECT COALESCE(SUM(amount_paise),0) AS total FROM invoice_payments WHERE org=? AND invoice_id=?',a.org,i.id).total;requireThat(paid+amount<=i.amount_paise,409,'Payment exceeds balance');const id=randomUUID();run('INSERT INTO invoice_payments VALUES(?,?,?,?,?,?)',id,a.org,i.id,reference,amount,now());record(a,'invoice.payment.record',id);return {id,duplicate:false};});
 const createClaim=(a,b)=>atomic(()=>{allowed(a,billing);const i=invoice(a,b.invoiceId),id=randomUUID();run("INSERT INTO insurance_claims VALUES(?,?,?,?,'draft',?)",id,a.org,i.id,clean(b.reference,100),now());record(a,'claim.create',id);return {id};});
 const advanceClaim=(a,b)=>atomic(()=>{allowed(a,billing);const c=get('SELECT * FROM insurance_claims WHERE org=? AND id=?',a.org,b.id);requireThat(c,404,'Claim not found');const next={draft:'ready_for_review',ready_for_review:'reviewed'}[c.state];requireThat(next&&b.state===next,409,'Invalid claim transition');run('UPDATE insurance_claims SET state=? WHERE org=? AND id=?',next,a.org,c.id);record(a,'claim.'+next,c.id);return {state:next};});
 const snapshot=a=>({notes:clinical.includes(a.role)?all('SELECT * FROM hospital_notes WHERE org=? ORDER BY created_at DESC LIMIT 100',a.org):[],
 diagnostics:[...((lab.includes(a.role))?all("SELECT * FROM diagnostic_orders WHERE org=? AND kind='lab' ORDER BY created_at DESC LIMIT 100",a.org):[]),...((rad.includes(a.role))?all("SELECT * FROM diagnostic_orders WHERE org=? AND kind='radiology' ORDER BY created_at DESC LIMIT 100",a.org):[])],
 invoices:billing.includes(a.role)?all('SELECT i.*,COALESCE((SELECT SUM(p.amount_paise) FROM invoice_payments p WHERE p.org=i.org AND p.invoice_id=i.id),0) AS paid_paise FROM invoices i WHERE i.org=? ORDER BY created_at DESC LIMIT 100',a.org):[],
 claims:billing.includes(a.role)?all('SELECT * FROM insurance_claims WHERE org=? ORDER BY created_at DESC LIMIT 100',a.org):[]});
 return {createNote,signNote,createDiagnostic,advanceDiagnostic,createInvoice,pay,createClaim,advanceClaim,snapshot};
}
