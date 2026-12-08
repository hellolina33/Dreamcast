{
const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}},del(k){try{localStorage.removeItem(k)}catch(e){}},keys(p){try{return Object.keys(localStorage).filter(k=>k.startsWith(p))}catch(e){return[]}}};
const rng=s=>{s=(s%2147483646)+1;return()=>(s=s*16807%2147483647)/2147483647};
const hash=str=>{let h=7;for(const c of str)h=(h*31+c.charCodeAt(0))|0;return Math.abs(h)};
const COLS=['#d9482f','#0e86b4','#d99206','#2f9e5b','#7c56c9','#cf3f7a','#3b5bdb','#a86b2d'];
const fmtT=d=>d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
const fmtD=d=>d.toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'});
const pad=n=>String(n).padStart(2,'0');
const isoD=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const fmtDur=s=>isFinite(s)?Math.floor(s/60)+':'+pad(Math.round(s%60)):'';
const plural=(n,a,b)=>n+' '+(n>1?b:a);
const LAUGH=/(mdr|ptdr|haha|hihi|lol|😂|🤣|😭)/i;
const norm=s=>String(s).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
let A=null,PARSED=null,FILES={},TITLE='',FLAT=[],cur=-1,filt={who:new Set(),type:'all'},tab='album',lastFocus=null,show=null,installEvt=null;
const K=s=>'va:'+A.id+':'+s;
function toast(t,ms,p){const e=$('#toast');if(!t){e.hidden=true;return}e.hidden=false;e.innerHTML=esc(t)+(p!=null?`<span class="bar"><i style="width:${Math.round(p*100)}%"></i></span>`:'');clearTimeout(toast.h);if(ms)toast.h=setTimeout(()=>e.hidden=true,ms)}

/* ---------- parsing ---------- */
const HEAD=/^\[?(\d{1,4})[\/.\-](\d{1,2})[\/.\-](\d{1,4}),?\s+(\d{1,2})[:h.](\d{2})(?:[:.](\d{2}))?\s*([AaPp]\.?\s?[Mm]\.?)?\]?\s*[-–]?\s*/;
function parseChat(txt){
 const raw=[];let c=null;
 for(const L of txt.replace(/\r/g,'').split('\n')){
  const l=L.replace(/^[‎‏﻿‪‬]+/,'');const m=l.match(HEAD);
  if(m){const rest=l.slice(m[0].length).replace(/^[‎‏]+/,'');const k=rest.indexOf(': ');const ok=k>0&&k<60;
   const body=ok?rest.slice(k+2):rest;const sys=ok&&/^‎/.test(body)&&!/<[^>]*:\s*[^>]+\.\w{2,4}>/.test(body);
   c={d:[+m[1],+m[2],+m[3]],h:+m[4],mi:+m[5],s:+(m[6]||0),ap:m[7],who:ok&&!sys?rest.slice(0,k).trim():null,text:body.replace(/^[‎]+/,'')};raw.push(c)}
  else if(c)c.text+='\n'+l;
 }
 let ord='dmy';if(raw.some(r=>r.d[0]>31))ord='ymd';else if(raw.some(r=>r.d[1]>12))ord='mdy';
 let group=null;const msgs=[];
 for(const r of raw){
  let [a,b,y]=r.d,d=a,mo=b;if(ord==='ymd'){y=a;mo=b;d=r.d[2]}else if(ord==='mdy'){mo=a;d=b}
  if(y<100)y+=2000;let h=r.h;if(r.ap){const pm=/p/i.test(r.ap);h=h%12+(pm?12:0)}
  const t=new Date(y,mo-1,d,h,r.mi,r.s);if(isNaN(t))continue;
  if(!r.who){const g=r.text.match(/(?:groupe|group)\s*[«"“]\s*(.+?)\s*[»"”]/i);if(g)group=g[1];continue}
  msgs.push({t,who:r.who,text:r.text.trim()});
 }
 msgs.sort((a,b)=>a.t-b.t);
 return {msgs,group};
}
const ATT1=/<(?:attached|pi[eè]ce jointe|joint|adjunto)[^:>]*:\s*([^>]+)>/i;
const ATT2=/([^\s<>:]+\.[a-z0-9]{2,4})\s*\((?:fichier joint|file attached|archivo adjunto|arquivo anexado|Datei angehängt|file allegato)\)/i;
const DEL=/^(ce message a été supprimé|vous avez supprimé ce message|this message was deleted|you deleted this message|message supprimé)\.?$/i;
const EDIT=/\s*<(ce message a été modifié|this message was edited|message modifié)>\s*$/i;
const PLACE=/(https?:\/\/(?:maps\.google\.[a-z.]+\/\?q=|www\.google\.[a-z.]+\/maps|maps\.app\.goo\.gl\/|goo\.gl\/maps\/|maps\.apple\.com\/)\S*)/i;
function kindOf(n){const e=n.split('.').pop().toLowerCase();
 if(['jpg','jpeg','png','gif','heic'].includes(e))return 'photo';if(e==='webp')return /stk|sticker/i.test(n)?'sticker':'photo';
 if(['mp4','mov','3gp','m4v','webm'].includes(e))return 'video';if(['opus','ogg','m4a','mp3','aac','wav','amr'].includes(e))return 'audio';return 'doc'}
