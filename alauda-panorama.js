'use strict';
// Proyección rectilínea de la panorámica equirectangular entregada por Alauda.
(() => {
    const el=id=>document.getElementById(id);
    const panel=el('photo-viewer'), pane=el('pv-pano'), viewport=document.createElement('canvas');
    const caption=el('pv-readout'), position=el('pv-pos');
    const [prev,next]=el('pv-nav').querySelectorAll('button');
    viewport.tabIndex=0;
    viewport.style.cssText='display:block;width:100%;height:100%;touch-action:none;cursor:grab';
    viewport.setAttribute('aria-label','Panorámica. Arrastre o use las flechas para girar y la rueda o las teclas más y menos para ampliar.');
    pane.append(viewport);

    let active=false, source=null, serial=0, photo=0, yaw=0, pitch=0, fov=90, pointer=null, animation=0;
    const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
    const radians=Math.PI/180;
    function render() {
        animation=0;
        if(!active || !source)return;
        const w=Math.min(800,Math.max(1,pane.clientWidth));
        const h=Math.min(600, Math.max(1,Math.round(w*pane.clientHeight/Math.max(1,pane.clientWidth))));
        if(viewport.width!==w || viewport.height!==h){viewport.width=w;viewport.height=h;}
        const context=viewport.getContext('2d'), pixels=context.createImageData(w,h);
        const dst=new Uint32Array(pixels.data.buffer), src=new Uint32Array(source.data.buffer);
        const focal=(w/2)/Math.tan(fov*radians/2);
        const cp=Math.cos(pitch*radians),sp=Math.sin(pitch*radians),angle=yaw*radians;
        for(let y=0;y<h;y++){
            const up=(h/2-y-0.5)/focal,vertical=up*cp+sp,forward=cp-up*sp;
            for(let x=0;x<w;x++){
                const right=(x+0.5-w/2)/focal;
                const lon=angle+Math.atan2(right,forward);
                const u=((Math.floor((lon/(2*Math.PI)+0.5)*source.width)%source.width)+source.width)%source.width;
                const lat=Math.atan2(vertical,Math.hypot(right,forward));
                const v=clamp(Math.floor((0.5-lat/Math.PI)*source.height),0,source.height-1);
                dst[y*w+x]=src[v*source.width+u];
            }
        }
        context.putImageData(pixels,0,0);
        caption.textContent='Giro '+Math.round(yaw)+'° · inclinación '+Math.round(pitch)+'° · campo '+Math.round(fov)+'°';
        viewport.dataset.foto=String(photo);
    }
    function refresh() {if(active&&!animation)animation=requestAnimationFrame(render);}
    function turn(dx,dy,zoom=0){
        yaw=((yaw+dx+180)%360+360)%360-180;
        pitch=clamp(pitch+dy,-85,85);fov=clamp(fov+zoom,35,115);refresh();
    }
    viewport.onpointerdown=e=>{
        pointer=[e.clientX,e.clientY];viewport.setPointerCapture(e.pointerId);viewport.focus();
    };
    viewport.onpointermove=e=>{
        if(!pointer)return;
        const factor=fov/Math.max(1,viewport.clientWidth);
        turn((pointer[0]-e.clientX)*factor,(e.clientY-pointer[1])*factor);
        pointer=[e.clientX,e.clientY];
    };
    viewport.onlostpointercapture=()=>{pointer=null;};
    viewport.addEventListener('wheel',e=>{e.preventDefault();turn(0,0,Math.sign(e.deltaY)*8);},{passive:false});
    viewport.onkeydown=e=>{
        const step={ArrowLeft:[-10,0],ArrowRight:[10,0],ArrowUp:[0,8],ArrowDown:[0,-8],
            '+':[0,0,-8],'=':[0,0,-8],'-':[0,0,8]}[e.key];
        if(step){e.preventDefault();e.stopPropagation();turn(...step);}
    };
    new ResizeObserver(refresh).observe(pane);
    function close(){
        active=false;serial++;source=null;pointer=null;panel.style.display='none';pane.style.display='none';
        el('pv-img').style.display='block';prev.onclick=()=>stepPhoto(-1);next.onclick=()=>stepPhoto(1);panel._onClose=closePhotoView;
        viewport.getContext('2d').clearRect(0,0,viewport.width,viewport.height);
        if(animation)cancelAnimationFrame(animation);animation=0;delete viewport.dataset.foto;
    }
    async function open(f) {
        const track=AlaudaPrograma.ficha;
        if(!track||!Number.isInteger(f)||f<0||f>=track.fotogramas)return;
        if(!active){yaw=pitch=0;fov=90;}
        active=true;source=null;photo=f;const generation=++serial;
        VIDEO.el.pause();seekStudyVideo(f/track.fps);
        prev.onclick=()=>open(photo-1);next.onclick=()=>open(photo+1);panel._onClose=close;el('pv-img').style.display='none';
        el('pv-title').textContent=track.road+' · Vista 360°';
        const suffix=!track.sincronizado?' · foto sin posición atribuida':' · posición de Alauda';
        position.textContent=(f+1)+' / '+track.fotogramas+' · f'+f+suffix;
        prev.disabled=f===0;next.disabled=f+1===track.fotogramas;
        panel.hidden=false;panel.style.display='flex';pane.style.display='block';
        caption.textContent='Cargando foto…';delete viewport.dataset.foto;
        viewport.getContext('2d').clearRect(0,0,viewport.width,viewport.height);
        const img=new Image();
        try {
            img.src=await AlaudaPages.capturar(track.road,f);
            await img.decode();if(generation!==serial)return;
            if(img.naturalWidth!==2*img.naturalHeight)throw Error('La imagen carece de proyección 2:1.');
            const buffer=document.createElement('canvas');buffer.width=img.naturalWidth;buffer.height=img.naturalHeight;
            const ctx=buffer.getContext('2d');ctx.drawImage(img,0,0);source=ctx.getImageData(0,0,buffer.width,buffer.height);
            refresh();
        }catch(e){if(serial===generation)caption.textContent='No se pudo abrir la panorámica. '+e.message;}
    }
    document.addEventListener('study-video-changed',()=>{if(active)close();});
    const boton=document.createElement('button');
    boton.type='button';boton.className='f-btn secondary';boton.id='alauda-foto-360';
    boton.textContent='Explorar fotografía 360° en este instante';
    boton.onclick=()=>{
        const f=AlaudaPrograma.ficha;
        if(!f)return;
        el('study-vision-details').close();
        open(Math.max(0,Math.min(f.fotogramas-1,Math.floor(VIDEO.el.currentTime*f.fps+1e-8))));
    };
    el('study-review').append(boton);
})();
