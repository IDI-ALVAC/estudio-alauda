// Une las tres identidades del selector nativo con su montaje y con las filas del proveedor.
(() => {
    'use strict';
    const el = id => document.getElementById(id);
    let ficha=null, instalador=null, piezas=null, independiente=null, filaIndependiente=null, puntoBuscado=null;
    const esActual = nombre => nombre && VIDEO.currentName===nombre;
    const rotulo = nombre => APP_STATE.studyVideos?.get(nombre)?.label || nombre;
    function puntoTiempo(t) {
        if (!ficha?.sincronizado || !Number.isFinite(t)) return null;
        const i=Math.floor(t*ficha.fps+1e-8);
        return ficha.traza[Math.min(ficha.traza.length-1,Math.max(0,i))];
    }
    function formatoPk(pk) {
        if(!Number.isFinite(pk))return '';
        const metros=Math.round(pk*1000);
        return Math.floor(metros/1000)+'+'+String(metros%1000).padStart(3,'0');
    }
    const pkEnTiempo = t => {
        const pk=puntoTiempo(t)?.pk;
        return Number.isFinite(pk) ? ficha.road+' PK '+formatoPk(pk) : null;
    };
    function limpiarPlanta(){
        if(independiente){map.removeLayer(independiente);independiente=null;}
        if(puntoBuscado){layers.notas.getSource().removeFeature(puntoBuscado);puntoBuscado=null;}
        filaIndependiente=null;
    }
    function centrarFila(indice){
        if(!ficha || !Number.isInteger(indice) || !ficha.traza[indice])return;
        const p=ficha.traza[indice], c=ol.proj.fromLonLat([p.lon,p.lat]);
        if(filaIndependiente){
            filaIndependiente.setGeometry(new ol.geom.Point(c));
            filaIndependiente.setProperties({nombre:'Fila '+(indice+1),fuente:'CSV de Alauda',carretera:ficha.road,
                pk:Number.isFinite(p.pk)?formatoPk(p.pk):null});
        }
        map.getView().setCenter(c);
    }
    function planta(f){
        const coords=f.traza.map(p=>ol.proj.fromLonLat([p.lon,p.lat]));
        const linea=new ol.Feature({geometry:new ol.geom.LineString(coords),tipo:'Planta independiente del vídeo',
            nombre:f.road,fuente:'CSV de posiciones de Alauda'});
        linea.setStyle(styleLinea('#1995dc',4));
        filaIndependiente=new ol.Feature();
        filaIndependiente.setStyle(new ol.style.Style({image:new ol.style.Circle({radius:5,
            fill:new ol.style.Fill({color:'#fff'}),stroke:new ol.style.Stroke({color:'#145e94',width:2})})}));
        independiente=new ol.layer.Vector({source:new ol.source.Vector({features:[linea,filaIndependiente]}),zIndex:94});
        map.addLayer(independiente);
        map.getView().cancelAnimations();
        map.getView().fit(linea.getGeometry().getExtent(),{size:map.getSize(),padding:[30,30,30,30],maxZoom:17});
        filaIndependiente.setGeometry(new ol.geom.Point(coords[0]));
        filaIndependiente.setProperties({nombre:'Fila 1',fuente:'CSV de Alauda',carretera:f.road});
    }
    const fijarNombre=setStudyVideoName;
    const cerrarVideo=closeVideoPlayer;
    closeVideoPlayer=conservar=>{
        cerrarVideo(conservar);
        if(!conservar){
            ficha=null;piezas=null;limpiarPlanta();el('map').dataset.estado='vacio';
            document.dispatchEvent(new CustomEvent('study-video-changed',{detail:{video:null}}));
        }
    };
    setStudyVideoName=nombre=>{
        fijarNombre(nombre);ficha=null;piezas=null;limpiarPlanta();
        document.title=rotulo(nombre)+' · Alauda';el('vp-title').textContent=rotulo(nombre);
        document.dispatchEvent(new CustomEvent('study-video-changed',{detail:{video:nombre}}));
        el('map').dataset.estado='cargando';
    };
    const originalPreparar=prepareVideoPlayback, validarURL=videoPlaybackUrl;
    videoPlaybackUrl=(playback,name,proxy)=>{
        validarURL(playback,name,proxy);
        const meta=APP_STATE.studyVideos?.get(name);
        if(!meta?.sha256 || meta.sha256!==playback.source_sha256)throw Error('La identidad del montaje difiere del catálogo.');
        return window.AlaudaEscritorio?.videoURL?.(name) || new URL(piezas.capitulos[0].src,document.baseURI).href;
    };
    prepareVideoPlayback=async(name,generation,study,opciones={})=>{
        const [f,catalogo]=await Promise.all([AlaudaAPI.estudio(name),AlaudaPages.manifiesto]);
        if(!esActual(name)||generation!==VIDEO.loadGeneration)return {cancelled:true};
        ficha=f;piezas=catalogo[f.road];
        if(!piezas || piezas.fps!==f.fps)throw Error('Los capítulos y el estudio no tienen el mismo reloj.');
        if(!window.AlaudaEscritorio?.videoURL?.(name)){
            // El selector interno de capítulos nunca duplica el único selector visible de carretera.
            instalador ||= AlaudaPages.instalar(VIDEO.el,document.createElement('select'));
            instalador(piezas);
        }
        const respuesta=await originalPreparar(name,generation,study,opciones);
        if(!esActual(name)||generation!==VIDEO.loadGeneration)return respuesta;
        if(respuesta.ok){
            if(!f.sincronizado)planta(f);
            else if(VIDEO.points.length){
                const c=VIDEO.points[0].c;
                map.getView().cancelAnimations();map.getView().setCenter(c);map.getView().setZoom(16);
                for(const feature of VIDEO.layers.full.getSource().getFeatures())
                    feature.setProperties({tipo:'Posiciones de las fotografías',fuente:'CSV de Alauda',recorrido:f.road});
                VIDEO.carFeat?.setProperties({tipo:'Posición de la fotografía',fuente:'CSV de Alauda',recorrido:f.road});
            }
            syncVideoFrame();map.render();el('map').dataset.estado='listo';
            document.dispatchEvent(new CustomEvent('alauda-estudio-listo',{detail:f}));
        }
        return respuesta;
    };
    loadMediaVideos=async()=>{
        const selector=el('media-video-select'),previo=selector.value;
        try{
            const {videos}=await fetchJson('/api/study-videos?summary=1');
            if(videos.length!==3||videos.some(v=>!v.label||!v.sha256))throw Error('Catálogo o rótulos incompletos.');
            APP_STATE.studyVideos=new Map(videos.map(v=>[v.name,v]));
            selector.replaceChildren(...videos.map(v=>new Option(v.label,encodeURIComponent(v.name))));
            if([...selector.options].some(o=>o.value===previo))selector.value=previo;
            await loadRequestedStudyVideo();
        }catch(e){el('study-readiness').textContent='No se pudo abrir el catálogo de Alauda. '+e.message;console.error(e);}
    };
    function filasEnPk(f,valor){
        const query=leerBusquedaPk(valor),pk=query?.pk??(query?query.hito+query.metros/1000:NaN);
        if(!Number.isFinite(pk)||!f)return [];
        return f.traza.map((p,i)=>({p,i})).filter(({p})=>Number.isFinite(p.pk)&&Math.round(p.pk*1000)===Math.round(pk*1000));
    }
    seekStudyVideoFromPk=event=>{
        event.preventDefault();
        const input=el('vp-pk-input'),feedback=el('vp-pk-feedback');
        const matches=ficha?.sincronizado ? filasEnPk(ficha,input.value):[];
        if(matches.length!==1){
            input.setAttribute('aria-invalid','true');
            feedback.textContent=matches.length?'Hay varias fotos con ese PK.':'Sin fotografía vinculada a ese PK del proveedor.';
            return false;
        }
        input.removeAttribute('aria-invalid');feedback.textContent='';
        return seekStudyVideo(matches[0].p.t);
    };
    buscarPkDesdeMapa=async event=>{
        event.preventDefault();
        const road=el('pk-carretera').value, valor=el('pk-valor').value, estado=el('pk-lookup-feedback');
        if(!road || !leerBusquedaPk(valor)){
            estado.textContent='Elige la carretera e introduce un PK, por ejemplo 94+679.';return;
        }
        try {
            const f=await AlaudaAPI.estudio(road+'.mp4');
            if(el('pk-carretera').value!==road || el('pk-valor').value!==valor)return;
            const filas=filasEnPk(f,valor);
            if(filas.length!==1){
                estado.textContent=filas.length?'Varias filas del proveedor coinciden con este metro.':
                    (f.traza.some(p=>Number.isFinite(p.pk))?'Sin una fila acreditada para ese PK.':'PK sin confirmar en '+road+'.');
                return;
            }
            const {p,i}=filas[0], coord=ol.proj.fromLonLat([p.lon,p.lat]);
            const pertenece=ficha?.name===f.name;
            if(pertenece && f.sincronizado){VIDEO.el.pause();seekStudyVideo(p.t);}
            if(pertenece && !f.sincronizado){
                centrarFila(i);
                document.dispatchEvent(new CustomEvent('alauda-fila-planta',{detail:{fila:i+1}}));
            }
            map.getView().cancelAnimations();map.getView().setCenter(coord);map.getView().setZoom(16);
            const marker=new ol.Feature({geometry:new ol.geom.Point(coord),nombre:road+' PK '+formatoPk(p.pk),
                tipo:'Posición del proveedor',fuente:'CSV de Alauda',fila:i+1});
            if(puntoBuscado)layers.notas.getSource().removeFeature(puntoBuscado);
            puntoBuscado=marker;layers.notas.getSource().addFeature(marker);
            setTimeout(()=>{if(puntoBuscado===marker){layers.notas.getSource().removeFeature(marker);puntoBuscado=null;}},8000);
            estado.textContent=road+' · PK '+formatoPk(p.pk)+' · fila '+(i+1)+(f.sincronizado?
                ' · '+p.t.toLocaleString('es-ES')+' s del montaje'+(pertenece?'':' (serie sin abrir)'):
                ' · planta independiente del vídeo');
        }catch(e){estado.textContent='No se pudo consultar la posición del proveedor. '+e.message;}
    };
    const anillos=visionMaskRings, alineada=visionMaskMatchesAlignedVideo, compatible=visionMaskMatchesPlayback;
    visionMaskRings=m=>AlaudaAPI.esMascara(m)?AlaudaAPI.anillos(m):anillos(m);
    visionMaskMatchesAlignedVideo=e=>AlaudaAPI.esMascara(e?.mask)?AlaudaAPI.alineada(e):alineada(e);
    visionMaskMatchesPlayback=(m,e,v)=>AlaudaAPI.esMascara(m)?AlaudaAPI.alineada(e):compatible(m,e,v);
    const campos=actualizarCamposVideo;
    actualizarCamposVideo=(t,vel,pk,distancia)=>{
        campos(t,vel,pk,distancia);
        if(ficha&&Number.isFinite(t)){
            const foto=Math.min(ficha.fotogramas,Math.max(1,Math.floor(t*ficha.fps+1e-6)+1));
            el('vp-speed-value').textContent=foto+' / '+ficha.fotogramas;
        }
        const entrada=el('vp-pk-input');
        if(entrada && ficha) entrada.placeholder='PK sin confirmar';
    };
    document.addEventListener('DOMContentLoaded',()=>{
        for(const [key,capa] of Object.entries(layers)){
            const control=el('chk-'+key);if(!control||control.type!=='checkbox')continue;
            const reflejar=()=>{control.checked=capa.getVisible();};reflejar();capa.on('change:visible',reflejar);
        }
        const selector=el('media-video-select');
        el('pk-lookup-hint').textContent='La búsqueda consulta las filas del proveedor al metro mostrado.';
        document.addEventListener('alauda-estudio-listo',()=>{
            if([...el('pk-carretera').options].some(o=>o.value===ficha.road))el('pk-carretera').value=ficha.road;
            el('pk-lookup-feedback').textContent='';
        });
        selector.addEventListener('change',async()=>{
            const name=decodeURIComponent(selector.value),url=new URL(location.href);
            url.searchParams.set('video',name);history.replaceState(null,'',url);
            await loadSelectedStudyVideo();
            if(esActual(name)&&VIDEO.el?.getAttribute('src'))toggleStudyVideo(true);
        });
    });
    function esFuenteActual(video,name){
        if(!esActual(name)||video.currentSrc!==video.src)return false;
        const escritorio=window.AlaudaEscritorio?.videoURL?.(name);
        if(escritorio)return new URL(escritorio,document.baseURI).href===video.src;
        return piezas?.capitulos.some(c=>new URL(c.src,document.baseURI).href===video.src);
    }
    function fotoRevision(name,ruta){
        const road=name?.replace(/\.mp4$/i,'');
        if(typeof ruta!=='string'||!road||!/^analisis\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.jpe?g$/i.test(ruta)
           || !ruta.includes(road))return '';
        return new URL(ruta,document.baseURI).href;
    }
    window.AlaudaPrograma={pkEnTiempo,centrarFila,esFuenteActual,fotoRevision,get ficha(){return ficha;}};
})();
