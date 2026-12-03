'use strict';

// Las cajas son las extensiones UTM de las teselas locales que ya se han cargado.
const coberturaCartograficaAlauda = (() => {
    const dentro = (p, b) => b[0] <= p[0] && p[0] <= b[2] && b[1] <= p[1] && p[1] <= b[3];
    const punto = (p, boxes) => boxes.some(box => dentro(p, box));
    function segmento(a, b, boxes) {
        if (!punto(a, boxes) || !punto(b, boxes)) return false;
        const cuts = [0, 1], dx = b[0] - a[0], dy = b[1] - a[1];
        for (const box of boxes) {
            const ts = [];
            if (dx) ts.push((box[0] - a[0]) / dx, (box[2] - a[0]) / dx);
            if (dy) ts.push((box[1] - a[1]) / dy, (box[3] - a[1]) / dy);
            for (const t of ts) if (t > 0 && t < 1) cuts.push(t);
        }
        cuts.sort((x, y) => x - y);
        return cuts.slice(1).every((v, i) => {
            const t = (v + cuts[i]) / 2;
            return punto([a[0] + dx * t, a[1] + dy * t], boxes);
        });
    }
    function dentroPoligono(p, ring) {
        let inside = false;
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
            const a = ring[i], b = ring[j];
            if ((a[1] > p[1]) !== (b[1] > p[1]) &&
                p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
        }
        return inside;
    }
    function poligono(ring, boxes) {
        if (ring.length < 3 || !ring.every((p, i) => segmento(p, ring[(i + 1) % ring.length], boxes))) return false;
        // El borde puede estar cubierto aunque la figura rodee una tesela ausente.
        const axes = [0, 1].map(axis => {
            const coords = ring.map(p => p[axis]), low = Math.min(...coords), high = Math.max(...coords);
            return [...new Set([low, high, ...boxes.flatMap(b => [b[axis], b[axis + 2]])
                .filter(v => low < v && v < high)])].sort((a, b) => a - b);
        });
        for (let x = 1; x < axes[0].length; x++) for (let y = 1; y < axes[1].length; y++) {
            const center = [(axes[0][x - 1] + axes[0][x]) / 2, (axes[1][y - 1] + axes[1][y]) / 2];
            if (dentroPoligono(center, ring) && !punto(center, boxes)) return false;
        }
        return true;
    }
    return {punto, segmento, poligono};
})();

