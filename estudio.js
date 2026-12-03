'use strict';
const original={video:'vp-video',tiempo:'vp-seek-time',pk:'vp-pk-input','ir-tiempo':'vp-seek-form','ir-pk':'vp-pk-form','pk-estado':'vp-pk-feedback',carretera:'media-video-select',categorias:'vision-layers',estado:'study-readiness','ver-video':'study-show-video',fondo:'study-basemap',credito:'status-right',recorrido:'map'};
const el=id=>document.getElementById(original[id]||id);
function moduleButton(button,page,label){
    button.removeAttribute('onclick');button.removeAttribute('aria-haspopup');button.removeAttribute('aria-controls');
    button.dataset.page=page;if(label)button.textContent=label;button.hidden=false;
}
const roadSection=el('study-road-body').querySelector('.estudio-sec');
roadSection.append(el('alauda-carretera').content.cloneNode(true));
el('map-wrap').append(el('alauda-consulta').content.cloneNode(true));
el('carretera').replaceChildren(...['M-612','N-630','CU-V-3321'].map(road=>new Option(road,road)));
roadSection.querySelector('[onclick="loadSelectedStudyVideo()"]').id='cargar';
for(const id of ['study-murcia-results','study-alauda-panel','video-demo-box'])el(id).remove();
el('ver-video').hidden=false;
moduleButton(el('study-alauda-open'),'resultados','Resultados del recorrido');
moduleButton(el('study-open-inventory'),'edicion','Etiquetar');
moduleButton(el('study-open-review-points'),'resultados','Datos y revisión');
const coverage=document.createElement('p');coverage.id='cobertura';coverage.className='sec-hint';el('vision-layers').after(coverage);
const terrain=el('study-3d-body').querySelector('.estudio-sec');
const pnoa=el('btn-pnoa-reference'),measure=el('study-measure-frame');
const twinButton=terrain.querySelector('button[onclick="generateGemelo()"]');
twinButton.id='alauda-gemelo';twinButton.textContent='Gemelo digital';twinButton.removeAttribute('onclick');
const compareButton=el('study-compare-views'),orderButton=el('study-order-views');
compareButton.removeAttribute('onclick');orderButton.removeAttribute('onclick');
moduleButton(pnoa,'territorio');moduleButton(measure,'territorio');
const limit=document.createElement('p');limit.className='sec-hint';limit.textContent='Ortofoto, terreno y medición en planta. Las fotografías carecen de reconstrucción 3D acreditada.';
const cloudSection=twinButton.closest('details');
cloudSection.append(limit);
el('nube-status').textContent='Este estudio utiliza terreno ráster del IGN. No hay nube de puntos del recorrido.';
cloudSection.querySelector('[onclick="loadNubeOptions()"]').onclick=()=>{el('nube-status').textContent=track?.carretera+' · MDT5 disponible en PNOA. No hay nube de puntos del recorrido.';};
el('btn-study-unreal').disabled=true;
el('study-unreal-status').textContent='Simulación Unreal fuera del alcance de Alauda.';
const reports=el('study-report-body').querySelector('.estudio-sec'),report=reports.querySelector('button');
moduleButton(report,'informe');
moduleButton(el('vp-measure-frame'),'territorio','Medir');el('vp-measure-frame').title='Medir en el mapa del corredor';
el('study-gis-format').add(new Option('JSON','json'));
el('video-player').style.display='flex';
el('video-player').hidden=true;
compactarBarraVideo({studyLayout:true});
el('vp-seek-form').querySelector('label').textContent='Montaje (s)';
el('vp-pk-input').placeholder='km';
el('vp-speed-field').hidden=true;
const video=el('video'), child=el('hijo'), ns='http://www.w3.org/2000/svg';
const campoCap=document.createElement('label');
campoCap.className='f-label';campoCap.textContent='Capítulo de vídeo ';
const selectorCap=document.createElement('select');selectorCap.className='f-input';selectorCap.id='pages-capitulo';
campoCap.append(selectorCap);roadSection.append(campoCap);
const instalarCapitulos=AlaudaPages.instalar(video,selectorCap);
const categories=['Firmes','Señalización','Marcas Viales','Contención y balizamiento'];
const colors=['#ff884a','#ffcb2e','#5bcfff','#51e6af'];
const pages={resultados:r=>'Resultados-'+r+'.html',territorio:()=>'territorio/index.html',
    edicion:()=>'edicion/index.html',informe:()=>'informe/index.html'};
