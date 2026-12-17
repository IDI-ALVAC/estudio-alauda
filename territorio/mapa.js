'use strict';
const el=id=>document.getElementById(id);
const q=new URLSearchParams(location.search);
const road=q.get('carretera');
const fmt=(n,d=1)=>n.toLocaleString('es-ES',{minimumFractionDigits:d,maximumFractionDigits:d});
const canvas=el('mapa'), ctx=canvas.getContext('2d');
let data, index=0, center, scale=1, baseScale=1, startDrag, dragged=false, selection=[], measuring=false;
const images=new Map();
let visMode=false, visPoints=[], visRequest=0;
function xy(p){return [(p[0]-center[0])*scale+canvas.clientWidth/2,(center[1]-p[1])*scale+canvas.clientHeight/2]}
function world(x,y){return [center[0]+(x-canvas.clientWidth/2)/scale,center[1]-(y-canvas.clientHeight/2)/scale]}
function path(coords,color,width){if(!coords.length)return;ctx.beginPath();coords.forEach((v,i)=>{const [x,y]=xy(v);if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y)});ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke()}
function dot(p,color,r){const [x,y]=xy(p);ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='white';ctx.lineWidth=2;ctx.stroke()}
function draw(){
  if(!data||!center)return;
  const w=canvas.clientWidth,h=canvas.clientHeight,dpr=window.devicePixelRatio||1;
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#edf1eb';ctx.fillRect(0,0,w,h);
  const kind=el('fondo').value;
  for(const t of data.tramos){
    if(!t[kind])continue;
    const [west,south,east,north]=t.bbox,[x,y]=xy([west,north]),dw=(east-west)*scale,dh=(north-south)*scale;
    if(x>w||y>h||x+dw<0||y+dh<0)continue;
    const url='recursos/'+road+'/'+t[kind];
    if(!images.has(url)){const im=new Image();images.set(url,im);im.onload=draw;im.onerror=()=>{el('estado').textContent='No se pudo leer el recorte local '+t[kind]};im.src=url}
    const im=images.get(url);if(im.complete&&im.naturalWidth)ctx.drawImage(im,x,y,dw,dh);
  }
  path(data.puntos,'#fff',4);path(data.puntos,'#075c74',2);dot(data.puntos[index],'#ac4128',6);
  path(selection,'#b82267',3);selection.forEach(p=>dot(p,'#b82267',4));
  if(el('intervisibilidad').open){path(visPoints,'#984308',3);visPoints.forEach(p=>dot(p,'#984308',5));}
  const max=100/scale, mag=10**Math.floor(Math.log10(max)), len=([5,2,1].find(v=>v*mag<=max)||1)*mag;
  ctx.fillStyle='rgba(255,255,255,.92)';ctx.fillRect(7,h-34,Math.max(52,len*scale+15),28);
  ctx.fillStyle='#183f39';ctx.fillRect(12,h-11,len*scale,2);ctx.font='12px sans-serif';ctx.fillText(fmt(len,len<1?1:0)+' m',12,h-16);
}
function fit(){
  if(canvas.clientWidth===0||canvas.clientHeight===0){center=null;return}
  const ps=data.puntos,xs=ps.map(p=>p[0]),ys=ps.map(p=>p[1]),a=Math.min(...xs),b=Math.max(...xs),c=Math.min(...ys),d=Math.max(...ys);
  center=[(a+b)/2,(c+d)/2];baseScale=Math.min(canvas.clientWidth/(b-a+300),canvas.clientHeight/(d-c+300));scale=baseScale;draw();
}
function zoom(f){scale=Math.max(baseScale/2,Math.min(10,scale*f));draw()}
function profile(){
  const pts=data.puntos,hs=pts.map(p=>p[3]).filter(v=>v!==null),svg=el('perfil');
  if(!hs.length){svg.hidden=true;el('resumen').textContent='Sin celdas de terreno válidas en este corredor.';return}
  const low=Math.min(...hs),high=Math.max(...hs),dist=pts.at(-1)[2],x=p=>6+838*p[2]/dist,y=p=>72-64*(p[3]-low)/Math.max(1,high-low);
  let d='',prev=false;
  for(const p of pts){if(p[3]===null){prev=false;continue}d+=(prev?'L':'M')+x(p).toFixed(2)+' '+y(p).toFixed(2);prev=true}
  svg.innerHTML='<path fill="none" stroke="#246954" stroke-width="2" vector-effect="non-scaling-stroke" d="'+d+'"/><line id="cursor" y1="0" y2="80" stroke="#9e3b2b" stroke-width="2"/>';
  el('resumen').textContent='Terreno entre '+fmt(low)+' y '+fmt(high)+' m · Malla de 5 m · Cota interpolada del terreno natural. En puentes o túneles puede diferir de la calzada.';
}
function point(n){
  if(!Number.isInteger(n)||n<0||n>=data.puntos.length)return;
  index=n;el('fila').value=n+1;el('anterior').disabled=!n;el('siguiente').disabled=n===data.puntos.length-1;
  if(el('seguir').checked)center=data.puntos[n].slice(0,2);
  const p=data.puntos[n],pk=p[4]===null?'PK sin acreditar':'PK '+p[4]+(p[5]===null?'':' + '+fmt(p[5],2)+' m');
  el('punto').textContent='Fila '+(n+1)+' · '+pk+' · Distancia en planta desde el inicio '+fmt(p[2])+' m'+(p[3]===null?'':' · Cota MDT5 '+fmt(p[3])+' m');
  const cursor=el('cursor');if(cursor){const x=6+838*p[2]/data.puntos.at(-1)[2];cursor.setAttribute('x1',x);cursor.setAttribute('x2',x)}
  draw();
}
function enviar(){if(parent===window)return;const m=data.sincronizado?{tipo:'alauda-fotograma',carretera:road,fotograma:index}:{tipo:'alauda-fila',carretera:road,fila:index+1};parent.postMessage(m,location.origin)}
function tramo(){
  const a=el('desde').valueAsNumber-1,b=el('hasta').valueAsNumber-1,pts=data.puntos;
  if(!Number.isInteger(a)||!Number.isInteger(b)||!pts[a]||!pts[b]){el('longitud').textContent='Indique dos filas dentro del recorrido.';return}
  const d=Math.abs(pts[b][2]-pts[a][2]);el('longitud').textContent='Longitud en planta por la polilínea del proveedor: '+fmt(d,1)+' m.'+(pts[a][3]!==null&&pts[b][3]!==null?' Diferencia de cota MDT5 entre extremos: '+fmt(pts[b][3]-pts[a][3],1)+' m.':'');
}
function clickMap(x,y){
  let p=world(x,y);
  if(visMode){
    if(visPoints.length===2)visPoints=[];
    visPoints.push(p);
    el('vis-estado').textContent=visPoints.length===1?'Marque el destino en el mapa.':'Los dos puntos están marcados. Pulse Calcular intervisibilidad.';
    visRequest++;draw();
    if(visPoints.length===2)el('vis-calcular').scrollIntoView({block:'nearest'});
    return;
  }
  if(measuring){
    const source=el('fondo').value;
    if(source==='planta'){
      const nearest=data.puntos.reduce((a,b)=>Math.hypot(p[0]-a[0],p[1]-a[1])<Math.hypot(p[0]-b[0],p[1]-b[1])?a:b);
      if(Math.hypot(p[0]-nearest[0],p[1]-nearest[1])*scale>15){el('medida').textContent='Seleccione una posición del trazado.';return}
      p=nearest.slice(0,2);
    }else if(!data.tramos.some(t=>t[source]&&p[0]>=t.bbox[0]&&p[0]<=t.bbox[2]&&p[1]>=t.bbox[1]&&p[1]<=t.bbox[3]&&images.get('recursos/'+road+'/'+t[source])?.naturalWidth)){
      el('medida').textContent='Seleccione un punto dentro de la cobertura cartográfica cargada.';return
    }
    if(selection.length===2)selection=[];selection.push(p);el('borrar').hidden=false;
    el('medida').textContent=selection.length===2?'Distancia horizontal UTM entre los dos puntos: '+fmt(Math.hypot(p[0]-selection[0][0],p[1]-selection[0][1]),1)+' m.':'Seleccione el segundo punto.';draw();return
  }
  let best=-1,min=18/scale;
  data.puntos.forEach((v,i)=>{const d=Math.hypot(p[0]-v[0],p[1]-v[1]);if(d<min){min=d;best=i}});
  if(best>=0){point(best);enviar()}
}
function coords(e){const r=canvas.getBoundingClientRect();return [e.clientX-r.left-canvas.clientLeft,e.clientY-r.top-canvas.clientTop]}
canvas.onpointerdown=e=>{if(!center)return;startDrag=[...coords(e),...center];dragged=false;canvas.setPointerCapture(e.pointerId)};
canvas.onpointermove=e=>{if(!startDrag)return;const [x,y]=coords(e),dx=x-startDrag[0],dy=y-startDrag[1];if(Math.hypot(dx,dy)>3)dragged=true;if(dragged){el('seguir').checked=false;center=[startDrag[2]-dx/scale,startDrag[3]+dy/scale];draw()}};
canvas.onpointerup=e=>{if(!startDrag)return;startDrag=null;if(!dragged)clickMap(...coords(e))};canvas.onpointercancel=()=>{startDrag=null};
canvas.addEventListener('wheel',e=>{if(!data)return;e.preventDefault();zoom(e.deltaY<0?1.3:1/1.3)},{passive:false});
el('fondo').onchange=draw;el('mas').onclick=()=>zoom(1.7);el('menos').onclick=()=>zoom(1/1.7);
el('todo').onclick=()=>{el('seguir').checked=false;fit()};el('centrar').onclick=()=>{center=data.puntos[index].slice(0,2);scale=Math.max(scale,.65);draw()};
el('fila').onchange=()=>{point(el('fila').valueAsNumber-1);if(!data.sincronizado||el('seguir').checked)enviar()};
el('anterior').onclick=()=>{point(index-1);if(!data.sincronizado||el('seguir').checked)enviar()};el('siguiente').onclick=()=>{point(index+1);if(!data.sincronizado||el('seguir').checked)enviar()};
el('vincular').onclick=enviar;el('tramo').onclick=tramo;
function visRows(){
  visRequest++;visMode=false;visPoints=[];el('vis-estado').textContent='';el('vis-puntos').setAttribute('aria-pressed','false');
  el('ayuda').textContent='Pulse sobre la traza para elegir una posición. Arrastre para desplazar el mapa.';draw();
}
el('intervisibilidad').ontoggle=()=>{if(!el('intervisibilidad').open)visRows();};
for(const id of ['vis-a','vis-b'])el(id).oninput=visRows;
for(const id of ['vis-ha','vis-hb'])el(id).oninput=()=>{visRequest++;el('vis-estado').textContent='';};
el('vis-puntos').onclick=()=>{
  if(visMode){visRows();return;}
  visRequest++;visMode=true;visPoints=[];measuring=false;el('medir').setAttribute('aria-pressed','false');
  el('vis-puntos').setAttribute('aria-pressed','true');el('ayuda').textContent='Intervisibilidad: marque el origen y el destino sobre el mapa.';
  el('vis-estado').textContent='Marque el origen y el destino sobre el mapa.';draw();canvas.scrollIntoView({block:'nearest'});
};
el('vis-calcular').onclick=async()=>{
  if(!data)return;
  const seq=++visRequest, params=new URLSearchParams({carretera:road,altura_a:el('vis-ha').value,altura_b:el('vis-hb').value});
  const result=el('vis-estado');
  try{
    if(visMode){
      if(visPoints.length!==2)throw Error('Marque los dos puntos en el mapa.');
      for(const [i,s] of ['a','b'].entries()){params.set('x_'+s,visPoints[i][0]);params.set('y_'+s,visPoints[i][1]);}
    }else{
      const indices=['a','b'].map(s=>el('vis-'+s).valueAsNumber-1);
      if(!indices.every(i=>Number.isInteger(i)&&data.puntos[i]))throw Error('Indique dos filas dentro del recorrido.');
      visPoints=indices.map(i=>data.puntos[i].slice(0,2));params.set('fila_a',indices[0]+1);params.set('fila_b',indices[1]+1);draw();
    }
    if(!['vis-ha','vis-hb'].every(k=>Number.isFinite(el(k).valueAsNumber)&&el(k).validity.valid))throw Error('Las alturas deben estar entre 0 y 20 m.');
    result.textContent='Consultando el MDT5 local…';
    const v=await intervisibilidadPages(params,data);if(seq!==visRequest)return;

    const labels={libre_estimada:'Recta libre según el terreno muestreado.',interceptada_estimada:'Recta interceptada según el terreno muestreado.',
      sin_cobertura:'Sin cobertura MDT5 en toda la recta.',distancia_fuera_de_rango:'Separación fuera del intervalo de 10 a 2.000 m.'};
    result.textContent=labels[v.estado]+' Distancia horizontal: '+fmt(v.distancia_m,2)+' m.'+
      (v.margen_minimo_m==null?'':' Margen mínimo: '+fmt(v.margen_minimo_m,3)+' m a '+fmt(v.distancia_al_minimo_m,2)+' m del origen.')+
      (v.muestras?' Muestras con cota: '+v.muestras_con_cota+' de '+v.muestras+'.':'');
  }catch(e){if(seq===visRequest)result.textContent=e.message;}
};
el('medir').onclick=()=>{if(visMode)visRows();measuring=!measuring;el('medir').setAttribute('aria-pressed',String(measuring));el('ayuda').textContent=measuring?'Pulse dos puntos en el mapa para medir su separación horizontal.':'Pulse sobre la traza para elegir una posición. Arrastre para desplazar el mapa.'};
el('borrar').onclick=()=>{selection=[];el('medida').textContent='';el('borrar').hidden=true;draw()};
let pending,cenitalPendiente=false;
el('seguir').onchange=()=>{if(el('seguir').checked)el('centrar').click()};
function cenital(){
  if(!data){cenitalPendiente=true;return}
  if(data.cobertura.ortofoto)el('fondo').value='ortofoto';
  el('seguir').checked=true;el('centrar').click();
  el('mapa').scrollIntoView({block:'center'});
}
window.addEventListener('message',e=>{if(e.source===parent&&e.origin===location.origin&&e.data?.tipo==='alauda-cenital'&&e.data.carretera===road)cenital()});
function context(m){if(!data){pending=m;return}const n=data.sincronizado?m.fotograma:m.fila-1;if(Number.isInteger(n)&&n!==index)point(n)}
window.addEventListener('message',e=>{if(e.source===parent&&e.origin===location.origin&&e.data?.tipo==='alauda-contexto'&&e.data.carretera===road)context(e.data)});
async function load(){
  if(!['M-612','N-630','CU-V-3321'].includes(road))throw Error('Seleccione una de las tres carreteras.');
  const res=await fetch('recursos/'+road+'/corredor.json');if(!res.ok)throw Error('Falta el corredor local.');
  data=await res.json();el('titulo').textContent='Cartografía y medición · '+road;
  const n=data.puntos.length;el('estado').textContent='Cobertura sobre '+n+' posiciones del proveedor: ortofoto '+data.cobertura.ortofoto+', mapa '+data.cobertura.mapa+', terreno '+data.cobertura.mdt+'.'+(data.sincronizado?'':' La fila del CSV se selecciona independientemente del vídeo.');
  for(const name of ['ortofoto','mapa'])el('fondo').querySelector('[value="'+name+'"]').disabled=!data.cobertura[name];
  el('fondo').value=data.cobertura.ortofoto?'ortofoto':data.cobertura.mapa?'mapa':'planta';
  el('credito').textContent='Ortofoto PNOA y cartografía ráster © Instituto Geográfico Nacional de España · CC BY 4.0 · ETRS89 / UTM 30N. Distancias en planta.';
  for(const id of ['fila','desde','hasta','vis-a','vis-b'])el(id).max=n;el('hasta').value=n;
  el('vincular').hidden=!data.sincronizado||parent===window;
  el('seguir').disabled=false;el('seguir-texto').textContent=data.sincronizado?'Seguir cámara':'Seguir fila de planta';
  profile();fit();point(0);context(pending||{fotograma:Number(q.get('fotograma')||0),fila:Number(q.get('fila')||1)});tramo();
  if(cenitalPendiente)cenital();
  new ResizeObserver(()=>{if(canvas.clientWidth>0&&canvas.clientHeight>0){if(center)draw();else fit()}}).observe(canvas);
}
load().catch(e=>{el('estado').textContent=e.message});