const MIME={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',gif:'image/gif',webp:'image/webp',mp4:'video/mp4',mov:'video/quicktime',m4v:'video/mp4','3gp':'video/3gpp',webm:'video/webm',opus:'audio/ogg; codecs=opus',ogg:'audio/ogg',m4a:'audio/mp4',mp3:'audio/mpeg',aac:'audio/aac',wav:'audio/wav'};

/* ---------- album building ---------- */
function build(parsed,files,title,range){
 const all=parsed.msgs;
 const id=String(hash((parsed.group||title||'')+(all[0]?.t.getTime()||0)+all.length));
 const msgs=all.filter(m=>!range||(m.t>=range[0]&&m.t<range[1])).map(m=>({t:m.t,who:m.who,text:m.text}));
 let omitted=0;
 for(const m of msgs){
  m.text=m.text.replace(EDIT,'');
  if(DEL.test(m.text.trim())){m.skip=true;continue}
  let n=(m.text.match(ATT1)||m.text.match(ATT2)||[])[1];
  if(!n&&files[m.text.trim().toLowerCase()])n=m.text.trim();
  if(n){n=n.trim();m.att=n;m.kind=kindOf(n);m.text=m.text.replace(ATT1,'').replace(ATT2,'').replace(n,'').trim();m.file=files[n.toLowerCase()]||null}
  else{const p=m.text.match(PLACE);if(p){m.place=p[1];m.text=m.text.replace(p[1],'').replace(/^(position|localisation|location)\s*:\s*/i,'').trim()}}
  if(/<(m[ée]dias? omis|media omitted)>/i.test(m.text)){omitted++;m.skip=true}
 }
 const people=[...new Set(msgs.map(m=>m.who))];
 const col={};people.forEach((p,i)=>col[p]=COLS[i%COLS.length]);
 msgs.forEach((m,i)=>{if(!m.att||m.skip)return;if(m.text){m.cap=m.text;m.capBy=m.who;return}
  for(let j=i+1;j<msgs.length&&msgs[j].t-m.t<20*60e3;j++){const n=msgs[j];if(n.att||n.skip||n.used||n.place)continue;if(n.text.length<3)continue;m.cap=n.text;m.capBy=n.who;n.used=true;break}});
 const days=[];let day=null,mo=null,prev=null;
 for(const m of msgs){if(m.skip)continue;
  const dd=new Date(m.t.getTime()-5*3600e3);const key=isoD(dd);
  if(!day||day.key!==key){day={key,date:new Date(dd.getFullYear(),dd.getMonth(),dd.getDate()),moments:[],n:0};days.push(day);mo=null}
  if(!mo||m.t-prev>2.5*3600e3){mo={start:m.t,end:m.t,msgs:[],key:key+'-'+day.moments.length};day.moments.push(mo)}
  mo.msgs.push(m);mo.end=m.t;day.n++;prev=m.t;
 }
 const flat=[];
 for(const d of days)for(const mo of d.moments){
  const media=mo.msgs.filter(m=>m.att&&m.file&&['photo','video','audio'].includes(m.kind));
  const extras=mo.msgs.filter(m=>(m.att&&m.file&&m.kind==='sticker')||m.place);
  const cands=mo.msgs.filter(m=>!m.att&&!m.used&&!m.place&&m.text.length>12).map(m=>({m,s:(LAUGH.test(m.text)?3:0)+Math.min(m.text.length,90)/30+(/[!?]/.test(m.text)?1:0)}));
  cands.sort((a,b)=>b.s-a.s);const nq=media.length?Math.min(2,Math.ceil(media.length/2)):(mo.msgs.length>=3?2:0);
  mo.items=[...media,...extras,...cands.slice(0,nq).map(c=>c.m)].sort((a,b)=>a.t-b.t);
  media.forEach(m=>{m.day=d;flat.push(m)});
 }
 const missing=msgs.filter(m=>m.att&&!m.file).length;
 return {id,title:title||parsed.group||'Nos vacances',people,col,msgs,days,flat,omitted,missing,noMedia:!flat.length&&(omitted>0||missing>0),first:all[0]?.t,last:all.at(-1)?.t};
}
function setAlbum(parsed,files,title,demo){
 PARSED=parsed;FILES=files;TITLE=title;
 const probe=build(parsed,files,title);
 const r=store.get('va:'+probe.id+':range',null);
 A=r?build(parsed,files,title,[new Date(r[0]),new Date(r[1])]):probe;A.demo=!!demo;
 filt={who:new Set(),type:'all'};render();setTab('album');fillSettings();view('app');
 const h=demo?'#exemple':'#album';if(!/^#jour-/.test(location.hash)&&location.hash!==h)history.pushState(null,'',h);
}
function view(v){if(document.body.dataset.view===v)return;document.body.dataset.view=v;$('#landing').hidden=v!=='landing';$('#app').hidden=v!=='app';
 const g=$('#demo');if(g)g.innerHTML=A&&!A.demo?'Revenir à mon album <span aria-hidden="true">→</span>':'Voir un album d\'exemple <span aria-hidden="true">→</span>';
 scrollTo(0,0);if(v==='app')requestAnimationFrame(()=>{slide('#tl','[aria-selected=true]');slide('#seg','[aria-pressed=true]')})}

/* ---------- curation state ---------- */
const hidden=()=>store.get(K('hidden'),[]);
const favs=()=>store.get(K('fav'),[]);
const capOf=m=>{const c=store.get(K('caps'),{});return c[m.att]!=null?c[m.att]:(m.cap||'')};
const AI=()=>store.get(K('ai'),null);
const moTitle=mo=>store.get(K('mt'),{})[mo.key]||AI()?.moments?.[mo.key]||partOfDay(mo.start);
function visible(m){if(m.att&&hidden().includes(m.att))return false;if(filt.who.size&&!filt.who.has(m.who))return false;
 const k=m.place?'quote':m.att?(m.kind==='sticker'?'quote':m.kind):'quote';return filt.type==='all'||filt.type===k}

/* ---------- rendering ---------- */
const dot=who=>`<i style="background:${A.col[who]||'#888'}"></i>`;
const rot=m=>((hash(m.att||m.text||'x')%7)-3)*0.8;
const ini=p=>esc([...p][0].toUpperCase());
const dayIdx=t=>{const k=isoD(new Date(t.getTime()-5*3600e3));return A.days.findIndex(d=>d.key===k)};
const isRealVideo=m=>m.kind==='video'&&!m.file.demo;
const thumbUrl=m=>isRealVideo(m)?null:m.file.url;
function mediaEl(m){
 if(isRealVideo(m))return `<video src="${m.file.url}#t=0.1" muted playsinline preload="metadata" aria-label="Vidéo de ${esc(m.who)}"></video>`;
 return `<img src="${m.file.url}" alt="${esc(capOf(m)||('Photo de '+m.who))}" loading="lazy" decoding="async">`;
}
function rxCount(m){const s=store.get(K(m.att),null);if(!s)return 0;return Object.values(s.r||{}).reduce((a,b)=>a+b,0)+(s.c||[]).length}
const PLAY='<path d="M5 3l12 7-12 7z" fill="currentColor"/>',PAUSE='<rect x="4" y="3" width="4" height="14" fill="currentColor"/><rect x="12" y="3" width="4" height="14" fill="currentColor"/>';
function card(m,big){
 const idx=FLAT.indexOf(m);const t=fmtT(m.t);
 if(m.place)return `<a class="card place" href="${esc(m.place)}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s7-6.4 7-12a7 7 0 10-14 0c0 5.6 7 12 7 12z" fill="var(--coral)"/><circle cx="12" cy="10" r="2.6" fill="#fff"/></svg><span><b>${esc(m.text||'Lieu partagé')}</b><small>${esc(m.who)} · ${t} · ouvrir la carte</small></span></a>`;
 if(m.kind==='sticker')return `<figure class="card stk"><img src="${m.file.url}" alt="Sticker de ${esc(m.who)}" loading="lazy"><figcaption>${dot(m.who)}${esc(m.who)} · ${t}</figcaption></figure>`;
 if(m.att&&m.kind==='audio'){
  const bars=Array.from({length:34},(_,i)=>`<i style="height:${18+rng(hash(m.att)+i)()*82}%"></i>`).join('');const cp=capOf(m);
  return `<div class="card vo" style="--r:${rot(m)/2}deg" data-vi="${idx}"><div class="pl"><button class="pb" data-play="${idx}" aria-label="Écouter le vocal de ${esc(m.who)}"><svg viewBox="0 0 20 20">${PLAY}</svg></button><div class="wave" data-seek="${idx}" title="Cliquer pour avancer">${bars}</div><button class="spd" data-speed="${idx}" aria-label="Vitesse de lecture">1×</button></div>
  <div class="by">${dot(m.who)}Vocal de ${esc(m.who)} · ${t}<span class="dur">${m.file.dur?' · '+m.file.dur:''}</span></div>${cp?`<p class="cap">« ${esc(cp)} »</p><small>${esc(m.capBy||m.who)}</small>`:''}<button class="lnk" data-open="${idx}">Réagir</button></div>`;
 }
 if(m.att){const n=rxCount(m),cp=capOf(m),f=favs().includes(m.att);
  return `<button class="card ph${big?' big':''}" data-open="${idx}" style="--r:${rot(m)}deg">${mediaEl(m)}${m.kind==='video'?'<span class="tag">▶ Vidéo</span>':''}${f?'<span class="fv" aria-label="En couverture">★</span>':''}${n?`<span class="rx">♥ ${n}</span>`:''}${cp?`<span class="cap">${esc(cp)}</span>`:''}<span class="by">${dot(m.who)}${esc(m.who)} · ${t}</span></button>`;
 }
 return `<figure class="card qt"><blockquote>${esc(m.text)}</blockquote><figcaption>${dot(m.who)}${esc(m.who)} · ${t}</figcaption></figure>`;
}
function partOfDay(d){const h=d.getHours();return h<5?'Nuit':h<12?'Matin':h<14?'Midi':h<18?'Après-midi':h<22?'Soirée':'Nuit'}
function stats(){
 const s={};A.people.forEach(p=>s[p]={msg:0,photo:0,video:0,audio:0,night:0,laugh:0,morning:0,media:0});
 for(const m of A.msgs){if(m.skip)continue;const x=s[m.who];x.msg++;if(m.att&&x[m.kind]!=null){x[m.kind]++;x.media++}const h=m.t.getHours();if(h<5)x.night++;if(h>=5&&h<9)x.morning++;if(LAUGH.test(m.text))x.laugh++}
 return s;
}
function roles(s){
 const R=[['photo','Photographe du groupe',n=>plural(n,'photo','photos')],['video','Caméra embarquée',n=>plural(n,'vidéo','vidéos')],['audio','Roi des vocaux',n=>plural(n,'note vocale','notes vocales')],['msg','Moulin à paroles',n=>plural(n,'message','messages')],['night','Garde de nuit',n=>plural(n,'message','messages')+' après minuit'],['morning','Réveil du groupe',n=>plural(n,'message','messages')+' avant 9 h'],['laugh','Public conquis',n=>plural(n,'fou rire écrit','fous rires écrits')]];
 return R.map(([k,l,f])=>{const w=A.people.slice().sort((a,b)=>s[b][k]-s[a][k])[0];return w&&s[w][k]?{k,who:w,l,f:f(s[w][k])}:null}).filter(Boolean);
}
const BUD={crab:[520,457],octopus:[499,520],otter:[309,520],gull:[391,520],owl:[340,520],rooster:[376,520],seal:[465,520]};
const CAST={photo:'crab',video:'octopus',audio:'otter',msg:'gull',night:'owl',morning:'rooster',laugh:'seal'};
const PEEK=['gull','seal','rooster','otter','octopus','crab','owl'];
function buddy(n,cls=''){const[w,h]=BUD[n];return `<img class="buddy ${cls}" src="world/${n}.webp" width="${w}" height="${h}" alt="" aria-hidden="true" loading="lazy" decoding="async">`}
function torn(seed=1){let d='M0 40 L0 22';for(let x=0;x<=1440;x+=18){const r=Math.sin(x*12.9898+seed*78.233)*43758.5453;d+=` L${x} ${(14+(r-Math.floor(r))*14).toFixed(1)}`}return `<svg class="torn" viewBox="0 0 1440 40" preserveAspectRatio="none" aria-hidden="true"><path d="${d} L1440 40Z"/></svg>`}
const ICO=k=>`<img class="clay" src="world/i-${k}.webp" width="152" height="160" alt="" aria-hidden="true">`;
function sentence(){
 const n=k=>A.flat.filter(m=>m.kind===k).length;const ph=A.flat.filter(m=>m.kind==='photo').slice(0,3);
 const parts=[];
 if(n('photo'))parts.push(`<span class="nw">${ph.length?`<span class="cap-in ph" aria-hidden="true" style="width:${(.95+(ph.length-1)*.65).toFixed(2)}em">${ph.map(m=>`<img src="${m.file.url}" alt="">`).join('')}</span>`:''}<b>${n('photo')}</b> photo${n('photo')>1?'s':''}</span>`);
 if(n('video'))parts.push(`<b>${n('video')}</b> vidéo${n('video')>1?'s':''}`);
 if(n('audio'))parts.push(`<span class="nw"><span class="cap-in wv" aria-hidden="true">${[40,80,55,95,60,35,75,50].map(h=>`<i style="height:${h}%"></i>`).join('')}</span><b>${n('audio')}</b> ${n('audio')>1?'vocaux':'vocal'}</span>`);
 const msgs=A.msgs.filter(m=>!m.att&&!m.skip).length;
 parts.push(`<b>${msgs}</b> message${msgs>1?'s':''} entre <span class="nw"><span class="cap-in fc" aria-hidden="true">${A.people.slice(0,5).map(p=>`<i style="background:${A.col[p]}"></i>`).join('')}</span><b>${A.people.length}</b> ${A.people.length>1?'personnes':'personne'}</span>`);
 const last=parts.pop();return `<b>${A.days.length}</b> ${A.days.length>1?'jours':'jour'}, `+(parts.length?parts.join(', ')+' et ':'')+last+'.';
}
function renderCover(){
 const first=A.days[0]?.date,last=A.days.at(-1)?.date;
 const title=store.get(K('title'),AI()?.title||A.title);
 const fv=favs();const pool=A.flat.filter(m=>m.kind!=='audio'&&visible(m));
 const pics=pool.filter(m=>fv.includes(m.att));
 for(const d of A.days){if(pics.length>=6)break;const c=pool.filter(m=>m.day===d&&!pics.includes(m)).sort((a,b)=>(capOf(b)?1:0)-(capOf(a)?1:0))[0];if(c)pics.push(c)}
 const fan=pics.slice(0,6),nF=fan.length;
 $('#cover').innerHTML=`<div class="wrap">
  ${A.demo?`<button class="pill" id="pickx"><i></i>Album d'exemple · crée le tien →</button><br>`:''}
  <p class="eyebrow">Souvenirs de vacances</p>
  <h1 id="ttl" contenteditable="true" spellcheck="false" title="Clique pour renommer" aria-label="Titre de l'album, modifiable">${esc(title)}</h1>
  <div class="dates">${first?(first.getTime()===last.getTime()?fmtD(first):'Du '+fmtD(first)+' au '+fmtD(last)):'Aucun message sur cette période'}</div>
  ${A.days.length?`<p class="lede">${sentence()}</p>`:''}
  ${A.days.length?`<div class="acts">${FLAT.length?`<button class="act" id="slides2"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5l12 7-12 7z"/></svg>Diaporama</button>`:''}<button class="act" id="printb"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="8" rx="2"/><path d="M8 14h8v6H8z"/></svg>Livre photo</button><button class="act ai" id="aib2"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.8 5.4L19 10l-5.2 1.6L12 17l-1.8-5.4L5 10l5.2-1.6z"/></svg>${AI()?'Récit écrit':'Écrire le récit'}</button></div>`:''}
  ${nF?`<div class="fan">${fan.map((m,i)=>`<button data-open="${FLAT.indexOf(m)}" aria-label="Ouvrir : ${esc(capOf(m)||m.who)}" style="--x:${nF===1?50:14+i*(72/(nF-1))}%;--y:${i%2?20:0}px;--r:${(i%2?4:-5)+(i-nF/2)}deg;--d:${i*.08}s">${thumbUrl(m)?`<img src="${m.file.url}" alt="">`:`<video src="${m.file.url}#t=0.1" muted playsinline preload="metadata"></video>`}<span>${esc(capOf(m)||m.who)}</span></button>`).join('')}</div>`:'<div style="height:70px"></div>'}
 </div>
 ${buddy('crab','cv-crab')}${torn(3)}`;
}
function renderFilters(){
 const hid=hidden();const allOpen=A.days.length&&$$('.day').length===A.days.length&&$$('.day').every(d=>d.open);
 $('#fl').hidden=tab!=='album';
 $('#fl').innerHTML=`<div class="seg" id="seg" role="group" aria-label="Type de souvenirs"><span class="ind" aria-hidden="true"></span>${[['all','Tout'],['photo','Photos'],['video','Vidéos'],['audio','Vocaux'],['quote','Messages']].map(([k,l])=>`<button data-type="${k}" aria-pressed="${filt.type===k}">${k==='all'?'':ICO(k==='quote'?'msg':k)}${l}</button>`).join('')}</div>
 <div class="faces" role="group" aria-label="Personnes">${A.people.map(p=>`<button class="face${filt.who.size&&!filt.who.has(p)?' off':''}" data-who="${esc(p)}" aria-pressed="${filt.who.has(p)}" title="${esc(p)}" aria-label="Filtrer : ${esc(p)}" style="background:${A.col[p]}">${ini(p)}</button>`).join('')}</div>
 <span class="fr">${filt.who.size?`<button class="mini" id="allp">Tout le monde</button>`:''}${hid.length?`<button class="mini" id="unhide">Réafficher ${hid.length} retiré${hid.length>1?'s':''}</button>`:''}<button class="mini" id="foldall">${allOpen?'Tout replier':'Tout déplier'}</button></span>`;
 slide('#seg','[aria-pressed=true]');
}
function dayBody(d){
 const ai=AI()?.days?.find(x=>x.day===A.days.indexOf(d)+1);
 const mos=d.moments.map(mo=>({mo,items:mo.items.filter(visible)})).filter(x=>x.items.length);
 return mos.length?mos.map(({mo,items})=>{let done=false;return `<div class="mo"><h3><span class="mt" contenteditable="true" spellcheck="false" data-mk="${mo.key}" aria-label="Titre du moment, modifiable">${esc(moTitle(mo))}</span><span>${fmtT(mo.start)}${mo.end-mo.start>60e3?' – '+fmtT(mo.end):''}</span></h3><div class="grid">${items.map(m=>{const big=!done&&m.att&&['photo','video'].includes(m.kind)&&items.length>3;if(big)done=true;return card(m,big)}).join('')}</div></div>`}).join(''):`<p class="empty">${filt.type==='all'&&!filt.who.size?'Une journée calme : quelques messages courts, ni photo ni vocal.':'Rien pour ce filtre ce jour-là.'}</p>`;
}
function dayStory(d){const ai=AI()?.days?.find(x=>x.day===A.days.indexOf(d)+1);return ai?.story?`<p class="dstory"><span class="aib">✦ IA</span>${esc(ai.story)}</p>`:''
}
function renderAlbum(){
 const open=store.get(K('open'),[0]);
 if(!A.days.length){$('#t-album').innerHTML=`<div class="empty big">${buddy('owl','em-b')}<p>Aucun message sur cette période. Change les dates dans Réglages.</p></div>`;return}
 const anyVisible=A.days.some(d=>d.moments.some(mo=>mo.items.some(visible)));
 $('#t-album').innerHTML=storyCard()+(anyVisible?'':`<div class="empty big">${buddy('seal','em-b')}<p>Aucun souvenir ne correspond à ces filtres.</p><button class="mini" id="reset">Tout afficher</button></div>`)+A.days.map((d,i)=>{
  const media=d.moments.flatMap(mo=>mo.items.filter(x=>x.att&&x.kind!=='sticker'&&visible(x)));
  const th=media.filter(m=>thumbUrl(m)&&m.kind!=='audio').slice(0,4);const o=open.includes(i);
  return `<details class="day" id="jour-${i+1}" data-d="${i}"${o?' open':''}><summary><span class="dn">Jour ${i+1}</span><span class="dm"><b>${fmtD(d.date)}</b>${AI()?.days?.[i]?.title?`<em class="dt">${esc(AI().days[i].title)}</em>`:''}<span>${plural(media.length,'souvenir','souvenirs')} · ${plural(d.n,'message','messages')}</span></span><span class="sumr"><span class="thumbs">${th.map(m=>`<img src="${m.file.url}" alt="" loading="lazy" style="--r:${rot(m)*2}deg">`).join('')}</span><span class="chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg></span></span></summary>
  <div class="dbody">${o?dayStory(d)+dayBody(d):''}</div></details>`}).join('');
 $$('.day').forEach(el=>{dayObs.observe(el);el.addEventListener('toggle',()=>{const i=+el.dataset.d;const b=el.querySelector('.dbody');if(el.open&&!b.innerHTML)b.innerHTML=dayStory(A.days[i])+dayBody(A.days[i]);const o=new Set(store.get(K('open'),[0]));el.open?o.add(i):o.delete(i);store.set(K('open'),[...o]);const f=$('#foldall');if(f)f.textContent=$$('.day').every(d=>d.open)?'Tout replier':'Tout déplier'})});
}
const STOP=new Set(norm('alors aussi avec avoir avant bien cela ces cest cette comme dans des deja demain donc elle elles encore est etait etre fait faire faut ici ils jai jamais juste leur mais meme mes moi mon nous ont oui par pas peu peut plus pour quand que quel qui quoi rien sans ses son sont sur tes toi ton tous tout tous toute tres une vais vas vos votre vous yes the and that this with have just your from what will they there were been our are was for not but you all can one ouais trop bon bah ben genre mdr ptdr haha mdrrr cest jsuis faut vraiment').split(' '));
function renderCast(){
 if(!A.days.length){$('#t-cast').innerHTML='<p class="empty big">Aucun message sur cette période.</p>';return}
 const s=stats(),R=roles(s);const star=R[0];
 const busiest=A.days.slice().sort((a,b)=>b.n-a.n)[0];
 const bestMo=A.days.flatMap(d=>d.moments.map(mo=>({d,mo,n:mo.items.filter(x=>x.att).length}))).sort((a,b)=>b.n-a.n)[0];
 const maxM=Math.max(1,...A.people.map(p=>s[p].media)),maxT=Math.max(1,...A.people.map(p=>s[p].msg));
 const rows=(k,max)=>A.people.slice().sort((a,b)=>s[b][k]-s[a][k]).map(p=>`<div class="rw"><span>${esc(p)}</span><span class="tr"><i data-w="${s[p][k]/max*100}" style="background:${A.col[p]}"></i></span><b>${s[p][k]}</b></div>`).join('');
 const sp=star?A.flat.filter(m=>m.who===star.who&&m.kind!=='audio'&&thumbUrl(m)).slice(0,3):[];
 const live=A.msgs.filter(m=>!m.skip);
 const hours=Array(24).fill(0);live.forEach(m=>hours[m.t.getHours()]++);const hm=Math.max(1,...hours);const peak=hours.indexOf(hm);
 const em={};live.forEach(m=>{for(const e of (m.text.match(/\p{Extended_Pictographic}/gu)||[]))em[e]=(em[e]||0)+1});const tops=Object.entries(em).sort((a,b)=>b[1]-a[1]).slice(0,8);
 const names=new Set(A.people.flatMap(p=>norm(p).split(/[^a-z0-9]+/)));const wd={};live.forEach(m=>{if(m.att)return;for(const w of norm(m.text).replace(/https?:\S+/g,'').split(/[^a-z0-9]+/)){if(w.length<4||STOP.has(w)||names.has(w)||/^\d+$/.test(w))continue;wd[w]=(wd[w]||0)+1}});const words=Object.entries(wd).filter(x=>x[1]>1).sort((a,b)=>b[1]-a[1]).slice(0,14);const wm=words[0]?.[1]||1;
 const dm=Math.max(1,...A.days.map(d=>d.n));
 $('#t-cast').innerHTML=`<div class="castban"><div class="cbt"><p class="eyebrow">La distribution</p><h2>Qui a fait l'album ?</h2><p class="sub">Sept rôles, calculés à partir de ce que chacun a envoyé pendant le séjour.</p></div><div class="band" aria-hidden="true">${R.map((r,i)=>buddy(CAST[r.k],'pop').replace('class="buddy','style="--i:'+i+'" class="buddy')).join('')}</div></div>
 <div class="castg">${star?` <div class="star">${buddy(CAST[star.k],'st-b')}<div class="av" style="background:${A.col[star.who]}">${ini(star.who)}</div><span>${star.l}</span><strong>${esc(star.who)}</strong><em>${star.f}</em>${sp.length?`<div class="prints">${sp.map(m=>`<img src="${m.file.url}" alt="" style="--r:${rot(m)*2}deg">`).join('')}</div>`:''}</div>`:''}
 <div class="roles">${R.slice(1).map(r=>`<div class="role">${buddy(CAST[r.k],'ro-b')}<div class="av" style="background:${A.col[r.who]}">${ini(r.who)}</div><span>${r.l}</span><strong>${esc(r.who)}</strong><em>${r.f}</em></div>`).join('')}</div></div>
 <div class="facts">${busiest?`<div><b>Le jour le plus bavard</b><span>${fmtD(busiest.date)}, ${plural(busiest.n,'message','messages')}</span></div>`:''}${bestMo&&bestMo.n?`<div><b>Le moment le plus photographié</b><span>${fmtD(bestMo.d.date)}, ${partOfDay(bestMo.mo.start).toLowerCase()} : ${plural(bestMo.n,'souvenir','souvenirs')}</span></div>`:''}<div><b>L'heure la plus animée</b><span>entre ${peak} h et ${(peak+1)%24} h</span></div>${A.noMedia?`<div><b>Export sans médias</b><span>Refais l'export avec « joindre les médias ».</span></div>`:''}</div>
 <div class="share"><div><h3>Souvenirs envoyés</h3><div class="rows">${rows('media',maxM)}</div></div><div><h3>Messages écrits</h3><div class="rows">${rows('msg',maxT)}</div></div></div>
 <div class="share"><div><h3>Le groupe heure par heure</h3><div class="hours" role="img" aria-label="Messages par heure, pic entre ${peak} h et ${(peak+1)%24} h">${hours.map((v,h)=>`<i style="height:${Math.max(2,v/hm*100)}%" class="${h===peak?'pk':''}" title="${h} h : ${v}"></i>`).join('')}</div><div class="hax"><span>0 h</span><span>6 h</span><span>12 h</span><span>18 h</span><span>23 h</span></div></div>
 <div><h3>Jour par jour</h3><div class="rows">${A.days.map((d,i)=>`<div class="rw"><span>Jour ${i+1}</span><span class="tr"><i data-w="${d.n/dm*100}" style="background:var(--sea2)"></i></span><b>${d.n}</b></div>`).join('')}</div></div></div>
 <div class="share">${tops.length?`<div><h3>Les emojis du voyage</h3><div class="emo">${tops.map(([e,n])=>`<span><b>${e}</b>${n}</span>`).join('')}</div></div>`:''}${words.length?`<div><h3>Les mots qui reviennent</h3><div class="words">${words.map(([w,n])=>`<span style="font-size:${15+n/wm*13}px">${esc(w)}</span>`).join('')}</div></div>`:''}</div>`;
 requestAnimationFrame(()=>requestAnimationFrame(()=>$$('.rw i').forEach(i=>i.style.width=i.dataset.w+'%')));
}
function render(){FLAT=A.flat.filter(visible);renderCover();renderAlbum();renderFilters();if(tab==='cast')renderCast()}
function slide(box,sel){const b=$(box);if(!b)return;const a=b.querySelector(sel),ind=b.querySelector('.ind');if(!a||!ind)return;ind.style.width=a.offsetWidth+'px';ind.style.transform=`translateX(${a.offsetLeft}px)`}
function setTab(t){tab=t;$$('#tl [role=tab]').forEach(b=>{const on=b.dataset.tab===t;b.setAttribute('aria-selected',on);b.tabIndex=on?0:-1});['album','cast','create'].forEach(k=>$('#t-'+k).hidden=k!==t);$('#fl').hidden=t!=='album';if(t==='cast')renderCast();if(t==='album')slide('#seg','[aria-pressed=true]');slide('#tl','[aria-selected=true]')}
function openDay(i){if(i<0)return;setTab('album');const el=$('#jour-'+(i+1));if(!el)return;el.open=true;history.replaceState(null,'','#jour-'+(i+1));el.scrollIntoView({behavior:reduce?'auto':'smooth',block:'start'})}
const dayObs=new IntersectionObserver(es=>es.forEach(e=>e.target.classList.toggle('seen',e.isIntersecting)),{threshold:.01,rootMargin:'0px 0px -12% 0px'});
const tabRO=new ResizeObserver(()=>{slide('#tl','[aria-selected=true]');slide('#seg','[aria-pressed=true]')});tabRO.observe(document.body);

/* ---------- audio ---------- */
let au=null,auI=-1,rate=1;
function vcard(i){return $(`#t-album .vo[data-vi="${i}"]`)||$(`#lbm .vo[data-vi="${i}"]`)}
function play(i,at){
 const m=FLAT[i];if(!m)return;
 if(auI===i&&au&&!au.paused&&at==null){au.pause();return}
 if(au&&auI!==i)au.pause();
 if(auI!==i){au=new Audio(m.file.url);auI=i;au.playbackRate=rate;
  au.ontimeupdate=()=>{const p=au.currentTime/(au.duration||1);$$(`.vo[data-vi="${i}"] .wave`).forEach(w=>[...w.children].forEach((b,k,a)=>b.classList.toggle('on',k/a.length<p)))};
  const icon=on=>$$(`[data-play="${i}"] svg`).forEach(s=>s.innerHTML=on?PAUSE:PLAY);
  au.onplay=()=>icon(1);au.onpause=au.onended=()=>icon(0);
  au.onloadedmetadata=()=>{const d=fmtDur(au.duration);if(d&&!m.file.dur){m.file.dur=d;$$(`.vo[data-vi="${i}"] .dur`).forEach(s=>s.textContent=' · '+d)}};
  au.onerror=()=>{const c=vcard(i);if(c&&!c.querySelector('.err'))c.insertAdjacentHTML('beforeend','<small class="err">Ce navigateur ne lit pas ce format de vocal (.opus). Essaie Chrome ou Firefox.</small>')};
 }
 const go=()=>{if(at!=null&&au.duration)au.currentTime=at*au.duration;au.play().catch(()=>{})};
 if(at!=null&&!au.duration){au.addEventListener('loadedmetadata',go,{once:true});au.load()}else go();
}
function stopAudio(){if(au){au.pause();au=null;auI=-1}}

/* ---------- lightbox ---------- */
const RX=['❤️','😂','🔥','😮','🥹'];
function trap(e,box){if(e.key!=='Tab')return;const f=[...box.querySelectorAll('button,a[href],input,textarea,[tabindex]:not([tabindex="-1"]),video[controls]')].filter(x=>!x.disabled&&x.offsetParent!==null);if(!f.length)return;const a=f[0],b=f.at(-1);if(e.shiftKey&&document.activeElement===a){e.preventDefault();b.focus()}else if(!e.shiftKey&&document.activeElement===b){e.preventDefault();a.focus()}}
function openLB(i){
 if(!FLAT.length)return;if($('#lb').hidden)lastFocus=document.activeElement;
 cur=(i+FLAT.length)%FLAT.length;const m=FLAT[cur];const s=store.get(K(m.att),{r:{},mine:[],c:[]});const me=store.get('va:me','');
 if(auI!==-1&&auI!==cur)stopAudio();
 let media;
 if(m.kind==='audio')media=card(m).replace(/<button class="lnk"[\s\S]*?<\/button>/,'');
 else if(isRealVideo(m))media=`<video src="${m.file.url}" controls ${show?'':'autoplay'} playsinline></video>`;
 else media=`<img id="lbimg" src="${m.file.url}" alt="${esc(capOf(m)||'Photo de '+m.who)}" title="Cliquer pour zoomer">`;
 $('#lbm').innerHTML=`${media}<button class="nav p" id="prev" aria-label="Précédent">‹</button><button class="nav n" id="next" aria-label="Suivant">›</button>${show?'<div class="shw"><i></i></div>':''}`;
 for(const d of[-1,1]){const n=FLAT[(cur+d+FLAT.length)%FLAT.length];if(n&&n.kind==='photo'){const im=new Image();im.src=n.file.url}}
 const k=A.msgs.indexOf(m);const ctx=A.msgs.slice(Math.max(0,k-4),k+6).filter(x=>!x.skip);const f=favs().includes(m.att);
 const canShare=!!navigator.share;
 $('#lbs').innerHTML=`<header><div><b id="lbt">${esc(m.who)}</b><span>${fmtD(m.t)} · ${fmtT(m.t)} · ${cur+1} / ${FLAT.length}</span></div><button class="x" id="close" aria-label="Fermer">×</button></header>
 <div class="tools"><button class="mini" id="fav" aria-pressed="${f}">${f?'★ En couverture':'☆ Mettre en couverture'}</button><button class="mini" id="show">${show?'❚❚ Arrêter le diaporama':'▶ Diaporama'}</button><a class="mini" href="${m.file.url}" download="${esc(m.att)}">Télécharger</a>${canShare?'<button class="mini" id="sharef">Partager</button>':''}</div>
 <div class="reac" role="group" aria-label="Réactions">${RX.map(e=>`<button data-rx="${e}" aria-pressed="${s.mine.includes(e)}">${e} ${s.r[e]||''}</button>`).join('')}</div>
 <label class="capl" for="capin">Légende</label><input id="capin" class="capin" value="${esc(capOf(m))}" placeholder="Écris une légende…">
 <details class="ctx" open><summary>Dans la conversation</summary>${ctx.map(x=>`<p class="${x===m?'me':''}"><b>${esc(x.who)}</b> ${x.att?'['+({photo:'photo',video:'vidéo',audio:'vocal',sticker:'sticker'}[x.kind]||'fichier')+']':x.place?'[lieu]':''} ${esc(x.text)}</p>`).join('')}</details>
 <div class="com"><h4>Commentaires</h4><ul>${s.c.map((c,j)=>`<li>${esc(c.t)}<small>${esc(c.n)} · ${new Date(c.ts).toLocaleString('fr-FR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}${me&&c.n===me?` · <button class="delc" data-dc="${j}">Supprimer</button>`:''}</small></li>`).join('')||'<li class="fine" style="background:none;padding:0">Pas encore de commentaire.</li>'}</ul>
 <form id="cf"><input id="cn" aria-label="Ton prénom" placeholder="Ton prénom" value="${esc(me)}" list="pp" required autocomplete="given-name"><datalist id="pp">${A.people.map(p=>`<option value="${esc(p)}">`).join('')}</datalist><textarea id="ct" aria-label="Ton commentaire" placeholder="Un souvenir, une blague, la suite de l'histoire…" required></textarea><button class="send">Publier</button></form>
 <p class="fine">Gardé dans ce navigateur pour l'instant.</p></div>
 <button class="hide" id="hideit">Retirer de l'album</button>`;
 $('#lb').setAttribute('aria-labelledby','lbt');
 if($('#lb').hidden){$('#lb').hidden=false;document.body.style.overflow='hidden';$('#close').focus()}
}
function closeLB(){stopShow();stopAudio();$('#lb').hidden=true;document.body.style.overflow='';$('#lbm').innerHTML='';cur=-1;render();lastFocus?.focus?.()}
function step(d){if(cur<0)return;openLB(cur+d)}
function startShow(){if(!FLAT.length)return;show=setInterval(()=>step(1),4500);if($('#lb').hidden)openLB(0);else openLB(cur)}
function stopShow(){if(show){clearInterval(show);show=null}}
let tx=0,ty=0;
$('#lbm').addEventListener('touchstart',e=>{tx=e.touches[0].clientX;ty=e.touches[0].clientY},{passive:true});
$('#lbm').addEventListener('touchend',e=>{const dx=e.changedTouches[0].clientX-tx,dy=e.changedTouches[0].clientY-ty;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.4&&!$('#lbimg')?.classList.contains('zoom'))step(dx<0?1:-1)},{passive:true});
$('#lbm').addEventListener('click',e=>{const im=e.target.closest('#lbimg');if(!im)return;const r=im.getBoundingClientRect();im.style.transformOrigin=`${(e.clientX-r.left)/r.width*100}% ${(e.clientY-r.top)/r.height*100}%`;im.classList.toggle('zoom')});

/* ---------- command palette ---------- */
const IC={act:'<path d="M12 5v14M5 12h14"/>',day:'<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',f:'<path d="M4 6h16M7 12h10M10 18h4"/>',ph:'<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="12" cy="12" r="3.5"/>',msg:'<path d="M5 5h14v10H9l-4 4z"/>',cast:'<circle cx="9" cy="9" r="3"/><circle cx="17" cy="10" r="2.5"/><path d="M3 19c1-3.5 4-5 6-5s5 1.5 6 5M15 15.5c2.5-.5 5 .8 6 3.5"/>',play:'<path d="M7 5l12 7-12 7z"/>',share:'<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 11l7.6-3.8M8.2 13l7.6 3.8"/>',dl:'<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'};
const ico=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${IC[k]}</svg>`;
let PI=[],pa=0;
function palItems(q){
 const L=[],n=norm(q.trim());
 L.push({g:'Actions',i:'act',l:'Créer mon album',s:'Déposer un export',run:()=>$('#file').click()});
 if(FLAT.length)L.push({g:'Actions',i:'play',l:'Lancer le diaporama',s:'Plein écran, 4 s par souvenir',run:()=>startShow()});
 L.push({g:'Actions',i:'cast',l:'Voir qui a fait l\'album',s:'Distribution',run:()=>setTab('cast')});
 L.push({g:'Actions',i:'dl',l:'Livre photo',s:'Mise en page, PDF, commande',run:()=>openBook()});
 L.push({g:'Actions',i:'act',l:AI()?'Réécrire le récit avec l\'IA':'Écrire le récit avec l\'IA',s:'Texte seulement, prénoms masqués',run:()=>askAI()});
 L.push({g:'Actions',i:'dl',l:'Sauvegarder mes réglages',s:'Légendes, réactions, commentaires',run:()=>exportBackup()});
 if(navigator.share||navigator.clipboard)L.push({g:'Actions',i:'share',l:'Partager l\'app',s:'Envoyer le lien au groupe',run:()=>shareApp()});
 if(installEvt)L.push({g:'Actions',i:'dl',l:'Installer l\'app',s:'Sur l\'écran d\'accueil',run:()=>install()});
 L.push({g:'Actions',i:'f',l:'Tout déplier',run:()=>foldAll(true)},{g:'Actions',i:'f',l:'Tout replier',run:()=>foldAll(false)});
 [['all','Tout afficher'],['photo','Seulement les photos'],['video','Seulement les vidéos'],['audio','Seulement les vocaux'],['quote','Seulement les messages']].forEach(([k,l])=>L.push({g:'Filtres',i:'f',l,run:()=>{filt.type=k;setTab('album');render()}}));
 A.days.forEach((d,i)=>L.push({g:'Jours',i:'day',l:'Jour '+(i+1),s:fmtD(d.date),run:()=>openDay(i)}));
 A.people.forEach(p=>L.push({g:'Personnes',c:A.col[p],l:p,s:'Ses souvenirs',run:()=>{filt.who=new Set([p]);setTab('album');render()}}));
 let out=n?L.filter(x=>norm(x.l+' '+(x.s||'')).includes(n)):L.filter(x=>x.g!=='Filtres'&&!/^Tout (dé|re)plier$/.test(x.l));
 if(n){
  out=out.concat(A.flat.filter(m=>norm(capOf(m)+' '+m.who+' '+({photo:'photo',video:'video',audio:'vocal'}[m.kind])).includes(n)).slice(0,8).map(m=>({g:'Souvenirs',i:'ph',l:capOf(m)||({photo:'Photo',video:'Vidéo',audio:'Vocal'}[m.kind]+' de '+m.who),s:m.who+' · '+m.t.toLocaleDateString('fr-FR',{day:'numeric',month:'short'}),run:()=>{filt={who:new Set(),type:'all'};setTab('album');render();openLB(FLAT.indexOf(m))}})));
  out=out.concat(A.msgs.filter(m=>!m.att&&!m.skip&&norm(m.text).includes(n)).slice(0,8).map(m=>({g:'Messages',i:'msg',l:m.text,s:m.who,run:()=>openDay(dayIdx(m.t))})));
 }
 return out;
}
function drawPal(){
 const q=$('#pq').value;PI=palItems(q);pa=Math.min(pa,Math.max(0,PI.length-1));let g='';
 $('#plist').innerHTML=PI.length?PI.map((x,k)=>{const h=x.g!==g?`<div class="pg" role="presentation">${x.g}</div>`:'';g=x.g;return h+`<button class="pi" role="option" id="po${k}" data-pi="${k}" aria-selected="${k===pa}" tabindex="-1">${x.c?`<span class="dotp" style="background:${x.c}"></span>`:ico(x.i)}<b>${esc(x.l)}</b>${x.s?`<small>${esc(x.s)}</small>`:''}</button>`}).join(''):`<div class="pnone">Rien trouvé pour « ${esc(q)} ».</div>`;
 $('#pq').setAttribute('aria-activedescendant',PI.length?'po'+pa:'');
 $('#plist [aria-selected=true]')?.scrollIntoView({block:'nearest'});
}
function openPal(){lastFocus=document.activeElement;$('#pal').hidden=false;$('#pq').value='';pa=0;drawPal();$('#pq').focus()}
function closePal(back=true){$('#pal').hidden=true;if(back)lastFocus?.focus?.()}
function runPal(k){const x=PI[k];if(!x)return;closePal(false);x.run()}
$('#pq').addEventListener('input',()=>{pa=0;drawPal()});
$('#pq').addEventListener('keydown',e=>{if(e.key==='ArrowDown'){e.preventDefault();pa=Math.min(PI.length-1,pa+1);drawPal()}else if(e.key==='ArrowUp'){e.preventDefault();pa=Math.max(0,pa-1);drawPal()}else if(e.key==='Enter'){e.preventDefault();runPal(pa)}});
$('#plist').addEventListener('mousemove',e=>{const b=e.target.closest('[data-pi]');if(b&&+b.dataset.pi!==pa){pa=+b.dataset.pi;$$('#plist .pi').forEach(x=>x.setAttribute('aria-selected',+x.dataset.pi===pa))}});
$('#pal').addEventListener('click',e=>{if(e.target.id==='pal')closePal();const b=e.target.closest('[data-pi]');if(b)runPal(+b.dataset.pi)});
if(!/Mac|iPhone|iPad/.test(navigator.platform||navigator.userAgent))$('#kbdk').textContent='Ctrl K';

/* ---------- mascot eyes follow the pointer ---------- */
let eyeRaf=0,px=0,py=0;
addEventListener('pointermove',e=>{px=e.clientX;py=e.clientY;if(eyeRaf||reduce)return;eyeRaf=requestAnimationFrame(()=>{eyeRaf=0;for(const sv of $$('.masc svg')){const r=sv.getBoundingClientRect();const dx=px-(r.left+r.width/2),dy=py-(r.top+r.height/2);const d=Math.hypot(dx,dy)||1,k=Math.min(1.6,d/60)/d;sv.querySelectorAll('.e').forEach(el=>el.style.transform=`translate(${dx*k}px,${dy*k}px)`)}})},{passive:true});

/* ---------- actions ---------- */
function foldAll(o){if(o)$$('.day').forEach(d=>{if(!d.open)d.open=true});else $$('.day').forEach(d=>d.open=false);setTimeout(renderFilters,30)}
function download(name,blob){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)}
function exportBackup(){const o={app:'album-de-groupe',v:1,album:A.id,title:store.get(K('title'),A.title),data:{}};for(const k of store.keys(K('')))o.data[k.slice(K('').length)]=store.get(k);download('album-'+norm(o.title).replace(/[^a-z0-9]+/g,'-')+'.json',new Blob([JSON.stringify(o,null,1)],{type:'application/json'}));toast('Sauvegarde téléchargée.',3000)}
async function importBackup(f){try{const o=JSON.parse(await f.text());if(o.app!=='album-de-groupe')throw new Error('fichier inconnu');if(o.album!==A.id&&!confirmBox())return;for(const[k,v]of Object.entries(o.data||{}))store.set(K(k),v);render();toast('Réglages restaurés.',3000)}catch(e){toast('Sauvegarde illisible : '+e.message,5000)}}
function confirmBox(){toast('Cette sauvegarde vient d\'un autre album : elle est appliquée quand même.',4000);return true}
async function shareApp(){const url=location.origin+location.pathname;try{if(navigator.share){await navigator.share({title:'Album de groupe',text:'Transforme ton groupe WhatsApp de vacances en album photo.',url});return}await navigator.clipboard.writeText(url);toast('Lien copié.',2500)}catch(e){}}
async function shareFile(m){try{const b=await (await fetch(m.file.url)).blob();const file=new File([b],m.att,{type:b.type});if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:capOf(m)||m.att});else await navigator.share({title:capOf(m)||m.att,text:capOf(m)})}catch(e){}}
async function install(){if(!installEvt)return;installEvt.prompt();await installEvt.userChoice.catch(()=>{});installEvt=null;$('#inst')?.remove()}
function fillSettings(){const f=A.first,l=A.last;if(!f)return;const r=store.get(K('range'),null);$('#rfrom').min=$('#rto').min=isoD(f);$('#rfrom').max=$('#rto').max=isoD(l);$('#rfrom').value=r?isoD(new Date(r[0])):isoD(f);$('#rto').value=r?isoD(new Date(new Date(r[1]).getTime()-864e5)):isoD(l);$('#setname').textContent=store.get(K('title'),A.title)}
function applyRange(reset){const id=A.id;if(reset)store.del(K('range'));else{const a=$('#rfrom').value,b=$('#rto').value;if(!a||!b||a>b){toast('Choisis une date de début avant la date de fin.',3500);return}const s=new Date(a+'T00:00'),e=new Date(new Date(b+'T00:00').getTime()+864e5+5*3600e3);store.set('va:'+id+':range',[s.getTime(),e.getTime()])}
 const demo=A.demo;setAlbum(PARSED,FILES,TITLE,demo);toast(reset?'Toute la discussion est affichée.':'Période appliquée : '+plural(A.days.length,'jour','jours')+'.',3000)}

/* ---------- events ---------- */
document.addEventListener('click',e=>{
 const t=e.target.closest('button,a');if(!t)return;
 if(t.dataset.play!=null){play(+t.dataset.play);return}
 if(t.dataset.speed!=null){rate=rate===1?1.5:rate===1.5?2:1;if(au)au.playbackRate=rate;$$('.spd').forEach(b=>b.textContent=String(rate).replace('.',',')+'×');return}
 if(t.dataset.open!=null){openLB(+t.dataset.open);return}
 if(t.dataset.tab){setTab(t.dataset.tab);if(t.classList.contains('pill'))$('nav.tabs').scrollIntoView({behavior:reduce?'auto':'smooth'});return}
 if(t.dataset.dc!=null){const m=FLAT[cur];const s=store.get(K(m.att),{r:{},mine:[],c:[]});s.c.splice(+t.dataset.dc,1);store.set(K(m.att),s);openLB(cur);return}
 switch(t.id){
  case 'pick':case 'pick2':case 'pick3':case 'pickx':$('#file').click();return;
  case 'home':e.preventDefault();history.pushState(null,'',location.pathname);view('landing');return;
  case 'demo':if(A&&!A.demo){view('app');history.pushState(null,'','#album')}else demo();return;
  case 'slides2':startShow();return;
  case 'printb':case 'printb2':openBook();return;
  case 'aib2':case 'aiw':if(AI()&&t.id==='aib2'){$('.story')?.scrollIntoView({behavior:reduce?'auto':'smooth',block:'center'});return}askAI();return;
  case 'aire':askAI();return;
  case 'aidel':store.del(K('ai'));render();toast('Récit retiré.',2000);return;
  case 'aigo':$('#aidlg').hidden=true;if($('#airem')?.checked)store.set('va:aiok',1);runAI();return;
  case 'aino':$('#aidlg').hidden=true;lastFocus?.focus?.();return;
  case 'palbtn':openPal();return;
  case 'close':closeLB();return;
  case 'prev':step(-1);return;case 'next':step(1);return;
  case 'allp':filt.who.clear();render();return;
  case 'reset':filt={who:new Set(),type:'all'};render();return;
  case 'unhide':store.set(K('hidden'),[]);render();return;
  case 'foldall':foldAll(t.textContent==='Tout déplier');return;
  case 'slides':startShow();return;
  case 'show':show?(stopShow(),openLB(cur)):startShow();return;
  case 'sharef':shareFile(FLAT[cur]);return;
  case 'fav':{const m=FLAT[cur];let f=favs();f=f.includes(m.att)?f.filter(x=>x!==m.att):[...f,m.att];store.set(K('fav'),f);openLB(cur);toast(f.includes(m.att)?'Ajouté à la couverture.':'Retiré de la couverture.',2000);return}
  case 'hideit':{const m=FLAT[cur];store.set(K('hidden'),[...hidden(),m.att]);closeLB();toast('Retiré de l\'album. « Réafficher » le remet.',3500);return}
  case 'rapply':applyRange(false);return;case 'rreset':applyRange(true);return;
  case 'bexp':exportBackup();return;case 'bimp':$('#bfile').click();return;
  case 'wipe':for(const k of store.keys(K('')))store.del(k);render();fillSettings();toast('Les réglages de cet album sont effacés de ce navigateur.',3500);return;
  case 'wipeall':for(const k of store.keys('va:'))store.del(k);render();fillSettings();toast('Toutes les données de l\'app sont effacées de ce navigateur.',3500);return;
  case 'shareapp':shareApp();return;
  case 'inst':install();return;
 }
 if(t.dataset.demo){demo();return}
 if(t.dataset.st){$$('.stabs [role=tab]').forEach(b=>b.setAttribute('aria-selected',b===t));$$('.spanel').forEach(p=>p.hidden=p.dataset.sp!==t.dataset.st);return}
 if(t.dataset.type){filt.type=t.dataset.type;render();return}
 if(t.dataset.who!=null){const w=t.dataset.who;filt.who.has(w)?filt.who.delete(w):filt.who.add(w);render();return}
 if(t.dataset.rx){const m=FLAT[cur];const s=store.get(K(m.att),{r:{},mine:[],c:[]});const x=t.dataset.rx;
  if(s.mine.includes(x)){s.mine=s.mine.filter(y=>y!==x);s.r[x]=Math.max(0,(s.r[x]||1)-1)}else{s.mine.push(x);s.r[x]=(s.r[x]||0)+1}
  store.set(K(m.att),s);t.setAttribute('aria-pressed',s.mine.includes(x));t.textContent=x+' '+(s.r[x]||'');t.classList.remove('pop');void t.offsetWidth;t.classList.add('pop')}
});
document.addEventListener('click',e=>{const w=e.target.closest('[data-seek]');if(!w)return;const r=w.getBoundingClientRect();play(+w.dataset.seek,Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)))});
document.addEventListener('submit',e=>{if(e.target.id!=='cf')return;e.preventDefault();const m=FLAT[cur];const s=store.get(K(m.att),{r:{},mine:[],c:[]});
 const n=$('#cn').value.trim(),t=$('#ct').value.trim();if(!n||!t)return;store.set('va:me',n);s.c.push({n,t,ts:Date.now()});store.set(K(m.att),s);openLB(cur);$('#ct')?.focus()});
document.addEventListener('change',e=>{if(e.target.id==='capin'){const m=FLAT[cur];const c=store.get(K('caps'),{});c[m.att]=e.target.value.trim();store.set(K('caps'),c);toast('Légende enregistrée.',1800)}});
document.addEventListener('keydown',e=>{
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();$('#pal').hidden?openPal():closePal();return}
 if(!$('#pal').hidden){if(e.key==='Escape')closePal();else trap(e,$('#pal'));return}
 if(!$('#aidlg').hidden){if(e.key==='Escape')$('#aidlg').hidden=true;else trap(e,$('#aidlg'));return}
 if(!$('#lb').hidden){trap(e,$('#lb'));if(e.target.matches('input,textarea')){if(e.key==='Escape')e.target.blur();return}
  if(e.key==='Escape')closeLB();else if(e.key==='ArrowLeft')step(-1);else if(e.key==='ArrowRight')step(1);else if(e.key===' '&&!e.target.matches('button,a,video')){e.preventDefault();show?(stopShow(),openLB(cur)):startShow()}return}
 if(e.target.closest('#tl')&&['ArrowLeft','ArrowRight'].includes(e.key)){const tabs=$$('#tl [role=tab]');const i=tabs.indexOf(e.target)+(e.key==='ArrowRight'?1:-1);const n=tabs[(i+tabs.length)%tabs.length];setTab(n.dataset.tab);n.focus();return}
 if(e.key==='/'&&!e.target.matches('input,textarea,[contenteditable]')){e.preventDefault();openPal()}});
document.addEventListener('focusout',e=>{
 if(e.target.id==='ttl'){const v=e.target.textContent.trim();if(v)store.set(K('title'),v);else e.target.textContent=store.get(K('title'),A.title)}
 if(e.target.dataset?.mk){const o=store.get(K('mt'),{});const v=e.target.textContent.trim();if(v)o[e.target.dataset.mk]=v;else delete o[e.target.dataset.mk];store.set(K('mt'),o)}});
document.addEventListener('keydown',e=>{if((e.target.id==='ttl'||e.target.dataset?.mk)&&e.key==='Enter'){e.preventDefault();e.target.blur()}});
addEventListener('hashchange',()=>{const m=location.hash.match(/^#jour-(\d+)$/);if(m){if(!A)demo();openDay(+m[1]-1)}});
addEventListener('popstate',()=>{const h=location.hash;if(!h||/^#(comment|fonctionnalites|confiance|faq)$/.test(h)){view('landing');return}if(h==='#exemple'&&(!A||!A.demo)){demo();return}if(A)view('app')});
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvt=e;if(!$('#inst'))$('#footx').insertAdjacentHTML('beforeend',' <button class="mini" id="inst">Installer l\'app</button>')});

/* ---------- landing: live previews, steps, feature showcase ---------- */
function landing(){
 const tabsKeys=(box,sel,go)=>box.addEventListener('keydown',e=>{const k=e.key;if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(k))return;e.preventDefault();const b=$$(sel),i=b.indexOf(document.activeElement);let n=k==='Home'?0:k==='End'?b.length-1:i+(k==='ArrowRight'||k==='ArrowDown'?1:-1);n=(n+b.length)%b.length;go(n,true);b[n].focus()});
 /* steps: auto-advance with a progress bar, any click takes over */
 const sb=$$('.steps2 [role=tab]'),stv=$('#stv');let si=0,sT=0,sOn=false;
 const goStep=(n,user)=>{si=n;sb.forEach((b,i)=>{b.setAttribute('aria-selected',i===n);b.tabIndex=i===n?0:-1;b.classList.toggle('done',i<n)});stv.dataset.s=n;stv.setAttribute('aria-labelledby','st'+n);
  const p=sb[n].querySelector('.prog');p.classList.remove('run');void p.offsetWidth;clearTimeout(sT);if(sOn&&!reduce){p.classList.add('run');sT=setTimeout(()=>goStep((si+1)%sb.length),n===2?7000:4800)}};
 sb.forEach((b,i)=>b.addEventListener('click',()=>goStep(i,true)));tabsKeys($('.steps2'),'.steps2 [role=tab]',goStep);
 /* features: rotate until the visitor picks one */
 const fb=$$('.ft-l [role=tab]'),ftv=$('#ftv');let fi=0,fT=0,fOn=false,fUser=false,tyT=0;
 const typed=$('.typed');
 const type=()=>{clearTimeout(tyT);const s=typed.dataset.text;if(reduce){typed.textContent=s;return}let i=0;typed.textContent='';const tick=()=>{i+=1+(Math.random()*2|0);typed.textContent=s.slice(0,i);if(i<s.length)tyT=setTimeout(tick,22)};tick()};
 const goF=(n,user)=>{if(user)fUser=true;fi=n;fb.forEach((b,i)=>{b.setAttribute('aria-selected',i===n);b.tabIndex=i===n?0:-1});ftv.dataset.f=n;
  ftv.classList.remove('swap');void ftv.offsetWidth;ftv.classList.add('swap');if(n===2)type();
  clearTimeout(fT);if(fOn&&!fUser&&!reduce)fT=setTimeout(()=>goF((fi+1)%fb.length),n===2?8000:5200)};
 fb.forEach((b,i)=>b.addEventListener('click',()=>goF(i,true)));tabsKeys($('.ft-l'),'.ft-l [role=tab]',goF);
 /* only animate what is on screen */
 const io=new IntersectionObserver(es=>es.forEach(e=>{const on=e.isIntersecting;
  if(e.target===stv.closest('.how')){if(on!==sOn){sOn=on;goStep(si)}}
  else if(e.target===ftv.closest('.feats')){if(on!==fOn){fOn=on;if(on)goF(fi);else clearTimeout(fT)}}
  else if(on){e.target.classList.add('in');io.unobserve(e.target)}}),{threshold:.25});
 io.observe(stv.closest('.how'));io.observe(ftv.closest('.feats'));$$('#landing .rv').forEach(x=>io.observe(x));
 sb.forEach((b,i)=>{b.tabIndex=i?-1:0});fb.forEach((b,i)=>{b.tabIndex=i?-1:0});
}

/* ---------- AI story: pseudonymised text only, after consent ---------- */
let aiBusy=false;
function aiText(){
 const code=new Map(A.people.map((p,i)=>[p,'P'+(i+1)]));
 const words=A.people.flatMap(p=>[p,...p.split(/\s+/).filter(w=>w.length>2)].map(w=>[w,code.get(p)])).sort((a,b)=>b[0].length-a[0].length);
 const rx=words.map(([w,c])=>[new RegExp('(^|[^\\p{L}])'+w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![\\p{L}])','giu'),c]);
 const mask=s=>{for(const[r,c]of rx)s=s.replace(r,'$1'+c);return s};
 const make=cap=>{let o=`Groupe de ${A.people.length} personnes : ${A.people.map(p=>code.get(p)).join(', ')}.\n`;
  A.days.forEach((d,i)=>{o+=`\n## Jour ${i+1}, ${fmtD(d.date)}\n`;d.moments.forEach(mo=>{o+=`### Moment ${mo.key}, ${fmtT(mo.start)}\n`;
   for(const m of mo.msgs){if(m.skip)continue;const tag=m.att?({photo:'[photo]',video:'[vidéo]',audio:'[vocal]'}[m.kind]||''):m.place?'[lieu partagé]':'';
    const tx=mask((m.text||'').replace(/https?:\S+/g,'[lien]')).slice(0,cap);if(!tag&&tx.length<2)continue;o+=`${fmtT(m.t)} ${code.get(m.who)}: ${tag}${tag&&tx?' ':''}${tx}\n`}})});return o};
 let t=make(280);if(t.length>55000)t=make(110);if(t.length>55000)t=t.slice(0,55000);
 return t;
}
function unmask(v){if(typeof v==='string')return v.replace(/\bP(\d{1,2})\b/g,(x,n)=>A.people[n-1]||x);if(Array.isArray(v))return v.map(unmask);if(v&&typeof v==='object'){const o={};for(const k in v)o[k]=unmask(v[k]);return o}return v}
function askAI(){if(!A||!A.days.length||aiBusy)return;if(store.get('va:aiok',0)){runAI();return}lastFocus=document.activeElement;$('#aidlg').hidden=false;$('#aigo').focus()}
async function runAI(){
 aiBusy=true;render();$('.story')?.scrollIntoView({behavior:reduce?'auto':'smooth',block:'center'});
 try{const r=await fetch('/api/story',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({text:aiText()})});
  const j=await r.json().catch(()=>({error:'Réponse illisible du serveur.'}));
  if(j.code==='off'){store.set('va:aioff',Date.now());aiBusy=false;render();toast('Le récit par l\'IA n\'est pas encore activé sur ce site. Tout le reste fonctionne.',5000);return}
  if(!r.ok||!j.story)throw new Error(j.error||('erreur '+r.status));
  store.del('va:aioff');
  const s=unmask(j.story);s.at=Date.now();store.set(K('ai'),s);aiBusy=false;render();toast('Le récit est écrit. Chaque titre reste modifiable.',3500);
 }catch(e){aiBusy=false;render();toast(/fetch|network/i.test(e.message)?'Pas de connexion : le récit a besoin d\'internet.':e.message,5000)}
}
function storyCard(){
 if(!A.days.length)return'';
 if(aiBusy)return `<section class="story busy" aria-busy="true"><span class="aib">✦ L'IA écrit le récit…</span><div class="sk"><i></i><i></i><i></i></div><p class="sm">Elle lit ${plural(A.msgs.filter(m=>!m.skip).length,'message','messages')}, prénoms masqués. Une dizaine de secondes.</p></section>`;
 const s=AI();
 if(!s&&Date.now()-store.get('va:aioff',0)<36e5)return `<section class="story inv off"><div><span class="aib">✦ Bientôt</span><h2>Le récit par l'IA arrive bientôt</h2><p>Il n'est pas encore activé sur ce site. Ton album, le diaporama et le livre photo marchent sans lui.</p></div><button class="mini" id="aiw">Réessayer</button></section>`;
 if(s)return `<section class="story"><span class="aib">✦ Le récit du voyage · écrit par l'IA</span>${s.title?`<h2>${esc(s.title)}</h2>`:''}<p>${esc(s.summary||'')}</p><div class="sr"><button class="mini" id="printb2">Voir dans le livre photo</button><button class="mini" id="aire">Réécrire</button><button class="mini" id="aidel">Retirer</button></div></section>`;
 return `<section class="story inv"><div><span class="aib">✦ Nouveau</span><h2>Laisse l'IA raconter le voyage</h2><p>Un titre, un résumé, quelques lignes par jour et un nom pour chaque moment. Elle ne lit que le texte, prénoms masqués : jamais les photos ni les vocaux.</p></div><button class="cta sm" id="aiw"><span class="spark" aria-hidden="true">✦</span>Écrire le récit</button></section>`;
}

