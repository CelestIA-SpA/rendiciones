/* Rendiciones — app de boletas para rendiciones de gastos (100% en el dispositivo) */
{
const VERSION='3.1';
const $=s=>document.getElementById(s);
const DEF_CONCEPTS=['Pernos','Herramientas','Materiales','Insumos','Insumos Work Center','Cables','Almuerzo','Almuerzos','Combustible','Estacionamiento','Peaje','Confort','Filamento','Mantenimiento','Trayecto','Bebidas'];
const DEF_TAGS=[{id:'t26006',code:'26006',label:'Work Center (Acondicionamiento Bodega)',odoo:'26006 Acondicionamiento Bodega',alias:'wc work center taller ci26006 ci 26006 bodega',ci:1,createdAt:1},{id:'oa26215',code:'OA26215',label:'PR TUNICHE P. Puquillay Alimentación Totes a Línea',odoo:'OA26215 (2) PR TUNICHE P. Puquillay Alimentación Totes a Línea',createdAt:2},{id:'od25323',code:'OD25323',label:'PR U ADOLFO IBAÑEZ Mantenimiento Anual Servicios UR',odoo:'OD25323 (2) PR U ADOLFO IBAÑEZ Mantenimiento Anual Servicios UR',createdAt:3}];
const MESES=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
const PREF_MODELS=['google/gemma-4-31b-it:free','nvidia/nemotron-3.5-super-vl:free','google/gemma-4-26b-a4b-it:free'];
const RULES=[
 ['Combustible',['copec','shell','petrobras','aramco','esmax','enex','bencina','gasolina','diesel','petroleo','combustible','litros','surtidor','gas 93','gas 95','gas 97',' 93 oct',' 95 oct',' 97 oct']],
 ['Estacionamiento',['estacionamiento','parking','saba','parkimetro','tiempo estacionado','hora entrada','hora salida','ingreso:','salida:','patente']],
 ['Peaje',['peaje','autopista','tag ','costanera','vespucio']],
 ['Pernos',['perno','tornillo','tuerca','golilla','arandela','esparrago','remache','hilo m','autorroscante']],
 ['Cables',['cable','hdmi','usb','conector','alargador','extension','ethernet','utp','rj45']],
 ['Herramientas',['llave','taladro','broca','alicate','destornillador','atornillador','martillo','sierra','esmeril','huincha','dado','juego de','set llave','set de','nivel','pistola','cautin','multitester','tester']],
 ['Filamento',['filamento','pla ','petg','abs 1.75']],
 ['Confort',['confort','papel higienico','toalla de papel','nova','elite','bolsa basura','bolsas de basura','servilleta']],
 ['Almuerzo',['restaurant','restoran','almuerzo','colacion','menu','propina','sandwich','completo','bebida','jugo','cafe','pizza','sushi','churrasco','empanada','mesa','garzon','comida']],
 ['Materiales',['easy','sodimac','construmart','ferreteria','imperial','chilemat','mts','metro','plancha','perfil','tubo','pintura','silicona','adhesivo','cinta','lubricante','wd 40','wd40','disco corte','limpiador']],
 ['Insumos',['minimarket','almacen','lider','jumbo','unimarc','santa isabel','tottus','acuenta','supermercado','libreria','oficina']]
];
const S={recs:[],tags:[],groups:[],hist:[],gid:null,filter:null,edit:null,cfg:{key:'',model:'',models:[],autoMonth:true}};
const clp=n=>'$'+Math.round(+n||0).toLocaleString('es-CL');
const ddmmyyyy=d=>d?d.split('-').reverse().join('-'):'';
const today=()=>new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');
const toast=m=>{document.querySelectorAll('.toast').forEach(t=>t.remove());const t=document.createElement('div');t.className='toast';t.textContent=m;document.body.appendChild(t);setTimeout(()=>t.remove(),3200)};
const baseName=r=>`${(r.concept||'Gasto').trim()} ${ddmmyyyy(r.date)} ${clp(r.amount)}`;
const odooName=r=>baseName(r)+(r.docType==='factura'&&r.docNum?` | FAC ${r.docNum}`:'');
const safeFile=s=>s.replace(/[\\/:*?"<>|]/g,'-');
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const sheetOpen=id=>{$(id).hidden=false;$(id).scrollTop=0;document.body.style.overflow='hidden'};
const sheetClose=id=>{$(id).hidden=true;if([...document.querySelectorAll('.sheet,.viewer')].every(s=>s.hidden))document.body.style.overflow=''};
const monthName=ym=>{const m=MESES[+ym.slice(5,7)-1];return ym.slice(0,4)===today().slice(0,4)?m:`${m} ${ym.slice(0,4)}`};
const parseAmt=v=>parseInt(String(v||'').replace(/\D/g,''))||0;

/* ---------- almacenamiento (IndexedDB, con respaldo en memoria) ---------- */
let dbP=null,memMode=false;const MEM={};
const idb=()=>dbP||(dbP=new Promise((res,rej)=>{const r=indexedDB.open('rendiciones',3);r.onupgradeneeded=()=>{const d=r.result,has=n=>d.objectStoreNames.contains(n);for(const n of ['recs','tags','groups','hist'])if(!has(n))d.createObjectStore(n,{keyPath:'id'});for(const n of ['imgs','kv'])if(!has(n))d.createObjectStore(n)};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);r.onblocked=()=>rej(new Error('blocked'))}));
const memStore=n=>{const m=MEM[n]=MEM[n]||new Map(),kp=['recs','tags','groups','hist'].includes(n),R=v=>({result:v});return{getAll:()=>R([...m.values()]),get:k=>R(m.get(k)),put:(v,k)=>{m.set(kp?v.id:k,v);return R()},delete:k=>{m.delete(k);return R()},clear:()=>{m.clear();return R()}}};
const tx=async(store,mode,fn)=>{if(!memMode){try{await idb()}catch(e){memMode=true;$('sync').textContent='Sin almacenamiento: descarga respaldo seguido';$('sync').classList.add('off')}}if(memMode){const q=fn(memStore(store));return q&&q.result}const d=await idb();return new Promise((res,rej)=>{const t=d.transaction(store,mode);const q=fn(t.objectStore(store));t.oncomplete=()=>res(q&&q.result);t.onerror=()=>rej(t.error)})};
const all=s=>tx(s,'readonly',o=>o.getAll());
const put=(s,v,k)=>tx(s,'readwrite',o=>k===undefined?o.put(v):o.put(v,k));
const getK=(s,k)=>tx(s,'readonly',o=>o.get(k));
const delK=(s,k)=>tx(s,'readwrite',o=>o.delete(k));
const clearS=s=>tx(s,'readwrite',o=>o.clear());
const urlCache={};
async function blobUrl(key){if(!key)return null;if(urlCache[key])return urlCache[key];const b=await getK('imgs',key).catch(()=>null);return b?(urlCache[key]=URL.createObjectURL(b)):null}
async function saveRec(r){await put('recs',r);const i=S.recs.findIndex(x=>x.id===r.id);if(i>=0)S.recs[i]=r;else S.recs.push(r)}
async function saveGroup(g){await put('groups',g);const i=S.groups.findIndex(x=>x.id===g.id);if(i>=0)S.groups[i]=g;else S.groups.push(g)}
const saveCfg=()=>put('kv',S.cfg,'cfg');
const mainFile=r=>(r.files||[]).find(f=>f.type.startsWith('image/'))||(r.files||[])[0];
const thumbKey=r=>{const f=mainFile(r);return f?(f.thumb||f.id):null};
function upgradeRec(r){if(!r.files){r.files=r.img?[{id:r.img,type:r.imgType||'image/jpeg',name:'foto'}]:[]}delete r.img;delete r.imgType;if(r.amountOk===undefined)r.amountOk=!r.review;return r}

/* ---------- grupos ---------- */
const groupRecs=gid=>S.recs.filter(r=>r.groupId===gid).sort((a,b)=>(a.date||'').localeCompare(b.date||'')||(a.createdAt||0)-(b.createdAt||0));
const curGroup=()=>S.groups.find(g=>g.id===S.gid);
async function newGroup(name,ym){const g={id:'g'+uid(),name:name||'Grupo nuevo',ym:ym||null,createdAt:Date.now(),rendido:false};await saveGroup(g);return g}
async function monthGroup(ym){
  let g=S.groups.find(x=>x.ym===ym&&!x.rendido)||S.groups.find(x=>!x.rendido&&norm(x.name)===norm(monthName(ym)));
  if(!g)g=await newGroup(monthName(ym),ym);return g;
}
async function selectGroup(id){S.gid=id;S.filter=null;await put('kv',id,'gid')}
async function load(){
  S.recs=(await all('recs')).map(upgradeRec);S.groups=await all('groups');S.hist=await all('hist');
  S.tags=(await all('tags')).sort((a,b)=>(a.createdAt||0)-(b.createdAt||0));
  if(!S.tags.length&&!(await getK('kv','seeded'))){for(const t of DEF_TAGS)await put('tags',t);await put('kv',1,'seeded');S.tags=DEF_TAGS.slice()}
  const c=await getK('kv','cfg');if(c)S.cfg={...S.cfg,...c};
  await migrateTags();
  for(const r of S.recs.filter(r=>!r.groupId||!S.groups.some(g=>g.id===r.groupId))){const g=await monthGroup((r.date||today()).slice(0,7));r.groupId=g.id;await saveRec(r)}
  S.gid=await getK('kv','gid');
  if(!curGroup()){const g=S.groups.filter(g=>!g.rendido).sort((a,b)=>(b.ym||'').localeCompare(a.ym||'')||b.createdAt-a.createdAt)[0]||await monthGroup(today().slice(0,7));S.gid=g.id}
  render();
  resumeQueue();
}

/* ---------- pantalla principal ---------- */
const tagOf=id=>S.tags.find(t=>t.id===id);
const tagText=t=>t?(t.odoo||((t.code?t.code+' · ':'')+t.label)):'';
const tagShort=t=>t?(t.code||t.label):'';
async function migrateTags(){
  for(const d of DEF_TAGS){const t=S.tags.find(x=>x.id===d.id);if(t){if(!t.odoo||!t.alias){Object.assign(t,{...d,...t,odoo:t.odoo||d.odoo,alias:t.alias||d.alias,label:d.label});await put('tags',t)}}else{await put('tags',d);S.tags.push(d)}}
  const wc=S.tags.find(x=>x.id==='workcenter');if(wc){for(const r of S.recs.filter(r=>r.tag==='workcenter')){r.tag='t26006';await saveRec(r)}await delK('tags','workcenter');S.tags=S.tags.filter(x=>x.id!=='workcenter')}
  const emb=document.getElementById('b_analiticas');if(emb&&!(await getK('kv','anImported'))){try{await importAnaliticas(JSON.parse(emb.textContent))}catch(e){console.warn(e)}}
}
async function importAnaliticas(obj){
  const items=(obj&&obj.items)||obj;if(!Array.isArray(items))throw new Error('formato');let n=0;
  for(const it of items){const name=String(it.n||'').trim();if(!name)continue;const code=(it.c||name.split(' ')[0]).toUpperCase();
    let t=S.tags.find(x=>x.odoo===name)||S.tags.find(x=>x.code&&x.code.toUpperCase()===code&&!x.imported);
    const label=name.replace(/^\S+\s*(\(\d+\)\s*)?/,'').trim()||name;
    if(!t){t={id:'an_'+norm(name).replace(/[^a-z0-9]+/g,'').slice(0,48),createdAt:Date.now()+n};S.tags.push(t)}
    Object.assign(t,{code,odoo:name,label:t.id==='t26006'?t.label:label,u:+it.u||0,m:+it.m||0,ci:it.ci?1:0,imported:1});await put('tags',t);n++}
  await put('kv',new Date().toISOString(),'anImported');return n;
}
function render(){
  const gs=S.groups.slice().sort((a,b)=>(a.rendido-b.rendido)||(b.ym||'0').localeCompare(a.ym||'0')||(b.createdAt-a.createdAt));
  $('groups').innerHTML=gs.map(g=>`<button class="gch${g.id===S.gid?' on':''}${g.rendido?' done':''}" data-g="${esc(g.id)}">${esc(g.name)}${g.rendido?' ✓':''} <small>${S.recs.filter(r=>r.groupId===g.id).length}</small></button>`).join('')+`<button class="gch add" data-g="+">+ Grupo</button>`;
  const g=curGroup();if(!g)return;
  $('gTitle').textContent=g.name;
  const allR=groupRecs(g.id),rv=allR.filter(needsReview),dp=allR.filter(r=>findDups(r).length);
  $('tot').textContent=clp(allR.reduce((a,r)=>a+(+r.amount||0),0));
  $('cnt').textContent=allR.length?`${allR.length} ${allR.length===1?'boleta':'boletas'}${g.rendido?' · rendido':''}`:'Sin boletas en este grupo';
  if(S.filter==='rv'&&!rv.length||S.filter==='dp'&&!dp.length)S.filter=null;
  $('flags').innerHTML=(rv.length?`<button class="flag rv${S.filter==='rv'?' on':''}" data-f="rv">${rv.length} por revisar</button>`:'')+(dp.length?`<button class="flag dp${S.filter==='dp'?' on':''}" data-f="dp">${dp.length} posible${dp.length>1?'s':''} duplicado${dp.length>1?'s':''}</button>`:'')+(S.filter?`<button class="flag" data-f="">Ver todas</button>`:'');
  const rs=S.filter==='rv'?rv:S.filter==='dp'?dp:allR;
  $('foot').hidden=!allR.length;
  $('markBtn').textContent=g.rendido?'Reabrir grupo':'Marcar rendido';
  const L=$('list');
  if(!rs.length){L.innerHTML=`<div class="empty">Toca <b>Foto</b> para fotografiar una boleta, o <b>Subir fotos / PDF</b> para elegir varias a la vez.${S.cfg.autoMonth?' Cada una queda en el grupo de su mes.':''}</div>`;return}
  L.innerHTML=rs.map(r=>{const t=tagOf(r.tag),d=findDups(r),nf=(r.files||[]).length,pdf=(r.files||[]).some(f=>f.type==='application/pdf');
    return `<div class="rc" data-id="${esc(r.id)}">
    <button class="th" data-view="${esc(r.id)}" aria-label="Ver foto">${mainFile(r)?.type==='application/pdf'&&!mainFile(r).thumb?'PDF':''}${nf>1?`<b>${nf}</b>`:''}</button>
    <div class="body">
      <div class="nm" data-edit="${esc(r.id)}">${esc(r.concept||'¿De qué es?')} · ${esc(ddmmyyyy(r.date)||'sin fecha')}<small>${esc([r.vendor,r.note].filter(Boolean).join(' · ')||'Toca para editar')}</small></div>
      <div class="amtrow"><input inputmode="numeric" data-amt="${esc(r.id)}" class="${r.amountOk?'':'unv'}" value="${r.amount?Number(r.amount).toLocaleString('es-CL'):''}" placeholder="Monto"><button class="ok${r.amountOk?' on':''}" data-ok="${esc(r.id)}" aria-label="Monto revisado">✓</button></div>
      <div class="meta">${d.length?'<span class="chip dp">¿Duplicado?</span>':''}${!r.concept?'<span class="chip rv">Falta concepto</span>':''}${!r.amountOk?'<span class="chip rv">Revisar monto</span>':''}${pdf?'<span class="chip">PDF</span>':''}${r.via==='ia'?'<span class="chip ai">IA</span>':''}${t?`<span class="chip t">${esc(tagShort(t))}</span>`:''}</div>
    </div></div>`}).join('');
  rs.forEach(async r=>{const u=await blobUrl(thumbKey(r));const el=L.querySelector(`[data-view="${CSS.escape(r.id)}"]`);if(u&&el&&!(mainFile(r)?.type==='application/pdf'&&!mainFile(r).thumb))el.style.backgroundImage=`url("${u}")`});
}
const needsReview=r=>!r.concept||!r.amountOk||!r.amount||r.noDate;
$('groups').onclick=async e=>{const b=e.target.closest('[data-g]');if(!b)return;if(b.dataset.g==='+'){openGroupSheet(true);return}await selectGroup(b.dataset.g);render()};
$('flags').onclick=e=>{const b=e.target.closest('[data-f]');if(b){S.filter=b.dataset.f||null;render()}};
$('list').addEventListener('click',async e=>{
  const v=e.target.closest('[data-view]');if(v){openViewer(S.recs.find(r=>r.id===v.dataset.view));return}
  const ed=e.target.closest('[data-edit]');if(ed){openEditor(S.recs.find(r=>r.id===ed.dataset.edit));return}
  const ok=e.target.closest('[data-ok]');if(ok){const r=S.recs.find(x=>x.id===ok.dataset.ok);const inp=$('list').querySelector(`[data-amt="${CSS.escape(r.id)}"]`);r.amount=parseAmt(inp.value);if(!r.amount){toast('Escribe el monto primero');inp.focus();return}r.amountOk=true;await saveRec(r);render()}
});
$('list').addEventListener('change',async e=>{const i=e.target.closest('[data-amt]');if(!i)return;const r=S.recs.find(x=>x.id===i.dataset.amt);r.amount=parseAmt(i.value);r.amountOk=!!r.amount;await saveRec(r);render()});
$('list').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('[data-amt]'))e.target.blur()});
$('list').addEventListener('focusin',e=>{if(e.target.matches('[data-amt]'))e.target.select()});

