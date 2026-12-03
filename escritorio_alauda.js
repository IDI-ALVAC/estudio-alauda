'use strict';
// Adaptación de los controles del escritorio local a las fuentes de las tres vías.
(() => {
    const id = name => document.getElementById(name);
    const one = (selector, root=document) => root.querySelector(selector);
    const all = (selector, root=document) => [...root.querySelectorAll(selector)];
    const roads = ['M-612', 'N-630', 'CU-V-3321'];
    const types = ['Firmes', 'Señalización', 'Marcas Viales', 'Contención y balizamiento'];
    const deepLink = new URLSearchParams(location.search);
    let activeTab = 'video', selectionTitle = '';
    let firstLoad = true, toastTimer;
    const make = (tag, text, cls) => {
        const n = document.createElement(tag);
        n.textContent = text;
        if (cls) n.className = cls;
        return n;
    };
    function action(text, fn, cls='f-btn secondary') {
        const b = make('button', text, cls);
        b.type = 'button';
        b.onclick = fn;
        return b;
    }
    function toast(text) {
        const box = id('toast');
        box.textContent = text;
        box.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => box.classList.remove('show'), 6000);
    }
    function tab(name) {
        if (page !== 'recorrido' && track) openPage('recorrido');
        for (const b of all('#navegacion [data-tab]')) {
            const active = name === b.dataset.tab;
            b.classList.toggle('active', active);
            b.setAttribute('aria-pressed', String(active));
        }
        all('#sidebar .tab-pane').forEach(p => p.classList.toggle('active', p.id === 'tab-'+name));
        if (id('sidebar').classList.contains('collapsed')) toggleSidebar();
        activeTab = name;
        if (name === 'pk' && track) updatePk();
        if (name === 'plugins' && track) plugins();
        cartografia.resize();
    }
    function toggleSidebar() {
        const closed = id('sidebar').classList.toggle('collapsed');
        id('tb-sidebar').setAttribute('aria-expanded', String(!closed));
        setTimeout(() => cartografia.resize(), 280);
    }
    function showResults(show) {
        id('results-panel').classList.toggle('open', show);
        id('tb-results').setAttribute('aria-expanded', String(show));
        setTimeout(() => cartografia.resize(), 280);
    }
    function place(i) {
        if (!track || !Number.isInteger(i) || i < 0 || i >= track.puntos.length) return;
        if (page !== 'recorrido') openPage('recorrido');
        if (track.independiente) {
            el('fila').value = i+1;
            el('fila').dispatchEvent(new Event('input'));
        } else seekFrame(i);
        cartografia.centrar();
    }
    function showPhoto(f) {
        if (page !== 'recorrido') openPage('recorrido');
        seekFrame(f);
        el('video-player').hidden = false;
        el('ver-video').textContent = 'Ocultar vídeo';
    }
    function listings(rows, title, offset=0) {
        selectionTitle = title;
        const box = id('results-list');
        box.replaceChildren(make('p', title, 'sec-hint'));
        for (const item of rows.slice(offset,offset+30)) box.append(action(item.text, item.go));
        if (!rows.length) box.append(make('p','Sin resultados para esta consulta.', 'sec-hint'));
        if (offset > 0) box.append(action('Anteriores', () => listings(rows,title,Math.max(0,offset-30))));
        if (offset+30 < rows.length) box.append(action('Siguientes', () => listings(rows,title,offset+30)));
        id('results-count').textContent = rows.length;
        id('results-count').style.display = rows.length ? '' : 'none';
        id('rp-stats').style.display = 'none';
    }
    function pkText(p) {
        if (p.pk == null || p.metros == null) return 'PK sin acreditar';
        return 'PK '+p.pk+'+'+p.metros.toFixed(2).padStart(6,'0').replace('.',',');
    }
    function station(i) {
        const p = track.puntos[i];
        return {text:'Fila '+(i+1)+' · '+pkText(p)+' · '+p.lat.toFixed(6)+', '+p.lon.toFixed(6),go:() => place(i)};
    }
    function rowsFor(entries) {
        return entries.map(item => ({
            text:'f'+item.frame+' · '+item.category+' · '+(item.note || item.shapes.map(s => s.etiqueta || s.clase).join(', ')),
            go:() => showPhoto(item.frame)
        }));
    }
    function toggleResults() {
        const show = !id('results-panel').classList.contains('open');
        if (show && !selectionTitle && results) listings(rowsFor(results.entries),'Inventario y detecciones de '+track.carretera);
        showResults(show);
    }
    function coords(i) {
        if (!track?.puntos[i]) return;
        const p = track.puntos[i];
        id('gps-lon').value = p.lon.toFixed(8); id('gps-lat').value = p.lat.toFixed(8);
    }
    function updatePk() {
        id('pk-carretera').value = track.carretera;
        const present = track.puntos.some(p => p.pk != null && p.metros != null);
        id('pk-valor').disabled = id('pk-lookup-button').disabled = !present;
        id('pk-lookup-feedback').textContent = !present ? 'El proveedor no aportó PK para '+track.carretera+'.' :
            track.independiente ? 'El PK selecciona una fila de la planta independiente.' : '';
        coords(track.independiente ? el('fila').valueAsNumber-1 : frame);
    }
    function findPk(e) {
        e?.preventDefault();
        if (!track) return;
        const raw = id('pk-valor').value.trim().replace(',','.');
        const match = /^(\d+)(?:\+(\d{1,3}(?:\.\d+)?)|(\.\d+))?$/.exec(raw);
        const val = match ? Number(match[1])+Number(match[2] ? Number(match[2])/1000 : match[3] || 0) : NaN;
        const candidates = track.puntos.map((p,i) => ({i,pk:p.pk == null || p.metros == null ? null : p.pk+p.metros/1000})).filter(p => p.pk != null);
        const values = candidates.map(p => p.pk);
        if (!Number.isFinite(val) || val < Math.min(...values) || val > Math.max(...values)) {
            id('pk-lookup-feedback').textContent = 'Introduzca un PK dentro del tramo acreditado.';
            return;
        }
        const nearest = candidates.reduce((a,b) => Math.abs(a.pk-val) <= Math.abs(b.pk-val) ? a : b);
        place(nearest.i);
        id('pk-lookup-feedback').textContent = station(nearest.i).text;
    }
    function coordsPk() {
        if (!track) return;
        const lon=id('gps-lon').valueAsNumber, lat=id('gps-lat').valueAsNumber;
        const out=id('pk-result');out.style.display='block';
        if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lat)>90 || Math.abs(lon)>180) {
            out.textContent='Introduzca coordenadas válidas.';return;
        }
        let nearest=-1, distance=Infinity;
        // Distancia local al punto de cámara, suficiente para buscar la fila de la traza.
        track.puntos.forEach((p,i) => {
            const d = Math.hypot((p.lon-lon)*Math.cos(lat*Math.PI/180),p.lat-lat)*111195;
            if (d < distance) {distance=d;nearest=i;}
        });
        if (distance>150) {out.textContent='La coordenada queda a más de 150 m de las posiciones del corredor.';return;}
        place(nearest);
        out.textContent=station(nearest).text+' · Separación aproximada '+distance.toFixed(1)+' m.';
    }
    function search() {
        const input=id('search-input').value.trim(), q=input.toUpperCase(), box=id('search-results');
        box.replaceChildren();box.style.display='block';
        const roadHits=roads.filter(r=>r.includes(q));
        roadHits.forEach(r=>box.append(action(r,()=>{el('carretera').value=r;loadRoad(r);box.style.display='none';tab('video');})));
        const f=/^(?:F|FOTO(?:GRAMA)?\s*)(\d+)$/i.exec(q);
        if (track && f && +f[1]<track.fotogramas) box.append(action('Fotograma '+f[1]+' · '+track.carretera,()=>{showPhoto(+f[1]);box.style.display='none';}));
        const pk=/^(?:PK\s*)?(\d+\+\d+(?:[.,]\d+)?)$/i.exec(q);
        if (pk && track) box.append(action('Buscar PK '+pk[1],()=>{tab('pk');id('pk-valor').value=pk[1];findPk();box.style.display='none';}));
        if (!box.childNodes.length) box.append(make('div','Sin coincidencias en las tres carreteras.','sec-hint'));
    }
    function filters() {
        const chosen = all('#tab-filter .f-chip.active').map(c=>c.textContent);
        const query = id('f-inv-tipo').value.trim().toLocaleLowerCase('es');
        const low = id('f-acc-pk-ini').valueAsNumber, high=id('f-acc-pk-fin').valueAsNumber;
        const hits = (results?.entries || []).filter(r => chosen.includes(r.category)
            && (!Number.isFinite(low)||r.frame>=low) && (!Number.isFinite(high)||r.frame<=high)
            && (!query || [r.note,r.category,r.source,...r.shapes.map(s=>s.etiqueta || s.clase)].join(' ').toLocaleLowerCase('es').includes(query)));
        listings(rowsFor(hits),'Resultados filtrados de '+track.carretera);
        id('active-filters').replaceChildren(action('Filtro · '+hits.length+' registros ×', resetFilters,'f-chip active'));
        showResults(true);
    }
    function resetFilters() {
        id('f-acc-pk-ini').value=id('f-acc-pk-fin').value=id('f-inv-tipo').value='';
        all('#tab-filter .f-chip').forEach(c=>c.classList.add('active'));
        id('active-filters').replaceChildren();
        if (results) listings(rowsFor(results.entries),'Inventario y detecciones de '+track.carretera);
    }
    function initFilters() {
        const blocks=all('#filter-pane .filter-block');
        const labels=all('.f-label',blocks[0]);
        one('.filter-block-hdr',blocks[0]).lastChild.textContent=' Cobertura del montaje';
        labels[0].hidden=true;one('.f-row',blocks[0]).hidden=true;one('.f-row',blocks[0]).style.display='none';
        labels[1].textContent='Categorías';labels[3].textContent='Rango de fotogramas';
        id('f-acc-pk-ini').placeholder='Desde';id('f-acc-pk-fin').placeholder='Hasta';
        all('.f-chip',blocks[0]).forEach((c,i)=>{c.textContent=types[i];c.onclick=()=>c.classList.toggle('active');});
        id('f-acc-carretera').replaceChildren(...roads.map(r=>new Option(r,r)));
        id('f-acc-carretera').onchange=e=>{el('carretera').value=e.target.value;loadRoad(e.target.value);};
        const invLabels=all('.f-label',blocks[1]);
        invLabels[0].hidden=true;one('.f-check-group',blocks[1]).style.display='none';
        invLabels[1].textContent='Clase, fuente u observación';id('f-inv-tipo').placeholder='Ej. barrera, M2';
        all('#filter-pane .f-btn').forEach(b=>b.onclick=b.classList.contains('secondary')?resetFilters:filters);
    }
    function applyBg(value) {
        cartografia.fondo(value);
        all('#basemap-gallery [data-base]').forEach(n=>n.classList.toggle('active',n.dataset.base===value));
        id('study-basemap').value=value;statusBar();
    }
    function initLayers() {
        const group=id('litem-trazado').closest('.lgroup');
        const tree=id('layer-tree'), top=tree.firstElementChild;
        all('.litem',group).filter(n=>n.id!=='litem-trazado').forEach(n=>n.remove());
        tree.replaceChildren(top,group);
        one('label',id('litem-trazado')).textContent='Trazado del proveedor';
        const range=one('input[type=range]',group);
        range.oninput=()=>{cartografia.opacidadTrazado(Number(range.value)/100);range.nextElementSibling.textContent=range.value+'%';};
        id('chk-trazado').onchange=e=>{cartografia.capaTrazado(e.target.checked);statusBar();};
        const header=one('.lgroup-hdr',group);
        header.onclick=()=>{const closed=header.classList.toggle('collapsed');header.nextElementSibling.classList.toggle('collapsed',closed);};
        all('button',top).forEach((b,i)=>b.onclick=()=>{header.classList.toggle('collapsed',!!i);header.nextElementSibling.classList.toggle('collapsed',!!i);});
        const tiles=all('.bm-thumb');
        tiles.forEach((n,i)=>{
            if(i===3){n.remove();return;}
            const [value,name]=[['mapa','Mapa IGN'],['ortofoto','Ortofoto PNOA'],['planta','Planta de Alauda']][i];
            n.dataset.base=value;n.title=name;one('.bm-label',n).textContent=name;
            n.querySelector('img')?.remove();one('.bm-placeholder',n).textContent=['IGN','PNOA','CSV'][i];
            n.setAttribute('role','button');n.tabIndex=0;n.onclick=()=>applyBg(value);
            n.onkeydown=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();n.click();}};
        });
        id('study-basemap').onchange=e=>applyBg(e.target.value);
        id('coex-refresh').textContent='Actualizar recorrido';
        id('coex-refresh').onclick=()=>{if(track)loadRoad(track.carretera);};
        id('coex-status').previousElementSibling.textContent='Datos de Alauda';
    }
    function plugins() {
        const panel=id('plugins-list');
        panel.replaceChildren();
        [['Etiquetador de fotografías','edicion'],['Cartografía PNOA y medición','territorio'],['Informe y exportaciones','informe']].forEach(([name,p])=>
            panel.append(action(name,()=>openPage(p))));
        panel.append(action('Consultar fotografía 360° del recorrido',()=>{
            openPage('recorrido');
            window.abrirPanoramaAlauda(frame);
        }));
        id('plugins-refresh').previousElementSibling.textContent='Herramientas del recorrido seleccionado.';
        for(const [name,value] of Object.entries({luzGis:'disponible',luzInformes:'disponibles',luzIa:'sin activar',luzWhisper:'montajes sin audio',luzGemelo:'gemelo del recorrido y terreno MDT5'}))
            one('b',id(name)).textContent=value;
    }
    function save(format,body){
        if(!track)return;
        const path=format==='png'?'data:image/png;base64,'+body.imagen:'capas/'+track.carretera+'/inventario.'+format;
        AlaudaPages.descargar(path,track.carretera+'-'+(format==='png'?'mapa':'inventario')+'.'+format);
        toast('Descarga preparada · '+track.carretera);
    }
    function png() {
        const map=cartografia.map;
        map.once('rendercomplete',()=>{
            const [w,h]=map.getSize(), out=document.createElement('canvas');
            out.width=w;out.height=h;
            const ctx=out.getContext('2d');
            ctx.fillStyle='#e7eef4';ctx.fillRect(0,0,w,h);
            map.getViewport().querySelectorAll('.ol-layer canvas').forEach(layer=>{
                if(!layer.width)return;
                const matrix=new DOMMatrix(getComputedStyle(layer).transform);
                ctx.setTransform(matrix);ctx.globalAlpha=Number(getComputedStyle(layer.parentElement).opacity);
                ctx.drawImage(layer,0,0);
            });
            ctx.resetTransform();ctx.globalAlpha=1;
            ctx.font='13px Segoe UI';ctx.fillStyle='#fff';ctx.fillRect(0,h-24,w,24);ctx.fillStyle='#173647';
            ctx.fillText(track.carretera+' · Alauda · IGN/CNIG · ETRS89 / UTM 30N',8,h-7);
            save('png',{imagen:out.toDataURL('image/png').split(',')[1]});
        });
        map.renderSync();
    }
    function activate(mode) {
        if(page!=='recorrido')openPage('recorrido');
        cartografia.herramienta(mode);
        const names={identify:'identify',dist:'measureDist',area:'measureArea','select-box':'selectBox'};
        for(const [suffix,tool] of Object.entries(names))for(const prefix of ['btn-','tb-'])id(prefix+suffix)?.classList.toggle('active',mode===tool);
    }
    function statusBar() {
        const v=cartografia.map.getView(),res=v.getResolution();
        id('sb-zoom').textContent=Number(v.getZoom()).toFixed(1);
        id('sb-scale').textContent=Math.round(res*96/.0254).toLocaleString('es-ES');
        id('sb-layers').textContent=Number(id('study-basemap').value!=='planta')+Number(id('chk-trazado').checked);
        const notices={planta:'Planta de Alauda',mapa:'Mapa IGN · IGN/CNIG',ortofoto:'Ortofoto PNOA · IGN/CNIG'};
        id('status-right').textContent=notices[id('study-basemap').value] || 'Planta de Alauda';
    }
    function openPano() {
        if(!track)return;
        tab('video');window.abrirPanoramaAlauda(Math.max(0,frame));
    }
    function configureButtons() {
        const routes={
            openStreetView:openPano, geolocate:()=>cartografia.centrar(), zoomToSpain:()=>cartografia.encuadrar(),
            zoomToExtent:()=>cartografia.encuadrar(), exportPNG:png, exportCSV:()=>save('csv'), exportGeoJSON:()=>save('geojson'),
            clearMeasure:()=>{cartografia.borrarMedidas();toast('Mediciones borradas.');},
            copyLink: async()=>{try{const u=new URL(location.href);u.searchParams.set('carretera',track.carretera);
                u.searchParams.set('foto',frame);if(track.independiente)u.searchParams.set('fila',el('fila').value);
                await navigator.clipboard.writeText(u.href);toast('Enlace copiado para esta sesión.');}catch{toast('El portapapeles no está disponible.');}},
            toggleFullscreen:()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen(),
            toggleResults, toggleSidebar, coordsToPK:coordsPk, loadPluginsTab:plugins, geocode:search
        };
        for(const node of all('#tools-pane button, #map-toolbar button, #results-panel button, #plugins-refresh, #search-btn, #pk-pane button')) {
            const code=node.getAttribute('onclick') || '';
            const mode=/activateTool\('([^']+)'\)/.exec(code);
            const name=code.split('(')[0];
            if(mode)node.onclick=()=>activate(mode[1]);else if(routes[name])node.onclick=routes[name];
            if(name==='openStreetView'){node.title='Ver panorámica del recorrido';node.setAttribute('aria-label',node.title);one('.tb-text',node).textContent=' Vista 360°';}
            if(name==='geolocate'){node.title='Centrar la posición actual del recorrido';if(node.closest('#tools-pane'))node.childNodes[2] && (node.childNodes[2].textContent=' Posición del recorrido ');}
            if(name==='zoomToSpain')node.innerHTML='<i class="fa-solid fa-maximize"></i> Ver recorrido completo';
        }
        // Algunas funciones del reproductor pueden haber sustituido los onclick originales.
        id('tb-sidebar').onclick=toggleSidebar;id('tb-results').onclick=toggleResults;
        id('pk-carretera').replaceChildren(...roads.map(r=>new Option(r,r)));
        id('pk-carretera').onchange=e=>{el('carretera').value=e.target.value;loadRoad(e.target.value);};
        one('#pk-pane form').onsubmit=findPk;
        id('search-input').placeholder='Buscar carretera, PK o fotograma…';
        id('search-input').onkeydown=e=>{if(e.key==='Enter')search();if(e.key==='Escape')id('search-results').style.display='none';};
        all('#navegacion [data-tab]').forEach(b=>b.onclick=()=>tab(b.dataset.tab));
    }
    function bindMap() {
        const map=cartografia.map;
        const menu=id('ctx-menu'), popup=id('popup'), notes=new ol.source.Vector();
        const overlay=new ol.Overlay({element:popup, positioning:'bottom-center',offset:[0,-10]});
        map.addOverlay(overlay);
        map.addLayer(new ol.layer.Vector({source:notes,style:feature=>new ol.style.Style({
            image:new ol.style.Circle({radius:5,fill:new ol.style.Fill({color:'#13559a'}),stroke:new ol.style.Stroke({color:'white',width:1})}),
            text:new ol.style.Text({text:feature.get('nota'),offsetY:-16,fill:new ol.style.Fill({color:'#19344f'}),
                stroke:new ol.style.Stroke({color:'white',width:3})})
        })}));
        let target;
        function close(){popup.style.display='none';overlay.setPosition(undefined);}
        one('.popup-hdr button',popup).onclick=close;
        function popupFor(title, content, coord){
            id('popup-title').textContent=title;id('popup-body').replaceChildren(content);
            id('popup-actions').replaceChildren();popup.style.display='block';overlay.setPosition(coord);
        }
        map.getViewport().addEventListener('contextmenu',e=>{
            e.preventDefault();target=map.getEventCoordinate(e);
            menu.style.display='block';
            menu.style.left=Math.min(e.clientX,window.innerWidth-menu.offsetWidth)+'px';
            menu.style.top=Math.min(e.clientY,window.innerHeight-menu.offsetHeight)+'px';
        });
        for(const item of all('.ctx-item',menu)){
            const name=item.getAttribute('onclick')?.match(/ctxAction\('([^']+)'\)/)?.[1];
            if(name==='street-view')item.lastChild.textContent=' Vista 360° de la foto actual';
            item.onclick=async()=>{
                if(!target)return;
                const view=map.getView();
                if(name==='zoom-in'||name==='zoom-out')view.animate({center:target,zoom:view.getZoom()+(name==='zoom-in'?1:-1),duration:250});
                if(name==='street-view')openPano();
                if(name==='measure-here')activate('measureDist');
                if(name==='copy-coords'){
                    try{await navigator.clipboard.writeText(target.map(n=>n.toFixed(2)).join(', ')+' · EPSG:25830');toast('Coordenadas UTM copiadas.');}
                    catch{toast('El portapapeles no está disponible.');}
                }
                if(name==='add-note'){
                    const coordinate=target.slice(),form=document.createElement('form'),input=document.createElement('input');
                    input.required=true;input.maxLength=160;input.setAttribute('aria-label','Texto de la nota de mapa');input.className='f-input';
                    const submit=make('button','Añadir','f-btn');submit.type='submit';form.append(input,submit);
                    form.onsubmit=e=>{e.preventDefault();const label=input.value.trim();if(!label)return;
                        const note=new ol.Feature({geometry:new ol.geom.Point(coordinate),nota:label});notes.addFeature(note);close();};
                    popupFor('Nota de esta sesión de mapa',form,coordinate);input.focus();
                }
                if(name==='clear-notes'){
                    if(!notes.getFeatures().length){toast('No hay notas de mapa en esta sesión.');return;}
                    const clear=action('Borrar las notas del mapa',()=>{notes.clear();close();});
                    popupFor('Borrar '+notes.getFeatures().length+' notas de esta sesión',clear,target);
                }
            };
        }
        document.addEventListener('click',()=>{menu.style.display='none';});
        document.addEventListener('alauda-carretera',()=>{notes.clear();close();});
        map.getView().on('change:resolution',statusBar);
        map.on('pointermove',ev=>{
            if(!track)return;
            id('coords-bar').textContent=ev.coordinate.map(n=>n.toFixed(1)).join(', ')+' m · UTM 30N';
        });
        let clicked;
        map.on('click',e=>{clicked=e.coordinate;});
        map.on('alaudaposicion',ev=>{
            if(!track)return;
            coords(ev.index);const row=station(ev.index);listings([row],'Posición de Alauda');
            if(clicked)popupFor('Posición del proveedor · '+track.carretera,make('div',row.text),clicked);
        });
        document.addEventListener('alauda-medida',e=>{toast(e.detail.texto);listings([],e.detail.texto);});
        document.addEventListener('alauda-seleccion',e=>{listings((e.detail.indices || []).map(station),e.detail.texto);showResults(true);});
    }
    document.addEventListener('alauda-carretera',()=>{
        id('coex-status').textContent=track.carretera+' · '+track.puntos.length.toLocaleString('es-ES')+' posiciones del proveedor.';
        id('f-acc-carretera').value=track.carretera;
        id('f-acc-pk-ini').max=id('f-acc-pk-fin').max=track.fotogramas-1;
        resetFilters();updatePk();plugins();statusBar();
        selectionTitle='';id('results-count').style.display='none';showResults(false);
        applyBg(id('study-basemap').value);
        if(firstLoad){
            firstLoad=false;
            const requested=Number(deepLink.get('foto'));
            if(deepLink.has('foto')&&Number.isInteger(requested)&&requested>=0&&requested<track.fotogramas)showPhoto(requested);
            if(track.independiente&&deepLink.has('fila'))place(Number(deepLink.get('fila'))-1);
        }
    });
    document.addEventListener('alauda-fotograma',()=>{if(activeTab==='pk'&&track)coords(track.independiente?el('fila').valueAsNumber-1:frame);});
    document.addEventListener('keydown',e=>{
        if(e.target.closest('input, textarea, select, [contenteditable=true]')||e.ctrlKey||e.metaKey)return;
        if(e.altKey&&e.key.toLowerCase()==='p'){e.preventDefault();toggleSidebar();return;}
        const shortcuts={i:'tb-identify',d:'tb-dist',a:'tb-area',s:'btn-select-box',f:'tb-fullscreen'};
        const target=id(shortcuts[e.key.toLowerCase()]);
        if(!e.altKey&&target){e.preventDefault();target.click();}
    });
    initLayers();initFilters();configureButtons();bindMap();tab('video');
})();