const views={frente:'frontal',izq:'izquierda',dcha:'derecha','panorámica':'panorámica'};
const num=(n,dec=2)=>Number(n).toLocaleString('es-ES',{maximumFractionDigits:dec});
let track=null,results=null,frame=-1,groups=[],enabled=new Set(),page='recorrido',generation=0,editObject=null;
let byFrame=new Map(),activeFrames=[];

function node(tag,text){const n=document.createElement(tag);n.textContent=text;return n}
function currentGroup(){return groups[el('vista').selectedIndex]}
function context(){
    const group=currentGroup(),row=track.independiente?el('fila').valueAsNumber:frame+1;
    return {tipo:'alauda-contexto',carretera:track.carretera,fotograma:frame,segundos_montaje:frame/track.fps,
        fila:row,posicion:track.independiente?null:track.puntos[frame],vista:group?.view||'frente',
        categorias:[...enabled],categoria:editObject?.categoria||group?.rows[0].category,
        indice:editObject?.indice};
}
function notify(){
    if(track && frame>=0 && page!=='recorrido' && child.getAttribute('src'))
        child.contentWindow.postMessage(context(),location.origin);
}
child.addEventListener('load',notify);
function openPage(next){
    if(!track||!results)return;
    document.dispatchEvent(new CustomEvent('alauda-abrir-vista',{detail:{pagina:next}}));
    video.pause();
    page=next;
    document.body.classList.toggle('alauda-modulo-abierto',next!=='recorrido');
    for(const b of document.querySelectorAll('[data-page]'))b.setAttribute('aria-pressed',String(b.dataset.page===next));
    el('recorrido').hidden=next!=='recorrido';el('modulo').hidden=next==='recorrido';
    el('volver').hidden=next==='recorrido';
    if(next==='recorrido'){child.removeAttribute('src');cartografia.resize();return}
    const url=new URL(pages[next](track.carretera),location.href);
    for(const [key,value] of Object.entries(context())){
        if(['carretera','fotograma','vista','fila','categoria','indice'].includes(key) && value!=null)url.searchParams.set(key,value);
    }
    child.src=url.href;
}
for(const b of document.querySelectorAll('[data-page]'))b.onclick=()=>openPage(b.dataset.page);
function seekFrame(f){
    if(!track||!Number.isInteger(f)||f<0||f>=track.fotogramas)return;
    video.pause();video.currentTime=f/track.fps;updateFrame(f);
}
window.addEventListener('message',e=>{
    if(!track||page==='recorrido'||e.origin!==location.origin||e.source!==child.contentWindow||e.data?.carretera!==track.carretera)return;
    const msg=e.data;
    if(msg.tipo==='alauda-fotograma' && Number.isInteger(msg.fotograma) && msg.fotograma>=0 && msg.fotograma<track.fotogramas){
        if(page==='resultados'||page==='territorio'){
            openPage('recorrido');el('video-player').hidden=false;el('ver-video').textContent='Ocultar vídeo';
        }
        seekFrame(msg.fotograma);
    }
    if(msg.tipo==='alauda-fila' && track.independiente && Number.isInteger(msg.fila)&&msg.fila>=1&&msg.fila<=track.puntos.length){
        el('fila').value=msg.fila;drawPoint();notify();
    }
});
function drawPoint(){
    const i=track.independiente?el('fila').valueAsNumber-1:frame;
    const p=track.puntos[i];if(!p)return;
    cartografia.position(i);emitirFotograma();
    el('pk').dataset.actual=p.pk==null?'':(p.pk+p.metros/1000).toFixed(5);
    if(!el('pk').dataset.editando)el('pk').value=el('pk').dataset.actual;
    el('posicion').textContent=(track.independiente?'Fila '+(i+1):'Fotograma '+frame)+' · '+
        p.lat.toFixed(7)+'°, '+p.lon.toFixed(7)+'° · '+(p.pk==null?'PK sin dato de Alauda':
        'PK '+p.pk+'+'+p.metros.toFixed(2).padStart(6,'0').replace('.',','));
}
el('fila').oninput=()=>{drawPoint();notify()};
el('ir-frame').onsubmit=e=>{e.preventDefault();seekFrame(el('frame').valueAsNumber)};
el('ir-tiempo').onsubmit=e=>{e.preventDefault();const t=Number(el('tiempo').value.trim().replace(',','.'));
    delete el('tiempo').dataset.editando;
    if(Number.isFinite(t)&&t>=0&&t<=track.fotogramas/track.fps){video.pause();video.currentTime=t;updateFromTime(t)}};
