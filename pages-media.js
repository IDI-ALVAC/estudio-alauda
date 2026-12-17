'use strict';
window.AlaudaPages=(()=>{
    const root=new URL('./',document.currentScript.src);
    const url=p=>new URL(p,root).href;
    const manifiesto=fetch(url('media/capitulos.json')).then(async r=>{
        if(!r.ok)throw Error('Falta el índice de capítulos.');
        return (await r.json()).carreteras;
    });
    const cache=new Map();
    const tiempo=Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype,'currentTime');
    const duracion=Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype,'duration');
    const buscar=(r,t)=>r.capitulos.find(c=>t<c.fin) || r.capitulos.at(-1);
    function instalar(video,selector){
        let datos=null,cap=null,objetivo=null,reanudar=false;
        let ultimoPausado=null;
        const nativo=()=>tiempo.get.call(video);
        let solicitado=null;
        const ajustarPts=t=>{
            if(!datos || !cap || !Number.isFinite(t))return t;
            const f=Math.round(t*datos.fps);
            if(f<cap.primer_fotograma || f>=cap.primer_fotograma+cap.fotogramas)return t;
            const objetivo=f/datos.fps;
            return Math.abs(t-objetivo)<.0002?objetivo:t;
        };
        // VideoFrame informa del PTS local del capítulo. Solo vale para el recurso que se muestra.
        video.alaudaPts=local=>cap && video.currentSrc===url(cap.src) ? ajustarPts(cap.inicio+local) : NaN;
        function confirmarPausa(){
            if(!datos || !cap || !video.paused || video.seeking || video.readyState<2 ||
                typeof VideoFrame!=='function' || typeof rememberVideoPresentedFrame!=='function')return;
            const origen=cap,valor=video.currentTime;
            const fotograma=Math.min(datos.fotogramas-1,Math.floor(valor*datos.fps+1e-6));
            let quedan=4;
            function comprobar(){
                if(cap!==origen || !video.paused || video.seeking || valor!==video.currentTime ||
                    video.currentSrc!==url(origen.src))return;
                let cuadro;
                try{
                    cuadro=new VideoFrame(video);
                    const pts=video.alaudaPts(cuadro.timestamp/1e6);
                    if(Number.isFinite(pts) && Math.abs(pts-fotograma/datos.fps)<.00001){
                        if(videoOverlayTime()!==pts && rememberVideoPresentedFrame(video,pts))syncSignOverlay(pts);
                        return;
                    }
                }catch(e){if(!cuadro && e.name!=="InvalidStateError")throw e;if(cuadro)throw e;}
                finally{cuadro?.close();}
                if(--quedan)setTimeout(comprobar,40);
            }
            comprobar();
        }
        for(const ev of ['loadeddata','seeked','pause'])video.addEventListener(ev,confirmarPausa);
        const tiempoLeido=()=>{
            const valor=(cap?.inicio||0)+nativo();
            return video.paused && Number.isFinite(solicitado) && Math.abs(valor-solicitado)<.000003 ? solicitado : valor;
        };
        const inicioLocal=t=>{
            const relativo=t-cap.inicio;
            // Solo al saltar a un límite exacto. Evita la truncación de un microsegundo al restar tiempos.
            if(relativo>0 && t<cap.fin && Math.abs(t*datos.fps-Math.round(t*datos.fps))<1e-8)return relativo+.000002;
            return relativo;
        };
        function mover(t,play=!video.paused){
            if(!datos || !Number.isFinite(t))return;
            ultimoPausado=null;
            t=Math.max(0,Math.min(datos.duracion,t));
            const pieza=buscar(datos,t);solicitado=t;
            if(pieza===cap && video.readyState>=1){
                objetivo=null;tiempo.set.call(video,inicioLocal(t));
                return;
            }
            objetivo=t;reanudar=play;cap=pieza;
            selector.value=String(datos.capitulos.indexOf(cap));
            video.src=url(cap.src);
        }
        video.addEventListener('loadedmetadata',()=>{
            if(!cap || objetivo===null || video.currentSrc!==url(cap.src))return;
            const t=inicioLocal(objetivo);objetivo=null;
            if(Math.abs(nativo()-t)>.0001)tiempo.set.call(video,t);
            if(reanudar){reanudar=false;video.play().catch(()=>{});}
        });
        video.addEventListener('seeked',()=>{
            // Chromium considera terminada la pieza al buscar su última foto en pausa.
            // Guarda ese punto antes de que su control nativo rebobine al pulsar reproducir.
            ultimoPausado=datos && cap!==datos.capitulos.at(-1) && video.paused && video.ended ? nativo() : null;
        });
        video.addEventListener('play',()=>{
            const ultimo=ultimoPausado;ultimoPausado=null;
            if(ultimo!==null && nativo()<ultimo && nativo()<1/datos.fps)tiempo.set.call(video,ultimo);
        });
        video.addEventListener('ended',e=>{
            if(!datos||!cap)return;
            const sig=datos.capitulos[datos.capitulos.indexOf(cap)+1];
            if(sig){e.stopImmediatePropagation();mover(sig.inicio,true);}
        },true);
        Object.defineProperties(video,{
            currentTime:{configurable:true,get:()=>datos?(objetivo??tiempoLeido()):nativo(),set:t=>mover(t)},
            duration:{configurable:true,get:()=>datos?.duracion??duracion.get.call(video)}
        });
        if(video.requestVideoFrameCallback){
            const pedir=video.requestVideoFrameCallback.bind(video);
            video.requestVideoFrameCallback=fn=>pedir((now,meta)=>fn(now,{...meta,mediaTime:video.alaudaPts(meta.mediaTime)}));
        }
        selector.onchange=()=>{const c=datos?.capitulos[Number(selector.value)];if(c)mover(c.inicio);};
        return r=>{
            datos=r;cap=null;objetivo=null;reanudar=false;
            selector.replaceChildren(...r.capitulos.map((c,i)=>new Option((i+1)+' · '+c.inicio.toLocaleString('es-ES')+'–'+c.fin.toLocaleString('es-ES')+' s',i)));
            mover(0,false);
        };
    }
    function esperar(target,event) {
        return new Promise((ok,fail)=>{
            const timer=setTimeout(()=>end(Error('Tiempo agotado al leer el capítulo.')),20000);
            function end(err){clearTimeout(timer);target.removeEventListener(event,on);target.removeEventListener('error',bad);err?fail(err):ok();}
            const on=()=>end(),bad=()=>end(Error('No se pudo leer el capítulo de vídeo.'));
            target.addEventListener(event,on,{once:true});target.addEventListener('error',bad,{once:true});
        });
    }
    async function capturar(via,frame) {
        const r=(await manifiesto)[via];
        if(!r||!Number.isInteger(frame)||frame<0||frame>=r.fotogramas)throw Error('Fotograma fuera del montaje.');
        const key=via+'/'+frame;if(cache.has(key))return cache.get(key);
        const t=frame/r.fps,c=buscar(r,t),v=document.createElement('video');
        v.muted=true;v.preload='auto';v.playsInline=true;
        try {
            const listo=esperar(v,'loadeddata');v.src=url(c.src);await listo;
            const dest=Math.max(0,t-c.inicio+.02/r.fps);
            if(dest>.00001){const seek=esperar(v,'seeked');v.currentTime=dest;await seek;}
            const canvas=document.createElement('canvas');canvas.width=v.videoWidth;canvas.height=v.videoHeight;
            canvas.getContext('2d').drawImage(v,0,0);
            const img=canvas.toDataURL('image/jpeg',.90);
            if(cache.size>=6)cache.delete(cache.keys().next().value);
            cache.set(key,img);return img;
        } finally {v.removeAttribute('src');v.load();}
    }
    function descargar(ruta,nombre){const a=document.createElement('a');a.href=ruta;a.download=nombre;document.body.append(a);a.click();a.remove();}
    return {root,url,manifiesto,instalar,capturar,descargar};
})();
