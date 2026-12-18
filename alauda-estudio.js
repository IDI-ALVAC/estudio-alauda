/* Herramientas del programa de Estudio para una serie fotográfica de Alauda. */
(() => {
    'use strict';
    const id = name => document.getElementById(name);
    const fichero = () => VIDEO.currentName;
    const titular = () => id('media-video-select')?.selectedOptions?.[0]?.textContent || fichero();
    const numero = (n, dec=0) => n.toLocaleString('es-ES',{maximumFractionDigits:dec});
    let contenedor=null, mapaPNOA=null, filaManual=1;
    function cerrarVentana(tipo){
        if(tipo==='gemelo'){
            if(contenedor)GemeloRecorridoLigero.desmontar(contenedor);
            contenedor=null;
        }else {
            mapaPNOA=null;
            id('study-cenital').checked=false;
            id('cenital-status').textContent='';
        }
        id(tipo==='gemelo'?'alauda-gemelo-window':'pnoa-reference-window')?.remove();
    }
    function cerrar(){cerrarVentana('gemelo');cerrarVentana('pnoa');}
    function crearVentana(titulo,tipo){
        const ventana=document.createElement('section');
        ventana.id=tipo==='gemelo'?'alauda-gemelo-window':'pnoa-reference-window';
        ventana.className='alauda-panel';ventana.setAttribute('aria-label',titulo);
        const quitar=()=>cerrarVentana(tipo);
        ventana._closePnoa=quitar;
        const cabecera=document.createElement('header'), rotulo=document.createElement('strong');
        rotulo.textContent=titulo;cabecera.append(rotulo);ventana.append(cabecera);
        id('map-wrap').append(ventana);makeDraggable(ventana,cabecera,{onClose:quitar});
        return ventana;
    }
    function mover(t){
        if(!Number.isFinite(t))return;
        VIDEO.el.pause();seekStudyVideo(t);toggleStudyVideo(true);
    }
    function contexto(){
        const f=AlaudaPrograma.ficha;
        if(!f)return;
        if(contenedor && f.sincronizado)GemeloRecorridoLigero.sincronizar(contenedor,VIDEO.el.currentTime);
        if(mapaPNOA?.contentWindow)mapaPNOA.contentWindow.postMessage({tipo:'alauda-contexto',carretera:f.road,
            fotograma:f.sincronizado?Math.min(f.traza.length-1,Math.floor(VIDEO.el.currentTime*f.fps+1e-8)):null,fila:filaManual},location.origin);
    }
    function gemelo(){
        const f=AlaudaPrograma.ficha;if(!f){showToast('Espera a que se cargue la carretera.');return;}
        if(contenedor){restoreMinimizedWindow(id('alauda-gemelo-window'));return;}
        const panel=crearVentana('Gemelo digital · '+f.road,'gemelo'),nota=document.createElement('p');
        nota.className='sec-hint';
        nota.textContent=f.sincronizado?'Posición del proveedor por fotografía · reloj del montaje.':
            'Planta independiente · 3.502 filas para 3.504 fotografías. La correspondencia con el vídeo está pendiente.';
        contenedor=document.createElement('div');contenedor.id='alauda-gemelo-vista';
        panel.append(nota,contenedor);
        const config={contenedor,titulo:f.road,tramos:[f.traza],tiempo:f.sincronizado?VIDEO.el.currentTime:null,
            fuente:'CSV de posiciones de Alauda · '+f.road,fuenteZ:'IGN/CNIG · MDT5, cota del terreno',
            terrenoUrl:f.terrenoUrl,maxSaltoS:2,acciones:[{nombre:'Centrar fila en planta',fuente:'CSV de posiciones de Alauda',
                ejecutar:({indice})=>{if(AlaudaPrograma.ficha===f){filaManual=indice+1;AlaudaPrograma.centrarFila(indice);}}}]};
        if(f.sincronizado)config.irA=t=>{if(AlaudaPrograma.ficha===f)mover(t);};
        GemeloRecorridoLigero.abrir(config);
    }
    function pnoa(){
        const f=AlaudaPrograma.ficha;if(!f){showToast('Espera a que se cargue la carretera.');return;}
        if(mapaPNOA){restoreMinimizedWindow(id('pnoa-reference-window'));return;}
        const panel=crearVentana('Terreno PNOA · '+f.road,'pnoa');
        mapaPNOA=document.createElement('iframe');mapaPNOA.title='PNOA, cartografía y medición · '+f.road;
        mapaPNOA.src='territorio/index.html?v=20261217-alauda&'+new URLSearchParams({carretera:f.road,
            fotograma:f.sincronizado?Math.floor(VIDEO.el.currentTime*f.fps+1e-8):null,fila:filaManual});
        mapaPNOA.addEventListener('load',contexto);panel.append(mapaPNOA);
    }
    window.addEventListener('message',e=>{
        const f=AlaudaPrograma.ficha;
        if(e.source!==mapaPNOA?.contentWindow || e.origin!==location.origin || !f || e.data?.carretera!==f.road)return;
        if(f.sincronizado && e.data.tipo==='alauda-fotograma' && f.traza[e.data.fotograma])mover(e.data.fotograma/f.fps);
        else if(!f.sincronizado && e.data.tipo==='alauda-fila' && f.traza[e.data.fila-1]){
            filaManual=e.data.fila;AlaudaPrograma.centrarFila(filaManual-1);
        }
    });
    function informe(opts={}){
        const f=AlaudaPrograma.ficha;if(!f){showToast('Espera a que se cargue la carretera.');return;}
        const variante=opts.variant||id('report-variant').value,etiqueta=id('report-variant').selectedOptions[0].textContent;
        if(!['tecnico','resumen','conservacion'].includes(variante))return;
        VIDEO.el.pause();showReport('',undefined,etiqueta+' · '+f.road);
        const marco=document.createElement('iframe');marco.title=etiqueta+' · '+f.road;
        marco.src='informe/index.html?'+new URLSearchParams({carretera:f.road,variante});
        id('rw-body').replaceChildren(marco);
    }
    const refrescar=refreshStudyExportControls;
    refreshStudyExportControls=()=>{
        refrescar();
        const f=AlaudaPrograma.ficha;
        if(!f)return;
        for(const [categoria,rotulo] of Object.entries(STUDY_GIS_LAYERS)){
            const control=id('vision-export-'+categoria),capa=id('vision-layer-'+categoria);
            if(!control||!capa)continue;
            control.disabled=!capa.checked;
            control.title=capa.checked?'Descargar '+rotulo+' · '+f.road:'Active '+rotulo+' para exportar';
        }
    };
    exportStudyLayer=categoria=>{
        const f=AlaudaPrograma.ficha;
        const formatos={geojson:'geojson',kml:'kml',csv:'csv',xlsx:'xlsx',shp:'zip'};
        const extension=formatos[id('study-gis-format').value];
        if(!f || !extension || !id('vision-layer-'+categoria)?.checked || !Object.hasOwn(STUDY_GIS_LAYERS,categoria))return false;
        const url='capas/'+f.road+'/'+categoria+'.'+extension;
        resetStudyGisDownload();
        const link=document.createElement('a');link.id='study-gis-download';link.className='f-btn secondary';
        link.download=f.road+'-'+categoria+'.'+extension;link.href=url;
        link.textContent='Descargar '+STUDY_GIS_LAYERS[categoria]+' ('+extension+')';
        const caja=id('study-download-ready');
        caja.replaceChildren(link);link.click();
        return true;
    };
    function habilitarMedicion() {
        const botonMedir=id('study-measure-frame');
        if(!botonMedir || typeof crearDialogoMedicion !== 'function') return;
        const elegirVertice=window.seleccionarPuntoMedicion;
        window.seleccionarPuntoMedicion=(sesion,xy)=>{
            if(!sesion.optica) return elegirVertice(sesion,xy);
            if(sesion.puntos.length===2) sesion.puntos=[];
            sesion.puntos.push({xy}); sesion.cursor=xy;
            if(sesion.puntos.length===1) sesion.estado.textContent='Marca el segundo punto.';
            else {
                const a=sesion.puntos[0].xy;
                const d=Math.hypot((a[0]-xy[0])*sesion.canvas.width,(a[1]-xy[1])*sesion.canvas.height);
                sesion.estado.textContent=numero(d,2)+' px · distancia sobre la imagen reproducida.';
            }
            dibujarMedicionFotograma(sesion);
        };
        window.abrirMedicionFotograma=()=>{
            const v=id('vp-video'), name=fichero();
            if(!name || !v?.videoWidth || v.seeking || v.readyState<2) {window.showToast?.('Espera a que se vea el fotograma.');return;}
            v.pause(); cerrarMedicionFotograma();
            const s=crearDialogoMedicion(name,VIDEO.loadGeneration);
            medicionFotogramaActiva=s;
            const foto=document.createElement('canvas');
            foto.width=s.canvas.width=v.videoWidth; foto.height=s.canvas.height=v.videoHeight;
            foto.style.cssText='display:block;width:100%;height:auto;position:static';
            foto.setAttribute('aria-label','Fotograma de la copia reproducida');
            foto.getContext('2d').drawImage(v,0,0);
            s.imagen.replaceWith(foto); s.imagen=foto; s.fotograma=foto; s.optica=true;
            s.observadorTamano.observe(foto);
            s.modelo={puntos:new Map()};
            s.estado.textContent='Marca dos puntos. La lupa permite elegirlos sobre la imagen reproducida.';
            const detalle=id('medicion-fotograma-detalle');
            detalle.hidden=false;
            detalle.querySelector('p')?.remove();
            s.aviso.textContent=titular()+' · '+numero(v.currentTime,3)+' s · '+v.videoWidth+' × '+v.videoHeight+' px. Falta calibración para convertir píxeles a metros.';
            s.marco.style.setProperty('--medicion-proporcion',String(v.videoWidth/v.videoHeight));
            s.marco.hidden=false; s.dialogo.showModal(); s.marco.focus();
        };
        botonMedir.onclick=window.abrirMedicionFotograma;
        document.addEventListener('study-video-changed',cerrarMedicionFotograma);
    }


    function iniciar(){
        habilitarMedicion();
        document.addEventListener('alauda-fila-planta',e=>{filaManual=e.detail.fila;contexto();});
        document.addEventListener('study-video-changed',()=>{
            cerrar();filaManual=1;id('study-download-ready').replaceChildren();
            if(id('report-window'))closeWindow(id('report-window'));
        });
        document.addEventListener('alauda-estudio-listo',()=>{
            const f=AlaudaPrograma.ficha;
            const boton=id('btn-station-map');boton.disabled=false;
            boton.textContent='Parámetros de la estación';boton.onclick=pnoa;
            id('study-visibility-panel').hidden=false;
            const panel=id('study-visibility'),consulta=document.createElement('button');
            consulta.className='f-btn secondary';consulta.type='button';consulta.textContent='Consultar intervisibilidad en PNOA';
            consulta.onclick=()=>{
                pnoa();
                const mostrar=()=>{const bloque=mapaPNOA?.contentDocument?.getElementById('intervisibilidad');
                    if(!bloque)return false;bloque.open=true;bloque.scrollIntoView({block:'nearest'});return true;};
                if(!mostrar())mapaPNOA?.addEventListener('load',mostrar,{once:true});
            };
            panel.replaceChildren('El MDT5 permite comprobar la línea de visión entre dos puntos del terreno. Sin rasante contrastada, obstáculos ni accesos medidos, no se puede determinar la visibilidad vial de parada, cruce o adelantamiento.',consulta);
            const campo=id('vp-speed-field'); if(campo)campo.title='La serie tiene reloj de montaje. Velocidad de circulación sin medir.';
            if(!f.sincronizado)id('video-status').textContent='3.502 filas de planta y 3.504 fotografías · sin correspondencia acreditada.';
        });
        for(const evento of ['timeupdate','seeked'])id('vp-video').addEventListener(evento,contexto);
        id('btn-alauda-gemelo').onclick=gemelo;id('btn-pnoa-reference').onclick=pnoa;
        id('study-compare-views').onclick=()=>{toggleStudyVideo(true);gemelo();pnoa();ordenarVentanasEstudio();};
        generateReport=informe;
        if(!window.AlaudaEscritorio){
            const caja=id('transcript-box');
            const nota=caja.querySelector('.sec-hint'), botonVoz=id('study-locucion');
            nota.textContent='Las series fotográficas carecen de audio de cámara. Puedes grabar un comentario personal y volver a escucharlo en este navegador.';
            for(const hijo of caja.children)hijo.hidden=hijo!==nota && hijo!==botonVoz;
        }
    }
    function cenital(){
        pnoa();
        if(!mapaPNOA)return;
        id('study-cenital').checked=true;
        id('cenital-status').textContent=AlaudaPrograma.ficha?.sincronizado ?
            'Ortofoto PNOA · GPS de cámara' : 'Ortofoto PNOA · planta independiente del vídeo';
        const abrir=()=>mapaPNOA?.contentWindow?.postMessage({tipo:"alauda-cenital",carretera:AlaudaPrograma.ficha?.road},location.origin);
        if(mapaPNOA.contentDocument?.getElementById("fondo"))abrir();
        else mapaPNOA.addEventListener("load",abrir,{once:true});
    }
    function vistaCenital(abrir){
        if(abrir)cenital();
        else cerrarVentana('pnoa');
    }
    document.addEventListener('alauda-estudio-listo',()=>{
        id('video-track-info').style.display='block';
    });
    window.AlaudaEstudio={gemelo,pnoa,cenital,informe,cerrar,vistaCenital};
    document.addEventListener('DOMContentLoaded',iniciar,{once:true});
})();
