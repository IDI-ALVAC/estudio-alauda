(() => {
'use strict';

const LOCUCION_TOMA_MAXIMO_BYTES = 64 * 1024 * 1024;
const LOCUCION_TOMA_MAXIMO_SEGUNDOS = 7200;
const LOCUCION_TOMA_MARGEN_S = 0.30;

function crearCapturaLocucion(video, {
    obtenerMicrofono = () => navigator.mediaDevices.getUserMedia({audio:{channelCount:{ideal:1}, echoCancellation:true}, video:false}),
    alCambiar = () => {}, alTerminar = () => {}, Recorder = globalThis.MediaRecorder,
    ahora = () => performance.now() / 1000,
} = {}) {
    let sesion = null;
    const estado = (toma, nombre, mensaje) => {
        toma.estado = nombre;
        alCambiar(nombre, mensaje);
    };

    function soltar(toma) {
        for (const [tipo, fn] of Object.entries(toma.eventos || {})) video.removeEventListener(tipo, fn);
        for (const pista of toma.stream?.getTracks() || []) pista.stop();
        if (toma.mutedOriginal !== undefined) video.muted = toma.mutedOriginal;
        toma.eventos = null;
        toma.stream = null;
        toma.mutedOriginal = undefined;
    }

    function cancelar(mensaje = '') {
        const toma = sesion;
        if (!toma) return false;
        sesion = null;
        if (toma.recorder?.state !== undefined && toma.recorder.state !== 'inactive') {
            try { toma.recorder.stop(); } catch (_) { /* las pistas se liberan abajo */ }
        }
        soltar(toma);
        alCambiar('inactiva', mensaje);
        return true;
    }

    function usarReloj(toma) {
        const t = video.currentTime;
        if (video.seeking || video.playbackRate !== 1 || !Number.isFinite(t) || t < toma.fin
            || Math.abs((t - toma.anclaVideo) - (ahora() - toma.anclaReal)) > LOCUCION_TOMA_MARGEN_S) return false;
        toma.fin = t;
        return true;
    }

    function detener(mensaje = '', leerReloj = true) {
        const toma = sesion;
        if (!toma || toma.estado === 'cerrando') return false;
        if (toma.inicio === undefined) return cancelar(mensaje || 'Grabación cancelada.');
        if (toma.estado === 'grabando' && leerReloj) usarReloj(toma);
        toma.mensaje = mensaje;
        estado(toma, 'cerrando', 'Cerrando la toma…');
        try { toma.recorder.stop(); }
        catch (_) { return cancelar('No se pudo cerrar la grabación.'); }
        soltar(toma);
        return true;
    }

    function reproducir(toma) {
        if (sesion !== toma || video.paused || video.seeking || video.readyState < 3) return;
        if (video.playbackRate !== 1) {
            detener('Toma detenida al cambiar la velocidad.', false);
            return;
        }
        const t = video.currentTime;
        if (!Number.isFinite(t)) return cancelar('El vídeo todavía no tiene un tiempo válido.');
        try {
            if (toma.recorder.state === 'inactive' && toma.inicio === undefined) {
                toma.inicio = t;
                toma.fin = t;
                toma.recorder.start(1000);
            } else if (toma.recorder.state === 'paused') {
                toma.derivaPausas += Math.abs(t - toma.fin);
                if (toma.derivaPausas > LOCUCION_TOMA_MARGEN_S) {
                    detener('Toma detenida al cambiar el tiempo del vídeo durante la pausa.', false);
                    return;
                }
                toma.recorder.resume();
            } else return;
        } catch (_) { return cancelar('No se pudo iniciar la captura de audio.'); }
        toma.anclaVideo = t;
        toma.anclaReal = ahora();
        estado(toma, 'grabando', 'Grabando mientras se reproduce el vídeo.');
    }

    function pausar(toma) {
        if (sesion !== toma || toma.estado !== 'grabando') return;
        if (!usarReloj(toma)) {
            detener('Toma detenida al perder el tiempo de reproducción.', false);
            return;
        }
        try { toma.recorder.pause(); }
        catch (_) { return cancelar('No se pudo pausar la captura de audio.'); }
        estado(toma, 'pausada', 'Grabación en pausa. Se reanuda al reproducir el vídeo.');
    }

    async function iniciar() {
        if (sesion) return false;
        if (!Recorder) { alCambiar('inactiva', 'Este navegador no admite grabar audio.'); return false; }
        if (video.readyState < 1 || !video.currentSrc || !Number.isFinite(video.duration) || video.seeking || video.ended) {
            alCambiar('inactiva', 'Sitúa el vídeo en el punto donde quieres empezar a grabar.');
            return false;
        }
        if (video.playbackRate !== 1) {
            alCambiar('inactiva', 'Ajusta la velocidad del vídeo a 1× para grabar.');
            return false;
        }
        const toma = {source:video.currentSrc, partes:[], bytes:0, derivaPausas:0};
        sesion = toma;
        estado(toma, 'permiso', 'Esperando el permiso de micrófono.');
        try {
            const stream = await obtenerMicrofono();
            if (sesion !== toma) {
                stream.getTracks().forEach(pista => pista.stop());
                return false;
            }
            toma.stream = stream;
            if (video.currentSrc !== toma.source || video.seeking || video.playbackRate !== 1 || video.ended) {
                return cancelar('El vídeo cambió antes de que empezara la grabación.');
            }
            const audio = stream.getAudioTracks();
            if (!audio.length || audio.every(pista => pista.readyState === 'ended')) {
                return cancelar('El micrófono no proporciona una pista activa.');
            }
            const tipo = ['audio/webm;codecs=opus','audio/mp4'].find(formato => Recorder.isTypeSupported(formato));
            if (!tipo) return cancelar('Este navegador no admite un formato de grabación compatible.');
            toma.recorder = new Recorder(stream, {mimeType:tipo, audioBitsPerSecond:64000});
            for (const pista of audio) pista.addEventListener('ended', () => {
                if (sesion === toma && toma.estado !== 'cerrando') cancelar('Se perdió el acceso al micrófono.');
            }, {once:true});
            toma.recorder.addEventListener('dataavailable', event => {
                if (sesion !== toma || !event.data?.size) return;
                toma.partes.push(event.data);
                toma.bytes += event.data.size;
                if (toma.bytes > LOCUCION_TOMA_MAXIMO_BYTES) cancelar('La toma supera el tamaño máximo admitido.');
                else if (toma.bytes > LOCUCION_TOMA_MAXIMO_BYTES - 1024 * 1024) detener('Toma detenida al llegar al límite de tamaño.');
            });
            toma.recorder.addEventListener('error', () => {
                if (sesion === toma) cancelar('El navegador interrumpió la grabación.');
            });
            toma.recorder.addEventListener('stop', () => {
                if (sesion !== toma) return;
                sesion = null;
                soltar(toma);
                if (toma.estado !== 'cerrando' || toma.fin - toma.inicio < 0.4 || !toma.bytes) {
                    alCambiar('inactiva', 'No se obtuvo una toma de audio utilizable.');
                    return;
                }
                const blob = new Blob(toma.partes, {type:toma.recorder.mimeType || tipo});
                alCambiar('inactiva', toma.mensaje);
                alTerminar({blob, inicio_s:toma.inicio, fin_s:toma.fin});
            });
            toma.eventos = {
                playing: () => reproducir(toma),
                pause: () => { if (!video.ended) pausar(toma); },
                waiting: () => pausar(toma),
                stalled: () => { if (video.readyState < 3) pausar(toma); },
                seeking: () => detener('Toma detenida por un salto en el vídeo.', false),
                ratechange: () => { if (video.playbackRate !== 1) detener('Toma detenida al cambiar la velocidad.', false); },
                timeupdate: () => {
                    if (toma.estado !== 'grabando' || video.seeking) return;
                    if (!usarReloj(toma)) detener('Toma detenida al perder el tiempo de reproducción.', false);
                    else if (toma.fin - toma.inicio >= LOCUCION_TOMA_MAXIMO_SEGUNDOS) detener('Toma detenida al llegar al límite de duración.');
                },
                ended: () => detener('Toma detenida al terminar el vídeo.'),
                emptied: () => cancelar('El vídeo cambió durante la grabación.'),
                error: () => cancelar('El vídeo dejó de estar disponible.'),
                volumechange: () => {if (!video.muted) video.muted = true;},
            };
            for (const [evento, fn] of Object.entries(toma.eventos)) video.addEventListener(evento, fn);
            toma.mutedOriginal = video.muted;
            video.muted = true;
            estado(toma, 'esperando', 'Esperando a que se reproduzca el vídeo.');
            if (!video.paused) reproducir(toma);
            else await video.play();
            return sesion === toma;
        } catch (error) {
            if (sesion === toma) cancelar(error?.name === 'NotAllowedError'
                ? 'No hay permiso para usar el micrófono o iniciar la reproducción.'
                : 'No se pudo acceder al micrófono o reproducir el vídeo.');
            return false;
        }
    }

    return {iniciar, detener, cancelar};
}

// Adaptación de estudios-ligeros-20261203/voz_pages. El constructor antepone el motor de N-110.
// En el Escritorio, el adaptador privado enlaza este mismo botón a sus tomas en el proyecto.
if (window.AlaudaEscritorio) return;
const estudio = 'Alauda';
const video = document.getElementById('vp-video');
let conexion;

async function fuenteActual() {
    const catalogo = await AlaudaPages.manifiesto;
    const ficha = AlaudaPrograma.ficha;
    const selector = document.getElementById('media-video-select');
    if (!ficha || decodeURIComponent(selector.value) !== ficha.name || video.readyState < 1 ||
        !AlaudaPrograma.esFuenteActual(video, ficha.name)) throw Error('Carga un capítulo de la carretera seleccionada.');
    const recorrido = ficha.road, piezas = catalogo[recorrido].capitulos;
    const indice = piezas.findIndex(p => AlaudaPages.url(p.src) === video.currentSrc);
    if (indice < 0 || piezas.some(p => !/^[0-9a-f]{64}$/.test(p.sha256))) throw Error('No se reconoce el capítulo público.');
    const pieza = piezas[indice], identidad = piezas.map(p => p.sha256).join('.');
    // Mantiene la clave del montaje público usada en la primera edición de Pages.
    return {estudio, recorrido, nombre:recorrido, identidad, clave:JSON.stringify([estudio,recorrido,recorrido,identidad]),
        capitulo:indice+1, capitulo_sha256:pieza.sha256, capitulo_desde_s:pieza.inicio, capitulo_hasta_s:pieza.fin};
}

function baseDeVoz() {
    if (!conexion) conexion=new Promise((resolve,reject)=>{
        const req=indexedDB.open('plataforma-vial-locucion-personal',1);
        req.onupgradeneeded=()=>req.result.createObjectStore('tomas',{keyPath:'id'}).createIndex('fuente','clave');
        req.onsuccess=()=>{req.result.onversionchange=()=>{req.result.close();conexion=null;};resolve(req.result);};
        req.onerror=()=>reject(req.error);
        req.onblocked=()=>reject(Error('Cierra otras versiones del estudio y vuelve a abrir esta ventana.'));
    }).catch(e=>{conexion=null;throw e;});
    return conexion;
}

async function operar(modo,trabajo) {
    const db=await baseDeVoz();
    return new Promise((resolve,reject)=>{
        const tx=db.transaction('tomas',modo), req=trabajo(tx.objectStore('tomas'));
        tx.oncomplete=()=>resolve(req.result);
        tx.onabort=()=>reject(tx.error || Error('La operación de almacenamiento se interrumpió.'));
        tx.onerror=()=>reject(tx.error || req.error);
    });
}

const abrir=document.getElementById('study-locucion');
abrir.removeAttribute('onclick');
abrir.setAttribute('aria-haspopup','dialog'); abrir.setAttribute('aria-controls','voz-personal');
const ventana=document.createElement('dialog');
ventana.id='voz-personal'; ventana.setAttribute('aria-labelledby','voz-personal-titulo');
ventana.style.cssText='max-width:min(420px,90vw);border:1px solid var(--border,#bbb);border-radius:8px;color:var(--text1,inherit);padding:16px';
ventana.innerHTML='<h3 id="voz-personal-titulo">Locución del técnico</h3>'+
    '<p class="sec-hint">La toma se conserva en este navegador. Puedes descargar el audio para guardarlo aparte.</p>'+
    '<p id="voz-fuente" class="sec-hint"></p><p id="voz-borrador" class="sec-hint" hidden></p>'+
    '<button id="voz-grabar" class="f-btn secondary">Grabar locución</button>'+
    '<button id="voz-detener" class="f-btn secondary" hidden>Detener grabación</button>'+
    '<button id="voz-guardar" class="f-btn secondary" hidden>Guardar toma</button>'+
    '<button id="voz-descartar" class="f-btn secondary" hidden>Descartar borrador</button>'+
    '<label id="voz-etiqueta" for="voz-lista" class="f-label">Locuciones guardadas</label>'+
    '<select id="voz-lista" class="f-input"></select><audio id="voz-escuchar" controls preload="metadata"></audio>'+
    '<a id="voz-descargar" class="f-btn secondary">Descargar audio</a>'+
    '<p id="voz-estado" class="sec-hint" role="status"></p><button id="voz-cerrar" class="f-btn secondary">Cerrar</button>';
document.body.append(ventana);
const estilo=document.createElement('style');
estilo.textContent='#voz-personal[open]{display:flex;flex-direction:column;gap:6px;max-height:80vh;overflow:auto}#voz-personal [hidden]{display:none!important}#voz-personal audio{width:100%;min-height:44px}#voz-personal a.f-btn{display:block;text-align:center}';
document.head.append(estilo);
const item=id=>ventana.querySelector('#voz-'+id);
const indicar=texto=>{item('estado').textContent=texto;};
const segundos=t=>t.toLocaleString('es-ES',{maximumFractionDigits:2})+' s';
let revision=0, contexto=null, origen=null, borrador=null, tomas=[], enlace=null, activa=false, guardando=false;

function pintar() {
    item('borrador').hidden=!borrador;
    item('borrador').textContent=borrador ? 'Borrador de '+borrador.recorrido+' · capítulo '+borrador.capitulo+' · '+segundos(borrador.inicio_s)+' del montaje.' : '';
    item('grabar').hidden=activa || Boolean(borrador);
    item('grabar').disabled=!contexto || guardando;
    item('detener').hidden=!activa;
    item('guardar').hidden=item('descartar').hidden=!borrador;
    item('guardar').disabled=item('descartar').disabled=guardando;
    for (const id of ['lista','etiqueta','escuchar','descargar']) item(id).hidden=!tomas.length;
}
function seleccionar() {
    const audio=item('escuchar'), a=item('descargar'), toma=tomas.find(t=>t.id===item('lista').value);
    audio.pause();audio.removeAttribute('src');a.removeAttribute('href');
    if(enlace) URL.revokeObjectURL(enlace);
    enlace=toma?URL.createObjectURL(toma.blob):null;
    if(toma) {
        audio.src=a.href=enlace;
        const ext=toma.blob.type.includes('mp4')?'m4a':toma.blob.type.includes('ogg')?'ogg':'webm';
        a.download=[toma.estudio,toma.nombre,Math.round(toma.inicio_s*1000)+'ms',toma.id].join('-')+'.'+ext;
    }
    pintar();
}
async function actualizar(preferida) {
    const turno=++revision;
    try {
        const actual=await fuenteActual();
        const lista=await operar('readonly',s=>s.index('fuente').getAll(actual.clave));
        if(turno!==revision)return;
        contexto=actual;tomas=lista.sort((a,b)=>a.inicio_s-b.inicio_s || a.fecha.localeCompare(b.fecha));
        item('fuente').textContent=actual.recorrido+' · capítulo '+actual.capitulo+' · desde '+segundos(actual.capitulo_desde_s)+' del montaje';
        item('lista').replaceChildren(...tomas.map(t=>new Option((t.capitulo?'Capítulo '+t.capitulo+' · ':'')+segundos(t.inicio_s)+' – '+segundos(t.fin_s)+' · '+new Date(t.fecha).toLocaleString('es-ES'),t.id)));
        if(preferida && tomas.some(t=>t.id===preferida))item('lista').value=preferida;
        seleccionar();
    } catch(e) {
        if(turno!==revision)return;
        contexto=null;tomas=[];item('lista').replaceChildren();item('fuente').textContent=e.message;seleccionar();
    }
}
const captura=crearCapturaLocucion(video,{
    alCambiar(estado,mensaje){activa=estado!=='inactiva';indicar(mensaje);pintar();},
    alTerminar(toma){
        if(!origen)return;
        const fuente=origen;
        // pages-media expone el tiempo global. Solo se resta el inicio para los segundos del capítulo.
        if(toma.inicio_s<fuente.capitulo_desde_s || toma.fin_s>fuente.capitulo_hasta_s+0.001) {
            origen=null;indicar('El intervalo de la toma no corresponde al capítulo.');pintar();return;
        }
        borrador={...fuente,...toma,id:crypto.randomUUID(),fecha:new Date().toISOString(),
            inicio_capitulo_s:toma.inicio_s-fuente.capitulo_desde_s,fin_capitulo_s:toma.fin_s-fuente.capitulo_desde_s};
        const motivo=item('estado').textContent;
        origen=null;indicar((motivo?motivo+' ':'')+'Toma preparada a '+segundos(borrador.inicio_s)+'.');pintar();
    }
});
abrir.addEventListener('click',async evento=>{
    evento.stopImmediatePropagation();
    if(!ventana.open)ventana.showModal();
    indicar('');await actualizar();
},{capture:true});
item('grabar').onclick=async e=>{
    if(!e.isTrusted || activa || borrador || guardando || !contexto)return;
    activa=true;pintar();item('escuchar').pause();
    try {
        origen=await fuenteActual();
        if(origen.clave!==contexto.clave || origen.capitulo!==contexto.capitulo || !ventana.open)throw Error('Vuelve a seleccionar la fuente.');
        await captura.iniciar();
    } catch(error) {activa=false;origen=null;indicar(error.message);pintar();}
};
item('detener').onclick=()=>{captura.detener();video.pause();};
item('guardar').onclick=async()=>{
    if(!borrador||guardando)return;
    const toma=borrador;guardando=true;pintar();
    try {await operar('readwrite',s=>s.put(toma));borrador=null;await actualizar(toma.id);indicar('Toma guardada en este navegador.');}
    catch(e){indicar('No se pudo guardar la toma. '+e.message);}
    finally{guardando=false;pintar();}
};
item('descartar').onclick=()=>{borrador=null;indicar('Borrador descartado.');pintar();};
item('lista').onchange=seleccionar;
function salir(){
    // Cancela también una petición de permiso pendiente. El motor libera cualquier pista que llegue después.
    if(activa){captura.cancelar();activa=false;origen=null;}
    item('escuchar').pause();
}
item('cerrar').onclick=()=>{salir();ventana.close();};
ventana.addEventListener('cancel',salir);
ventana.onclose=()=>{if(!ventana.open){salir();abrir.focus();}};
video.addEventListener('loadedmetadata',()=>{if(ventana.open)actualizar();});
// Termina la toma antes de que el reproductor sustituya el capítulo por el siguiente.
video.addEventListener('ended',()=>{if(activa)captura.detener('Toma detenida al terminar el capítulo.');},true);
document.addEventListener('study-video-changed',()=>{
    revision++;contexto=null;tomas=[];seleccionar();item('lista').replaceChildren();
    item('fuente').textContent='Cargando la carretera seleccionada…';
    if(activa)captura.detener('Toma detenida al cambiar de carretera.',false);
});
window.addEventListener('pagehide',()=>{captura.cancelar();if(enlace)URL.revokeObjectURL(enlace);});
pintar();

})();