el('ir-pk').onsubmit=e=>{
    e.preventDefault();const raw=el('pk').value.trim().replace(',','.');
    const split=raw.match(/^(\d+)\+(\d+(?:\.\d+)?)$/),km=split?Number(split[1])+Number(split[2])/1000:Number(raw);
    delete el('pk').dataset.editando;
    const values=track.puntos.map(p=>p.pk==null||p.metros==null?null:p.pk+p.metros/1000);
    const available=values.filter(v=>v!=null);
    if(!Number.isFinite(km)||km<Math.min(...available)||km>Math.max(...available)){
        el('pk-estado').textContent='PK fuera del tramo con referencia de Alauda.';return;
    }
    let best=-1,minimum=Infinity;
    values.forEach((v,i)=>{if(v!=null&&Math.abs(v-km)<minimum){best=i;minimum=Math.abs(v-km)}});
    if(track.independiente){el('fila').value=best+1;drawPoint();notify()}else seekFrame(best);
    el('pk-estado').textContent='Posición de Alauda más próxima · '+num(minimum*1000)+' m de diferencia en PK.';
};
function updateFrame(f,force=false){
    if(!track||f===frame&&!force)return;
    frame=f;
    if(document.activeElement!==el('frame'))el('frame').value=f;
    if(!el('tiempo').dataset.editando){el('tiempo').dataset.actual=(f/track.fps).toFixed(2);el('tiempo').value=el('tiempo').dataset.actual}
    drawPoint();drawFrame();notify();
}
function updateFromTime(t){
    if(track)updateFrame(Math.min(track.fotogramas-1,Math.max(0,Math.floor(t*track.fps+1e-6))));
}
function frameFromPresentedPTS(pts,fps,count){
    return Math.max(0,Math.min(count-1,Math.round(pts*fps)));
}
video.onseeked=()=>updateFromTime(video.currentTime);
video.onloadedmetadata=()=>updateFromTime(video.currentTime);
if(video.requestVideoFrameCallback){
    const tick=(stamp,meta)=>{
        if(track&&!video.seeking&&!video.paused)updateFrame(frameFromPresentedPTS(meta.mediaTime,track.fps,track.fotogramas));
        video.requestVideoFrameCallback(tick);
    };
    video.requestVideoFrameCallback(tick);
}else video.ontimeupdate=()=>{if(!video.seeking)updateFromTime(video.currentTime)};
video.onended=()=>updateFromTime(video.duration);
function filterFrames(){
    activeFrames=[...byFrame].filter(([,rows])=>rows.some(r=>enabled.has(r.category))).map(([f])=>f).sort((a,b)=>a-b);
    drawFrame();
}
function drawFrame(){
    editObject=null;
    el('evidencias').hidden=!enabled.size;
    const previous=currentGroup()?.image;
    const images=new Map();
    for(const row of byFrame.get(frame)||[]){
        if(!enabled.has(row.category))continue;
        if(!images.has(row.image))images.set(row.image,{image:row.image,view:row.view,rows:[]});
        images.get(row.image).rows.push(row);
    }
    groups=[...images.values()];
    el('vista').replaceChildren(...groups.map((g,i)=>new Option((views[g.view]||g.view)+' · '+[...new Set(g.rows.map(r=>r.source))].join(', '),i)));
    const found=groups.findIndex(g=>g.image===previous);if(found>=0)el('vista').selectedIndex=found;
    el('ficha').hidden=!groups.length;
    el('sin-foto').textContent=groups.length?'Fotograma '+frame+' · '+num(frame/track.fps)+' s de montaje':
        'Sin referencia de las categorías activas en este fotograma.';
    el('anterior').disabled=!activeFrames.some(f=>f<frame);el('siguiente').disabled=!activeFrames.some(f=>f>frame);
    drawImage();
}
el('anterior').onclick=()=>seekFrame(activeFrames.findLast(f=>f<frame));
el('siguiente').onclick=()=>seekFrame(activeFrames.find(f=>f>frame));
function shape(tag,attrs){
    const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);el('formas').append(n);
}
function drawImage(){
    editObject=null;const g=currentGroup();
    el('objetos').replaceChildren();el('formas').replaceChildren();
    if(!g){el('foto').removeAttribute('src');return}
    el('foto').src=g.image;el('foto').alt='Fotograma '+frame+' · '+(views[g.view]||g.view);
    el('pie').textContent=g.rows.some(r=>r.source==='Detección automática')?
        'Proyección rectilínea '+(views[g.view]||g.view)+' utilizada por el detector.':
        'Evidencia visual · '+(views[g.view]||g.view);
    for(const r of g.rows){
        if(r.note)el('objetos').append(node('li',r.category+' · '+r.note));
        r.shapes.forEach((d,i)=>{
            const stroke=colors[categories.indexOf(r.category)];
            const rings=[...(d.componentes_xyn||[]),...(d.huecos_xyn||[])];
            if(rings.length){
                const path=rings.filter(r=>r.length>=3).map(r=>r.map(([x,y],i)=>(i?'L':'M')+1000*x+' '+1000*y).join(' ')+'Z').join(' ');
                shape('path',{d:path,stroke,fill:stroke,'fill-opacity':.23,'fill-rule':'evenodd','stroke-width':2});
            }
            const [x0,y0,x1,y1]=d.caja_xyxyn;
            shape('rect',{x:x0*1000,y:y0*1000,width:(x1-x0)*1000,height:(y1-y0)*1000,stroke,fill:'none','stroke-width':3});
            const li=node('li',r.category+' · '+(d.etiqueta||d.clase)+' · '+num(100*d.confianza)+' % ');
            const button=node('button','Revisar');button.onclick=()=>{editObject={categoria:r.category,indice:i};openPage('edicion')};
            li.append(button);el('objetos').append(li);
        });
    }
}
el('vista').onchange=drawImage;
const categoryKeys=['firmes','senales','marcas_viales','contencion_balizamiento'];
for(const [i,name] of categories.entries()){
    const input=el('vision-layer-'+categoryKeys[i]);input.value=name;
    input.onchange=()=>{if(input.checked)enabled.add(name);else enabled.delete(name);filterFrames()};
}
let exportCategory;
function chooseStudyExport(key){
    exportCategory=categories[categoryKeys.indexOf(key)];
    el('study-export-title').textContent='Exportar '+exportCategory;
    el('study-export-picker').showModal();
}
function confirmStudyExport(e){
    e.preventDefault(); el('study-export-picker').close();
    const category=categoryKeys[categories.indexOf(exportCategory)], value=el('study-gis-format').value;
    const ext=value==='shp'?'zip':value;
    const dest='capas/'+track.carretera+'/'+category+'.'+ext;
    AlaudaPages.descargar(dest,track.carretera+'-'+category+'.'+ext);
    el('study-download-ready').textContent='Descarga de '+exportCategory+' · '+track.carretera;
}
function emitirFotograma(){
    document.dispatchEvent(new CustomEvent('alauda-fotograma',{detail:{frame,fila:track.independiente?el('fila').valueAsNumber:frame+1}}));
}
async function loadRoad(road){
    const id=++generation;
    document.dispatchEvent(new Event('alauda-descargar-carretera'));
    video.pause();video.removeAttribute('src');video.load();
    track=results=null;byFrame=new Map();frame=-1;enabled.clear();activeFrames=[];groups=[];
    child.removeAttribute('src');el('modulo').hidden=true;el('recorrido').hidden=true;page='recorrido';
    document.body.classList.remove('alauda-modulo-abierto');
    el('volver').hidden=true;
    document.querySelectorAll('[data-page]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.page==='recorrido')));
    document.querySelectorAll('#vision-layers input').forEach(i=>i.checked=false);
    el('estado').textContent='Cargando '+road+'…';el('pk-estado').textContent='';
    history.replaceState(null,'','?carretera='+encodeURIComponent(road));
    try{
        const [tr,panel,carto]=await Promise.all([fetch('datos/'+road+'-traza.json'),fetch('Resultados-'+road+'.html'),fetch('territorio/recursos/'+road+'/corredor.json')]);
        if(!tr.ok||!panel.ok||!carto.ok)throw Error('Falta el recorrido, la cartografía o el panel de resultados');
        const [data,html,terrain]=await Promise.all([tr.json(),panel.text(),carto.json()]);if(id!==generation)return;
        if(terrain.crs!=='EPSG:25830'||terrain.csv_sha256!==data.csv_sha256||terrain.puntos.length!==data.puntos.length)
            throw Error('La cartografía no corresponde al CSV acreditado');
        const parsed=JSON.parse(new DOMParser().parseFromString(html,'text/html').getElementById('datos').textContent);
        if(parsed.road!==road||data.carretera!==road||parsed.length!==data.fotogramas||parsed.fps!==data.fps)
            throw Error('El panel y el recorrido corresponden a montajes distintos');
        track=data;results=parsed;
        for(const entry of results.entries){
            if(!byFrame.has(entry.frame))byFrame.set(entry.frame,[]);
            byFrame.get(entry.frame).push(entry);
        }
        const capitulos=(await AlaudaPages.manifiesto)[road];if(id!==generation)return;instalarCapitulos(capitulos);
        el('vp-title').textContent=road+' · Vídeo 360° de Alauda';
        el('ver-video').textContent=el('video-player').hidden?'Mostrar vídeo':'Ocultar vídeo';
        el('campo-fila').hidden=!data.independiente;el('fila').max=data.puntos.length;el('fila').value=1;
        el('ir-pk').hidden=!data.puntos.some(p=>p.pk!=null&&p.metros!=null);el('pk').value='';
        el('ir-pk').querySelector('label').textContent=data.independiente?'PK de la fila':'PK (km)';
        el('frame').max=data.fotogramas-1;el('tiempo').max=data.fotogramas/data.fps;
        el('procedencia').textContent=data.independiente?'Planta independiente · 3.502 filas para 3.504 fotogramas. Alauda debe identificar las dos correspondencias pendientes.':
            'Una posición de Alauda por fotografía. El punto sigue el fotograma presentado.';
        el('estado').textContent=road+' · '+num(data.fotogramas)+' fotografías a '+data.fps+' por segundo de montaje';
        el('cobertura').textContent=num(parsed.covered.length)+' fotogramas con análisis automático de '+num(parsed.length)+'. Señalización revisada en '+
            num(parsed.signal_review.fotogramas_revisados)+' fotogramas. Las figuras automáticas son propuestas.';
        el('recorrido').hidden=false;cartografia.set(terrain);updateFrame(0,true);el('study-open-inventory').textContent='Etiquetar '+road;
        el('ver-video').setAttribute('aria-expanded',String(!el('video-player').hidden));
        el('study-download-ready').textContent='';
        for(const [i,category] of categories.entries()){
            const rows=parsed.entries.filter(row=>row.category===category);
            const signals=category==='Señalización';
            const n=signals?rows.filter(row=>row.source==='Inventario visual').length:
                rows.reduce((total,row)=>total+(row.source==='Detección automática'?row.shapes.length:0),0);
            const count=el('vision-count-'+categoryKeys[i]);count.textContent=String(n);
            count.title=n+(signals?' observaciones del inventario visual':' propuestas automáticas de la receta 2');
            count.setAttribute('aria-label',count.title);
            el('vision-export-'+categoryKeys[i]).disabled=false;
        }
        document.dispatchEvent(new CustomEvent('alauda-carretera',{detail:{road,track,results,terrain}}));
    }catch(error){if(id===generation)el('estado').textContent='No se pudo abrir '+road+'. '+error.message}
}
video.onerror=()=>{if(video.getAttribute('src'))el('estado').textContent='No se pudo reproducir la copia verificada de '+el('carretera').value+'.'};
el('carretera').onchange=e=>loadRoad(e.target.value);
const initial=new URLSearchParams(location.search).get('carretera');
if([...el('carretera').options].some(o=>o.value===initial))el('carretera').value=initial;
function loadMediaVideos(){return loadRoad(el('carretera').value)}
function loadSelectedStudyVideo(){return loadMediaVideos()}
function reiniciarEstudio(){return loadRoad(el('carretera').value)}
function generateVisionReport(){openPage('informe')}
function fitTrack(){if(page!=='recorrido')openPage('recorrido');cartografia.encuadrar()}
function analyzeFullVideo(){openPage('resultados')}
el('study-analysis-start').textContent='Consultar análisis preparado';
el('study-analysis-start').title='Abrir los resultados de esta carretera por categoría, vista y fotograma.';
el('study-analysis-progress').textContent='Pasada local terminada. Los tiempos corresponden al montaje.';
el('trayecto-empty').hidden=true;
function toggleStudyVideo(){
    if(page!=='recorrido')openPage('recorrido');
    const box=el('video-player');box.hidden=!box.hidden;if(box.hidden)video.pause();
    el('ver-video').textContent=box.hidden?'Mostrar vídeo':'Ocultar vídeo';
    el('ver-video').setAttribute('aria-expanded',String(!box.hidden));
}
cartografia.map.on('alaudaposicion',e=>{
    if(!track)return;
    if(track.independiente){el('fila').value=e.index+1;drawPoint();notify()}else seekFrame(e.index);
});
makeDraggable(el('video-player'),el('vp-bar'),{onClose:()=>{
    video.pause();el('video-player').hidden=true;el('ver-video').textContent='Mostrar vídeo';el('ver-video').setAttribute('aria-expanded','false');
}});
loadRoad(el('carretera').value);
