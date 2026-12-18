// Panel derecho del programa N-110, adaptado a la serie y a la huella de cada montaje de Alauda.
const REVISION_LATERAL = {activa:false, firma:'', cola:[], ocupado:false, video:null, observador:null, pendiente:0, terminar:null};

function revisionLateralActiva() {
    try { return REVISION_LATERAL.activa && Boolean(document.querySelector('#results-list > .revision-lateral')); }
    catch (_) { return false; }
}


function revisionLateralFilas() {
    const A = FichasAlauda;
    return VISION.observations.filter(o => (o.group === 'senales' || o.group === 'balizamiento') &&
        A.actual(o) && A.enCapa(o)).sort((a,b) => a.frame - b.frame || a.id.localeCompare(b.id))
    .map(o => {
        const c = A.posicion(o), enlace = A.fotoOptica(o)?.image_url;
        const pk = c && Number.isFinite(o.pk) ? AlaudaPrograma.pkEnTiempo(o.t) : null;
        const detalle = enlace && PlantaAlauda.detalleFoto(o);
        return {
            id:'obs:' + o.id, nombre:A.nombre(o), tipo:o.group === 'senales' ? A.nombre(o) : 'Balizamiento',
            icono:PlantaAlauda.pictograma(o),
            estado:o.state ? (o.group === 'senales' ? 'Contraste inicial · ' : 'Contraste óptico · ') + o.state.replaceAll('_',' ') : 'Estado: sin evaluar',
            t:o.t, item:o, c,
            gps:c ? o.lat.toFixed(5) + ', ' + o.lon.toFixed(5) : '',
            pk:pk ? pk.replace(o.road + ' PK ', 'p.k. ') : '',
            foto:{url:!detalle && enlace && AlaudaPrograma.fotoRevision(o.source_video,enlace), detalle, t:o.t, item:o}
        };
    });
}

function revisionLateralMensaje() {
    if (!VISION_CATEGORIES.some(isVisionCategoryVisible)) return 'Sin categorías activas.';
    if (VISION.readState === 'loading') return 'Cargando…';
    if (isVisionCategoryVisible('senales') || isVisionCategoryVisible('balizamiento'))
        return 'Sin señales ni balizamiento en las capas activas.';
    return AlaudaPrograma.ficha?.sincronizado ? 'Firme, marcas viales y contención: ver en el mapa' :
        'Fotografías sin posición GPS. Pulsa Categorías para ver los resultados del vídeo.';
}

// Solo se decodifican imágenes visibles. Nunca se mueve el reloj principal para pintar la lista.
async function revisionLateralSiguiente() {
    const R = REVISION_LATERAL;
    if (R.ocupado || !R.activa) return;
    R.ocupado = true;
    try {
        while (R.activa && R.cola.length) {
            const lienzo = R.cola.shift(), o = lienzo._foto.item;
            if (!lienzo.isConnected || !FichasAlauda.actual(o)) continue;
            try {
                const foto = new Image();
                const detalle = lienzo._foto.detalle;
                foto.src = detalle?.src || await AlaudaPages.capturar(o.road, o.frame);
                await foto.decode();
                if (lienzo.isConnected && FichasAlauda.actual(o)) {
                    if (detalle) {
                        const {x,y,lado} = detalle;
                        lienzo.getContext('2d').drawImage(foto,x,y,lado,lado,16,0,96,96);
                    } else revisionLateralDibujar(lienzo, foto, o.bbox);
                    lienzo.dataset.frame = o.frame;
                }
            } catch (_) {
                lienzo.setAttribute('aria-label','Miniatura no disponible');
                lienzo.title = 'Abre la ficha para consultar la fotografía.';
            }
        }
    } finally { R.ocupado = false; }
}

document.addEventListener('alauda-estudio-listo', refrescarRevisionLateral);
document.addEventListener('study-video-changed', () => {
    if (revisionLateralActiva()) pintarRevisionLateral();
});

function revisionLateralIr(fila) {
    if (typeof toggleStudyVideo === 'function') toggleStudyVideo(true);
    VIDEO.el?.pause?.();
    {
        if (Number.isFinite(fila.t) && fila.t >= 0) seekStudyVideo(fila.t);
        if (fila.c) {
            const view = map.getView(), zoom = Number(view.getZoom?.());
            view.animate({center:fila.c, zoom:Math.max(Number.isFinite(zoom) ? zoom : 0, 18), duration:400});
        }
    }
    FichasAlauda.abrir(fila.item);
}


