'use strict';
(() => {
    const button = el('alauda-gemelo'), compare = el('study-compare-views'), arrange = el('study-order-views');
    const panel = document.createElement('section'), renderer = document.createElement('div');
    const header = document.createElement('header'), title = document.createElement('strong');
    const close = document.createElement('button'), note = document.createElement('p');
    panel.id = 'alauda-gemelo-panel';panel.hidden = true;
    panel.setAttribute('aria-label','Gemelo digital del recorrido');
    renderer.id = 'alauda-gemelo-vista';
    close.textContent = 'Cerrar';close.type = 'button';close.className = 'f-btn secondary';
    header.append(title,close);panel.append(header,note,renderer);el('map-wrap').append(panel);
    let corridor = null, previousBase = null;
    const player = el('video-player'), gallery = el('photo-viewer'), base = el('study-basemap');
    function setBase(value) {
        base.value = value;
        base.dispatchEvent(new Event('change'));
    }
    function updateOrder() {
        arrange.disabled = panel.hidden && player.hidden && gallery.hidden;
    }
    new MutationObserver(updateOrder).observe(player,{attributes:true,attributeFilter:['hidden']});
    new MutationObserver(updateOrder).observe(gallery,{attributes:true,attributeFilter:['hidden']});
    const sourceZ = 'IGN/CNIG · MDT5 de malla 5 m, cota interpolada del terreno natural';
    const coordSource = 'CSV de posiciones de Alauda';
    function mark(open) {
        button.setAttribute('aria-pressed',String(open));
        panel.hidden = !open;updateOrder();
        document.body.classList.toggle('alauda-gemelo-abierto',open);
        cartografia.resize();
    }
    function hide() {
        if (!panel.hidden) window.GemeloRecorridoLigero?.desmontar(renderer);
        if (previousBase && base.value === 'ortofoto') setBase(previousBase);
        previousBase = null;
        mark(false);
    }
    function points() {
        return track.puntos.map((position,i) => {
            const p = corridor.puntos[i];
            const measures=[{nombre:'Fila del proveedor',valor:i+1,unidad:'',fuente:coordSource},
                {nombre:'Distancia acumulada en planta',valor:p[2],unidad:'m',fuente:'Polilínea del CSV · ETRS89 / UTM 30N'}];
            if(Number.isFinite(position.pk)&&Number.isFinite(position.metros))
                measures.push({nombre:'PK del proveedor',valor:position.pk+position.metros/1000,unidad:'km',fuente:coordSource});
            const point={lon:position.lon,lat:position.lat,t:track.independiente ? null : i/track.fps,medidas:measures};
            if(Number.isFinite(p[3])) {point.z=p[3];point.fuenteZ=sourceZ;}
            return point;
        });
    }
    function selectRow(i) {
        if(!track || !Number.isInteger(i) || i<0 || i>=track.puntos.length)return;
        if(track.independiente){el('fila').value=i+1;el('fila').dispatchEvent(new Event('input'));}
        else seekFrame(i);
        cartografia.centrar();
    }
    function showVideo() {
        if(el('video-player').hidden)toggleStudyVideo();
    }
    function show(both) {
        if(!track||!corridor)return;
        if(page!=='recorrido')openPage('recorrido');
        if(both){
            if(base.value === 'planta' && corridor.cobertura.ortofoto){
                previousBase = base.value;
                setBase('ortofoto');
            }
            showVideo();
        }
        if(!panel.hidden)return;
        title.textContent='Gemelo digital · '+track.carretera;
        const independent=track.independiente, road=track.carretera;
        note.textContent=independent ?
            'Planta independiente · 3.502 filas de Alauda. La foto y el reloj del vídeo se consultan por separado. Cota del terreno MDT5.' :
            'Posición por fotografía · tiempo del montaje. Las cotas del MDT5 describen el terreno y pueden diferir de la calzada en puentes o túneles.';
        mark(true);
        if(!window.GemeloRecorridoLigero){note.textContent='El componente local Gemelo de recorrido no está disponible.';return;}
        const config={contenedor:renderer,titulo:road,tramos:[points()],tiempo:independent?null:frame/track.fps,
            fuente:coordSource+' · '+road+' · '+track.csv_sha256.slice(0,12), fuenteZ:sourceZ,maxSaltoS:2,
            terrenoUrl:'territorio/recursos/'+encodeURIComponent(road)+'/superficie.json',
            acciones:[{nombre:'Centrar fila en planta',fuente:coordSource,ejecutar:({indice})=>{if(track?.carretera===road)selectRow(indice);}}]};
        if(!independent)config.irA=t=>{
            if(track?.carretera!==road || !Number.isFinite(t))return;
            const f=Math.round(t*track.fps);if(f>=0&&f<track.fotogramas){showVideo();seekFrame(f);}
        };
        window.GemeloRecorridoLigero.abrir(config);
    }
    function order() {
        if (!player.hidden) resetWindow(player);
        if (!gallery.hidden) resetWindow(gallery);
        const overhead=el('cenital-viewer');
        if(overhead?._handle&&!overhead.hidden) resetWindow(overhead);
        cartografia.resize();window.dispatchEvent(new Event('resize'));
    }
    button.onclick=()=>show(false);compare.onclick=()=>{show(true);order();};arrange.onclick=order;close.onclick=hide;
    document.addEventListener('alauda-abrir-vista',hide);
    document.addEventListener('alauda-descargar-carretera',()=>{hide();corridor=null;});
    document.addEventListener('alauda-carretera',e=>{corridor=e.detail.terrain;});
    document.addEventListener('alauda-fotograma',e=>{
        if(!panel.hidden&&track&&!track.independiente)window.GemeloRecorridoLigero?.sincronizar(renderer,e.detail.frame/track.fps);
    });
    mark(false);
})();
