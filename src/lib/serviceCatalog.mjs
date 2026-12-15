export const services=[
 {id:'human',to:'/consult',title:'AI health information',group:'Personal',icon:'MessageCircle',description:'Ask about general human health topics',tags:'doctor chat symptoms information'},
 {id:'pet',to:'/consult?subject=pet',title:'Pet health information',group:'Personal',icon:'PawPrint',description:'General veterinary health information',tags:'animal vet dog cat'},
 {id:'appointments',to:'/appointments',title:'Appointments',group:'Personal',icon:'CalendarDays',description:'Manage fictional appointment requests',tags:'doctor booking schedule'},
 {id:'planner',to:'/care-planner',title:'Care planner',group:'Personal',icon:'ListChecks',description:'Organize human and pet follow-ups',tags:'reminder tasks calendar'},
 {id:'household',to:'/household',title:'Family and pets',group:'Personal',icon:'Users',description:'Manage household profiles',tags:'family children pets'},
 {id:'caregiving',to:'/caregiving',title:'Caregiver notes',group:'Personal',icon:'HeartHandshake',description:'Organize caregiving records',tags:'elderly senior family'},
 {id:'medical-id',to:'/medical-id',title:'Medical ID',group:'Personal',icon:'ShieldCheck',description:'Maintain a private fictional medical profile',tags:'allergy emergency identity'},
 {id:'watch',to:'/watch',title:'Wearable history',group:'Personal',icon:'Watch',description:'View supported historical readings',tags:'watch vitals heart sensor'},
 {id:'pharmacy',to:'/pharmacy',title:'Pharmacy drafts',group:'Personal',icon:'Pill',description:'Prepare fictional medication order drafts',tags:'medicine prescription'},
 {id:'ayush',to:'/ayush',title:'AYUSH information',group:'Personal',icon:'Leaf',description:'Explore general AYUSH information',tags:'yoga ayurveda'},
 {id:'health-intelligence',to:'/health-intelligence',title:'Health intelligence',group:'Personal',icon:'HeartPulse',description:'Review available health information tools',tags:'analytics health review'},
 {id:'one-health',to:'/one-health',title:'One Health',group:'Personal',icon:'Globe',description:'Human, animal and environmental health',tags:'environment pets'},
 {id:'society',to:'/society',title:'Community support',group:'Society',icon:'HandHeart',description:'Preventive reminders and community assistance',tags:'blood donor elderly ASHA disaster aid maternal child vaccination',roles:['member','admin','operations','clinician']},
 {id:'community',to:'/community-access',title:'Affordable healthcare',group:'Society',icon:'Accessibility',description:'Find guidance for care access barriers',tags:'cost transport disability language medicine caregiver',roles:['member','admin','operations']},
 {id:'accessibility',href:'/accessibility/',title:'Accessibility centre',group:'Society',icon:'Accessibility',description:'Indian Sign Language, communication board and assistive navigation',tags:'blind deaf low vision disability interpreter voice braille screen reader'},
 {id:'impact-pilot',href:'/impact-pilot',title:'Industrial and social impact pilot',group:'Society',icon:'HandHeart',description:'Fictional resource coordination and engineering review',tags:'community donation equipment safety energy accessibility rural',roles:['member','admin','operations']},
 {id:'industrial3',href:'/industrial-workbench',title:'Industrial Intelligence 3.0',group:'Enterprise',icon:'Hospital',description:'Fictional engineering simulations and operational telemetry',tags:'energy microgrid scada equipment cold chain robotics',roles:['admin','operations']},
 {id:'next-workbench',href:'/nexora-next',title:'NEXORA 2.0 workbench',group:'Account',icon:'ShieldCheck',description:'Fictional care coordination, document and operational tools',tags:'guardian gramcare ecohealth equipment draft'},
 {id:'priority-tools',href:'/priority-tools',title:'Engineering preview tools',group:'Account',icon:'ShieldCheck',description:'Curated evidence, fictional wearable imports and private passport previews',tags:'evidence fixture passport draft'},
 {id:'public-guide',href:'/community',title:'Public healthcare guide',group:'Society',icon:'BookOpen',description:'Free public resources without an AI service',tags:'government schemes ayushman jan aushadhi'},
 {id:'offline',href:'/society-guide/',title:'Offline and regional guide',group:'Society',icon:'Languages',description:'Save public information and hear local read-aloud',tags:'rural hindi marathi tamil bengali voice offline'},
 {id:'blood',to:'/blood',title:'Private donor directory',group:'Society',icon:'Droplets',description:'Manage private fictional donor records',tags:'blood donation'},
 {id:'responders',to:'/responders',title:'Private responder directory',group:'Society',icon:'Users',description:'Manage private fictional responder records',tags:'volunteer support'},
 {id:'snakebite',to:'/snakebite',title:'Snakebite information',group:'Society',icon:'ShieldAlert',description:'Emergency information, not dispatch',tags:'snake bite urgent'},
 {id:'enterprise',to:'/enterprise',title:'Hospital operations',group:'Enterprise',icon:'Hospital',description:'Beds, queues, diagnostics, billing and equipment',tags:'hospital industrial quality maintenance staff',staff:true},
 {id:'migration',to:'/migration',title:'Data portability',group:'Account',icon:'Database',description:'Import or export fictional records',tags:'migration backup privacy account'}
];
export function visibleServices(role){return services.filter(s=>(!s.staff||Boolean(role)&&role!=='member')&&(!s.roles||s.roles.includes(role)));}
const searchText = value => typeof value === 'string' ? value.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim() : '';
export function searchServices(role,query='',group='All'){const words=searchText(query).split(/\s+/).filter(Boolean);return visibleServices(role).filter(s=>(group==='All'||s.group===group)&&words.every(w=>searchText([s.title,s.description,s.tags,s.group].join(' ')).includes(w)));}
export function normalizeFavorites(value,role){return Array.isArray(value)?[...new Set(value.filter(id=>visibleServices(role).some(s=>s.id===id)))].slice(0,8):[];}