function revisionLateralDibujar(lienzo, video, caja) {
    const W = video.naturalWidth, H = video.naturalHeight;
    if (!W || !H) return;
    const [x, y, w, h] = caja || [0, 0, 1, 1], mx = caja ? w * 0.18 : 0, my = caja ? h * 0.18 : 0;
    const x0 = Math.max(0, x - mx), y0 = Math.max(0, y - my), x1 = Math.min(1, x + w + mx), y1 = Math.min(1, y + h + my);
    const sw = (x1 - x0) * W, sh = (y1 - y0) * H;
    if (sw < 1 || sh < 1) return;
    // Proporción real: se encaja sin deformar, como las miniaturas de señales.
    const k = Math.min(lienzo.width / sw, lienzo.height / sh), dw = sw * k, dh = sh * k;
    const ctx = lienzo.getContext('2d');
    ctx.clearRect(0, 0, lienzo.width, lienzo.height);
    ctx.drawImage(video, x0 * W, y0 * H, sw, sh, (lienzo.width - dw) / 2, (lienzo.height - dh) / 2, dw, dh);
}


function revisionLateralLienzo(fila) {
    const lienzo = document.createElement('canvas');
    lienzo.width = 128; lienzo.height = 96;
    lienzo.className = 'revision-lateral-foto';
    lienzo.setAttribute('role', 'img');
    lienzo.setAttribute('aria-label', fila.nombre || 'Fotograma');
    lienzo._foto = fila.foto;
    REVISION_LATERAL.observador?.observe(lienzo);
    return lienzo;
}

function revisionLateralEstilo() {
    if (document.getElementById('revision-lateral-estilo')) return;
    const style = document.createElement('style');
    style.id = 'revision-lateral-estilo';
    style.textContent = '.revision-lateral-fila{display:flex;gap:8px;align-items:center;padding:6px 4px;border-bottom:1px solid var(--border);cursor:pointer;}'
        + '.revision-lateral-fila:hover,.revision-lateral-fila:focus-visible{background:var(--bg2);outline:none;}'
        + '.revision-lateral-fila.selected{box-shadow:inset 3px 0 0 var(--accent);background:var(--bg2);}'
        + '.revision-lateral-foto{width:64px;height:48px;flex:0 0 auto;object-fit:contain;background:var(--bg2);border:1px solid var(--border);border-radius:4px;}'
        + '.revision-lateral-datos{flex:1;min-width:0;font-size:11px;line-height:1.4;color:var(--text1);}'
        + '.revision-lateral-datos .tipo{font-weight:600;color:var(--text0);}'
        + '.revision-lateral-datos .gps{color:var(--text2);}'
        + '.revision-lateral-vacio{padding:12px 4px;font-size:12px;color:var(--text1);}';
    document.head.appendChild(style);
}

function revisionLateralLinea(clase, texto) {
    const linea = document.createElement('div');
    if (clase) linea.className = clase;
    linea.textContent = texto;
    return linea;
}

