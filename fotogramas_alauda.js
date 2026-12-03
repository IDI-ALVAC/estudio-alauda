'use strict';
(() => {
    const make = (tag,text) => {const e=document.createElement(tag);e.textContent=text;return e;};
    const setPhoto=(img,road,f)=>{
        const key=road+'/'+f;img.dataset.frame=key;
        AlaudaPages.capturar(road,f).then(src=>{if(img.dataset.frame===key)img.src=src;}).catch(()=>{if(img.dataset.frame===key)img.removeAttribute('src');});
    };
    const locationText = f => {
        const p=track.independiente ? null : track.puntos[f];
        return 'f'+f+' · '+num(f/track.fps)+' s · '+(p? p.lat.toFixed(6)+', '+p.lon.toFixed(6):'foto sin posición atribuida');
    };
    const ab=el('study-compare-points'),cards=new Map(), figures={};
    el('study-vision-body').querySelector('.estudio-sec').append(ab);ab.hidden=false;
    const previews=make('div','');previews.id='alauda-ab-fotos';ab.append(previews);
    for (const key of ['a','b']) {
        const fig=make('figure',''), img=document.createElement('img'), cap=make('figcaption','');
        img.alt='Fotografía '+key.toUpperCase();fig.append(img,cap);fig.hidden=true;previews.append(fig);figures[key]={fig,img,cap};
        el('study-set-'+key).onclick=()=>{if(!track)return; video.pause();
            if(!cards.has(track.carretera))cards.set(track.carretera,{});
            cards.get(track.carretera)[key]=frame;renderAB();};
        el('study-go-'+key).onclick=()=>{
            const f=cards.get(track?.carretera)?.[key];if(f==null)return;
            if(page!=='recorrido')openPage('recorrido');if(el('video-player').hidden)toggleStudyVideo();seekFrame(f);
        };
    }
    function renderAB() {
        const row=cards.get(track?.carretera)||{};
        for(const [key,{fig,img,cap}] of Object.entries(figures)){
            const f=row[key];fig.hidden=f==null;el('study-go-'+key).disabled=f==null;
            if(f!=null){setPhoto(img,track.carretera,f);cap.textContent=key.toUpperCase()+' · '+locationText(f);}
            else img.removeAttribute('src');
        }
        el('study-compare-status').textContent=Number.isInteger(row.a)&&Number.isInteger(row.b)?
            'Separación en el montaje: '+num(Math.abs(row.b-row.a)/track.fps)+' s.':'Fije cada instante en su fotograma.';
    }
    const panel=make('section','');panel.id='alauda-medicion-foto';panel.hidden=true;
    const bar=make('header',''), title=make('strong','Medición sobre fotograma'), close=make('button','Cerrar');
    close.type='button';close.className='f-btn secondary';bar.append(title,close);
    const caption=make('p',''), stage=make('div','');stage.className='alauda-foto-lienzo';
    const img=document.createElement('img'), canvas=document.createElement('canvas'), lens=document.createElement('canvas');
    img.alt='Fotograma panorámico seleccionado';canvas.tabIndex=0;canvas.setAttribute('aria-label','Marcar puntos sobre el fotograma');
    lens.id='alauda-lupa';lens.hidden=true;stage.append(img,canvas,lens);
    const controls=make('div',''), select=document.createElement('select'), reset=make('button','Borrar puntos'), output=make('output','');
    select.setAttribute('aria-label','Tipo de medida');select.add(new Option('Distancia en píxeles','distancia'));select.add(new Option('Área en píxeles cuadrados','area'));
    reset.className='f-btn secondary';reset.type='button';controls.append(select,reset);panel.append(bar,caption,controls,stage,output);el('map-wrap').append(panel);
    const session={lupa:lens,imagen:img,canvas,modelo:{puntos:new Map()},verVertices:{checked:false},fotograma:null,cerrado:true};
    let pins=[];
    function paint() {
        const ctx=canvas.getContext('2d');ctx.clearRect(0,0,canvas.width,canvas.height);
        if(!pins.length){output.textContent='Elija '+(select.value==='area'?'al menos tres puntos que delimiten el área.':'los dos extremos de la distancia.');return;}
        ctx.beginPath();pins.forEach(([x,y],i)=>{if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);});
        if(pins.length>=3&&select.value==='area'){ctx.closePath();ctx.fillStyle='rgba(41,166,245,.25)';ctx.fill();}
        ctx.lineWidth=Math.max(2,canvas.width/400);ctx.strokeStyle='#ffcb28';ctx.stroke();
        for(const [x,y] of pins){ctx.beginPath();ctx.arc(x,y,canvas.width/270,0,Math.PI*2);ctx.fillStyle='#ffcb28';ctx.fill();}
        if(select.value==='distancia'&&pins.length===2){
            output.textContent='Distancia en la imagen: '+num(Math.hypot(pins[1][0]-pins[0][0],pins[1][1]-pins[0][1]))+' px.';
        }else if(select.value==='area'&&pins.length>=3){
            if(!bordeMedicionSimple(pins)) {output.textContent='El contorno se cruza. Borre los puntos y marque el perímetro en orden.';return;}
            output.textContent='Área en la imagen: '+num(Math.abs(areaFirmadaMedicion(pins)))+' px².';
        }else output.textContent=pins.length+' punto(s) marcado(s).';
    }
    function clear(){pins=[];lens.hidden=true;paint();}
    function closeMeasure(){session.cerrado=true;session.fotograma=null;panel.hidden=true;img.removeAttribute('src');pins=[];}
    function measure() {
        if(!track||frame<0)return;
        if(page!=='recorrido')openPage('recorrido');
        video.pause();session.cerrado=false;session.fotograma={road:track.carretera,f:frame};panel.hidden=false;
        title.textContent='Medir sobre fotograma · '+track.carretera;caption.textContent=locationText(frame);
        canvas.hidden=true;output.textContent='Cargando fotografía…';lens.hidden=true;pins=[];
        img.onload=()=>{
            if(session.cerrado)return;
            canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;canvas.hidden=false;
            caption.textContent=locationText(session.fotograma.f)+' · Medidas en píxeles de la panorámica de consulta ('+canvas.width+' × '+canvas.height+' px). Sin calibración métrica.';
            paint();
        };
        img.onerror=()=>{if(!session.cerrado)output.textContent='No se pudo leer la fotografía local.';};
        setPhoto(img,track.carretera,frame);
    }
    canvas.onpointermove=e=>{const r=canvas.getBoundingClientRect();mostrarLupaMedicion(session,puntoEnFotograma(e,r),r);};
    canvas.onpointerleave=()=>{lens.hidden=true;};
    canvas.onclick=e=>{
        const xy=puntoEnFotograma(e,canvas.getBoundingClientRect());if(!xy)return;
        if(select.value==='distancia'&&pins.length===2)pins=[];
        pins.push([xy[0]*canvas.width,xy[1]*canvas.height]);paint();
    };
    close.onclick=closeMeasure;reset.onclick=clear;select.onchange=clear;
    for(const id of ['vp-measure-frame','study-measure-frame']){
        const b=el(id);b.removeAttribute('data-page');b.onclick=measure;
        b.title='Medir distancias o áreas en píxeles con lupa';b.textContent=id==='vp-measure-frame'?'Medir':'Medir sobre fotograma';
    }
    el('study-import-media').remove();el('video-file').remove();
    document.addEventListener('alauda-carretera',renderAB);
    document.addEventListener('alauda-descargar-carretera',closeMeasure);
    document.addEventListener('alauda-abrir-vista',closeMeasure);
})();