/* ---------- grupo: hoja de opciones ---------- */
let gNew=false;
function openGroupSheet(isNew){gNew=isNew;const g=curGroup();$('gST').textContent=isNew?'Grupo nuevo':'Grupo';$('gNameIn').value=isNew?'':g.name;$('gMore').hidden=isNew;$('gDel').textContent='Eliminar grupo y sus boletas';sheetOpen('gS');if(isNew)setTimeout(()=>$('gNameIn').focus(),50)}
$('gEdit').onclick=()=>openGroupSheet(false);
$('gX').onclick=()=>sheetClose('gS');
$('gSave').onclick=async()=>{const n=$('gNameIn').value.trim();if(!n){$('gNameIn').focus();return}if(gNew){const g=await newGroup(n);await selectGroup(g.id)}else{const g=curGroup();g.name=n;await saveGroup(g)}sheetClose('gS');render()};
$('gSplit').onclick=async()=>{const g=curGroup();let moved=0;for(const r of groupRecs(g.id)){if(!r.date||r.noDate)continue;const t=await monthGroup(r.date.slice(0,7));if(t.id!==g.id){r.groupId=t.id;await saveRec(r);moved++}}sheetClose('gS');render();toast(moved?`${moved} boletas movidas al grupo de su mes`:'Todas ya están en el grupo de su mes')};
$('gDel').onclick=async()=>{if($('gDel').textContent!=='¿Seguro? Toca otra vez'){$('gDel').textContent='¿Seguro? Toca otra vez';return}const g=curGroup();for(const r of groupRecs(g.id))await deleteRec(r);await delK('groups',g.id);S.groups=S.groups.filter(x=>x.id!==g.id);const nx=S.groups.find(x=>!x.rendido)||S.groups[0]||await monthGroup(today().slice(0,7));await selectGroup(nx.id);sheetClose('gS');render();toast('Grupo eliminado')};
async function deleteRec(r){await delK('recs',r.id);for(const f of r.files||[]){await delK('imgs',f.id).catch(()=>{});if(f.thumb)await delK('imgs',f.thumb).catch(()=>{});if(f.orig)await delK('imgs',f.orig).catch(()=>{})}S.recs=S.recs.filter(x=>x.id!==r.id)}
/* detección de la boleta: papel claro sobre fondo; umbral de Otsu, mayor región clara, esquinas extremas */
function detectQuad(src){
  try{
    const k=Math.min(1,320/Math.max(src.width,src.height)),w=Math.max(8,Math.round(src.width*k)),h=Math.max(8,Math.round(src.height*k));
    const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.drawImage(src,0,0,w,h);
    const d=x.getImageData(0,0,w,h).data,g=new Uint8Array(w*h),hist=new Array(256).fill(0);
    for(let i=0;i<w*h;i++){const v=(d[i*4]*.3+d[i*4+1]*.59+d[i*4+2]*.11)|0;g[i]=v;hist[v]++}
    let sum=0;for(let i=0;i<256;i++)sum+=i*hist[i];let sB=0,wB=0,best=0,th=128;
    for(let i=0;i<256;i++){wB+=hist[i];if(!wB)continue;const wF=w*h-wB;if(!wF)break;sB+=i*hist[i];const mB=sB/wB,mF=(sum-sB)/wF,b=wB*wF*(mB-mF)**2;if(b>best){best=b;th=i}}
    const lab=new Int32Array(w*h).fill(-1);let bestN=0,bestL=-1,stack=[];
    for(let s=0;s<w*h;s++){if(lab[s]!==-1||g[s]<=th)continue;let n=0;stack.push(s);lab[s]=s;
      while(stack.length){const p=stack.pop();n++;const px=p%w,py=(p/w)|0;
        for(const q of [px>0?p-1:-1,px<w-1?p+1:-1,py>0?p-w:-1,py<h-1?p+w:-1])if(q>=0&&lab[q]===-1&&g[q]>th){lab[q]=s;stack.push(q)}}
      if(n>bestN){bestN=n;bestL=s}}
    if(bestN<w*h*.08)return [[.04,.04],[.96,.04],[.96,.96],[.04,.96]];
    let tl=[0,0,1e9],tr=[0,0,-1e9],br=[0,0,-1e9],bl=[0,0,1e9];
    for(let p=0;p<w*h;p++){if(lab[p]!==bestL)continue;const X=p%w,Y=(p/w)|0;
      if(X+Y<tl[2])tl=[X,Y,X+Y];if(X+Y>br[2])br=[X,Y,X+Y];if(X-Y>tr[2])tr=[X,Y,X-Y];if(X-Y<bl[2])bl=[X,Y,X-Y]}
    const n=([X,Y])=>[Math.min(1,Math.max(0,X/(w-1))),Math.min(1,Math.max(0,Y/(h-1)))];
    if(bestN>w*h*.95)return [[0,0],[1,0],[1,1],[0,1]];
    return [n(tl),n(tr),n(br),n(bl)];
  }catch(e){return [[.04,.04],[.96,.04],[.96,.96],[.04,.96]]}
}