function crearHerramientasAlauda(map, context) {
    const source = new ol.source.Vector(), selectedSource = new ol.source.Vector();
    const measureLayer = new ol.layer.Vector({source, style: new ol.style.Style({
        stroke: new ol.style.Stroke({color: '#b45d11', width: 3}),
        fill: new ol.style.Fill({color: 'rgba(230,149,44,.20)'}),
        image: new ol.style.Circle({radius: 5, fill: new ol.style.Fill({color: '#b45d11'})})
    })});
    const selectionLayer = new ol.layer.Vector({source: selectedSource, style: new ol.style.Style({
        image: new ol.style.Circle({radius: 4, fill: new ol.style.Fill({color: '#c11258'}),
            stroke: new ol.style.Stroke({color: '#fff', width: 1})})
    })});
    map.addLayer(measureLayer);
    map.addLayer(selectionLayer);
    const drag = new ol.interaction.DragBox({className: 'alauda-dragbox',
        condition: e => e.originalEvent.button === 0 || e.originalEvent.pointerType === 'touch'});
    map.addInteraction(drag);
    drag.setActive(false);
    let active = 'identify', points = [], indices = [], draft = null, alongRoute = false;
    const fmt = n => n.toLocaleString('es-ES', {maximumFractionDigits: 2});
    function emit(type, texto, selected) {
        const detail = selected === undefined ? {texto} : {texto, indices: selected};
        const foot = document.getElementById('alauda-resultado-mapa');
        if (foot) foot.textContent = texto;
        document.dispatchEvent(new CustomEvent(type, {detail}));
    }
    function resetDraft() { points = []; indices = []; draft = null; alongRoute = false; }
    function cancelarBorrador() {
        const complete = points.length >= (active === 'measureArea' ? 3 : 2);
        if (draft && !complete) source.removeFeature(draft);
        resetDraft();
    }
    function clear() { source.clear(); resetDraft(); }
    function borrarMedidas() { clear(); emit('alauda-medida', 'Medidas borradas.'); }
    function reiniciar() { clear(); selectedSource.clear(); }
    function seleccionar(matches) {
        const rows = context.data()?.puntos || [];
        selectedSource.clear();
        if (matches.length) selectedSource.addFeature(new ol.Feature(new ol.geom.MultiPoint(matches.map(i => rows[i].slice(0, 2)))));
        const msg = matches.length === 1 ? 'Fila ' + (matches[0] + 1) + ' seleccionada.' :
            (matches.length ? matches.length + ' posiciones seleccionadas.' : 'Sin posiciones en la selección.');
        emit('alauda-seleccion', msg, matches);
    }
    drag.on('boxstart', () => {
        const box = map.getViewport().querySelector('.alauda-dragbox');
        if (box) Object.assign(box.style, {border: '2px solid #1975ac', backgroundColor: 'rgba(25,117,172,.15)'});
    });
    drag.on('boxend', () => {
        const box = drag.getGeometry(), matches = [];
        context.data()?.puntos.forEach((p, i) => { if (box.intersectsCoordinate(p.slice(0, 2))) matches.push(i); });
        seleccionar(matches);
    });
    function herramienta(tool) {
        if (!['identify', 'selectBox', 'measureDist', 'measureArea'].includes(tool)) return false;
        cancelarBorrador();
        active = tool; drag.setActive(tool === 'selectBox');
        const target = map.getTargetElement();
        if (target) target.style.cursor = tool === 'identify' ? '' : 'crosshair';
        return true;
    }
    function mostrar(geometry) {
        if (!draft) { draft = new ol.Feature(); source.addFeature(draft); }
        draft.setGeometry(geometry);
    }
    function coordenadasRuta(rows) {
        const line = [rows[indices[0]].slice(0, 2)];
        for (let j = 1; j < indices.length; j++) {
            const a = indices[j - 1], b = indices[j], step = Math.sign(b - a);
            for (let k = a; k !== b;) { k += step; line.push(rows[k].slice(0, 2)); }
        }
        return line;
    }
    function tramosSeCruzan(a, b, c, d) {
        const cross = (x, y, z) => (y[0] - x[0]) * (z[1] - x[1]) - (y[1] - x[1]) * (z[0] - x[0]);
        const between = (x, y, z) => z[0] >= Math.min(x[0], y[0]) && z[0] <= Math.max(x[0], y[0]) &&
            z[1] >= Math.min(x[1], y[1]) && z[1] <= Math.max(x[1], y[1]);
        const ac = cross(a, b, c), ad = cross(a, b, d), ca = cross(c, d, a), cb = cross(c, d, b);
        return (Math.sign(ac) * Math.sign(ad) < 0 && Math.sign(ca) * Math.sign(cb) < 0) ||
            (ac === 0 && between(a, b, c)) || (ad === 0 && between(a, b, d)) ||
            (ca === 0 && between(c, d, a)) || (cb === 0 && between(c, d, b));
    }
    function simple(ring) {
        const n = ring.length;
        for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
            if (i === 0 && j === n - 1) continue;
            if (tramosSeCruzan(ring[i], ring[(i + 1) % n], ring[j], ring[(j + 1) % n])) return false;
        }
        return true;
    }
    function medir(coord, finish) {
        const data = context.data();
        if (!data) return;
        const area = active === 'measureArea', boxes = context.boxes(), coverage = coberturaCartograficaAlauda;
        const inBase = context.base() !== 'planta' && coverage.punto(coord, boxes);
        const snap = !area && (points.length ? alongRoute : !inBase);
        let p = coord.slice(0, 2), next = -1;
        if (snap) {
            next = context.nearest(p);
            if (next < 0) { emit('alauda-medida', 'Para medir aquí, seleccione dos posiciones del trazado.'); return; }
            p = data.puntos[next].slice(0, 2);
        } else if (!inBase) {
            emit('alauda-medida', area ? 'El área requiere mapa u ortofoto con cobertura en toda la figura.' :
                'Este punto queda fuera de la cobertura cartográfica cargada.');
            return;
        }
        const closeRing = area && points.length >= 3 &&
            Math.hypot(p[0] - points[0][0], p[1] - points[0][1]) <= 5 * map.getView().getResolution();
        if (closeRing) finish = true;
        const prev = points.at(-1), duplicate = closeRing || (!!prev && Math.hypot(p[0] - prev[0], p[1] - prev[1]) <= .001);
        if (!duplicate) {
            if (!snap && prev && !coverage.segmento(prev, p, boxes)) {
                emit('alauda-medida', 'El segmento cruza una zona sin cobertura cartográfica cargada.'); return;
            }
            const prospective = [...points, p];
            if (area && prospective.length >= 3 && (!simple(prospective) || !coverage.poligono(prospective, boxes))) {
                emit('alauda-medida', 'La figura se cruza o se sale de la cobertura cartográfica cargada.'); return;
            }
            points.push(p);
            if (snap) indices.push(next);
            alongRoute = snap;
        }
        if (points.length === 1) {
            mostrar(new ol.geom.Point(points[0]));
            emit('alauda-medida', area ? 'Seleccione los demás vértices del área.' : 'Seleccione la siguiente posición para medir.');
            return;
        }
        if (area && points.length >= 3) {
            const poly = new ol.geom.Polygon([[...points, points[0]]]);
            if (!poly.getArea()) { points.pop(); emit('alauda-medida', 'El área necesita tres vértices no alineados.'); return; }
            mostrar(poly); emit('alauda-medida', 'Área horizontal UTM: ' + fmt(poly.getArea()) + ' m².');
        } else {
            const line = new ol.geom.LineString(snap ? coordenadasRuta(data.puntos) : points.slice());
            mostrar(line);
            const distance = snap ? indices.slice(1).reduce((sum, i, j) => sum + Math.abs(data.puntos[i][2] - data.puntos[indices[j]][2]), 0) : line.getLength();
            emit('alauda-medida', area ? 'Seleccione el tercer vértice del área.' :
                (snap ? 'Distancia en planta por el trazado: ' : 'Distancia horizontal UTM: ') + fmt(distance) + ' m.');
        }
        if (finish && (!area || points.length >= 3)) resetDraft();
    }
    map.on('singleclick', e => {
        if (!context.data()) return;
        if (active === 'identify') {
            const i = context.nearest(e.coordinate); seleccionar(i < 0 ? [] : [i]);
            if (i >= 0) map.dispatchEvent({type: 'alaudaposicion', index: i});
        } else if (active !== 'selectBox') medir(e.coordinate, false);
    });
    map.on('dblclick', e => {
        if (active === 'measureArea' || active === 'measureDist') { medir(e.coordinate, true); return false; }
    });
    return {herramienta, borrarMedidas, cancelarBorrador, reiniciar};
}
