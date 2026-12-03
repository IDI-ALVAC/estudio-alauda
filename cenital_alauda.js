'use strict';

(() => {
    const id = name => document.getElementById(name);
    const fmt = (n, dec = 2) => Number(n).toLocaleString('es-ES', {maximumFractionDigits: dec});
    const check = id('study-cenital'), status = id('cenital-status');
    const box = id('video-track-info');
    id('study-road-body').querySelector('.estudio-sec').append(box);
    box.style.display = 'block';
    const station = id('study-station-map'), inspect = id('btn-station-map');
    const visibility = id('study-visibility-panel');
    let data, selected = 0, current = 0, follow = true, panel, bitmap = null;
    let inspecting = false, previousBase, tileUrl = '', revision = 0;
    const map = cartografia.map;
    const independent = () => !data.sincronizado;
    const currentRoad = () => data && track && track.carretera === data.carretera;
    window.alaudaConservarEncuadre = () => Boolean(panel && !follow);

    // Los extremos son posiciones del CSV separadas por unos 25 m a cada lado.
    // El desnivel procede del MDT5. En extremos se usa el intervalo disponible.
    function inspectRow() {
        if (!inspecting || !currentRoad()) return;
        const rows = data.puntos, p = rows[current];
        let low = current, high = current;
        while (low > 0 && p[2] - rows[low][2] < 25) low--;
        while (high < rows.length - 1 && rows[high][2] - p[2] < 25) high++;
        const a = rows[low], b = rows[high], length = b[2] - a[2];
        const pk = Number.isFinite(p[4]) && Number.isFinite(p[5]) ? 'PK ' + p[4] + '+' + fmt(p[5]) : 'PK sin acreditar';
        const lines = [
            data.carretera + ' · Fila ' + (current + 1) + ' · ' + pk,
            'ETRS89 / UTM 30N: E ' + fmt(p[0]) + ' m · N ' + fmt(p[1]) + ' m',
            'Distancia acumulada en planta: ' + fmt(p[2]) + ' m',
            'Cota del terreno MDT5: ' + (Number.isFinite(p[3]) ? fmt(p[3]) + ' m' : 'sin cobertura')
        ];
        if (length > 0) {
            lines.push('Intervalo entre las filas ' + (low+1) + ' y ' + (high+1) + ': ' + fmt(length) + ' m.');
            if (Number.isFinite(a[3]) && Number.isFinite(b[3])) {
                lines.push('Pendiente media del terreno en el sentido del CSV: ' + fmt(100 * (b[3] - a[3]) / length) + ' %.');
            }
            if (a[0] !== b[0] || a[1] !== b[1]) {
                const heading = (Math.atan2(b[0]-a[0], b[1]-a[1]) * 180/Math.PI + 360) % 360;
                lines.push('Rumbo de la cuerda respecto del norte de cuadrícula: ' + fmt(heading) + '°.');
            }
        }
        lines.push(independent() ? 'Fila independiente del vídeo.' : 'Fotograma ' + current + ' · ' + fmt(current/track.fps) + ' s de montaje.');
        lines.push('Las cotas del MDT5 representan el terreno. La rasante construida y el peralte requieren otra referencia.');
        station.replaceChildren(...lines.map(line => {
            const p = document.createElement('p'); p.textContent = line; return p;
        }));
    }

    function close() {
        panel?.remove(); panel = null; tileUrl = ''; bitmap = null; check.checked = false;
        if (previousBase && id('study-basemap').value === 'ortofoto') setBase(previousBase);
        previousBase = null;
        status.textContent = '';
    }

    function setBase(value) {
        const select = id('study-basemap');
        select.value = value;
        select.dispatchEvent(new Event('change', {bubbles:true}));
    }

    function center(index) {
        if (!currentRoad()) return;
        const view = map.getView();
        view.setResolution(Math.min(view.getResolution(), 1));
        view.setCenter(data.puntos[index].slice(0, 2));
    }

    function draw() {
        if (!panel || !currentRoad()) return;
        const p = data.puntos[selected], tile = data.tramos.find(t => t.inicio <= selected && selected <= t.fin);
        const canvas = id('cenital-image'), ctx = canvas.getContext('2d');
        const w = canvas.width, h = canvas.height;
        ctx.fillStyle = '#e2e5e6'; ctx.fillRect(0,0,w,h);
        delete canvas.dataset.tesela; delete canvas.dataset.fila;
        const url = tile?.ortofoto ? 'territorio/recursos/'+encodeURIComponent(data.carretera)+'/'+encodeURIComponent(tile.ortofoto) : '';
        const label = independent() ? 'Fila ' + (selected+1) + ' · posición independiente del vídeo' :
            'Fotograma ' + selected + ' · ' + fmt(selected/track.fps) + ' s de montaje · fila ' + (selected+1);
        id('cenital-time').textContent = data.carretera + ' · ' + label;
        id('cenital-prev').disabled = selected === 0;
        id('cenital-next').disabled = selected === data.puntos.length-1;
        id('cenital-video').disabled = independent();
        id('cenital-video').title = independent() ? 'Falta correspondencia entre las filas y los fotogramas.' : 'Abrir el fotograma seleccionado';
        if (!url) {status.textContent = 'Ortofoto sin cobertura en esta fila.'; return;}
        if (tileUrl !== url) {
            tileUrl = url;
            status.textContent = 'Cargando la ortofoto local…';
            const img = new Image(); bitmap = img;
            img.onload = () => { if (bitmap === img) draw(); };
            img.onerror = () => { if (bitmap === img) status.textContent = 'No se pudo leer la ortofoto local.'; };
            img.src = url;
        }
        if (!bitmap?.naturalWidth) return;
        const [west,south,east,north] = tile.bbox;
        // Vista norte arriba en metros UTM; Canvas recorta contra el límite real de la tesela.
        const metresPerPixel = .5;
        ctx.drawImage(bitmap, w/2+(west-p[0])/metresPerPixel, h/2+(p[1]-north)/metresPerPixel,
            (east-west)/metresPerPixel, (north-south)/metresPerPixel);
        ctx.beginPath(); ctx.arc(w/2,h/2,5,0,2*Math.PI);
        ctx.fillStyle='#ffdc43'; ctx.fill(); ctx.strokeStyle='#25343b'; ctx.lineWidth=2; ctx.stroke();
        ctx.fillStyle='#fff'; ctx.fillRect(7,h-25,64,18); ctx.fillStyle='#182a36';
        ctx.font='12px sans-serif'; ctx.fillText('25 m',12,h-12); ctx.fillRect(12,h-10,25/metresPerPixel,2);
        status.textContent = 'Ortofoto PNOA · IGN/CNIG. Norte arriba. El punto indica la posición de Alauda.';
        canvas.dataset.tesela = tile.ortofoto;
        canvas.dataset.fila = String(selected+1);
    }

    function followValue(value) {
        follow = value;
        id('vt-follow').checked = value;
        if (value) { selected = current; center(current); draw(); }
    }

    function open() {
        if (!currentRoad()) return;
        if (panel) return;
        selected = current; follow = true;
        previousBase = id('study-basemap').value;
        setBase('ortofoto');
        panel = document.createElement('section');
        panel.id = 'cenital-viewer'; panel.setAttribute('aria-label','Vista cenital');
        panel.style.cssText = 'position:fixed;right:24px;top:90px;z-index:1100;width:min(360px,90vw);padding:12px;background:var(--bg2);color:var(--text1);border:1px solid var(--borde);border-radius:8px;box-shadow:0 4px 24px rgba(0,0,0,.3)';
        panel.innerHTML = '<div class="cenital-heading"><strong>Vista cenital · Ortofoto PNOA</strong><button type="button" aria-label="Cerrar la vista cenital" id="cenital-close">×</button></div>' +
            '<div id="cenital-time"></div><canvas id="cenital-image" width="360" height="210" style="display:block;width:100%;height:auto" role="img" aria-label="Ortofoto de la posición del proveedor con el norte arriba"></canvas>' +
            '<div class="cenital-controls"><button class="f-btn secondary" id="cenital-prev">Anterior</button><button class="f-btn secondary" id="cenital-next">Siguiente</button><button class="f-btn secondary" id="cenital-video">Ver en vídeo</button></div>' +
            '<div class="cenital-controls"><label class="cenital-follow"><input type="checkbox" id="vt-follow" checked><span></span></label><button class="f-btn secondary" id="cenital-recentrar">Recentrar</button></div>';
        document.body.append(panel);
        panel.querySelector('.cenital-follow span').textContent = independent() ? 'Seguir fila de posición' : 'Seguir vehículo';
        id('vt-follow').onchange = e => followValue(e.target.checked);
        id('cenital-close').onclick = close;
        const step = delta => { followValue(false); selected += delta; center(selected); draw(); };
        id('cenital-prev').onclick = () => step(-1);
        id('cenital-next').onclick = () => step(1);
        id('cenital-recentrar').onclick = () => {selected=current; center(current); draw();};
        id('cenital-video').onclick = () => {
            if (independent()) return;
            if (page !== 'recorrido') openPage('recorrido');
            seekFrame(selected);
            if (id('video-player').hidden) toggleStudyVideo();
        };
        check.checked = true; center(selected); draw();
    }

    check.removeAttribute('onchange');
    check.onchange = () => check.checked ? open() : close();
    inspect.onclick = () => {
        if (!currentRoad()) return;
        inspecting = !inspecting; station.hidden = !inspecting;
        inspect.setAttribute('aria-expanded', String(inspecting));
        if (inspecting) {
            if (page !== 'recorrido') openPage('recorrido');
            id('tb-identify').click(); center(current); inspectRow();
        }
    };

    function updateRow(row) {
        if (!currentRoad() || !data.puntos[row-1]) return;
        if (row === current+1) return;
        current = row-1;
        if (panel && follow) {selected = current; center(current); draw();}
        inspectRow();
    }
    document.addEventListener('alauda-fotograma', e => updateRow(e.detail.fila));
    async function road(detail) {
        const stamp = ++revision;
        close(); data = null; inspecting = false; station.hidden = true; station.replaceChildren();
        inspect.setAttribute('aria-expanded','false'); inspect.disabled = true; check.disabled = true;
        visibility.hidden = true; visibility.open = false;
        try {
            const source = detail.terrain || await fetch('territorio/recursos/'+encodeURIComponent(detail.road)+'/corredor.json').then(r=>{
                if (!r.ok) throw Error('Falta el corredor'); return r.json();
            });
            if (stamp !== revision || track !== detail.track) return;
            if (source.carretera !== detail.road || source.csv_sha256 !== track.csv_sha256 || source.crs !== 'EPSG:25830') throw Error('Referencia del corredor discrepante');
            data=source; current=-1;
            check.disabled = !source.cobertura.ortofoto;
            inspect.disabled = false;
            if (window.VisibilidadTrazado) {
                window.VisibilidadTrazado.mount(id('study-visibility'), detail.road);
                visibility.hidden = false;
            }
            updateRow(independent() ? el('fila').valueAsNumber : frame+1);
        } catch (e) { if (stamp === revision) status.textContent=e.message; }
    }
    document.addEventListener('alauda-carretera', e => road(e.detail));
    if (track) road({track,road:track.carretera});
})();