function solve(A,b){const n=b.length;for(let i=0;i<n;i++){let m=i;for(let r=i+1;r<n;r++)if(Math.abs(A[r][i])>Math.abs(A[m][i]))m=r;[A[i],A[m]]=[A[m],A[i]];[b[i],b[m]]=[b[m],b[i]];for(let r=i+1;r<n;r++){const f=A[r][i]/A[i][i];for(let c=i;c<n;c++)A[r][c]-=f*A[i][c];b[r]-=f*b[i]}}const x=Array(n).fill(0);for(let i=n-1;i>=0;i--){let s=b[i];for(let c=i+1;c<n;c++)s-=A[i][c]*x[c];x[i]=s/A[i][i]}return x}
function warp(src,q){
  const P=q.map(([u,v])=>[u*src.width,v*src.height]),dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  let w=Math.max(dist(P[0],P[1]),dist(P[3],P[2])),h=Math.max(dist(P[0],P[3]),dist(P[1],P[2]));
  const k=Math.min(1,1800/Math.max(w,h));w=Math.max(20,Math.round(w*k));h=Math.max(20,Math.round(h*k));
  const D=[[0,0],[w,0],[w,h],[0,h]],A=[],b=[];
  D.forEach(([x,y],i)=>{const[X,Y]=P[i];A.push([x,y,1,0,0,0,-x*X,-y*X]);b.push(X);A.push([0,0,0,x,y,1,-x*Y,-y*Y]);b.push(Y)});
  const m=solve(A,b),sd=src.getContext('2d').getImageData(0,0,src.width,src.height).data,SW=src.width,SH=src.height;
  const out=document.createElement('canvas');out.width=w;out.height=h;const ox=out.getContext('2d'),od=ox.createImageData(w,h),o=od.data;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const z=m[6]*x+m[7]*y+1,X=(m[0]*x+m[1]*y+m[2])/z,Y=(m[3]*x+m[4]*y+m[5])/z;
    const x0=Math.max(0,Math.min(SW-2,X|0)),y0=Math.max(0,Math.min(SH-2,Y|0)),fx=Math.min(1,Math.max(0,X-x0)),fy=Math.min(1,Math.max(0,Y-y0));
    const i00=(y0*SW+x0)*4,i10=i00+4,i01=i00+SW*4,i11=i01+4,j=(y*w+x)*4;
    for(let c=0;c<3;c++)o[j+c]=(sd[i00+c]*(1-fx)+sd[i10+c]*fx)*(1-fy)+(sd[i01+c]*(1-fx)+sd[i11+c]*fx)*fy;
    o[j+3]=255;
  }
  ox.putImageData(od,0,0);return out;
}
/* imagen para OCR: gris, contraste estirado, ancho ~1400 */
function ocrCanvas(c){
  const k=Math.min(2,1400/c.width),w=Math.round(c.width*k),h=Math.round(c.height*k),o=document.createElement('canvas');o.width=w;o.height=h;const x=o.getContext('2d');x.drawImage(c,0,0,w,h);
  const id=x.getImageData(0,0,w,h),d=id.data,g=new Uint8Array(w*h);for(let i=0;i<w*h;i++)g[i]=.3*d[i*4]+.59*d[i*4+1]+.11*d[i*4+2];
  const s=Array.from(g.filter((_,i)=>i%11===0)).sort((a,b)=>a-b),lo=s[Math.floor(s.length*.02)],hi=s[Math.floor(s.length*.85)];
  for(let i=0;i<w*h;i++){const v=Math.max(0,Math.min(255,(g[i]-lo)*255/Math.max(1,hi-lo)));d[i*4]=d[i*4+1]=d[i*4+2]=v}
  x.putImageData(id,0,0);return o;
}