/* ---------- photo book studio: an automatic layout, then every page can be edited ---------- */
const BK_FMT={sq:{w:216,h:216,l:'Carré 21,6 × 21,6 cm'},ls:{w:279,h:216,l:'Paysage 27,9 × 21,6 cm'}};
const BK_LAY={cover:{n:1,l:'Couverture'},intro:{n:1,l:'Ouverture'},opener:{n:1,l:'Début de journée'},p1:{n:1,l:'1 photo'},p2:{n:2,l:'2 photos'},p3:{n:3,l:'3 photos'},p4:{n:4,l:'4 photos'},quote:{n:0,l:'Réplique'},text:{n:0,l:'Texte'},end:{n:0,l:'Fin'}};
const BK_PICK=['p1','p2','p3','p4','opener','quote','text'];
const BK_ICO={p1:'<rect x="3" y="3" width="18" height="18" rx="1"/>',p2:'<rect x="3" y="4" width="8" height="16" rx="1"/><rect x="13" y="4" width="8" height="16" rx="1"/>',p3:'<rect x="3" y="4" width="10" height="16" rx="1"/><rect x="15" y="4" width="6" height="7" rx="1"/><rect x="15" y="13" width="6" height="7" rx="1"/>',p4:'<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/>',opener:'<path d="M4 5h9M4 8h6"/><rect x="4" y="11" width="16" height="9" rx="1"/>',quote:'<path d="M7 9h3v4c0 2-1 3-3 3M14 9h3v4c0 2-1 3-3 3"/>',text:'<path d="M5 6h14M5 10h14M5 14h10M5 18h7"/>'};
let BK=null,bsel=0,bslot=null,bkSaveT=0;
const bkUid=()=>Math.random().toString(36).slice(2,9);
const bkPool=()=>A.flat.filter(m=>m.file&&(m.kind==='photo'||(m.kind==='video'&&m.file.demo)));
const bkMedia=a=>a&&A.flat.find(m=>m.att===a);
const bkSave=()=>{clearTimeout(bkSaveT);bkSaveT=setTimeout(()=>store.set(K('book'),BK),250)};
const cap1=s=>s?s[0].toUpperCase()+s.slice(1):'';
function bkDates(){const f=A.days[0].date,l=A.days.at(-1).date;const o={day:'numeric',month:'long'};return f.getTime()===l.getTime()?fmtD(f):`${f.toLocaleDateString('fr-FR',o)} – ${l.toLocaleDateString('fr-FR',{...o,year:'numeric'})}`}
function bkBuild(fmt){
 const s=AI(),pool=bkPool(),fv=favs(),used=new Set();
 const take=m=>{if(m)used.add(m.att);return m?{a:m.att,x:50,y:50}:null};
 const best=list=>list.find(m=>fv.includes(m.att)&&!used.has(m.att))||list.find(m=>capOf(m)&&!used.has(m.att))||list.find(m=>!used.has(m.att));
 const score=m=>(LAUGH.test(m.text)?3:0)+Math.min(m.text.length,120)/40;
 const P=[];
 const cov=best(pool.filter(m=>fv.includes(m.att)))||best(pool.filter(m=>m.day===A.days[Math.floor(A.days.length/2)]))||best(pool);
 P.push({t:'cover',ph:[take(cov)],tx:{kick:'Souvenirs de vacances',title:store.get(K('title'),s?.title||A.title),sub:bkDates()}});
 const op=best(pool);
 P.push({t:'intro',ph:[take(op)],tx:{kick:'Le voyage',title:`${plural(A.days.length,'jour','jours')}, ${plural(A.people.length,'ami','amis')}`,body:s?.summary||`${plural(pool.length,'photo','photos')} et ${plural(A.msgs.filter(m=>!m.att&&!m.skip).length,'message','messages')} échangés. Voici ce qu'on en garde.`,who:A.people.join(' · '),cap0:op?capOf(op):''}});
 A.days.forEach((d,i)=>{
  const ds=s?.days?.find(x=>x.day===i+1),dp=pool.filter(m=>m.day===d&&visible(m));
  const qs=d.moments.flatMap(mo=>mo.msgs.filter(m=>!m.att&&!m.skip&&!m.place&&m.text.length>14)).sort((a,b)=>score(b)-score(a));
  const o=take(best(dp));const om=o&&bkMedia(o.a);
  P.push({t:'opener',ph:[o],tx:{kick:'Jour '+(i+1),date:cap1(fmtD(d.date)),title:ds?.title||'',body:ds?.story||(qs[0]?`« ${qs[0].text} »  ${qs[0].who}`:''),cap0:om?capOf(om):''}});
  if(!ds?.story&&qs[0])qs.shift();
  const rest=dp.filter(m=>!used.has(m.att));const seq=[3,4,2,1,4,3,2];let k=0,j=(i*2)%seq.length;
  while(k<rest.length){const left=rest.length-k;let n=left<=4?left:seq[j++%seq.length];if(left-n===1&&n<4)n++;
   const grp=rest.slice(k,k+n);k+=n;const tx={};grp.forEach((m,x)=>tx['cap'+x]=capOf(m));P.push({t:'p'+grp.length,ph:grp.map(take),tx})}
  if(qs[0]&&dp.length>=3)P.push({t:'quote',ph:[],tx:{body:qs[0].text,who:`${qs[0].who}, ${fmtT(qs[0].t)}`}});
 });
 P.push({t:'end',ph:[],tx:{kick:'Merci',title:'À la prochaine aventure',body:A.people.join(', '),foot:'Fait avec Album de groupe'}});
 return {v:1,fmt:fmt||'sq',pages:P.map(p=>({id:bkUid(),...p}))};
}
function bkField(pg,k,cls,ph,mode,tag='div'){
 const v=pg.tx[k]||'';if(mode!=='ed'&&!v)return '';
 return `<${tag} class="${cls}"${mode==='ed'?` contenteditable="plaintext-only" spellcheck="false" data-k="${k}" data-ph="${ph}"`:''}>${esc(v)}</${tag}>`;
}
function bkSlot(pg,pi,si,mode,capCls='sl-c'){
 const s=pg.ph[si],m=s&&bkMedia(s.a),on=mode==='ed'&&bslot&&bslot.pi===pi&&bslot.si===si;
 return `<figure class="sl${on?' on':''}${m?'':' none'}" data-si="${si}">${m?`<img src="${m.file.url}" alt="" draggable="false" style="object-position:${s.x}% ${s.y}%${s.fit==='contain'?';object-fit:contain':''}">`:mode==='ed'?`<span class="sl-e">+ Photo</span>`:''}${capCls?bkField(pg,'cap'+si,capCls,'Légende',mode,'figcaption'):''}</figure>`;
}
function bkPage(pg,pi,mode){
 const f=BK_FMT[BK.fmt],t=pg.t,folio=!['cover','p1','end'].includes(t)?`<span class="fo">${pi}</span>`:'';
 const F=(k,c,ph,tag)=>bkField(pg,k,c,ph,mode,tag),S=(si,c)=>bkSlot(pg,pi,si,mode,c);
 let h='';
 if(t==='cover')h=`<div class="cv-ph">${S(0,'')}</div><div class="cv-t">${F('kick','kk','Sur-titre')}${F('title','tt','Titre du livre','h1')}${F('sub','sb','Dates')}</div>`;
 else if(t==='intro')h=`<div class="pad">${F('kick','kk','Sur-titre')}${F('title','tt','Titre','h2')}${F('body','bd','Quelques mots sur le voyage')}${F('who','who','Les voyageurs')}</div><div class="in-ph">${S(0)}</div>`;
 else if(t==='opener')h=`<div class="pad"><div class="op-h">${F('kick','op-n','Jour')}${F('date','op-d','Date')}</div>${F('title','tt','Titre de la journée','h2')}${F('body','bd','Le récit de la journée')}<div class="op-ph">${S(0)}</div></div>`;
 else if(t==='p1')h=S(0,'sl-c ov');
 else if(/^p[234]$/.test(t))h=`<div class="pad g g${BK_LAY[t].n}">${[...Array(BK_LAY[t].n)].map((_,i)=>S(i)).join('')}</div>`;
 else if(t==='quote')h=`<div class="pad q"><span class="qm" aria-hidden="true">“</span>${F('body','quo','La réplique')}${F('who','who','Qui, quand')}</div>`;
 else if(t==='text')h=`<div class="pad tx">${F('title','tt','Titre','h2')}${F('body','bd','Ton texte')}</div>`;
 else if(t==='end')h=`<div class="pad en">${F('kick','kk','Sur-titre')}${F('title','tt','Titre','h2')}${F('body','who','Les voyageurs')}${F('foot','sig','Signature')}</div>`;
 return `<div class="bp bp-${t}${mode==='pr'?' pr':''}" data-pi="${pi}" style="--r:${f.w/f.h}">${h}${folio}</div>`;
}
function bkSpreads(){const n=BK.pages.length,S=[[0]];for(let i=1;i<n;i+=2)S.push(i+1<n?[i,i+1]:[i]);return S}
function openBook(){
 if(!A||!A.days.length)return;
 BK=store.get(K('book'),null);if(!BK||!BK.pages?.length)BK=bkBuild();bsel=0;bslot=null;
 lastFocus=document.activeElement;$('#bk').hidden=false;document.body.style.overflow='hidden';bkDraw();$('#bkx').focus();
}
function closeBook(){$('#bk').hidden=true;$('#bkord').hidden=true;document.body.style.overflow='';store.set(K('book'),BK);lastFocus?.focus?.()}
function bkDraw(){
 const sp=bkSpreads(),cur=sp.find(s=>s.includes(bsel))||sp[0],mob=matchMedia('(max-width:900px)').matches;
 $('#bkfmt').value=BK.fmt;$('#bkn').textContent=plural(BK.pages.length,'page','pages')+' · '+BK_FMT[BK.fmt].l;
 $('#bkpages').innerHTML=sp.map(s=>`<div class="bk-sp${s.includes(bsel)?' on':''}${s.length<2?' one':''}">${s.map(i=>`<button class="bk-th${i===bsel?' on':''}" data-bp="${i}" aria-label="Page ${i+1}, ${BK_LAY[BK.pages[i].t].l}">${bkPage(BK.pages[i],i,'th')}</button>`).join('')}</div>`).join('');
 const show=mob?[bsel]:cur;
 $('#bkstage').innerHTML=`<div class="spread" style="--cols:${show.length}">${show.map(i=>bkPage(BK.pages[i],i,'ed').replace('class="bp ',`class="bp${i===bsel?' sel':''} `)).join('')}</div><div class="bk-nav"><button class="mini" id="bkprev" ${bsel?'':'disabled'} aria-label="Page précédente">←</button><span>Page ${bsel+1} / ${BK.pages.length}</span><button class="mini" id="bknext" ${bsel<BK.pages.length-1?'':'disabled'} aria-label="Page suivante">→</button></div>`;
 bkSide();
 $('#bkpages .bk-th.on')?.scrollIntoView({block:'nearest',inline:'nearest'});
}
function bkSide(){
 const pg=BK.pages[bsel],fixed=['cover','intro','end'].includes(pg.t),n=BK_LAY[pg.t].n;
 const usedC={};BK.pages.forEach(p=>p.ph.slice(0,BK_LAY[p.t].n).forEach(s=>{if(s)usedC[s.a]=(usedC[s.a]||0)+1}));
 const pool=bkPool(),sl=bslot&&bslot.pi===bsel?pg.ph[bslot.si]:null;
 $('#bkside').innerHTML=`<section><h3>Mise en page</h3>${fixed?`<p class="fine">${BK_LAY[pg.t].l} : la mise en page est fixe, change ses photos et ses textes.</p>`:`<div class="lays">${BK_PICK.map(k=>`<button class="lay${pg.t===k?' on':''}" data-lay="${k}" aria-pressed="${pg.t===k}" title="${BK_LAY[k].l}"><svg viewBox="0 0 24 24" aria-hidden="true">${BK_ICO[k]}</svg><span>${BK_LAY[k].l}</span></button>`).join('')}</div>`}
 <div class="pacts">${pg.t!=='cover'?`<button class="mini" data-pa="up" ${bsel>1?'':'disabled'}>↑ Avancer</button><button class="mini" data-pa="down" ${bsel<BK.pages.length-1&&bsel>0?'':'disabled'}>↓ Reculer</button><button class="mini" data-pa="dup">Dupliquer</button><button class="mini warn" data-pa="del">Supprimer</button>`:''}<button class="mini" data-pa="add">+ Page après</button></div></section>
 ${n?`<section><h3>${sl?'Photo sélectionnée':'Photos'}</h3>${sl?`<p class="fine">Glisse dans la photo pour la recadrer.</p><div class="pacts"><button class="mini" data-sa="fit">${sl.fit==='contain'?'Remplir le cadre':'Photo entière'}</button><button class="mini" data-sa="center">Recentrer</button><button class="mini warn" data-sa="rm">Retirer</button></div>`:`<p class="fine">Clique un cadre de la page, puis une photo ci-dessous. Tu peux aussi la glisser sur un cadre.</p>`}
 <div class="tray">${A.days.map((d,i)=>{const ph=pool.filter(m=>m.day===d);return ph.length?`<h4>Jour ${i+1}</h4><div class="tg">${ph.map(m=>`<button class="ti${usedC[m.att]?' used':''}" data-tray="${esc(m.att)}" draggable="true" title="${esc(capOf(m)||m.who)}"><img src="${m.file.url}" alt="" loading="lazy">${usedC[m.att]?`<i>${usedC[m.att]}</i>`:''}</button>`).join('')}</div>`:''}).join('')}</div></section>`:''}
 <section><h3>Textes</h3><p class="fine">Clique sur un texte de la page pour l'écrire. Une zone vide n'est pas imprimée.</p></section>`;
}
function bkSet(pi,si,att){const pg=BK.pages[pi];while(pg.ph.length<=si)pg.ph.push(null);const m=bkMedia(att);pg.ph[si]={a:att,x:50,y:50};if(!pg.tx['cap'+si]&&m)pg.tx['cap'+si]=capOf(m);bslot={pi,si};bkSave();bkDraw()}
function bkPa(a){
 const P=BK.pages,pg=P[bsel];
 if(a==='up'&&bsel>1){[P[bsel-1],P[bsel]]=[P[bsel],P[bsel-1]];bsel--}
 else if(a==='down'&&bsel<P.length-1){[P[bsel+1],P[bsel]]=[P[bsel],P[bsel+1]];bsel++}
 else if(a==='dup'){P.splice(bsel+1,0,{...structuredClone(pg),id:bkUid()});bsel++}
 else if(a==='del'){if(P.length<=2)return;P.splice(bsel,1);bsel=Math.min(bsel,P.length-1);toast('Page supprimée.',2000)}
 else if(a==='add'){P.splice(bsel+1,0,{id:bkUid(),t:'p2',ph:[],tx:{}});bsel++}
 bslot=null;bkSave();bkDraw();
}
async function bkPrint(bleed){
 store.set(K('book'),BK);const f=BK_FMT[BK.fmt],b=bleed?3:0;
 $('#bkcss').textContent=`@page{size:${f.w+2*b}mm ${f.h+2*b}mm;margin:0}#book .bp{width:${f.w+2*b}mm;height:${f.h+2*b}mm;--bl:${b}mm}`;
 const el=$('#book');el.innerHTML=BK.pages.map((p,i)=>bkPage(p,i,'pr')).join('');
 toast('Préparation du livre…',0);
 await Promise.all([...el.querySelectorAll('img')].map(im=>im.decode?im.decode().catch(()=>{}):null));
 const t=document.title;document.title=(BK.pages[0].tx.title||'Livre photo')+(bleed?' - impression':'');
 toast('Dans la fenêtre d\'impression : « Enregistrer au format PDF », marges « Aucune », arrière-plans activés.',7000);
 setTimeout(()=>{window.print();setTimeout(()=>document.title=t,500)},150);
}
addEventListener('afterprint',()=>{$('#book').innerHTML=''});
/* studio events */
$('#bk').addEventListener('click',e=>{
 const t=e.target.closest('button,figure,.bp,a');if(!t)return;
 if(t.id==='bkx'){closeBook();return}
 if(t.id==='bkprev'){bsel=Math.max(0,bsel-1);bslot=null;bkDraw();return}
 if(t.id==='bknext'){bsel=Math.min(BK.pages.length-1,bsel+1);bslot=null;bkDraw();return}
 if(t.id==='bkpdf'){bkPrint(false);return}
 if(t.id==='bkorder'){$('#bkord').hidden=false;$('#bkpdf2').focus();return}
 if(t.id==='bkreset'){if(t.dataset.sure){BK=bkBuild(BK.fmt);bsel=0;bslot=null;store.set(K('book'),BK);bkDraw();toast('Nouvelle mise en page faite à partir de l\'album.',3000);return}t.dataset.sure=1;t.textContent='Tout refaire ? Clique encore';setTimeout(()=>{if(t.isConnected){delete t.dataset.sure;t.innerHTML='Refaire<span class="lg"> la mise en page</span>'}},3500);return}
 if(t.dataset.bp!=null){bsel=+t.dataset.bp;bslot=null;bkDraw();return}
 if(t.dataset.lay){const pg=BK.pages[bsel];pg.t=t.dataset.lay;bslot=null;bkSave();bkDraw();return}
 if(t.dataset.pa){bkPa(t.dataset.pa);return}
 if(t.dataset.sa&&bslot){const pg=BK.pages[bslot.pi],s=pg.ph[bslot.si];if(!s)return;
  if(t.dataset.sa==='fit')s.fit=s.fit==='contain'?'':'contain';else if(t.dataset.sa==='center'){s.x=50;s.y=50}else if(t.dataset.sa==='rm'){pg.ph[bslot.si]=null}
  bkSave();bkDraw();return}
 if(t.dataset.tray){const pg=BK.pages[bsel],n=BK_LAY[pg.t].n;if(!n){toast('Cette page n\'a pas de cadre photo. Choisis une autre mise en page.',3000);return}
  let si=bslot&&bslot.pi===bsel?bslot.si:-1;if(si<0){si=[...Array(n).keys()].find(i=>!pg.ph[i]||!bkMedia(pg.ph[i].a));if(si==null){toast('Clique d\'abord le cadre à remplacer.',2500);return}}
  bkSet(bsel,si,t.dataset.tray);return}
 if(t.matches('figure.sl')&&!e.target.closest('figcaption')){const p=t.closest('.bp');const pi=+p.dataset.pi;if(t.closest('#bkpages'))return;bsel=pi;const si=+t.dataset.si;bslot=bslot&&bslot.pi===pi&&bslot.si===si?null:{pi,si};bkDraw();return}
 if(t.matches('.bp')&&t.closest('#bkstage')&&!e.target.closest('[contenteditable]')){const pi=+t.dataset.pi;if(pi!==bsel){bsel=pi;bslot=null;bkDraw()}}
});
$('#bk').addEventListener('input',e=>{const k=e.target.dataset?.k;if(!k)return;const pi=+e.target.closest('.bp').dataset.pi;BK.pages[pi].tx[k]=e.target.textContent.trim();bkSave()});
$('#bk').addEventListener('focusout',e=>{if(e.target.dataset?.k){const pi=+e.target.closest('.bp').dataset.pi;const th=$(`#bkpages .bk-th[data-bp="${pi}"]`);if(th)th.innerHTML=bkPage(BK.pages[pi],pi,'th')}});
$('#bk').addEventListener('keydown',e=>{
 if(e.target.dataset?.k){if(e.key==='Escape')e.target.blur();if(e.key==='Enter'&&!['body'].includes(e.target.dataset.k)){e.preventDefault();e.target.blur()}return}
 if(!$('#bkord').hidden){if(e.key==='Escape')$('#bkord').hidden=true;else trap(e,$('#bkord'));return}
 if(e.key==='Escape'){closeBook();return}
 if(e.target.matches('input,select,textarea'))return;
 if(e.key==='ArrowRight'&&bsel<BK.pages.length-1){bsel++;bslot=null;bkDraw()}else if(e.key==='ArrowLeft'&&bsel>0){bsel--;bslot=null;bkDraw()}else trap(e,$('#bk'));
});
$('#bkfmt').addEventListener('change',e=>{BK.fmt=e.target.value;bkSave();bkDraw()});
$('#bk').addEventListener('dragstart',e=>{const t=e.target.closest('[data-tray]');if(t){e.dataTransfer.setData('text/x-att',t.dataset.tray);e.dataTransfer.effectAllowed='copy'}});
$('#bk').addEventListener('dragover',e=>{const f=e.target.closest('#bkstage figure.sl');if(f&&[...e.dataTransfer.types].includes('text/x-att')){e.preventDefault();$$('#bkstage .sl.dz').forEach(x=>x.classList.remove('dz'));f.classList.add('dz')}});
$('#bk').addEventListener('drop',e=>{const f=e.target.closest('#bkstage figure.sl');const a=e.dataTransfer.getData('text/x-att');if(!f||!a)return;e.preventDefault();e.stopPropagation();bsel=+f.closest('.bp').dataset.pi;bkSet(bsel,+f.dataset.si,a)});
/* reframe: drag inside the selected photo */
$('#bk').addEventListener('pointerdown',e=>{
 const im=e.target.closest('#bkstage figure.sl.on img');if(!im)return;e.preventDefault();
 const f=im.closest('figure'),pg=BK.pages[bslot.pi],s=pg.ph[bslot.si],r=f.getBoundingClientRect(),x0=e.clientX,y0=e.clientY,sx=s.x,sy=s.y;
 im.setPointerCapture(e.pointerId);f.classList.add('pan');
 const mv=ev=>{s.x=Math.max(0,Math.min(100,sx-(ev.clientX-x0)/r.width*100));s.y=Math.max(0,Math.min(100,sy-(ev.clientY-y0)/r.height*100));im.style.objectPosition=`${s.x}% ${s.y}%`};
 const up=()=>{im.removeEventListener('pointermove',mv);f.classList.remove('pan');bkSave();const th=$(`#bkpages .bk-th[data-bp="${bslot.pi}"]`);if(th)th.innerHTML=bkPage(pg,bslot.pi,'th')};
 im.addEventListener('pointermove',mv);im.addEventListener('pointerup',up,{once:true});im.addEventListener('pointercancel',up,{once:true});
});
$('#bkord').addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;if(t.id==='bkpdf2'){$('#bkord').hidden=true;bkPrint(true)}if(t.id==='bkordx')$('#bkord').hidden=true});
let bkMob=matchMedia('(max-width:900px)');bkMob.addEventListener('change',()=>{if(!$('#bk').hidden)bkDraw()});