function pintarRevisionLateral() {
    const R = REVISION_LATERAL, list = document.getElementById('results-list');
    if (!list) return;
    revisionLateralEstilo();
    const filas = revisionLateralFilas();
    const mensaje = filas.length ? '' : revisionLateralMensaje();
    const firma = VIDEO.currentName + mensaje + '#' + filas.map(fila => [fila.id, fila.pk, fila.estado,
        fila.foto ? (fila.foto.url ? fila.foto.url.length : 't') : ''].join('|')).join(';');
    const actual = list.querySelector(':scope > .revision-lateral');
    if (actual && firma === R.firma) return;
    R.firma = firma;
    const scroll = actual ? list.scrollTop : 0;
    const elegida = actual?.querySelector('.revision-lateral-fila.selected')?.dataset.ref;
    R.cola = [];
    R.observador?.disconnect();
    R.observador = new IntersectionObserver(entradas => {
        for (const entrada of entradas) {
            if (!entrada.isIntersecting) continue;
            R.observador.unobserve(entrada.target);
            R.cola.push(entrada.target);
            revisionLateralSiguiente();
        }
    }, {root:list, rootMargin:'200px 0px'});
    const cont = document.createElement('div');
    cont.className = 'revision-lateral';
    if (mensaje) cont.append(revisionLateralLinea('revision-lateral-vacio', mensaje));
    for (const fila of filas) {
        const row = document.createElement('div');
        row.className = 'revision-lateral-fila' + (fila.id === elegida ? ' selected' : '');
        row.dataset.ref = fila.id;
        row.tabIndex = 0;
        row.setAttribute('role', 'button');
        row.title = fila.nombre || fila.tipo;
        row.setAttribute('aria-label', [...new Set([fila.tipo, fila.nombre, fila.pk || fila.gps].filter(Boolean))].join(' · '));
        let foto;
        if (fila.foto?.url) {
            foto = new Image();
            foto.className = 'revision-lateral-foto';
            foto.alt = fila.nombre || fila.tipo;
            foto.loading = 'lazy';
            // Sin recorte preparado se pinta el fotograma original de la observación.
            foto.onerror = () => { foto.onerror = null; if (fila.foto.t !== undefined) foto.replaceWith(revisionLateralLienzo(fila)); else foto.style.visibility = 'hidden'; };
            foto.src = fila.foto.url;
        } else if (fila.foto?.t !== undefined) foto = revisionLateralLienzo(fila);
        else { foto = document.createElement('div'); foto.className = 'revision-lateral-foto'; }
        const datos = document.createElement('div');
        datos.className = 'revision-lateral-datos';
        datos.append(revisionLateralLinea('tipo', fila.tipo), revisionLateralLinea('', fila.estado),
            revisionLateralLinea('pk', fila.pk || (fila.gps ? 'p.k. sin asignar' : 'Sin posición GPS')));
        if (fila.gps) datos.append(revisionLateralLinea('gps', fila.gps));
        row.append(foto);
        if (fila.icono) {
            const pic = new Image(32,32);
            pic.className = 'revision-icono';
            pic.src = fila.icono;
            pic.alt = '';
            pic.style.cssText = 'object-fit:contain;flex:none';
            row.append(pic);
        }
        row.append(datos);
        row.addEventListener('click', () => {
            cont.querySelectorAll('.revision-lateral-fila.selected').forEach(n => n.classList.remove('selected'));
            row.classList.add('selected');
            revisionLateralIr(fila);
        });
        row.addEventListener('keydown', event => {
            if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); row.click(); }
        });
        cont.append(row);
    }
    let empty = document.getElementById('rp-empty');
    if (!empty) { empty = document.createElement('div'); empty.id = 'rp-empty'; }
    empty.style.display = 'none';
    list.replaceChildren(empty, cont);
    list.scrollTop = scroll;
    document.getElementById('rp-stats').style.display = 'none';
    document.getElementById('results-count').style.display = 'none';
    const cabecera = document.querySelector('#results-panel .rp-hdr span');
    if (cabecera) cabecera.textContent = 'Detecciones';
}

// Clic en el mapa con la lista abierta: se conserva la lista y se marca la fila del elemento pulsado.
function revisionLateralMarcar(hits) {
    const refs = new Set();
    for (const hit of hits || []) {
        const id = hit.feature?.get?.('id');
        if (id === undefined || id === null) continue;
        refs.add((typeof SIGNS !== 'undefined' && hit.layer === SIGNS.layer ? 'senal:' : 'obs:') + id);
    }
    let elegida = null;
    document.querySelectorAll('#results-list .revision-lateral-fila').forEach(row => {
        const marcar = !elegida && refs.has(row.dataset.ref);
        row.classList.toggle('selected', marcar);
        if (marcar) elegida = row;
    });
    elegida?.scrollIntoView?.({block:'nearest'});
}

// Al encender o apagar capas, o al terminar de cargar, la lista abierta se rehace sola.
// Puede llamarse durante la carga, antes de declararse REVISION_LATERAL: revisionLateralActiva lo tolera.
function refrescarRevisionLateral() {
    if (!revisionLateralActiva()) return;
    const R = REVISION_LATERAL;
    if (R.pendiente) return;
    R.pendiente = setTimeout(() => {
        R.pendiente = 0;
        if (revisionLateralActiva()) pintarRevisionLateral();
    }, 150);
}

// Cierre de la lista por cualquier vía (este botón, la X del panel o «Resultados» de la barra): se retira la
// lista, se suelta el vídeo auxiliar de las miniaturas y el panel vuelve a ser el de resultados del mapa.
function cerrarRevisionLateral() {
    const R = REVISION_LATERAL;
    R.activa = false;
    R.firma = '';
    R.cola = [];
    clearTimeout(R.pendiente);
    R.pendiente = 0;
    R.observador?.disconnect();
    R.observador = null;
    R.terminar?.();
    if (R.video) { R.video.removeAttribute('src'); R.video.load(); R.video = null; }
    clearResults();
    const cabecera = document.querySelector('#results-panel .rp-hdr span');
    if (cabecera) cabecera.textContent = 'Resultados';
}

function revisarDeteccionesLateral() {
    const R = REVISION_LATERAL;
    const alternar = FichasAlauda.cambiarPanel;
    if (resultsOpen && revisionLateralActiva()) {
        // toggleResults cierra la lista (cerrarRevisionLateral) al recoger el panel.
        alternar();
    } else {
        R.activa = true;
        R.firma = '';
        pintarRevisionLateral();
        if (!resultsOpen) alternar();
    }
    document.getElementById('abrir-revisor-clases')?.setAttribute('aria-expanded', String(resultsOpen && R.activa));
}