/* ---------- interpretación del texto ---------- */
function money(s){const m=String(s).replace(/\s/g,'').match(/\$?(\d{1,3}(?:[.,]\d{3})+|\d{3,7})(?![\d.,]*\d)/g);if(!m)return [];return m.map(x=>parseInt(x.replace(/[^\d]/g,''))).filter(n=>n>=100&&n<20000000)}
function parseReceipt(text){
  const lines=text.split(/\n/).map(l=>l.trim()).filter(Boolean),T=norm(text),r={};
  if(/factura\s*electr|factura\b/.test(T))r.docType='factura';else if(/boleta|voucher|venta debito|venta credito|comprobante/.test(T))r.docType='boleta';
  const fol=T.match(/(?:factura|boleta)[\s\S]{0,40}?(?:n[°ºo.]*|nro\.?|folio|#)\s*:?\s*0*(\d{3,12})/)||T.match(/(?:n[°ºo]\.?|nro\.?)\s*(?:de\s*)?(?:boleta|factura|documento)\s*:?\s*0*(\d{3,12})/)||T.match(/electr\S*\s*(?:n\S*\s*)?0*(\d{4,12})/)||T.match(/folio\s*:?\s*0*(\d{3,12})/);if(fol)r.docNum=fol[1];
  /* fecha: candidatos, gana la más repetida; empate -> la más cercana a "fecha/emision" */
  const now=new Date(),cands=[];let m;
  const MES={ene:1,feb:2,mar:3,abr:4,may:5,jun:6,jul:7,ago:8,sep:9,set:9,oct:10,nov:11,dic:12};
  const re=/(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{4}|\d{2})(?!\d)/g;
  while((m=re.exec(T))){let [_,d,mo,y]=m;y=+y;if(y<100)y+=2000;cands.push({d:+d,mo:+mo,y,i:m.index})}
  const reI=/(20\d{2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{1,2})(?!\d)/g;
  while((m=reI.exec(T)))cands.push({d:+m[3],mo:+m[2],y:+m[1],i:m.index});
  const re2=/(\d{1,2})\s*(?:de\s*)?(ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic)[a-z]*\.?\s*(?:de\s*)?(\d{4}|\d{2})(?!\d)/g;
  while((m=re2.exec(T))){let y=+m[3];if(y<100)y+=2000;cands.push({d:+m[1],mo:MES[m[2]],y,i:m.index})}
  const ok=cands.filter(c=>c.mo>=1&&c.mo<=12&&c.d>=1&&c.d<=31&&c.y>=now.getFullYear()-1&&new Date(c.y,c.mo-1,c.d)<=new Date(now.getTime()+864e5));
  if(ok.length){
    const anchors=[];const ra=/fecha|emision|f\.\s*emis/g;while((m=ra.exec(T)))anchors.push(m.index);
    const key=c=>`${c.y}-${String(c.mo).padStart(2,'0')}-${String(c.d).padStart(2,'0')}`,cnt={};ok.forEach(c=>cnt[key(c)]=(cnt[key(c)]||0)+1);
    const near=c=>anchors.length?Math.min(...anchors.map(a=>Math.abs(a-c.i))):c.i;
    ok.sort((a,b)=>(cnt[key(b)]-cnt[key(a)])||(near(a)-near(b)));r.date=key(ok[0]);
  }
  /* monto: valores en líneas de total votan; también cuenta cuántas veces aparece en toda la boleta */
  const nl=lines.map(norm),allVals={};
  nl.forEach(l=>{if(/rut|r\.u\.t|fono|telefono|folio|autoriz|operac|codigo|terminal|caja|transacc/.test(l))return;money(l).forEach(v=>allVals[v]=(allVals[v]||0)+1)});
  const tot=[];
  nl.forEach((l,i)=>{if(!/total|t\.?\s*debito|t\.?\s*credito|a\s*pagar|monto\s*pagado|suma de (su )?pagos|tarjeta de (debito|credito)/.test(l)||/sub\s*total|total\s*(iva|neto|exento|afecto|items?|art)|iva|neto|descuento|ahorro|vuelto|monto venta/.test(l))return;let v=money(l);if(!v.length&&nl[i+1])v=money(nl[i+1]);v.forEach(x=>tot.push({v:x,i}))});
  if(tot.length){const sc={};tot.forEach(t=>{sc[t.v]=sc[t.v]||{s:0,i:0};sc[t.v].s+=3;sc[t.v].i=Math.max(sc[t.v].i,t.i)});Object.keys(sc).forEach(v=>sc[v].s+=allVals[v]||0);r.amount=+Object.entries(sc).sort((a,b)=>(b[1].s-a[1].s)||(b[1].i-a[1].i))[0][0]}
  else{const d={};(text.match(/\$\s*\d{1,3}(?:[.,]\d{3})+|\$\s*\d{3,7}/g)||[]).forEach(x=>{const v=parseInt(x.replace(/\D/g,''));if(v>=100)d[v]=(d[v]||0)+1});const e=Object.entries(d).sort((a,b)=>(b[1]-a[1])||(+b[0]-+a[0]));if(e.length)r.amount=+e[0][0]}
  /* comercio (no el comprador) */
  const bad=/igps|razon social|senor|señor|cliente|rut|r\.u\.t|factura|boleta|giro|direcc|sii|transbank|venta|tarjet|copia|comproban|voucher|debito|credito|monto|total/i;
  const buyer=/igps|razon social|cliente|senor|señor/i,suf=/\b(s\.?\s?a\.?|spa|ltda|limitada|e\.?i\.?r\.?l)\s*$|\b(spa|ltda|limitada)\b/i;
  const nameLike=l=>{const L=l.replace(/[^a-záéíóúñ ]/gi,'').trim();return L.split(/\s+/).filter(w=>w.length>=3).length>=2&&L.length/l.length>.7};
  const head=lines.slice(0,12);
  const vend=head.find(l=>suf.test(l)&&nameLike(l.replace(/\s*(r\.?\s?u\.?\s?t\.?|rut)\b.*$/i,''))&&!buyer.test(l))||head.find(l=>nameLike(l)&&!bad.test(l)&&!/giro|direcc|comuna|ciudad|santiago|electronic/i.test(l))||lines.find(l=>suf.test(l)&&!buyer.test(l));
  if(vend)r.vendor=vend.replace(/\s*(r\.?\s?u\.?\s?t\.?|rut)\b.*$/i,'').replace(/[^\wáéíóúñÁÉÍÓÚÑ .&'-]/g,'').replace(/\s+/g,' ').replace(/^[^a-záéíóúñ]+/i,'').trim().slice(0,40);
  r.concept=classify(T,r.vendor);r.options=topRules(T);
  return r;
}
const STRONG=['Pernos','Herramientas','Cables','Filamento','Confort','Combustible','Estacionamiento','Peaje'];
function scores(T){const sc={};for(const [c,kw] of RULES)for(const k of kw)if(T.includes(k)){sc[c]=(sc[c]||0)+(k.length>5?2:1)*(STRONG.includes(c)?2:1)}return sc}
function topRules(T){return Object.entries(scores(T)).sort((a,b)=>b[1]-a[1]).slice(0,3).map(e=>e[0])}
function classify(T,vendor){
  const v=norm(vendor);if(v){const hit=S.recs.filter(r=>r.vendor&&norm(r.vendor)===v).sort((a,b)=>(b.createdAt||0)-(a.createdAt||0))[0];if(hit)return hit.concept}
  const sc=scores(T),top=Object.entries(sc).sort((a,b)=>b[1]-a[1]);if(!top.length)return '';
  if(top[0][0]==='Almuerzo'){const n=(T.match(/(almuerzo|menu|colacion|plato|bebida)/g)||[]).length;if(n>=4)return 'Almuerzos'}
  return top[0][1]>=2||top.length===1?top[0][0]:(top[0][1]>(top[1]?.[1]||0)?top[0][0]:'');
}


const dayN=d=>d?Math.round(new Date(d+'T12:00').getTime()/864e5):NaN;
function hamming(a,b){if(!a||!b||a.length!==b.length)return 999;let n=0;for(let i=0;i<a.length;i++){let x=parseInt(a[i],16)^parseInt(b[i],16);while(x){n+=x&1;x>>=1}}return n}
function findDups(r){
  if(!r||r.dupOk)return [];
  const out=[],amt=+r.amount||0,dn=dayN(r.date),vn=norm(r.vendor),doc=(r.docNum||'').replace(/^0+/,'');
  for(const o of S.recs){
    if(o.id===r.id)continue;let why='';
    if(r.hash&&o.hash&&hamming(r.hash,o.hash)<=10)why='misma foto';
    else if(amt&&+o.amount===amt){
      const od=(o.docNum||'').replace(/^0+/,'');
      if(doc&&od&&doc===od)why='mismo monto y N° de documento';
      else if(r.date&&r.date===o.date)why='mismo monto y fecha';
      else if(vn&&vn===norm(o.vendor)&&Math.abs(dayN(o.date)-dn)<=2)why='mismo monto y comercio';
    }
    if(why){const g=S.groups.find(x=>x.id===o.groupId);out.push({name:odooName(o),where:g?g.name+(g.rendido?' (rendido)':''):'',why,id:o.id})}
  }
  for(const h of S.hist){
    if(!amt||+h.amount!==amt)continue;let why='';
    const hd=(h.docNum||'').replace(/^0+/,'');
    if(doc&&hd&&doc===hd)why='mismo monto y N° de documento';else if(r.date&&r.date===h.date)why='mismo monto y fecha';
    if(why)out.push({name:h.name,where:'Historial de rendiciones anteriores',why});
  }
  return out;
}
function imgHash(canvas){
  try{const c=document.createElement('canvas');c.width=16;c.height=16;const x=c.getContext('2d');x.drawImage(canvas,0,0,16,16);const d=x.getImageData(0,0,16,16).data,g=[];for(let i=0;i<256;i++)g.push(d[i*4]*.3+d[i*4+1]*.59+d[i*4+2]*.11);const m=g.reduce((a,b)=>a+b,0)/256;let h='';for(let i=0;i<256;i+=4){h+=((g[i]>m)<<3|(g[i+1]>m)<<2|(g[i+2]>m)<<1|(g[i+3]>m)).toString(16)}return h}catch(e){return ''}
}

function parseName(line){
  const s=line.replace(/\.(jpe?g|png|pdf|heic|webp)$/i,'').trim();
  const m=s.match(/^(.*?)\s+(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})\s+\$?\s*([\d.,]+)(?:\s*\+\s*\$?\s*([\d.,]+))?(.*)$/);if(!m)return null;
  const amount=parseInt(m[5].replace(/\D/g,''))+(m[6]?parseInt(m[6].replace(/\D/g,'')):0);
  const f=(m[7]||'').match(/FAC\s*0*(\d+)/i);
  return {concept:m[1].trim(),date:`${m[4]}-${m[3].padStart(2,'0')}-${m[2].padStart(2,'0')}`,amount,docNum:f?f[1]:'',name:s};
}


/* ---------- librerías bajo demanda ---------- */
const EMB=id=>document.getElementById(id);
const b64bytes=b=>Uint8Array.from(atob(b),c=>c.charCodeAt(0));
async function gunzipText(b64){if(!('DecompressionStream' in window))throw new Error('Actualiza tu navegador');return await new Response(new Blob([b64bytes(b64)]).stream().pipeThrough(new DecompressionStream('gzip'))).text()}
const scriptP={};
const CDNB='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
const CDN={'pdf.min.js':CDNB+'pdf.min.js'};
function loadScript(name){
  if(scriptP[name])return scriptP[name];
  return scriptP[name]=new Promise(async(res,rej)=>{
    const s=document.createElement('script');
    const emb=EMB('b_'+name.replace(/\W/g,'_'));
    if(emb){s.textContent=await gunzipText(emb.textContent.trim());document.head.appendChild(s);res();return}
    s.src=(CDN[name]||'lib/'+name);s.onload=res;s.onerror=()=>{delete scriptP[name];rej(new Error('No se pudo cargar '+name))};document.head.appendChild(s);
  });
}
async function pdfjs(){
  await loadScript('pdf.min.js');
  if(!pdfjsLib.GlobalWorkerOptions.workerSrc){
    const emb=EMB('b_pdf_worker_min_js');
    pdfjsLib.GlobalWorkerOptions.workerSrc=emb?URL.createObjectURL(new Blob([await gunzipText(emb.textContent.trim())],{type:'text/javascript'})):CDNB+'pdf.worker.min.js';
  }
  return pdfjsLib;
}
async function pdfOpen(blob){const lib=await pdfjs();return lib.getDocument({data:new Uint8Array(await blob.arrayBuffer())}).promise}
async function pdfText(doc){let t='';for(let i=1;i<=Math.min(doc.numPages,3);i++){const p=await doc.getPage(i);const c=await p.getTextContent();let lastY=null;for(const it of c.items){const y=it.transform?it.transform[5]:0;if(lastY!==null&&Math.abs(y-lastY)>2)t+='\n';else if(t&&!t.endsWith('\n'))t+=' ';t+=it.str;lastY=y}t+='\n'}return t.trim()}
async function pdfPageCanvas(doc,n,width){const p=await doc.getPage(n);const v0=p.getViewport({scale:1});const vp=p.getViewport({scale:width/v0.width});const c=document.createElement('canvas');c.width=Math.round(vp.width);c.height=Math.round(vp.height);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);await p.render({canvasContext:x,viewport:vp}).promise;return c}

/* Tesseract (lector del teléfono, sin internet) */
let workerP=null;
function getWorker(){
  return workerP||(workerP=(async()=>{
    const emb=EMB('b_core');
    if(emb){
      await loadScript('tesseract.min.js');
      const core=await gunzipText(emb.textContent.trim()),wk=await gunzipText(EMB('b_worker').textContent.trim()),lang=EMB('b_lang').textContent.trim();
      const pre=`\nconst __L=${JSON.stringify(lang)};const _f=self.fetch?self.fetch.bind(self):null;self.fetch=(u,o)=>{if(String(u).indexOf('traineddata')>=0){const b=atob(__L),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return Promise.resolve(new Response(a))}return _f(u,o)};\nif(typeof TesseractCore!=='undefined')self.TesseractCore=TesseractCore;\n`;
      const wp=URL.createObjectURL(new Blob([core,pre,wk],{type:'text/javascript'}));
      return Tesseract.createWorker('spa',1,{workerPath:wp,workerBlobURL:false,corePath:'https://local.invalid/core/',langPath:'https://local.invalid/lang',gzip:true,cacheMethod:'none',logger:m=>{if(m.status==='recognizing text'&&S.onProg)S.onProg(m.progress)}});
    }
    await loadScript('tesseract.min.js');
    const abs=p=>new URL(p,location.href).href;
    return Tesseract.createWorker('spa',1,{workerPath:abs('lib/worker.min.js'),corePath:abs('lib/core/'),langPath:abs('lib/lang'),gzip:true,logger:m=>{if(m.status==='recognizing text'&&S.onProg)S.onProg(m.progress)}});
  })().catch(e=>{workerP=null;throw e}));
}

/* ---------- imágenes ---------- */
async function fileToCanvas(file,max=2000){
  let src;try{src=await createImageBitmap(file,{imageOrientation:'from-image'})}catch(e){const u=URL.createObjectURL(file),im=new Image();im.src=u;await im.decode();src=im;setTimeout(()=>URL.revokeObjectURL(u),1000)}
  const w=src.width||src.naturalWidth,h=src.height||src.naturalHeight,k=Math.min(1,max/Math.max(w,h));
  const c=document.createElement('canvas');c.width=Math.round(w*k);c.height=Math.round(h*k);c.getContext('2d').drawImage(src,0,0,c.width,c.height);return c;
}
const toBlob=(c,q=.85)=>new Promise(r=>c.toBlob(r,'image/jpeg',q));
function scaled(c,max){const k=Math.min(1,max/Math.max(c.width,c.height));if(k===1)return c;const o=document.createElement('canvas');o.width=Math.round(c.width*k);o.height=Math.round(c.height*k);o.getContext('2d').drawImage(c,0,0,o.width,o.height);return o}
function quadArea(q){let a=0;for(let i=0;i<4;i++){const[x1,y1]=q[i],[x2,y2]=q[(i+1)%4];a+=x1*y2-x2*y1}return Math.abs(a)/2}
function quadOk(q){const a=quadArea(q);if(a<.3||a>.92)return false;const P=q,L=i=>Math.hypot(P[(i+1)%4][0]-P[i][0],P[(i+1)%4][1]-P[i][1]);const r1=Math.min(L(0),L(2))/Math.max(L(0),L(2)),r2=Math.min(L(1),L(3))/Math.max(L(1),L(3));if(r1<.7||r2<.7)return false;for(let i=0;i<4;i++){const A=P[(i+3)%4],B=P[i],Cc=P[(i+1)%4],v1=[A[0]-B[0],A[1]-B[1]],v2=[Cc[0]-B[0],Cc[1]-B[1]],cs=(v1[0]*v2[0]+v1[1]*v2[1])/(Math.hypot(...v1)*Math.hypot(...v2)||1),ang=Math.acos(Math.max(-1,Math.min(1,cs)))*180/Math.PI;if(ang<65||ang>115)return false}return true}
function autoCrop(c){const q=detectQuad(c);return quadOk(q)?warp(c,q):c}
async function saveOrig(c,fid){const k=fid+'o';try{await put('imgs',await toBlob(scaled(c,2000),.85),k);return k}catch(e){return undefined}}

/* ---------- IA gratuita (OpenRouter) ---------- */
const aiReady=()=>!!(S.cfg.key&&S.cfg.model);
function conceptsList(){const h=history();return [...new Set([...Object.keys(h),...DEF_CONCEPTS])]}
async function aiCall(model,content){
  const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),60000);
  try{
    const res=await fetch('https://openrouter.ai/api/v1/chat/completions',{method:'POST',signal:ctl.signal,headers:{'Authorization':'Bearer '+S.cfg.key,'Content-Type':'application/json','X-Title':'Rendiciones'},body:JSON.stringify({model,messages:[{role:'user',content}],temperature:0})});
    if(!res.ok){const e=new Error('HTTP '+res.status);e.status=res.status;try{e.body=await res.text()}catch(_){}throw e}
    const j=await res.json(),out=j.choices?.[0]?.message?.content||'';const m=out.match(/\{[\s\S]*\}/);if(!m)throw new Error('respuesta sin JSON');return JSON.parse(m[0]);
  }finally{clearTimeout(t)}
}
let aiBlockedUntil=0;
async function askAI(canvases,text){
  if(Date.now()<aiBlockedUntil)throw new Error('límite');
  const prompt=`Eres un asistente que lee boletas, vouchers y facturas chilenas para una rendición de gastos de un empleado de IGPS Chile SPA (el cliente/comprador es IGPS; NO es el comercio).
${text?`Texto extraído del documento (exacto):\n"""\n${text.slice(0,4000)}\n"""\n`:''}${canvases.length?'Mira la(s) imagen(es) adjunta(s).':''}
Responde SOLO un objeto JSON con:
"concept": nombre corto en español de lo comprado, con mayúscula inicial. Usa uno de esta lista si calza: ${JSON.stringify(conceptsList())}. Guía: tornillos/tuercas/golillas -> "Pernos"; llaves, taladros, brocas, multitester -> "Herramientas"; restaurante o colación de 1 persona -> "Almuerzo", de varias -> "Almuerzos"; bencina/diésel -> "Combustible"; parking -> "Estacionamiento"; papel higiénico/toallas/bolsas -> "Confort"; ferretería en general -> "Materiales". Si no se sabe, "".
"description": qué se compró, máx. 8 palabras (ej. "3 pernos inox M8 y tuercas").
"vendor": nombre del comercio (no IGPS).
"date": fecha de emisión YYYY-MM-DD.
"amount": TOTAL efectivamente pagado en pesos, entero sin puntos (el "TOTAL"; no el neto ni el IVA). Si hay voucher de tarjeta usa su MONTO/TOTAL.
"docType": "factura" si dice FACTURA ELECTRONICA, si no "boleta".
"docNum": folio/N° del documento, solo dígitos.
"amountSure": true si el total se lee claramente, false si dudas.`;
  const content=[{type:'text',text:prompt},...canvases.map(c=>({type:'image_url',image_url:{url:scaled(c,1400).toDataURL('image/jpeg',.82)}}))];
  const models=[S.cfg.model,...(S.cfg.models||[]).filter(m=>m.vision&&m.id!==S.cfg.model).map(m=>m.id)].slice(0,3);
  let lastErr;
  for(const m of models){
    for(let attempt=0;attempt<2;attempt++){
      try{const a=await aiCall(m,canvases.length?content:prompt);a._model=m;return a}
      catch(e){lastErr=e;if(e.status===429){if(/per-day|daily|free-models-per-day/i.test(e.body||'')){aiBlockedUntil=Date.now()+36e5;throw new Error('Se acabó la cuota gratis de hoy de la IA')}await sleep(4000+attempt*4000);continue}if(e.status===401)throw new Error('La clave de OpenRouter no es válida');break}
    }
  }
  throw lastErr||new Error('IA no disponible');
}
function cleanAI(a){
  const r={};if(!a)return r;
  if(a.concept)r.concept=String(a.concept).trim();if(a.description)r.note=String(a.description).trim();if(a.vendor)r.vendor=String(a.vendor).trim().slice(0,40);
  if(/^\d{4}-\d{2}-\d{2}$/.test(a.date||''))r.date=a.date;
  const am=parseAmt(a.amount);if(am>=50&&am<50000000)r.amount=am;
  if(a.docType==='factura'||a.docType==='boleta')r.docType=a.docType;
  if(a.docNum)r.docNum=String(a.docNum).replace(/\D/g,'').replace(/^0+/,'');
  r.amountOk=false;r.model=a._model;return r;
}

/* ---------- leer una boleta (con todos sus adjuntos) ---------- */
async function readRecord(r,setMsg=()=>{}){
  const imgs=[],texts=[];
  for(const f of (r.files||[]).slice(0,3)){
    const b=await getK('imgs',f.id);if(!b)continue;
    if(f.type==='application/pdf'){try{const d=await pdfOpen(b);const t=await pdfText(d);if(t.replace(/\s/g,'').length>40)texts.push(t);else imgs.push(await pdfPageCanvas(d,1,1400))}catch(e){console.warn(e)}}
    else imgs.push(await fileToCanvas(b,1600));
  }
  const text=texts.join('\n---\n');let out={},via='';
  if(aiReady()){
    setMsg('Leyendo con IA…');
    try{out=cleanAI(await askAI(text?imgs.slice(0,1):imgs.slice(0,2),text));via='ia'}catch(e){console.warn(e);setMsg(String(e.message||e)+'. Uso el lector del teléfono…')}
  }
  if(via!=='ia'){
    let t=text;
    if(!t&&imgs.length){setMsg('Leyendo con el lector del teléfono…');const w=await getWorker();const{data}=await w.recognize(ocrCanvas(imgs[0]));t=data.text||''}
    const p=parseReceipt(t||'');
    out={concept:p.concept||'',date:p.date,amount:p.amount,docType:p.docType,docNum:p.docNum,vendor:p.vendor,amountOk:false};via=text?'pdf':'ocr';
    if(text&&p.amount)out.amountOk=true;
  }
  if(text&&!out.ocr)out.ocr=text;
  return {out,via};
}
function applyRead(r,out,via,force){
  const set=(k,v)=>{if(v===undefined||v===null||v==='')return;if(force||!r[k]||(k==='date'&&r.noDate))r[k]=v};
  for(const k of ['concept','date','amount','docType','docNum','vendor','note'])set(k,out[k]);
  if(out.date)r.noDate=false;
  if(force||!r.amountOk)r.amountOk=!!out.amountOk&&!!r.amount;
  r.via=via;if(out.model)r.model=out.model;if(out.ocr)r.ocr=out.ocr;
  const h=history()[r.concept];if(h?.tag&&!r.tag)r.tag=h.tag;
}

/* ---------- cola de carga ---------- */
const Q={items:[],running:[],done:0,total:0,active:0,landed:{},paired:0};
$('camBtn').onclick=()=>$('cam').click();
$('multiBtn').onclick=()=>$('gal').click();
$('cam').onchange=e=>{const fs=[...e.target.files];e.target.value='';enqueue(fs);if(fs.length)toast('Foto agregada. Puedes tomar la siguiente.')};
$('gal').onchange=e=>{const fs=[...e.target.files];e.target.value='';enqueue(fs)};
/* la cola se guarda: si cierras la app a mitad de la lectura, al volver sigue sola */
const qMeta=()=>[...Q.items,...Q.running].map(it=>({id:it.id,name:it.f.name,type:it.f.type,gid:it.gid}));
const qSave=()=>put('kv',qMeta(),'queue').catch(()=>{});
async function enqueue(files){if(!files.length)return;const gid=S.gid;
  for(const f of files){const id='q'+uid();try{await put('imgs',f,id)}catch(e){}Q.items.push({id,f,gid})}
  Q.total+=files.length;await qSave();qShow();pump()}
async function resumeQueue(){
  const pend=(await getK('kv','queue').catch(()=>null))||[];if(!pend.length)return;let n=0;
  for(const m of pend){const b=await getK('imgs',m.id).catch(()=>null);if(!b)continue;Q.items.push({id:m.id,f:new File([b],m.name,{type:m.type||b.type}),gid:S.groups.some(g=>g.id===m.gid)?m.gid:S.gid});n++}
  if(n){Q.total+=n;toast(`Retomando ${n} boleta(s) que quedaron pendientes`);qShow();pump()}else await put('kv',[],'queue');
}
function qShow(){if(!Q.total){$('queue').hidden=true;return}$('queue').hidden=false;$('qTxt').textContent=`Leyendo ${Math.min(Q.done+1,Q.total)} de ${Q.total}${aiReady()?' con IA':' con el lector del teléfono'}…`;$('qBar').style.width=Math.round(Q.done/Q.total*100)+'%'}
function pump(){
  const lim=aiReady()?3:1;
  while(Q.active<lim&&Q.items.length){
    const it=Q.items.shift();Q.active++;Q.running.push(it);
    processFile(it.f,it.gid).catch(e=>{console.error(e);toast('No se pudo leer '+it.f.name)}).finally(async()=>{Q.running=Q.running.filter(x=>x!==it);await delK('imgs',it.id).catch(()=>{});await qSave();Q.active--;Q.done++;qShow();render();if(!Q.items.length&&!Q.active)qDone();else pump()});
  }
}
async function qDone(){const n=Q.total;Q.done=0;Q.total=0;qShow();const L=Q.landed;Q.landed={};if(!L[S.gid]){const best=Object.entries(L).sort((a,b)=>b[1]-a[1])[0];if(best)await selectGroup(best[0])}const moved=Object.keys(L).filter(k=>k!==S.gid).map(k=>S.groups.find(g=>g.id===k)?.name).filter(Boolean);render();const g=curGroup(),rv=groupRecs(g.id).filter(needsReview).length;const pr=Q.paired;Q.paired=0;toast(`${n} ${n>1?'archivos leídos':'archivo leído'}${pr?` · ${pr} PDF unido(s) a su foto`:''}${rv?` · revisa ${rv} (montos en amarillo)`:''}${moved.length?` · también en: ${moved.join(', ')}`:''}`)}
async function processFile(file,gid){
  const r={id:uid(),createdAt:Date.now(),groupId:gid,docType:'boleta',tag:null,concept:'',date:'',amount:0,docNum:'',vendor:'',note:'',files:[],amountOk:false};
  const fid='f'+uid();
  if(file.type==='application/pdf'){
    await put('imgs',file,fid);const f={id:fid,type:'application/pdf',name:file.name};
    try{const d=await pdfOpen(file);const c=await pdfPageCanvas(d,1,420);f.thumb='t'+fid;await put('imgs',await toBlob(c,.8),f.thumb)}catch(e){console.warn(e)}
    r.files.push(f);
  }else{
    const c=await fileToCanvas(file,2000),out=autoCrop(c),orig=out===c?undefined:await saveOrig(c,fid);
    await put('imgs',await toBlob(scaled(out,1800)),fid);r.files.push({id:fid,type:'image/jpeg',name:file.name,orig});r.hash=imgHash(out);
  }
  try{const {out,via}=await readRecord(r);applyRead(r,out,via,true)}catch(e){console.warn(e)}
  const n=parseName(file.name);if(n){r.concept=n.concept;r.date=n.date;r.amount=n.amount;r.amountOk=true;if(n.docNum){r.docNum=n.docNum;r.docType='factura'}}
  if(!r.date){r.date=today();r.noDate=true}
  const cur=S.groups.find(x=>x.id===gid);
  if(S.cfg.autoMonth&&!r.noDate&&(!cur||cur.ym)){const g=await monthGroup(r.date.slice(0,7));r.groupId=g.id}
  const m=findPair(r);
  if(m){mergeInto(m,r);await saveRec(m);Q.paired++;Q.landed[m.groupId]=(Q.landed[m.groupId]||0)+1;return}
  await saveRec(r);Q.landed[r.groupId]=(Q.landed[r.groupId]||0)+1;
}
/* une automáticamente una factura PDF con la foto de su boleta (mismo monto y fecha, o mismo N° de documento) */
const hasPdf=x=>(x.files||[]).some(f=>f.type==='application/pdf'),hasImg=x=>(x.files||[]).some(f=>f.type.startsWith('image/'));
function findPair(r){
  if(!r.amount)return null;const rp=hasPdf(r),ri=hasImg(r);if(rp===ri)return null;
  const dn=dayN(r.date),doc=(r.docNum||'').replace(/^0+/,'');
  const c=S.recs.filter(o=>o.id!==r.id&&!(S.groups.find(g=>g.id===o.groupId)?.rendido)&&(rp?!hasPdf(o)&&hasImg(o):!hasImg(o)&&hasPdf(o)));
  let best=null,bs=0;
  for(const o of c){let s=0;const od=(o.docNum||'').replace(/^0+/,'');
    if(doc&&od&&doc===od)s+=5;
    if(+o.amount===+r.amount){s+=3;if(!r.noDate&&!o.noDate){const dd=Math.abs(dayN(o.date)-dn);if(dd===0)s+=3;else if(dd<=2)s+=1;else s-=3}}
    if(o.groupId===r.groupId)s+=.5;
    if(s>=5.5&&s>bs){bs=s;best=o}}
  return best;
}
function mergeInto(m,r){
  m.files=[...(m.files||[]),...r.files];const pdfSrc=hasPdf(r)?r:m;
  for(const k of ['concept','vendor','note','date'])if(!m[k]||(k==='date'&&m.noDate))m[k]=r[k];
  if(pdfSrc===r){if(r.docNum)m.docNum=r.docNum;if(r.docType)m.docType=r.docType;if(r.amount&&(r.via==='pdf'||!m.amountOk)){m.amount=r.amount;m.amountOk=r.amountOk||m.amountOk}if(r.ocr)m.ocr=r.ocr}
  if(!m.hash&&r.hash)m.hash=r.hash;if(r.date&&!r.noDate)m.noDate=false;if(!m.tag&&r.tag)m.tag=r.tag;
}

/* ---------- editor de una boleta ---------- */
let F=null;
const fields=['concept','date','amount','docNum','vendor','note'];
function history(){const m={};S.recs.forEach(r=>{if(r.concept){const k=r.concept.trim();m[k]=m[k]||{n:0,tag:null,t:0};m[k].n++;if((r.createdAt||0)>=m[k].t){m[k].t=r.createdAt||0;m[k].tag=r.tag||null}}});return m}
function chipsConcepts(){
  const h=history(),list=[...new Set([...Object.entries(h).sort((a,b)=>b[1].n-a[1].n).map(e=>e[0]),...DEF_CONCEPTS])].slice(0,16);
  $('conceptList').innerHTML=list.map(c=>`<option value="${esc(c)}">`).join('');
  const cur=$('concept').value.trim();
  $('cChips').innerHTML=list.map(c=>`<button type="button" class="ch${c===cur?' on':''}" data-c="${esc(c)}">${esc(c)}</button>`).join('');
}
function tagUse(){const c={},now=Date.now();S.recs.forEach(r=>{if(r.tag){const age=(now-(r.createdAt||now))/864e5;c[r.tag]=(c[r.tag]||0)+Math.exp(-age/45)}});return c}
function tagRank(t,c){return (c[t.id]||0)*4+(t.m||0)*.6+Math.log2(1+(t.u||0))*.15}
function chipsTags(){
  const c=tagUse();
  const top=S.tags.slice().sort((a,b)=>tagRank(b,c)-tagRank(a,c)).slice(0,4);
  const sel=S.tags.find(t=>t.id===F.tag);const list=top.filter(t=>t!==sel);
  $('tChips').innerHTML=(sel?`<button type="button" class="ch on" data-t="${esc(sel.id)}">${esc(tagShort(sel))}<small>${esc(sel.label.slice(0,40))}</small> ✕</button>`:`<button type="button" class="ch on" data-t="">Sin analítica</button>`)+`<span class="ai" style="width:100%;margin:4px 0 0">Más usados ahora:</span>`+list.map(t=>`<button type="button" class="ch" data-t="${esc(t.id)}">${esc(tagShort(t))}<small>${esc(t.label.slice(0,34))}</small></button>`).join('')+`<button type="button" class="ch" data-t="+">+ Nuevo</button>`;
}
function searchTags(q){
  const Q=norm(q).trim();if(!Q)return [];
  const toks=Q.split(/\s+/).filter(Boolean),c=tagUse();
  const res=[];
  for(const t of S.tags){
    const hay=norm([t.odoo,t.code,t.label,t.alias].filter(Boolean).join(' '));const code=norm(t.code||'');
    let ok=true,sc=0;
    for(const k of toks){const d=k.replace(/\D/g,'');if(hay.includes(k)){sc+=code.includes(k)?6:3;if(new RegExp('(^|\\W)'+k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).test(hay))sc+=2}else if(d.length>=3&&code.replace(/\D/g,'').includes(d))sc+=5;else{ok=false;break}}
    if(ok)res.push([sc+tagRank(t,c),t]);
  }
  return res.sort((a,b)=>b[0]-a[0]).slice(0,8).map(x=>x[1]);
}
function renderAnRes(){
  const q=$('anQ').value;const r=searchTags(q);
  $('anRes').innerHTML=q.trim()?(r.length?r.map(t=>`<button type="button" class="anr" data-t="${esc(t.id)}"><b>${esc(tagShort(t))}</b>${esc(t.label)}<small>${esc(t.odoo||'')}${t.u?` · usado ${t.u} veces en IGPS`:''}</small></button>`).join(''):`<p class="ai">Sin resultados.${S.tags.some(t=>t.imported)?'':' Importa el archivo de analíticas en Ajustes para buscar todos los proyectos.'}</p>`):'';
}
function setDoc(v){F.docType=v;[...$('docSeg').children].forEach(b=>b.classList.toggle('on',b.dataset.v===v))}
function readForm(){const r={...F};fields.forEach(k=>r[k]=$(k).value.trim());r.amount=parseAmt(r.amount);return r}
function fillForm(){fields.forEach(k=>$(k).value=k==='amount'?(F.amount?Number(F.amount).toLocaleString('es-CL'):''):(F[k]||''));setDoc(F.docType||'boleta');$('concept').classList.toggle('ask',!F.concept);$('amount').classList.toggle('unv2',!F.amountOk);$('date').classList.toggle('unv2',!!F.noDate);$('ocrTxt').textContent=F.ocr||'';$('ocrBox').hidden=!F.ocr;chipsConcepts();chipsTags();showDups()}
async function renderAtts(){
  const box=$('atts');box.innerHTML=(F.files||[]).map((f,i)=>`<div class="att"><button type="button" class="th" data-av="${i}">${f.type==='application/pdf'&&!f.thumb?'PDF':''}${f.type==='application/pdf'?'<b>PDF</b>':''}</button><button type="button" class="x" data-ad="${i}">Quitar</button></div>`).join('')+`<div class="att add"><button type="button" class="th" id="attAdd">+ Adjuntar foto o PDF (factura)</button></div>`;
  (F.files||[]).forEach(async(f,i)=>{const u=await blobUrl(f.thumb||f.id);const el=box.querySelector(`[data-av="${i}"]`);if(u&&el&&!(f.type==='application/pdf'&&!f.thumb))el.style.backgroundImage=`url("${u}")`});
}
function openEditor(rec){
  S.edit=rec;F=JSON.parse(JSON.stringify(rec));F.files=F.files||[];
  $('edT').textContent='Boleta';$('delBtn').textContent='Eliminar boleta';
  $('grp').innerHTML=S.groups.slice().sort((a,b)=>(a.rendido-b.rendido)||(b.ym||'').localeCompare(a.ym||'')).map(g=>`<option value="${esc(g.id)}">${esc(g.name)}${g.rendido?' (rendido)':''}</option>`).join('');$('grp').value=rec.groupId;
  $('ai').textContent=rec.via==='ia'?`Leído con IA (${(rec.model||'').split('/').pop()}). Revisa el monto.`:rec.via==='pdf'?'Leído del texto del PDF.':rec.via==='ocr'?'Leído con el lector del teléfono: revisa los datos.':'';
  $('anQ').value='';renderAnRes();fillForm();renderAtts();sheetOpen('edS');
}
function closeEditor(){sheetClose('edS');S.edit=null;F=null}
$('edX').onclick=closeEditor;
$('atts').onclick=e=>{
  const v=e.target.closest('[data-av]');if(v){openViewer(F,+v.dataset.av);return}
  const d=e.target.closest('[data-ad]');if(d){const i=+d.dataset.ad;if(d.textContent!=='¿Quitar?'){d.textContent='¿Quitar?';return}F._removed=(F._removed||[]).concat(F.files.splice(i,1));renderAtts();return}
  if(e.target.closest('#attAdd'))$('attIn').click();
};
$('attIn').onchange=async e=>{
  const fs=[...e.target.files];e.target.value='';if(!fs.length)return;
  for(const file of fs){const fid='f'+uid();
    if(file.type==='application/pdf'){await put('imgs',file,fid);const f={id:fid,type:'application/pdf',name:file.name};try{const d=await pdfOpen(file);f.thumb='t'+fid;await put('imgs',await toBlob(await pdfPageCanvas(d,1,420),.8),f.thumb)}catch(err){}F.files.push(f)}
    else{const c0=await fileToCanvas(file,2000),c=autoCrop(c0),orig=c===c0?undefined:await saveOrig(c0,fid);await put('imgs',await toBlob(scaled(c,1800)),fid);F.files.push({id:fid,type:'image/jpeg',name:file.name,orig})}
  }
  renderAtts();toast('Adjunto agregado. Leyendo de nuevo con todo…');reread(true);
};
async function reread(fromAttach){
  const r=readForm();$('ai').textContent='Leyendo…';$('ai').classList.add('busy');
  try{const {out,via}=await readRecord(r,m=>$('ai').textContent=m);
    F=readForm();const wasOk=F.amountOk;applyRead(F,out,via,!fromAttach);
    if(fromAttach){if(out.amount&&!wasOk){F.amount=out.amount;F.amountOk=!!out.amountOk}if(out.docNum){F.docNum=out.docNum;if(out.docType)F.docType=out.docType}}
    fillForm();$('ai').textContent=via==='ia'?`Leído con IA (${(F.model||'').split('/').pop()}). Revisa el monto.`:via==='pdf'?'Leído del texto del PDF.':'Leído con el lector del teléfono.';
  }catch(e){$('ai').textContent='No se pudo leer: '+(e.message||e)}
  finally{$('ai').classList.remove('busy')}
}
$('reread').onclick=()=>reread(false);
$('form').oninput=e=>{if(e.target.id==='concept'){$('concept').classList.remove('ask');const h=history()[$('concept').value.trim()];if(h?.tag&&!F.tagTouched){F.tag=h.tag;chipsTags()}chipsConcepts()}if(e.target.id==='amount'){F.amountOk=true;$('amount').classList.remove('unv2')}if(e.target.id==='date'){F.noDate=false;$('date').classList.remove('unv2')}if(['date','amount','docNum','vendor'].includes(e.target.id))showDups()};
$('amount').onblur=()=>{const n=parseAmt($('amount').value);$('amount').value=n?n.toLocaleString('es-CL'):''};
$('cChips').onclick=e=>{const b=e.target.closest('[data-c]');if(!b)return;$('concept').value=b.dataset.c;$('concept').classList.remove('ask');const h=history()[b.dataset.c];if(h?.tag&&!F.tagTouched)F.tag=h.tag;chipsConcepts();chipsTags()};
$('anQ').addEventListener('input',renderAnRes);
$('anRes').onclick=e=>{const b=e.target.closest('[data-t]');if(!b)return;F.tag=b.dataset.t;F.tagTouched=true;$('anQ').value='';renderAnRes();chipsTags()};
$('tChips').onclick=e=>{const b=e.target.closest('[data-t]');if(!b)return;if(b.dataset.t==='+'){$('newTag').hidden=!$('newTag').hidden;if(!$('newTag').hidden)$('ntCode').focus();return}F.tag=(b.dataset.t&&b.dataset.t!==F.tag)?b.dataset.t:null;F.tagTouched=true;chipsTags()};
$('ntAdd').onclick=async()=>{const code=$('ntCode').value.trim(),label=$('ntLabel').value.trim();if(!code&&!label)return;const t={id:'t'+uid(),code,label:label||code,createdAt:Date.now()};await put('tags',t);S.tags.push(t);F.tag=t.id;F.tagTouched=true;$('ntCode').value=$('ntLabel').value='';$('newTag').hidden=true;chipsTags()};
$('docSeg').onclick=e=>{const b=e.target.closest('button');if(b)setDoc(b.dataset.v)};
function showDups(){
  const r=readForm();const d=findDups(r),box=$('dupBox');
  if(!d.length||F.dupOk){box.hidden=true;return}
  box.hidden=false;box.innerHTML=`<b>Posible duplicado</b><ul>${d.slice(0,4).map(x=>`<li>${esc(x.name)}${x.where?' — '+esc(x.where):''} <i>(${esc(x.why)})</i></li>`).join('')}</ul><div class="tools"><button type="button" class="btn sm" id="dupOk">No es duplicado</button><button type="button" class="btn sm ghost danger" id="dupDel">Eliminar esta boleta</button></div>`;
}
$('dupBox').onclick=async e=>{if(e.target.id==='dupOk'){F.dupOk=true;$('dupBox').hidden=true}if(e.target.id==='dupDel'){await deleteRec(S.edit);closeEditor();render();toast('Boleta eliminada')}};
$('form').onsubmit=async e=>{
  e.preventDefault();const r=readForm();
  if(!r.concept){$('concept').classList.add('ask');$('concept').focus();toast('Falta indicar de qué es');return}
  delete r.tagTouched;const rem=r._removed||[];delete r._removed;
  r.tag=F.tag||null;r.groupId=$('grp').value||r.groupId;r.updatedAt=Date.now();if(r.amount&&$('amount').value)r.amountOk=r.amountOk||F.amountOk;
  if(r.files[0]&&r.files[0].type.startsWith('image/')&&!r.hash){try{r.hash=imgHash(await fileToCanvas(await getK('imgs',r.files[0].id),400))}catch(_){}}
  await saveRec(r);for(const f of rem){await delK('imgs',f.id).catch(()=>{});if(f.thumb)await delK('imgs',f.thumb).catch(()=>{})}
  closeEditor();render();toast('Guardado: '+odooName(r));
};
$('saveTop').onclick=e=>{e.preventDefault();$('form').requestSubmit()};
$('delBtn').onclick=async()=>{if($('delBtn').textContent!=='¿Seguro? Toca otra vez'){$('delBtn').textContent='¿Seguro? Toca otra vez';return}await deleteRec(S.edit);closeEditor();render();toast('Boleta eliminada')};

/* ---------- recortar la foto principal ---------- */
const C={img:null,q:null,rot:0,fi:0};
$('recrop').onclick=async()=>{const i=F.files.findIndex(f=>f.type.startsWith('image/'));if(i<0){toast('Esta boleta no tiene foto');return}const b=(F.files[i].orig&&await getK('imgs',F.files[i].orig).catch(()=>null))||await getK('imgs',F.files[i].id);C.img=await fileToCanvas(b,2000);C.rot=0;C.fi=i;C.q=[[0,0],[1,0],[1,1],[0,1]];sheetOpen('cropS');requestAnimationFrame(drawCrop)};
function srcCanvas(){if(!C.rot)return C.img;const s=C.img,r=C.rot%360,c=document.createElement('canvas'),sw=r%180!==0;c.width=sw?s.height:s.width;c.height=sw?s.width:s.height;const x=c.getContext('2d');x.translate(c.width/2,c.height/2);x.rotate(r*Math.PI/180);x.drawImage(s,-s.width/2,-s.height/2);return c}
let geo=null;
function drawCrop(){
  const cv=$('cv'),st=$('stage'),W=st.clientWidth,H=st.clientHeight,dpr=devicePixelRatio||1;if(!W||!H||!C.img)return;
  cv.width=W*dpr;cv.height=H*dpr;const x=cv.getContext('2d');x.scale(dpr,dpr);
  const s=srcCanvas(),k=Math.min(W/s.width,H/s.height),w=s.width*k,h=s.height*k,ox=(W-w)/2,oy=(H-h)/2;geo={ox,oy,w,h};
  x.drawImage(s,ox,oy,w,h);const P=C.q.map(([u,v])=>[ox+u*w,oy+v*h]);
  x.fillStyle='rgba(10,8,12,.6)';x.beginPath();x.rect(0,0,W,H);x.moveTo(...P[0]);[3,2,1].forEach(i=>x.lineTo(...P[i]));x.closePath();x.fill('evenodd');
  x.strokeStyle='#d9b8d0';x.lineWidth=2.5;x.beginPath();P.forEach((p,i)=>i?x.lineTo(...p):x.moveTo(...p));x.closePath();x.stroke();
  P.forEach(p=>{x.beginPath();x.arc(p[0],p[1],14,0,7);x.fillStyle='rgba(162,109,149,.35)';x.fill();x.lineWidth=3;x.strokeStyle='#d9b8d0';x.stroke()});
}
new ResizeObserver(()=>{if(!$('cropS').hidden)drawCrop()}).observe($('stage'));
let drag=-1;
$('stage').addEventListener('pointerdown',e=>{if(!geo)return;const r=$('stage').getBoundingClientRect(),px=e.clientX-r.left,py=e.clientY-r.top;let b=-1,bd=56;C.q.forEach(([u,v],i)=>{const d=Math.hypot(geo.ox+u*geo.w-px,geo.oy+v*geo.h-py);if(d<bd){bd=d;b=i}});drag=b;if(drag>=0)$('stage').setPointerCapture(e.pointerId)});
$('stage').addEventListener('pointermove',e=>{if(drag<0)return;const r=$('stage').getBoundingClientRect();C.q[drag]=[Math.min(1,Math.max(0,(e.clientX-r.left-geo.ox)/geo.w)),Math.min(1,Math.max(0,(e.clientY-r.top-geo.oy)/geo.h))];drawCrop()});
$('stage').addEventListener('pointerup',()=>drag=-1);$('stage').addEventListener('pointercancel',()=>drag=-1);
$('rot').onclick=()=>{C.rot=(C.rot+90)%360;C.q=C.q.map(([u,v])=>[1-v,u]);C.q=[C.q[3],C.q[0],C.q[1],C.q[2]];drawCrop()};
$('full').onclick=()=>{C.q=[[0,0],[1,0],[1,1],[0,1]];drawCrop()};
$('auto').onclick=()=>{C.q=detectQuad(srcCanvas());drawCrop()};
$('cropX').onclick=()=>sheetClose('cropS');
$('cropOk').onclick=async()=>{const out=warp(srcCanvas(),C.q);const f=F.files[C.fi];await put('imgs',await toBlob(scaled(out,1800)),f.id);delete urlCache[f.id];F.hash=imgHash(out);sheetClose('cropS');renderAtts();toast('Foto recortada')};

/* ---------- visor con zoom ---------- */
const V={s:1,x:0,y:0,pts:new Map(),start:null,lastTap:0,cw:0,ch:0};
async function openViewer(rec,idx){
  const files=rec.files||[];if(!files.length){toast('Sin foto');return}
  const i=idx??files.indexOf(mainFile(rec));const f=files[Math.max(0,i)];
  const vin=$('vin');vin.innerHTML='';$('viewer').hidden=false;document.body.style.overflow='hidden';
  $('vInfo').textContent=files.length>1?`Adjunto ${Math.max(0,i)+1} de ${files.length} · pellizca para acercar`:'Pellizca o toca dos veces para acercar';
  const W=innerWidth;
  if(f.type==='application/pdf'){
    try{const d=await pdfOpen(await getK('imgs',f.id));for(let p=1;p<=Math.min(d.numPages,8);p++){const c=await pdfPageCanvas(d,p,Math.min(1600,W*2));c.style.width=W+'px';vin.appendChild(c)}}catch(e){vin.innerHTML='<p style="padding:80px 20px;color:#ccc">No se pudo abrir el PDF</p>'}
  }else{const img=new Image();img.src=await blobUrl(f.id);await img.decode().catch(()=>{});img.style.width=W+'px';vin.appendChild(img)}
  fitViewer();
}
function applyV(){$('vin').style.transform=`translate(${V.x}px,${V.y}px) scale(${V.s})`}
function fitViewer(){const vin=$('vin');V.s=1;V.cw=innerWidth;V.ch=vin.scrollHeight;V.x=0;V.y=Math.max(60,(innerHeight-V.ch)/2);applyV()}
function clampV(){const w=V.cw*V.s,h=V.ch*V.s;V.x=w<=innerWidth?(innerWidth-w)/2:Math.min(0,Math.max(innerWidth-w,V.x));V.y=h<=innerHeight?(innerHeight-h)/2:Math.min(60,Math.max(innerHeight-h-20,V.y))}
function zoomAt(cx,cy,ns){ns=Math.min(6,Math.max(1,ns));V.x=cx-(cx-V.x)*ns/V.s;V.y=cy-(cy-V.y)*ns/V.s;V.s=ns;clampV();applyV()}
const vw=$('viewer');
vw.addEventListener('pointerdown',e=>{if(e.target.closest('.vbar'))return;vw.setPointerCapture(e.pointerId);V.pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(V.pts.size===1){const now=Date.now();if(now-V.lastTap<300){zoomAt(e.clientX,e.clientY,V.s>1.2?1:2.5);V.lastTap=0}else V.lastTap=now}
  V.start={s:V.s,x:V.x,y:V.y,pts:[...V.pts.values()].map(p=>({...p}))}});
vw.addEventListener('pointermove',e=>{if(!V.pts.has(e.pointerId))return;V.pts.set(e.pointerId,{x:e.clientX,y:e.clientY});const P=[...V.pts.values()],S0=V.start;if(!S0)return;
  if(P.length>=2&&S0.pts.length>=2){const d0=Math.hypot(S0.pts[0].x-S0.pts[1].x,S0.pts[0].y-S0.pts[1].y),d1=Math.hypot(P[0].x-P[1].x,P[0].y-P[1].y);const c0={x:(S0.pts[0].x+S0.pts[1].x)/2,y:(S0.pts[0].y+S0.pts[1].y)/2},c1={x:(P[0].x+P[1].x)/2,y:(P[0].y+P[1].y)/2};const ns=Math.min(6,Math.max(1,S0.s*d1/d0));V.s=ns;V.x=c1.x-(c0.x-S0.x)*ns/S0.s;V.y=c1.y-(c0.y-S0.y)*ns/S0.s}
  else if(P.length===1){V.x=S0.x+P[0].x-S0.pts[0].x;V.y=S0.y+P[0].y-S0.pts[0].y}
  clampV();applyV()});
const vUp=e=>{V.pts.delete(e.pointerId);V.start={s:V.s,x:V.x,y:V.y,pts:[...V.pts.values()].map(p=>({...p}))}};
vw.addEventListener('pointerup',vUp);vw.addEventListener('pointercancel',vUp);
vw.addEventListener('wheel',e=>{e.preventDefault();zoomAt(e.clientX,e.clientY,V.s*(e.deltaY<0?1.15:1/1.15))},{passive:false});
$('vX').onclick=()=>{$('viewer').hidden=true;$('vin').innerHTML='';sheetClose('viewer')};
$('vFit').onclick=fitViewer;

/* ---------- copiar, marcar, zip ---------- */
async function saveFile(blob,name){
  const f=new File([blob],name,{type:blob.type});
  if(navigator.canShare&&navigator.canShare({files:[f]})){try{await navigator.share({files:[f],title:name});return}catch(e){if(e.name==='AbortError')return}}
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},4000);
}
$('copyBtn').onclick=async()=>{const g=curGroup(),rs=groupRecs(g.id);const txt=`${g.name}\n`+rs.map(r=>{const t=tagOf(r.tag);return [odooName(r),r.amount,t?tagText(t):'Sin analítica',r.note||''].join('\t')}).join('\n')+`\nTotal\t${rs.reduce((a,r)=>a+(+r.amount||0),0)}`;try{await navigator.clipboard.writeText(txt);toast('Lista copiada')}catch(e){toast('No se pudo copiar')}};
$('markBtn').onclick=async()=>{const g=curGroup();g.rendido=!g.rendido;await saveGroup(g);render();toast(g.rendido?'Grupo marcado como rendido':'Grupo reabierto')};
$('zipBtn').onclick=async()=>{
  const g=curGroup(),rs=groupRecs(g.id),pend=rs.filter(needsReview).length;
  if(pend&&$('zipBtn').textContent!=='Descargar igual'){$('zipBtn').textContent='Descargar igual';toast(`Hay ${pend} boleta(s) por revisar. Toca de nuevo para descargar igual.`);setTimeout(()=>$('zipBtn').textContent='Descargar (.zip)',5000);return}
  $('zipBtn').disabled=true;$('zipBtn').textContent='Preparando…';
  try{
    const z=new JSZip(),used={},rows=[['Nombre Odoo','Fecha','Monto','Documento','N°','Comercio','Analítica','Descripción']];
    for(const r of rs){
      let n=safeFile(baseName(r));used[n]=(used[n]||0)+1;if(used[n]>1)n+=` (${used[n]})`;
      let k=0;
      for(const f of r.files||[]){const b=await getK('imgs',f.id);if(!b)continue;k++;z.file(n+(k>1?` - adjunto ${k}`:'')+(f.type==='application/pdf'?'.pdf':'.jpeg'),b)}
      const t=tagOf(r.tag);rows.push([odooName(r),ddmmyyyy(r.date),r.amount,r.docType,r.docNum||'',r.vendor||'',t?tagText(t):'',r.note||'']);
    }
    z.file('Resumen.csv','﻿'+rows.map(x=>x.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(';')).join('\r\n'));
    await saveFile(await z.generateAsync({type:'blob'}),safeFile(g.name)+'.zip');
  }catch(e){console.error(e);toast('No se pudo crear el zip')}
  finally{$('zipBtn').disabled=false;$('zipBtn').textContent='Descargar (.zip)'}
};

