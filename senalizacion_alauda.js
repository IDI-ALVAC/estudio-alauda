// Las coordenadas de las propuestas proceden de las vistas rectilíneas de la receta 2.
(() => {
    'use strict';
    const svgNS = 'http://www.w3.org/2000/svg';
    const yaw = {frente: 0, izq: -55, dcha: 55};
    const check = el('vision-layer-senales');
    const player = el('video-player');
    const inventory = document.createElement('details');
    inventory.id = 'alauda-inventario-senales';
    const list = document.createElement('select');
    list.id = 'alauda-observacion';
    list.setAttribute('aria-label', 'Observación de señalización');
    list.style.width = '100%';
    const info = node('p', '');
    info.className = 'sec-hint';
    const go = node('button', 'Ver señal en vídeo');
    go.className = 'f-btn secondary';
    go.type = 'button';
    inventory.append(node('summary', 'Inventario de señales'), info, list, go);
    el('cobertura').after(inventory);
    const plan = el('automatic-road-plan');
    plan.removeAttribute('ontoggle');
    plan.className = 'estudio-sec';
    const paintInfo = node('p', '');
    paintInfo.className = 'sec-hint';
    const paintList = document.createElement('select');
    paintList.setAttribute('aria-label', 'Fotografía de pintura cotejada');
    paintList.style.width = '100%';
    const goPaint = node('button', 'Ver pintura en vídeo');
    goPaint.className = 'f-btn secondary';
    goPaint.type = 'button';
    plan.replaceChildren(plan.querySelector('summary'), paintInfo, paintList, goPaint);
    inventory.after(plan);
    const overlay = document.createElementNS(svgNS, 'svg');
    overlay.id = 'alauda-figuras-video';
    overlay.setAttribute('viewBox', '0 0 1280 640');
    overlay.setAttribute('aria-label', 'Figuras sobre la foto presentada');
    overlay.style.cssText = 'position:absolute;pointer-events:none;z-index:3;overflow:hidden';
    player.append(overlay);
    const caption = node('div', '');
    caption.id = 'alauda-lectura-video';
    caption.style.cssText = 'position:absolute;pointer-events:none;z-index:4;color:white;background:#101820de;padding:2px 6px;font:12px Segoe UI,sans-serif;max-width:95%';
    player.append(caption);
    // Mostrar el recorte de la vista leída, incluso si la señal carece de caja.
    const detail = document.createElement('figure');
    detail.id = 'alauda-detalle-senal';
    const band = document.createElementNS(svgNS, 'svg');
    band.style.cssText = 'display:block;width:100%;height:auto;aspect-ratio:1280/557';
    band.setAttribute('role','img');
    const legend = document.createElement('figcaption');
    const enlarge = node('button','Ampliar fotografía de la señal');
    enlarge.type='button';
    enlarge.className='f-btn secondary';
    const dialog=document.createElement('dialog');
    dialog.setAttribute('aria-label','Fotografía de la señal');
    dialog.style.cssText='max-width:94vw;max-height:92vh;padding:14px;color:var(--text1);background:var(--bg0)';
    const close=node('button','Cerrar');
    close.type='button';
    close.className='f-btn secondary';
    close.onclick=()=>dialog.close();
    const enlarged=document.createElement('div');
    dialog.append(close,enlarged);
    document.body.append(dialog);
    enlarge.onclick=()=>{
        video.pause();
        const copy=band.cloneNode(true);
        copy.style.width='min(1280px,86vw,155vh)';
        copy.style.maxHeight='69vh';
        enlarged.replaceChildren(copy,node('p',legend.textContent));
        dialog.showModal();
    };
    detail.append(band,legend,enlarge);
    el('ficha').querySelector('figure').before(detail);
    let rows = [], matches = [], roadName = '', chosen = null, loadId = 0;
    let loaded;
    function sources() {
        if (!loaded) loaded = Promise.all(['senales/INVENTARIO.json', 'senales/REVISION_OPTICA.json',
            'contraste-marcas/COTEJO-V2.json'].map(async name => {
            const response = await fetch('analisis/' + name);
            if (!response.ok) throw Error(name + ' · HTTP ' + response.status);
            return response.json();
        })).catch(error => { loaded = null; throw error; });
        return loaded;
    }
    function position() {
        const w = video.clientWidth, h = video.clientHeight;
        const width = Math.min(w, h * 2), height = width / 2;
        const left = video.offsetLeft + (w - width) / 2, top = video.offsetTop + (h - height) / 2;
        Object.assign(overlay.style, {left:left+'px', top:top+'px', width:width+'px', height:height+'px'});
        Object.assign(caption.style, {left:(left+4)+'px', top:(top+4)+'px'});
    }
    new ResizeObserver(position).observe(video);
    function svg(tag, attrs, parent) {
        const item = document.createElementNS(svgNS, tag);
        for (const [k,v] of Object.entries(attrs)) item.setAttribute(k, v);
        parent.append(item);
        return item;
    }
    // Mismo pinhole que comun/imagen_360.py: ancho 1920, alto 1440, f=960, pitch=0.
    // El montaje conserva la panorámica equirectangular completa en proporción 2:1.
    function toPano(x, y, view) {
        const X = (x*1920-959.5)/960, Y = (y*1440-719.5)/960;
        const lon = Math.atan(X) + yaw[view]*Math.PI/180;
        return [1280*(.5+lon/(2*Math.PI)), 640*(.5+Math.atan2(Y, Math.hypot(X,1))/Math.PI)];
    }
    function path(ring, view) {
        // Curvar también las aristas largas en la proyección equirectangular.
        const points = [];
        for (let i=0; i<ring.length; i++) {
            const [x,y]=ring[i], [u,v]=ring[(i+1)%ring.length];
            const n = Math.max(1, Math.ceil(Math.hypot(u-x,v-y)*24));
            for(let k=0;k<n;k++) points.push(toPano(x+(u-x)*k/n, y+(v-y)*k/n, view));
        }
        return 'M'+points.map(p=>p.map(x=>x.toFixed(2)).join(' ')).join('L')+'Z';
    }
    function box(x0,y0,x1,y1) { return [[x0,y0],[x1,y0],[x1,y1],[x0,y1]]; }
    function drawOutline(ring, view, category, attrs) {
        return svg('path', {d:path(ring,view),fill:'none',stroke:colors[categories.indexOf(category)],
            'stroke-width':1.6,'vector-effect':'non-scaling-stroke','data-categoria':category,...attrs}, overlay);
    }
    function render() {
        overlay.replaceChildren();
        caption.textContent = '';
        caption.hidden = true;
        detail.hidden = true;
        if (!track || !results || video.seeking || video.readyState < 2) return;
        for (const row of byFrame.get(frame)||[]) {
            if (!enabled.has(row.category) || row.source!=='Detección automática' || !(row.view in yaw)) continue;
            for (const shape of row.shapes) {
                drawOutline(box(...shape.caja_xyxyn),row.view,row.category,{'data-figura':'caja'});
                const rings = [...shape.componentes_xyn||[], ...shape.huecos_xyn||[]].filter(r=>r.length>=3);
                if(rings.length) svg('path', {d:rings.map(r=>path(r,row.view)).join(' '),
                    'data-categoria':row.category,'data-figura':'contorno',fill:colors[categories.indexOf(row.category)],
                    'fill-opacity':.4,'fill-rule':'evenodd',stroke:colors[categories.indexOf(row.category)],
                    'stroke-width':1,'vector-effect':'non-scaling-stroke'}, overlay);
            }
        }
        if (!check.checked || track.carretera!==roadName) return;
        const atFrame=rows.filter(r=>r.fotograma===frame);
        if(!atFrame.length) return;
        const current=atFrame.includes(chosen)?chosen:atFrame[0];
        list.value=String(rows.indexOf(current));
        caption.textContent = 'Señalización · f'+frame+' · '+(views[current.vista]||current.vista)+' · '+current.descripcion;
        caption.hidden = false;
        for (const row of atFrame) for (const b of row.cajas) {
            const [x,y,w,h]=b.bbox;
            const elem=drawOutline(box(x,y,x+w,y+h),b.vista,'Señalización',{'data-figura':'caja',
                'data-candidato':b.id, 'data-adjudicacion':b.resultado});
            if(b.resultado==='parcial') elem.setAttribute('stroke-dasharray','3 2');
        }
        const group=currentGroup();
        if(!group || group.image!=='analisis/senales/'+current.evidencia) return;
        detail.hidden = false;
        band.replaceChildren();
        const index=['frente','izq','dcha'].indexOf(current.vista);
        band.setAttribute('viewBox','0 '+(557*index)+' 1280 557');
        band.setAttribute('aria-label',current.descripcion);
        svg('image',{href:'analisis/senales/'+current.evidencia,x:0,y:0,width:1280,height:1671},band);
        const b=current.cajas[0];
        if(b){
            // Franja real de la plancha: píxeles y 173..1007 de 1440, reescalados a 557.
            const [x,y,w,h]=b.bbox;
            const bx=x*1280, by=(y*1440-173)*557/835, bw=w*1280, bh=h*1440*557/835;
            const zoomWidth=Math.min(1280,Math.max(180,bw*5,bh*5*1280/557));
            const zoomHeight=zoomWidth*557/1280;
            const left=Math.max(0,Math.min(1280-zoomWidth,bx+bw/2-zoomWidth/2));
            const top=Math.max(0,Math.min(557-zoomHeight,by+bh/2-zoomHeight/2));
            band.setAttribute('viewBox',[left,557*index+top,zoomWidth,zoomHeight].join(' '));
            svg('rect',{x:bx,y:557*index+by,width:bw,height:bh,fill:'none',stroke:'#ffcf28',
                'stroke-width':1.4,'vector-effect':'non-scaling-stroke','data-candidato':b.id},band);
        }
        legend.textContent='Vista '+(views[current.vista]||current.vista)+' · '+current.descripcion+' '+
            (b?b.id+' · '+b.nota:'Observación visual sin caja acreditada.');
    }
    function schedule(){queueMicrotask(render);}
    function showFrame(f, category){
        if(!track || !results || track.carretera!==roadName) return;
        if(page!=='recorrido') openPage('recorrido');
        if(player.hidden) toggleStudyVideo();
        const input = el('vision-layer-'+category);
        if(!input.checked) input.click();
        seekFrame(f);
    }
    go.onclick=()=>{
        chosen=rows[Number(list.value)];
        if(!chosen) return;
        showFrame(chosen.fotograma,'senales');
        const i=groups.findIndex(g=>g.image==='analisis/senales/'+chosen.evidencia);
        if(i>=0){el('vista').selectedIndex=i;drawImage();}
        render();
    };
    goPaint.onclick=()=>{
        const selected=matches[Number(paintList.value)];
        if(!selected) return;
        showFrame(selected.fotograma,'marcas_viales');
        const i=groups.findIndex(g=>g.view==='frente' && g.rows.some(r=>r.category==='Marcas Viales' && r.source==='Detección automática'));
        if(i>=0){el('vista').selectedIndex=i;drawImage();}
        render();
    };
    async function road(){
        const id=++loadId;
        rows=[]; matches=[]; chosen=null; roadName=track?.carretera||'';
        list.replaceChildren();paintList.replaceChildren();
        go.disabled=goPaint.disabled=true;
        info.textContent=paintInfo.textContent='Cargando evidencias…';
        render();
        try {
            const [inventoryData, optical, paint]=await sources();
            if(id!==loadId || track?.carretera!==roadName) return;
            const coverage=results.signal_review;
            const evidence=results.entries.filter(r=>r.category==='Señalización'&&r.source==='Inventario visual');
            rows=inventoryData.items.filter(r=>r.carretera===roadName && r.estado==='verificado_visual').map(r=>{
                if(!evidence.some(e=>e.frame===r.fotograma && e.note===r.descripcion && e.image==='analisis/senales/'+r.evidencia) || !(r.vista in yaw)) throw Error('Fotografía de señalización ajena al índice.');
                const boxes=optical.cajas.filter(b=>r.candidatos.includes(b.id) && b.carretera===roadName && b.fotograma===r.fotograma &&
                    b.vista===r.vista && ['correcta','parcial'].includes(b.resultado));
                return {...r,cajas:boxes};
            });
            if(rows.length!==coverage.observaciones_visuales) throw Error('La cobertura difiere del inventario.');
            list.replaceChildren(...rows.map((r,i)=>new Option('f'+r.fotograma+' · '+r.segundos_montaje+' s · '+r.descripcion,i)));
            go.disabled=!rows.length;
            info.textContent=rows.length+' observaciones en '+coverage.fotogramas_revisados+' fotografías revisadas de '+coverage.fotogramas_totales+
                '. Cada observación corresponde a una foto. El seguimiento entre fotos y la posición física de las señales carecen de contraste.';
            matches=paint.fotogramas.filter(r=>r.carretera===roadName && r.estado==='cotejado');
            paintList.replaceChildren(...matches.map((r,i)=>new Option('f'+r.fotograma+' · '+r.aciertos.length+'/'+r.anclas_x.length+
                ' cruces · '+r.omisiones_x.length+' omisiones · '+r.cruces_sin_pareja.length+' falsos',i)));
            goPaint.disabled=!matches.length;
            paintInfo.textContent='Pintura cotejada en la fila '+paint.fila+' de la vista frontal de '+paint.vista_px.join(' × ')+
                ' px. La muestra carece de un inventario de carriles y de anchuras de arcén por calzada.';
            render();
        } catch(e) { if(id===loadId) info.textContent=paintInfo.textContent='No se pudo contrastar la fuente. '+e.message; }
    }
    document.addEventListener('alauda-carretera',road);
    document.addEventListener('alauda-fotograma',schedule);
    el('vision-layers').addEventListener('change',schedule);
    el('vista').addEventListener('change',schedule);
    video.addEventListener('seeking',schedule);
    video.addEventListener('seeked',schedule);
    video.addEventListener('loadeddata',schedule);
    video.addEventListener('emptied',render);
    if(track && results) road();
})();
