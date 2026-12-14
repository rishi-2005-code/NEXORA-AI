export const phrases={
 'en-IN':['I use Indian Sign Language.','Please arrange a qualified interpreter.','Please write your question.','Please speak slowly.','I need help finding the reception.','I need an accessible entrance.','I do not understand.','Yes.','No.','Thank you.'],
 'hi-IN':['मैं भारतीय सांकेतिक भाषा का उपयोग करता/करती हूँ।','कृपया योग्य दुभाषिए की व्यवस्था करें।','कृपया अपना प्रश्न लिखें।','कृपया धीरे बोलें।','मुझे रिसेप्शन तक जाने में सहायता चाहिए।','मुझे सुगम प्रवेश द्वार चाहिए।','मुझे समझ नहीं आया।','हाँ।','नहीं।','धन्यवाद।']
};
export const destinations=[
 {command:'open home',label:'NEXORA home',href:'/app/',aliases:['home','होम']},
 {command:'open care planner',label:'Care planner',href:'/app/care-planner',aliases:['care planner','care plan','केयर प्लानर']},
 {command:'open health information',label:'AI health information',href:'/app/consult',aliases:['health information','ai help','स्वास्थ्य जानकारी']},
 {command:'open public resources',label:'Public healthcare',href:'/community',aliases:['public resources','public healthcare','सरकारी स्वास्थ्य']},
 {command:'open community support',label:'Community support',href:'/app/society',aliases:['community support','community','सामुदायिक सहायता']},
 {command:'open offline guide',label:'Offline guide',href:'/society-guide/',aliases:['offline guide','ऑफलाइन गाइड']},
 {command:'open appointments',label:'Appointments',href:'/app/appointments',aliases:['appointments','appointment','अपॉइंटमेंट']},
 {command:'open medical id',label:'Medical ID',href:'/app/medical-id',aliases:['medical id','मेडिकल आईडी']},
 {command:'open interpreter support',label:'Interpreter guidance',href:'/app/community-access',aliases:['interpreter support','interpreter','दुभाषिया सहायता']},
 {command:'open sign language',label:'Indian Sign Language',href:'#sign',aliases:['sign language','सांकेतिक भाषा']}
];
const normalize=s=>typeof s==='string'?s.normalize('NFKC').trim().toLowerCase().replace(/[.!?।]+$/u,'').replace(/\s+/g,' '):'';
export function resolveCommand(input){if(typeof input!=='string'||input.length>80)return null;const q=normalize(input);return destinations.find(d=>[d.command,...d.aliases].some(a=>normalize(a)===q))||null;}
export function limitMessage(input){return typeof input==='string'?Array.from(input.trim()).slice(0,300).join(''):'';}