/* ---------- loading real exports ---------- */
let urls=[];
async function load(list){
 try{
  const files={},made=[];let chat=null,name='',bytes=0;
  for(const f of list){
   if(/\.zip$/i.test(f.name)||f.type==='application/zip'){
    if(!window.JSZip){toast('La bibliothèque zip n\'a pas chargé. Décompresse et sélectionne les fichiers.',6000);return}
    name=f.name;toast('Ouverture du zip ('+Math.round(f.size/1048576)+' Mo)…',0,0);
    const z=await JSZip.loadAsync(f);const ents=Object.values(z.files).filter(x=>!x.dir&&!/__MACOSX|\/\._/.test(x.name));let k=0;
    for(const en of ents){const base=en.name.split('/').pop();
     if(/\.txt$/i.test(base)&&(!chat||/chat/i.test(base)))chat=await en.async('string');
     else{const ext=base.split('.').pop().toLowerCase();const b=await en.async('blob');bytes+=b.size;const u=URL.createObjectURL(new Blob([b],{type:MIME[ext]||''}));made.push(u);files[base.toLowerCase()]={url:u}}
     if(++k%4===0||k===ents.length)toast('Lecture des médias… '+k+' / '+ents.length,0,k/ents.length)}
   }else if(/\.txt$/i.test(f.name)){chat=await f.text();name=name||f.name}
   else if(/\.json$/i.test(f.name)){await importBackup(f);return}
   else{const u=URL.createObjectURL(f);made.push(u);files[f.name.toLowerCase()]={url:u}}
  }
  if(!chat){made.forEach(u=>URL.revokeObjectURL(u));toast('Pas de fichier de discussion (_chat.txt) trouvé dans ce que tu as déposé.',6000);return}
  const parsed=parseChat(chat);
  if(!parsed.msgs.length){made.forEach(u=>URL.revokeObjectURL(u));toast('Je ne reconnais pas ce format de discussion WhatsApp.',6000);return}
  urls.forEach(u=>URL.revokeObjectURL(u));urls=made;stopAudio();
  const t=name.replace(/\.(zip|txt)$/i,'').replace(/^(WhatsApp Chat( with| -)?|Discussion WhatsApp avec)\s*/i,'').replace(/_chat/i,'').trim();
  setAlbum(parsed,files,parsed.group||t,false);history.replaceState(null,'',location.pathname);
  scrollTo({top:0,behavior:reduce?'auto':'smooth'});
  toast(A.noMedia?`Album prêt, mais sans photos : l'export a été fait sans les médias.`:`Ton album est prêt : ${plural(A.msgs.length,'message','messages')}, ${plural(A.flat.length,'média','médias')}${A.missing?`, ${A.missing} introuvables dans l'export`:''}. Rien n'a quitté ton navigateur.`,6000);
 }catch(err){toast('Lecture impossible : '+err.message,6000)}
}
$('#file').addEventListener('change',e=>{if(e.target.files.length)load([...e.target.files]);e.target.value=''});
$('#bfile').addEventListener('change',e=>{if(e.target.files[0])importBackup(e.target.files[0]);e.target.value=''});
let dc=0;
addEventListener('dragenter',e=>{if(![...(e.dataTransfer?.types||[])].includes('Files'))return;e.preventDefault();dc++;document.body.classList.add('over')});
addEventListener('dragleave',()=>{if(--dc<=0){dc=0;document.body.classList.remove('over')}});
addEventListener('dragover',e=>e.preventDefault());
addEventListener('drop',e=>{e.preventDefault();dc=0;document.body.classList.remove('over');if(e.dataTransfer.files.length)load([...e.dataTransfer.files])});

/* ---------- PWA: offline + files shared from WhatsApp (Android) ---------- */
if('serviceWorker' in navigator&&location.protocol==='https:'&&window.top===window)navigator.serviceWorker.register('/sw.js').catch(()=>{});
async function sharedFiles(){
 if(!/[?&]shared=1/.test(location.search)||!('caches' in window))return;
 try{const c=await caches.open('shared-files');const ks=await c.keys();const fs=[];for(const k of ks){const r=await c.match(k);const b=await r.blob();fs.push(new File([b],decodeURIComponent(r.headers.get('X-Name')||'export.zip'),{type:b.type}))}
  await Promise.all(ks.map(k=>c.delete(k)));if(fs.length)await load(fs);else toast('Le fichier partagé n\'est pas arrivé. Réessaie depuis WhatsApp.',5000)}catch(e){toast('Le fichier partagé n\'a pas pu être lu.',5000)}
 history.replaceState(null,'',location.pathname);
}
/* ---------- demo: drawn photos, short synth voice notes ---------- */
function wav(sec,seed){
 const sr=8000,n=sr*sec,b=new ArrayBuffer(44+n*2),v=new DataView(b),w=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
 w(0,'RIFF');v.setUint32(4,36+n*2,true);w(8,'WAVE');w(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,sr,true);v.setUint32(28,sr*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,n*2,true);
 const r=rng(seed);let f=170,ph=0;
 for(let i=0;i<n;i++){if(i%1400===0)f=130+r()*110;const t=i/sr;const env=Math.max(0,Math.sin(Math.PI*((t*2.7)%1)))**.7*.5;ph+=2*Math.PI*f/sr;const s=(Math.sin(ph)+.4*Math.sin(2*ph)+.2*Math.sin(3*ph))*env*(.7+.3*Math.sin(2*Math.PI*4*t));v.setInt16(44+i*2,Math.max(-1,Math.min(1,s*.6))*12000,true)}
 return URL.createObjectURL(new Blob([b],{type:'audio/wav'}));
}
const DEMO=`11/07/2026 06:30 - Inès a créé le groupe « Lisbonne & Algarve 2026 »
11/07/2026 06:42 - Inès: Debout la team, taxi dans 20 min
11/07/2026 06:43 - Mehdi: non
11/07/2026 06:43 - Mehdi: 5 min de plus
11/07/2026 06:51 - Camille: Je suis déjà en bas avec les croissants
11/07/2026 09:58 - Yanis: IMG-20260711-WA0001.jpg (fichier joint)
Décollage !!
11/07/2026 10:01 - Léa: mdr Mehdi qui dort déjà sur la photo
11/07/2026 13:20 - Inès: IMG-20260711-WA0002.jpg (fichier joint)
11/07/2026 13:21 - Inès: Le tram 28 est exactement comme sur les cartes postales
11/07/2026 13:24 - Camille: ça grimpe tellement, j'ai cru qu'on allait reculer
11/07/2026 13:40 - Yanis: IMG-20260711-WA0003.jpg (fichier joint)
11/07/2026 13:41 - Léa: la vue depuis Graça 😍 je pourrais vivre ici
11/07/2026 14:02 - Mehdi: PTT-20260711-WA0004.opus (fichier joint)
11/07/2026 14:03 - Léa: Mehdi qui fait un vocal de 40 secondes pour dire qu'il a faim ptdr
11/07/2026 14:30 - Camille: IMG-20260711-WA0005.jpg (fichier joint)
Pastéis de nata n°1 sur… beaucoup
11/07/2026 14:31 - Yanis: on en reprend 6
11/07/2026 14:31 - Inès: 8
11/07/2026 20:47 - Yanis: IMG-20260711-WA0006.jpg (fichier joint)
Miradouro, 20h47, personne ne parle
11/07/2026 20:49 - Camille: le plus beau coucher de soleil de ma vie, je retire rien
11/07/2026 21:15 - Inès: Resto réservé à 21h30 dans l'Alfama, on bouge
11/07/2026 23:40 - Léa: VID-20260711-WA0007.mp4 (fichier joint)
Le fado dans la ruelle 🥹
11/07/2026 23:42 - Mehdi: j'ai des frissons, c'était magique
11/07/2026 23:58 - Mehdi: qui est chaud pour un dernier verre
11/07/2026 23:59 - Inès: personne Mehdi. Départ 8h demain.
12/07/2026 08:05 - Inès: Voiture récupérée. Qui a pris le câble pour la musique ?
12/07/2026 08:06 - Yanis: moi, playlist prête
12/07/2026 08:06 - Camille: pitié pas encore la même que l'an dernier
12/07/2026 11:12 - Léa: IMG-20260712-WA0008.jpg (fichier joint)
Pause café quelque part dans l'Alentejo
12/07/2026 11:14 - Mehdi: PTT-20260712-WA0009.opus (fichier joint)
12/07/2026 11:15 - Camille: haha le chant de Mehdi sur l'autoroute va rester dans l'histoire
12/07/2026 15:30 - Yanis: IMG-20260712-WA0010.jpg (fichier joint)
Ponta da Piedade. Allez-y en kayak, c'est fou
12/07/2026 15:32 - Léa: IMG-20260712-WA0011.jpg (fichier joint)
12/07/2026 15:33 - Léa: l'eau est turquoise pour de vrai, aucun filtre
12/07/2026 15:35 - Inès: je confirme, j'ai bu la moitié de l'océan en tombant du kayak
12/07/2026 15:35 - Mehdi: 😂😂😂
12/07/2026 18:10 - Camille: IMG-20260712-WA0012.jpg (fichier joint)
La piscine de la maison !!!
12/07/2026 18:11 - Yanis: on ne repart jamais
12/07/2026 21:30 - Mehdi: IMG-20260712-WA0013.jpg (fichier joint)
Sardines grillées par le chef Mehdi
12/07/2026 21:32 - Léa: le chef a brûlé la moitié mais c'était délicieux
12/07/2026 21:33 - Mehdi: c'est une technique
12/07/2026 23:55 - Camille: IMG-20260712-WA0014.jpg (fichier joint)
Le ciel ici la nuit…
12/07/2026 23:56 - Inès: on voit la voie lactée !!
13/07/2026 09:40 - Inès: Rappel : bateau pour Benagil à 11h, on part à 10h15
13/07/2026 09:41 - Léa: ok
13/07/2026 09:58 - Mehdi: je viens de me réveiller c'est grave ?
13/07/2026 10:20 - Inès: localisation : https://maps.google.com/?q=37.0886,-8.4256
Port de Benagil, on se retrouve là
13/07/2026 11:35 - Yanis: VID-20260713-WA0015.mp4 (fichier joint)
On entre dans la grotte
13/07/2026 11:37 - Camille: le trou dans le plafond avec la lumière, j'en peux plus
13/07/2026 11:40 - Léa: IMG-20260713-WA0016.jpg (fichier joint)
13/07/2026 13:05 - Camille: IMG-20260713-WA0017.jpg (fichier joint)
Praia da Marinha, on pose les serviettes
13/07/2026 13:06 - Yanis: meilleure plage du séjour, je vote
13/07/2026 14:20 - Léa: PTT-20260713-WA0018.opus (fichier joint)
13/07/2026 14:21 - Inès: Léa qui raconte l'attaque du crabe en vocal mdrrr
13/07/2026 16:45 - Yanis: IMG-20260713-WA0019.jpg (fichier joint)
13/07/2026 16:46 - Yanis: glaces pour tout le monde, j'ai pris au hasard
13/07/2026 16:47 - Mehdi: qui a pris la pistache ? c'était la mienne
13/07/2026 20:30 - Inès: IMG-20260713-WA0020.jpg (fichier joint)
Coucher de soleil à Carvoeiro
13/07/2026 20:31 - Camille: deuxième plus beau coucher de soleil de ma vie
13/07/2026 20:31 - Léa: Camille dit ça tous les soirs ptdr
14/07/2026 01:20 - Mehdi: on fait un dernier bain de minuit ?
14/07/2026 01:21 - Yanis: j'arrive
14/07/2026 01:35 - Mehdi: IMG-20260714-WA0021.jpg (fichier joint)
14/07/2026 01:36 - Camille: vous êtes fous, elle est gelée
14/07/2026 10:30 - Camille: IMG-20260714-WA0022.jpg (fichier joint)
Marché de Loulé, j'ai acheté trop de figues
14/07/2026 10:32 - Inès: et du fromage de chèvre, on a le pique-nique
14/07/2026 12:50 - Léa: IMG-20260714-WA0023.jpg (fichier joint)
Pique-nique dans la ria Formosa
14/07/2026 12:52 - Mehdi: les flamants roses au fond !!
14/07/2026 15:10 - Inès: PTT-20260714-WA0024.opus (fichier joint)
14/07/2026 15:11 - Yanis: ok pour le resto de poisson ce soir, Inès a parlé
14/07/2026 19:45 - Yanis: IMG-20260714-WA0025.jpg (fichier joint)
Tavira depuis le pont romain
14/07/2026 21:40 - Mehdi: IMG-20260714-WA0026.jpg (fichier joint)
Cataplana pour 5
14/07/2026 21:42 - Camille: meilleur repas du voyage, c'est officiel
14/07/2026 21:45 - Léa: on peut rester une semaine de plus ?
14/07/2026 21:45 - Inès: j'ai regardé les vols… non 😭
15/07/2026 07:30 - Inès: Check-out 10h, on range la maison
15/07/2026 07:31 - Mehdi: je range mon cœur aussi
15/07/2026 08:55 - Camille: IMG-20260715-WA0027.jpg (fichier joint)
Dernier café sur la terrasse
15/07/2026 09:00 - Yanis: VID-20260715-WA0028.mp4 (fichier joint)
Le tour de la maison avant de partir
15/07/2026 16:20 - Léa: IMG-20260715-WA0029.jpg (fichier joint)
Retour à Paris, il pleut, évidemment
15/07/2026 16:22 - Camille: merci la team, meilleure semaine de l'année
15/07/2026 16:23 - Inès: On remet ça l'an prochain. Je commence le tableau Excel ce soir.
15/07/2026 16:23 - Mehdi: non
15/07/2026 16:24 - Yanis: haha l'organisatrice ne s'arrête jamais`;
const SC={'0001':'plane','0002':'tram','0003':'city','0005':'pasteis','0006':'sunset','0007':'street','0008':'fields','0010':'cliff','0011':'sea','0012':'pool','0013':'bbq','0014':'night','0015':'cave','0016':'sea','0017':'beach','0019':'ice','0020':'village','0021':'pool','0022':'market','0023':'lagoon','0025':'bridge','0026':'cataplana','0027':'coffee','0028':'hammock','0029':'rain'};
const VOX={'0004':[6,'0:06'],'0009':[8,'0:08'],'0018':[7,'0:07'],'0024':[5,'0:05']};
function demo(){
 const files={};
 for(const l of DEMO.split('\n')){const m=l.match(/((?:IMG|VID|PTT)-\d+-WA(\d+)\.\w+)/);if(!m)continue;const n=m[1],k=m[2];
  if(n.startsWith('PTT'))files[n.toLowerCase()]={url:wav(VOX[k][0],+k),dur:VOX[k][1],demo:true};
  else files[n.toLowerCase()]={url:'world/p-'+SC[k]+'.webp',demo:true};}
 const parsed=parseChat(DEMO);setAlbum(parsed,files,parsed.group,true);
}
landing();
{const h=location.hash,m=h.match(/^#jour-(\d+)$/);if(m){demo();setTimeout(()=>openDay(+m[1]-1),60)}else if(h==='#exemple'||h==='#album')demo()}
sharedFiles();
}
