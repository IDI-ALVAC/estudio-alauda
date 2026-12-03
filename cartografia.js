'use strict';
const cartografia = (() => {
    const projection = new ol.proj.Projection({code: 'EPSG:25830', units: 'm'});
    const backgroundLayers = new ol.layer.Group({layers: []});
    const route = new ol.Feature();
    const marker = new ol.Feature();
    route.setStyle(new ol.style.Style({stroke: new ol.style.Stroke({color: '#1995DC', width: 5})}));
    const paint = {fill: new ol.style.Fill({color: '#ffeb3b'}), stroke: new ol.style.Stroke({color: '#1a1a1a', width: 2})};
    const arrow = new ol.style.RegularShape({...paint, points: 3, radius: 11, rotateWithView: true});
    const directional = new ol.style.Style({image: arrow});
    const independent = new ol.style.Style({image: new ol.style.Circle({...paint, radius: 6})});
    const routeLayer = new ol.layer.Vector({source: new ol.source.Vector({features: [route]})});
    const markerLayer = new ol.layer.Vector({source: new ol.source.Vector({features: [marker]})});
    const map = new ol.Map({
        target: 'map', layers: [backgroundLayers, routeLayer, markerLayer],
        controls: ol.control.defaults.defaults({attribution: false}).extend([new ol.control.ScaleLine()]),
        view: new ol.View({projection, center: [0, 0], resolution: 2, minResolution: .15, maxResolution: 120})
    });
    let data = null, index = -1, kind = 'planta', loaded = new Set(), revision = 0, pendingFit = false;
    let displayedData = null, displayedKind = null;
    const select = document.getElementById('study-basemap') || document.getElementById('fondo');
    const names = {mapa: 'Mapa IGN', ortofoto: 'Ortofoto PNOA', planta: 'Planta de Alauda'};
    function text(id, value) {
        const node = document.getElementById(id);
        if (node) node.textContent = value;
    }
    function footer() {
        const source = kind === 'planta' ? names.planta : names[kind] + ' · Instituto Geográfico Nacional (IGN/CNIG)';
        text('credito', source);
        text('status-right', source);
    }
    function nearest(coordinate) {
        if (!data) return -1;
        let distance = 18 * map.getView().getResolution(), match = -1;
        data.puntos.forEach((p, i) => {
            const delta = Math.hypot(p[0] - coordinate[0], p[1] - coordinate[1]);
            if (delta <= distance) { match = i; distance = delta; }
        });
        return match;
    }
    const tools = crearHerramientasAlauda(map, {
        data: () => data, base: () => kind, boxes: () => [...loaded], nearest
    });
    function available(value) {
        return value === 'planta' || !!data?.cobertura?.[value];
    }
    function fondo(value) {
        const target = ({ign: 'mapa', topo: 'mapa', pnoa: 'ortofoto'})[value] || value;
        if (!(target in names)) return false;
        kind = available(target) ? target : 'planta';
        if (select) select.value = kind;
        if (displayedData === data && displayedKind === kind) return target === kind;
        displayedData = data;
        displayedKind = kind;
        const generation = ++revision;
        loaded = new Set();
        backgroundLayers.getLayers().clear();
        tools.cancelarBorrador();
        if (data && kind !== 'planta') {
            for (const tile of data.tramos) {
                if (!tile[kind]) continue;
                const src = new ol.source.ImageStatic({
                    url: 'territorio/recursos/' + encodeURIComponent(data.carretera) + '/' + encodeURIComponent(tile[kind]),
                    imageExtent: tile.bbox, projection
                });
                src.on('imageloadend', () => { if (generation === revision) loaded.add(tile.bbox); });
                src.on('imageloaderror', () => { if (generation === revision) loaded.delete(tile.bbox); });
                backgroundLayers.getLayers().push(new ol.layer.Image({source: src}));
            }
        }
        footer();
        return target === kind;
    }
    function position(n) {
        if (!data || !Number.isInteger(n) || !data.puntos[n] || index === n) return;
        index = n;
        const point = data.puntos[n].slice(0, 2), view = map.getView(), size = map.getSize();
        const before = data.puntos[Math.max(0, n - 1)], after = data.puntos[Math.min(data.puntos.length - 1, n + 1)];
        const dx = after[0] - before[0], dy = after[1] - before[1];
        if (data.sincronizado && (dx || dy)) {
            arrow.setRotation(Math.atan2(dx, dy));
            marker.setStyle(directional);
        } else marker.setStyle(independent);
        marker.setGeometry(new ol.geom.Point(point));
        if (size?.every(v => v > 0) && !ol.extent.containsCoordinate(view.calculateExtent(size), point) && !window.alaudaConservarEncuadre?.()) view.setCenter(point);
    }
    function encuadrar() {
        const size = map.getSize();
        pendingFit = !!data && !size?.every(n => n > 0);
        if (data && !pendingFit) {
            const margin = Math.min(35, Math.min(...size) / 5);
            map.getView().fit(route.getGeometry(), {size, padding: Array(4).fill(margin), minResolution: .15});
        }
    }
    function set(value) {
        if (value?.crs !== 'EPSG:25830' || !value.puntos?.length) throw new Error('El recorrido requiere coordenadas ETRS89 / UTM 30N.');
        data = value;
        index = -1;
        tools.reiniciar();
        map.updateSize();
        route.setGeometry(new ol.geom.LineString(data.puntos.map(p => p.slice(0, 2))));
        if (select) for (const option of select.options) option.disabled = !available(option.value);
        fondo(available(kind) ? kind : 'planta');
        position(0);
        encuadrar();
        footer();
    }
    if (select) {
        select.replaceChildren(...Object.entries(names).map(([v, label]) => new Option(label, v)));
        select.value = kind;
        if (select.id === 'fondo') select.onchange = () => fondo(select.value);
    }
    const fitButton = document.getElementById('encuadrar');
    if (fitButton) fitButton.onclick = encuadrar;
    return {
        set, position, map, encuadrar, fondo,
        resize: () => { map.updateSize(); if (pendingFit) encuadrar(); },
        centrar: () => { if (data?.puntos[index]) map.getView().setCenter(data.puntos[index].slice(0, 2)); },
        capaTrazado: visible => { routeLayer.setVisible(!!visible); footer(); },
        opacidadTrazado: value => {
            if (Number.isFinite(Number(value))) routeLayer.setOpacity(Math.max(0, Math.min(1, Number(value))));
        },
        herramienta: tools.herramienta, borrarMedidas: tools.borrarMedidas
    };
})();
