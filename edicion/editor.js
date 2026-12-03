'use strict';
(()=>{
    const $=s=>document.getElementById(s), q=new URLSearchParams(location.search),via=q.get('carretera');
    const cats=['Firmes','Señalización','Marcas Viales','Contención y balizamiento'];
    const ns='http://www.w3.org/2000/svg';
    let data,frame=0,vista='panorámica',figuras=[],activa=null,geometry=null,mode='',primero=null,version=0,dirty=false;
    const local=()=>AlaudaPages.root.pathname+':etiquetas:'+via+':'+data.video_sha256+':';
    const clave=(id)=>local()+id;
    const estado=t=>{$('estado').textContent=t;};
    function locales(){
        const out=[];
        for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith(local()))out.push(JSON.parse(localStorage.getItem(k)));}
        return out;
    }
    function dibujar(){
        const svg=$('formas'); svg.replaceChildren();
        function crear(tag,attrs,id,actual) {
            const s=document.createElementNS(ns,tag);
            for(const [k,v] of Object.entries(attrs))s.setAttribute(k,v);
            s.setAttribute('stroke',actual?'#ffcb28':'#23ebc5');s.setAttribute('stroke-width',3);
            s.setAttribute('vector-effect','non-scaling-stroke');s.setAttribute('fill',actual?'#ffcb2840':'#23ebc520');
            s.dataset.id=id;svg.append(s);
        }
        for(const f of figuras){
            const actual=f.id===activa?.id,g=actual?geometry:f.geometria;
            if(!g||(!actual&&f.estado==='rechazada'))continue;
            if(g.type==='point')crear('circle',{cx:1000*g.point[0],cy:1000*g.point[1],r:6},f.id,actual);
            if(g.type==='box')crear('rect',{x:g.box[0]*1000,y:g.box[1]*1000,width:g.box[2]*1000,height:g.box[3]*1000},f.id,actual);
            if(g.type==='path')crear('path',{d:g.d,'fill-rule':'evenodd',transform:'scale('+1000/g.viewBox[0]+' '+1000/g.viewBox[1]+')'},f.id,actual);
        }
    }
    function seleccionar(f){
        activa=f || null;geometry=f?.geometria || null;mode='';primero=null;dirty=false;
        $('figura').value=f?.id||'';$('clase').value=f?.clase||'';$('nota').value=f?.nota||'';
        $('categoria').value=f?.categoria||cats[0];$('decision').value=f?.estado||'pendiente';$('contorno').value=f?.contorno||'pendiente';
        $('guardar').disabled=!f;$('punto').disabled=$('caja').disabled=!f;dibujar();
    }
    function lista(foco){
        const orig=data.figuras.filter(f=>f.fotograma===frame&&f.vista===vista);
        const ids=new Map(orig.map(f=>[f.id,f]));
        for(const edit of locales().filter(e=>e.fotograma===frame&&e.vista===vista))ids.set(edit.id,edit);
        figuras=[...ids.values()];
        $('figura').replaceChildren(...figuras.map(f=>new Option(f.categoria+' · '+f.clase+' · '+f.origen,f.id)));
        if(!figuras.length)$('figura').add(new Option('Sin figuras en esta vista',''));
        seleccionar(figuras.find(f=>f.id===foco)||figuras[0]);
    }
    async function mostrar(n,v,forzar=false){
        if(!forzar&&dirty){$('cuadro').value=frame;$('vista').value=vista;estado('Guarda la etiqueta antes de cambiar de fotografía.');return;}
        if(!Number.isInteger(n)||n<0||n>=data.fotogramas){$('cuadro').value=frame;return;}
        const seq=++version, imagens=data.imagenes[String(n)]||{};
        const vistas=[...new Set(['panorámica',...Object.keys(imagens)])];
        frame=n;vista=vistas.includes(v)?v:'panorámica';
        $('cuadro').value=n;$('vista').replaceChildren(...vistas.map(a=>new Option(a,a)));$('vista').value=vista;
        $('anterior').disabled=n===0;$('siguiente').disabled=n===data.fotogramas-1;
        $('foto').removeAttribute('src');$('formas').replaceChildren();seleccionar(null);
        estado('Cargando fotografía…');
        const imagen=imagens[vista]?new URL(imagens[vista],AlaudaPages.root).href:await AlaudaPages.capturar(via,n);
        const img=new Image();img.src=imagen;await img.decode();
        if(seq!==version)return;
        $('foto').src=imagen;lista();
        const p=data.puntos?.[n];
        $('fuente').textContent='f'+n+' · '+(n/data.fps).toLocaleString('es-ES')+' s de montaje · '+
            (imagens[vista]?'Evidencia guardada de la vista '+vista:'Fotograma del vídeo de consulta')+' · '+
            (p?'Posición del vehículo: '+p[1].toFixed(6)+'°, '+p[0].toFixed(6)+'°.':'Fotografía sin posición acreditada.');
        estado(figuras.length+' figuras en esta vista.');
        if(parent!==window)parent.postMessage({tipo:'alauda-fotograma',carretera:via,fotograma:n},location.origin);
    }
    const intentar=fn=>(...args)=>Promise.resolve().then(()=>fn(...args)).catch(e=>estado(e.message));
    $('cuadro').onchange=intentar(()=>mostrar($('cuadro').valueAsNumber,vista));
    $('vista').onchange=intentar(()=>mostrar(frame,$('vista').value));
    $('anterior').onclick=intentar(()=>mostrar(frame-1,vista));$('siguiente').onclick=intentar(()=>mostrar(frame+1,vista));
    $('figura').onchange=()=>{if(dirty){$('figura').value=activa?.id||'';estado('Guarda la etiqueta antes de seleccionar otra.');return;} seleccionar(figuras.find(f=>f.id===$('figura').value));};
    $('nueva').onclick=()=>{
        if(dirty){estado('Guarda la etiqueta en curso.');return;}
        const f={id:'manual-'+crypto.randomUUID(),fotograma:frame,vista,clase:'',categoria:cats[0],origen:'Manual',geometria:null,estado:'pendiente',contorno:'pendiente'};
        figuras.push(f);$('figura').add(new Option('Nueva etiqueta',f.id));seleccionar(f);dirty=true;$('clase').focus();
    };
    for(const id of ['clase','categoria','decision','contorno','nota'])$(id).oninput=()=>{dirty=true;};
    for(const cual of ['punto','caja'])$(cual).onclick=()=>{mode=cual;primero=null;estado(cual==='punto'?'Marca un punto en la fotografía.':'Marca dos esquinas opuestas de la caja.');};
    $('formas').onclick=e=>{
        if(!mode){if(!dirty&&e.target.dataset.id)seleccionar(figuras.find(f=>f.id===e.target.dataset.id));return;}
        const r=$('formas').getBoundingClientRect(),p=[(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height].map(v=>Math.max(0,Math.min(1,v)));
        if(mode==='punto')geometry={type:'point',point:p};
        else if(!primero){primero=p;return;}else geometry={type:'box',box:[Math.min(p[0],primero[0]),Math.min(p[1],primero[1]),Math.abs(p[0]-primero[0]),Math.abs(p[1]-primero[1])]};
        mode='';dirty=true;primero=null;dibujar();
    };
    $('guardar').onclick=intentar(async()=>{
        if(!activa||mode)throw Error('Termina el dibujo antes de guardar.');
        if(!$('clase').value.trim())throw Error('Indica la clase u observación.');
        const siguiente=$('decision').value!=='pendiente'&&activa.estado!==$('decision').value&&frame+1<data.fotogramas;
        const ed={...activa,clase:$('clase').value.trim(),categoria:$('categoria').value,nota:$('nota').value.trim(),
            estado:$('decision').value,contorno:$('contorno').value,geometria:geometry,editada:new Date().toISOString()};
        localStorage.setItem(clave(ed.id),JSON.stringify(ed));dirty=false;
        if(siguiente)await mostrar(frame+1,vista,true);else lista(ed.id);
        estado('Etiqueta guardada en este navegador.'+(siguiente?' Fotografía siguiente.':''));
    });
    $('exportar').onclick=intentar(()=>{
        const edits=locales(),out={carretera:via,video_sha256:data.video_sha256,indice_sha256:data.indice_sha256,
            etiquetas:edits.map(e=>({...e,original:data.figuras.find(f=>f.id===e.id)||null}))};
        const u=URL.createObjectURL(new Blob([JSON.stringify(out,null,2)],{type:'application/json'}));
        AlaudaPages.descargar(u,via+'-etiquetas.json');setTimeout(()=>URL.revokeObjectURL(u),15000);
        estado(edits.length+' etiquetas incluidas en la descarga.');
    });
    intentar(async()=>{
        if(!['M-612','N-630','CU-V-3321'].includes(via))throw Error('Selecciona una carretera del estudio.');
        data=await (await fetch(AlaudaPages.url('datos/'+via+'-editor.json'))).json();
        $('categoria').replaceChildren(...cats.map(c=>new Option(c,c)));
        $('titulo').textContent='Etiquetado local · '+via;$('cuadro').max=data.fotogramas-1;
        await mostrar(Number(q.get('fotograma')||0),q.get('vista')||'panorámica',true);
    })();
})();
