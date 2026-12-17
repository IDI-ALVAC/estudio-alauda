const VER_ETIQUETADO = {firmes:false, marcas_viales:false, senales:false, contencion_balizamiento:false};

function verEtiquetado(category) {
    const clave = category === 'contencion' || category === 'balizamiento' ? 'contencion_balizamiento'
        : category === 'panel_direccional' ? 'senales' : category === 'firme' ? 'firmes' : category;
    try { return VER_ETIQUETADO[clave] === true; }
    catch (_) { return false; }
}

function setVerEtiquetado(category, visible) {
    if (!Object.hasOwn(VER_ETIQUETADO, category)) return;
    VER_ETIQUETADO[category] = Boolean(visible);
    const control = document.getElementById('vision-etiquetado-' + category);
    if (control) control.setAttribute('aria-checked', String(VER_ETIQUETADO[category]));
    // Repinta las tres capas del vídeo en el instante presentado, también en pausa.
    if (typeof syncSignOverlay === 'function' && typeof VIDEO !== 'undefined' && VIDEO.el) syncSignOverlay();
}


(function(){
    const v=document.getElementById("vp-video");
    const barra=document.createElement('div');
    barra.id='n110-player';
    barra.style.cssText='display:none;align-items:center;gap:8px;flex:none;box-sizing:border-box;height:36px;padding:5px 9px;background:#10273b;color:white;font:12px system-ui;z-index:12;position:relative';
    barra.innerHTML='<button id="n110-play" type="button" aria-live="off">▶ Reproducir</button>'+
        '<input type="range" min="0" max="0" value="0" step="1" aria-label="Fotograma" style="flex:1;min-width:30px;accent-color:#54c9ba">'+
        '<output style="white-space:nowrap;font-variant-numeric:tabular-nums"></output>';
    for (const b of barra.querySelectorAll('button'))
        b.style.cssText='font:inherit;font-weight:600;white-space:nowrap;padding:4px 8px;color:white;background:#23506c;border:1px solid #6f9bb4;border-radius:4px;cursor:pointer';
    const play=barra.querySelector('button');
    const tiempo=barra.querySelector('input'), salida=barra.querySelector('output');
    v.after(barra);

    const el=id=>document.getElementById(id);
    const detalle=el('cobertura-alauda'), cuerpo=detalle.querySelector('div');
    const muestras=document.createElement('p');
    muestras.className='muestreo';
    const datos=fetch(new URL('cobertura-alauda.json',document.baseURI))
        .then(r=>r.ok?r.json():null).then(d=>d?.version===1?d.series:null).catch(()=>null);
    let ficha=null, c=null, destino=null, raf=0, actual=-1;
    const indice=()=>Math.min(ficha.fotogramas-1,Math.max(0,Math.floor(v.currentTime*ficha.fps+1e-6)));
    const n=x=>x.toLocaleString('es-ES',{useGrouping:'always'});
    const segundos=f=>(f/ficha.fps).toFixed(2).replace('.',',')+' s';
    function indicar(f){
        tiempo.value=f;
        const rotulo='Foto '+(f+1)+' de '+ficha.fotogramas;
        salida.textContent=segundos(f);
        tiempo.setAttribute('aria-valuetext',rotulo+' · '+salida.textContent);
        el('vp-speed-value').textContent=(f+1)+' / '+ficha.fotogramas;
        const foto=el('alauda-foto');
        if(foto && document.activeElement!==foto)foto.value=f+1;
        if(!c||actual===f)return;
        actual=f;
        const m=c.muestreo;
        const tipos=[];
        if(f%m.paso===0||m.adicionales.includes(f))tipos.push('análisis V2');
        if(m.optico.includes(f))tipos.push('localizador de señales');
        if(m.inventario.includes(f))tipos.push('inventario visual');
        muestras.textContent=rotulo+' · f'+f+' · '+(tipos.join(', ')||'fuera de la muestra analizada')+'.';
        const k=ficha.capitulos.findIndex(p=>f>=p.primer_fotograma && f<p.primer_fotograma+p.fotogramas);
        tiempo.title=muestras.textContent+' Capítulo '+(k+1)+' de '+ficha.capitulos.length;
    }
    function actualizar(){
        if(!ficha)return;
        const fin=v.ended && v.currentTime>=ficha.duracion-1/ficha.fps;
        play.textContent=fin?'↻ Repetir':v.paused?'▶ Reproducir':'Ⅱ Pausa';
        barra.dataset.estado=fin?'fin':v.paused?'pausa':'reproduciendo';
        if(destino===null)indicar(indice());
    }
    const ir=f=>{
        if(!ficha)return;
        v.pause();
        v.currentTime=Math.max(0,Math.min(f,ficha.fotogramas-1))/ficha.fps;
        indicar(f);
    };
    play.onclick=async()=>{
        if(!ficha)return;
        if(!v.paused){v.pause();return;}
        if(v.ended && v.currentTime>=ficha.duracion-1/ficha.fps)v.currentTime=0;
        try{await v.play();}catch(e){if(e.name!=='AbortError')showToast('No se pudo reproducir este capítulo.');}
    };
    // La escala recorre todas las fotografías y usa los límites exactos del capítulo.
    function fijar(){
        clearTimeout(raf);
        if(destino!==null){const f=destino;destino=null;ir(f);}
    }
    tiempo.oninput=()=>{
        if(!ficha)return;
        destino=Number(tiempo.value);v.pause();indicar(destino);
        clearTimeout(raf);raf=setTimeout(fijar,85);
    };
    tiempo.onchange=fijar;
    for(const ev of ['play','pause','timeupdate','seeked','loadeddata','ended'])v.addEventListener(ev,actualizar);
    const agregar=(texto,encabezado)=>{
        const p=document.createElement('p');
        if(encabezado){const b=document.createElement('strong');b.textContent=encabezado;p.append(b);}
        p.append(texto);cuerpo.append(p);
    };
    function limpiar(){
        // El indicador del puntero conserva el último lugar visitado hasta el siguiente movimiento.
        el('coords-bar').textContent='Mueve el ratón sobre el mapa';
        clearTimeout(raf);destino=null;actual=-1;c=null;ficha=null;
        detalle.hidden=true;detalle.open=false;cuerpo.replaceChildren();
        barra.style.display='none';v.controls=true;
        for(const k of Object.keys(VER_ETIQUETADO)){
            VER_ETIQUETADO[k]=false;el('vision-etiquetado-'+k).setAttribute('aria-checked','false');
        }
    }
    document.addEventListener('study-video-changed',limpiar);
    document.addEventListener('alauda-estudio-listo',async e=>{
        const f=e.detail;
        ficha=f;
        tiempo.max=f.fotogramas-1;
        v.controls=false;barra.style.display='flex';actualizar();
        const info=(await datos)?.[f.road];
        if(f!==ficha)return;
        detalle.hidden=false;
        if(!info||info.fotos!==f.fotogramas){agregar('No se ha podido verificar la cobertura de esta serie.');return;}
        c=info;
        const senales=el('vision-etiquetado-senales');
        senales.disabled=c.categorias.find(cat=>cat.nombre==='Señalización')?.propuestas===0;
        senales.title=senales.disabled?'Sin recuadros automáticos. Consulta las referencias visuales en Revisar detecciones.':'Mostrar el nombre en los recuadros de señales';
        senales.textContent=senales.disabled?'Sin recuadros de señales':'Ver etiquetado';
        cuerpo.replaceChildren();
        agregar(c.resumen,c.fecha);
        agregar(c.posicion);
        const form=document.createElement('form');
        form.id='alauda-foto-form';
        form.innerHTML='<label for="alauda-foto">Foto</label><input id="alauda-foto" class="f-input" type="number" step="1" required min="1"><span></span><button type="submit" class="f-btn secondary">Ir</button>';
        const input=form.querySelector('input');
        input.max=c.fotos;form.querySelector('span').textContent='de '+n(c.fotos);
        form.onsubmit=evt=>{evt.preventDefault();const x=input.valueAsNumber-1;input.blur();toggleStudyVideo(true);ir(x);};
        cuerpo.append(form,muestras);
        agregar(c.analisis,'Muestra y resultados');
        for(const cat of c.categorias){
            agregar(n(cat.fichas)+' fichas. '+n(cat.propuestas)+' propuestas en '+n(cat.conPropuesta)+' de '+n(cat.procesadas)+' fotos analizadas. '+cat.fuente,cat.nombre);
        }
        agregar('Las posiciones acreditadas son las de la cámara. Las propuestas requieren revisión. La falta de una propuesta no descarta que haya un elemento en la imagen.');
        actualizar();
    });
})();