/* ---------- ajustes ---------- */
async function loadModels(){
  const res=await fetch('https://openrouter.ai/api/v1/models');if(!res.ok)throw new Error('HTTP '+res.status);
  const j=await res.json();
  const ms=(j.data||[]).filter(m=>/:free$/.test(m.id)).map(m=>({id:m.id,name:m.name||m.id,vision:(m.architecture?.input_modalities||[]).includes('image')})).filter(m=>m.vision);
  const rk=id=>{const i=PREF_MODELS.indexOf(id);return i<0?99:i};return ms.sort((a,b)=>rk(a.id)-rk(b.id)||a.name.localeCompare(b.name));
}
function fillModels(){const ms=S.cfg.models||[];$('orModel').innerHTML=ms.length?ms.map(m=>`<option value="${esc(m.id)}"${m.id===S.cfg.model?' selected':''}>${esc(m.name)}</option>`).join(''):'<option value="">Pega la clave para cargar los modelos</option>'}
function aiStatus(){$('orSt').textContent=aiReady()?`IA lista: ${(S.cfg.models.find(m=>m.id===S.cfg.model)?.name)||S.cfg.model}. Gratis (modelo ":free").`:'Sin IA: se usará el lector del teléfono (más lento y menos preciso).'}
async function setupKey(k){
  $('orSt').textContent='Verificando la clave…';
  try{const r=await fetch('https://openrouter.ai/api/v1/key',{headers:{Authorization:'Bearer '+k}});if(!r.ok){$('orSt').textContent='La clave no es válida. Cópiala completa desde OpenRouter.';return}
    S.cfg.models=await loadModels();if(!S.cfg.models.some(m=>m.id===S.cfg.model))S.cfg.model=S.cfg.models[0]?.id||'';S.cfg.key=k;await saveCfg();fillModels();aiStatus();
  }catch(e){$('orSt').textContent='Sin conexión con OpenRouter. Revisa internet e intenta de nuevo.'}
}
let keyT=null;
$('orKey').addEventListener('input',()=>{clearTimeout(keyT);const k=$('orKey').value.trim();if(!k){S.cfg.key='';saveCfg();aiStatus();return}if(/^sk-or-/.test(k)&&k.length>30)keyT=setTimeout(()=>setupKey(k),500)});
$('orModel').onchange=async()=>{S.cfg.model=$('orModel').value;await saveCfg();aiStatus()};
$('orLoad').onclick=()=>{const k=$('orKey').value.trim()||S.cfg.key;if(k)setupKey(k);else $('orSt').textContent='Primero pega tu clave.'};
$('orTest').onclick=async()=>{if(!aiReady()){$('orSt').textContent='Primero pega tu clave.';return}$('orSt').textContent='Probando…';const t0=Date.now();try{const c=document.createElement('canvas');c.width=420;c.height=160;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,420,160);x.fillStyle='#000';x.font='22px monospace';['FERRETERIA PRUEBA SPA','PERNO M8 X 4','FECHA 05/12/2026','TOTAL $ 4.500'].forEach((s,i)=>x.fillText(s,12,32+i*34));const a=cleanAI(await askAI([c],''));$('orSt').textContent=`Funciona (${((Date.now()-t0)/1000).toFixed(1)} s): leyó "${a.concept||'?'}", ${clp(a.amount)}, ${ddmmyyyy(a.date)}.`}catch(e){$('orSt').textContent='Falló: '+(e.message||e)}};
$('anImp').onclick=()=>$('anIn').click();
$('anIn').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{const n=await importAnaliticas(JSON.parse(await f.text()));$('anSt').textContent=`Listo: ${n} analíticas importadas.`}catch(err){$('anSt').textContent='Ese archivo no es de analíticas.'}};
$('autoMonth').onchange=async()=>{S.cfg.autoMonth=$('autoMonth').checked;await saveCfg()};
$('setBtn').onclick=()=>{$('orKey').value=S.cfg.key||'';fillModels();aiStatus();$('autoMonth').checked=!!S.cfg.autoMonth;$('histSt').textContent=`${S.hist.length} gastos en el historial.`;$('anSt').textContent=`${S.tags.filter(t=>t.imported).length} analíticas de Odoo cargadas.`;$('ver').textContent='Versión '+VERSION;sheetOpen('setS')};
$('setX').onclick=()=>{sheetClose('setS');render()};
async function addHist(lines){
  const known=new Set(S.hist.map(h=>h.name));let added=0,bad=0;
  for(const l of lines){const t=l.trim();if(!t)continue;const p=parseName(t);if(!p){bad++;continue}if(known.has(p.name))continue;known.add(p.name);const h={id:'h'+uid(),...p};await put('hist',h);S.hist.push(h);added++}
  $('histSt').textContent=`Agregados ${added}${bad?` · ${bad} líneas sin formato reconocible`:''}. Total: ${S.hist.length}.`;render();
}
$('histAdd').onclick=async()=>{await addHist($('histTxt').value.split(/\n/));$('histTxt').value=''};
$('histFiles').onclick=()=>$('histIn').click();
$('histIn').onchange=async e=>{const fs=[...e.target.files];e.target.value='';const lines=[];for(const f of fs){if(/\.(txt|csv)$/i.test(f.name)||f.type==='text/plain')lines.push(...(await f.text()).split(/\r?\n/));else lines.push(f.name)}await addHist(lines)};
$('histClr').onclick=async()=>{if($('histClr').textContent!=='¿Seguro? Toca otra vez'){$('histClr').textContent='¿Seguro? Toca otra vez';return}await clearS('hist');S.hist=[];$('histClr').textContent='Borrar historial';$('histSt').textContent='Historial borrado.';render()};
$('bakOut').onclick=async()=>{try{const z=new JSZip();z.file('datos.json',JSON.stringify({v:3,recs:S.recs,tags:S.tags,groups:S.groups,hist:S.hist}));for(const r of S.recs)for(const f of r.files||[])for(const k of [f.id,f.thumb,f.orig].filter(Boolean)){const b=await getK('imgs',k);if(b)z.file('img/'+k,b)}await saveFile(await z.generateAsync({type:'blob'}),`Respaldo rendiciones ${today()}.zip`);$('bakSt').textContent='Respaldo creado.'}catch(e){$('bakSt').textContent='No se pudo crear el respaldo.'}};
$('bakIn').onclick=()=>$('bakFile').click();
$('bakFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;$('bakSt').textContent='Restaurando…';try{const z=await JSZip.loadAsync(f),d=JSON.parse(await z.file('datos.json').async('string'));let n=0;
  for(const t of d.tags||[])await put('tags',t);for(const g of d.groups||[])await put('groups',g);for(const h of d.hist||[])await put('hist',h);
  for(const r0 of d.recs||[]){const r=upgradeRec({...r0});for(const fl of r.files)for(const k of [fl.id,fl.thumb].filter(Boolean)){const fi=z.file('img/'+k);if(fi)await put('imgs',new Blob([await fi.async('arraybuffer')],{type:k===fl.id?fl.type:'image/jpeg'}),k)}await put('recs',r);n++}
  await load();$('bakSt').textContent=`Restauradas ${n} boletas.`}catch(err){console.error(err);$('bakSt').textContent='Ese archivo no es un respaldo válido.'}};

/* ---------- inicio ---------- */
load().catch(e=>{console.error(e);$('sync').textContent='No se pudo abrir el almacenamiento';$('sync').classList.add('off')});
if(navigator.storage?.persist)navigator.storage.persist().catch(()=>{});
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
window.__t={S,parseReceipt,detectQuad,findDups,parseName,readRecord,askAI,processFile,getWorker,pdfOpen,pdfText};
}
