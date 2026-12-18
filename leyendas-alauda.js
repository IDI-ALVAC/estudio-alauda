// Leyendas de la edición d6eb8ae72604bca1 con las coberturas de cada serie.
function vaCbLeyendaContencionHtml(recuento) {
    const datos = recuento.contencion;
    const presentes = datos.clases.filter(fila => fila.n > 0);
    let html = '';
    presentes.forEach(fila => {
        html += vaCbFila({token:fila.token, forma:'circulo', etiqueta:fila.etiqueta, titulo:fila.nota || undefined});
    });
    if (!presentes.length) html += vaCbPie('Sin detecciones de contención en este vídeo.');
    return html;
}

function vaCbOpcionHtml(fila, seleccionado) {
    const deshabilitada = fila.n === 0;
    const id = fila.codigo ? `va-balizamiento-opcion-${vaCbEscape(fila.codigo)}` : 'va-balizamiento-opcion-todos';
    return `<li role="option" id="${id}" class="va-cb-opcion${deshabilitada ? ' deshabilitada' : ''}" data-tipo="${vaCbEscape(fila.codigo)}"`
        + ` aria-selected="${seleccionado ? 'true' : 'false'}" tabindex="-1"${deshabilitada ? ' aria-disabled="true"' : ''}>`
        + (fila.token ? vaCbMuestra(fila.token, 'circulo') : '<span class="map-legend-muestra va-cb-todos"></span>')
        + `<span class="map-legend-etiqueta">${vaCbEscape(fila.etiqueta)}</span>`
        + (deshabilitada ? '<span class="map-legend-valor">sin detecciones</span>' : '') + '</li>';
}

function vaCbLeyendaBalizamientoHtml(recuento) {
    const datos = recuento.balizamiento;
    const presentes = datos.clases.filter(fila => fila.n > 0);
    const elegida = datos.clases.find(fila => fila.codigo === VA_CB.filtro && fila.n > 0) || null;
    const todos = {codigo:'', etiqueta:'Todos los tipos', n:datos.conGps, token:null};
    let html = '<div class="va-cb-filtro" id="va-balizamiento-filtro">'
        + '<span class="va-cb-filtro-titulo" id="va-balizamiento-tipo-titulo">Filtrar por tipo</span>'
        + `<button type="button" id="va-balizamiento-tipo" class="va-cb-desplegable" aria-haspopup="listbox" aria-controls="va-balizamiento-opciones"`
        + ` aria-expanded="${VA_CB.abierto ? 'true' : 'false'}" aria-labelledby="va-balizamiento-tipo-titulo va-balizamiento-tipo">`
        + (elegida ? vaCbMuestra(elegida.token, 'circulo') : '<span class="map-legend-muestra va-cb-todos"></span>')
        + `<span class="va-cb-actual">${vaCbEscape(elegida ? elegida.etiqueta : todos.etiqueta)}</span>`
        + '<i class="fa-solid fa-chevron-down va-cb-flecha" aria-hidden="true"></i></button>'
        + `<ul id="va-balizamiento-opciones" class="va-cb-opciones" role="listbox" tabindex="-1" aria-label="Tipo de balizamiento"${VA_CB.abierto ? '' : ' hidden'}>`
        + vaCbOpcionHtml(todos, !elegida)
        + datos.clases.map(fila => vaCbOpcionHtml(fila, elegida === fila)).join('')
        + '</ul></div>';
    html += `<div id="va-balizamiento-resumen"${VA_CB.abierto ? ' hidden' : ''}>`;
    presentes.forEach(fila => {
        html += vaCbFila({token:fila.token, forma:'circulo', etiqueta:fila.etiqueta,
            valor:elegida && elegida !== fila ? 'oculto' : undefined});
    });
    html += '</div>';
    if (!presentes.length) html += vaCbPie('Sin detecciones de balizamiento en este vídeo.');
    return html;
}

function renderContencionBalizamientoLegends() {
    if (typeof showMapLegend !== 'function') return;
    const recuento = vaCbRecuentos();
    const gps=window.AlaudaPrograma?.ficha?.sincronizado;
    if (VA_CB.filtro && !recuento.balizamiento.clases.some(fila => fila.codigo === VA_CB.filtro && fila.n > 0)) VA_CB.filtro = '';
    vaCbHojaEstilo();
    const defensa=vaCbLeyendaVisible('contencion'), baliza=vaCbLeyendaVisible('balizamiento');
    if (defensa || baliza) {
        const html=(defensa ? vaCbLeyendaContencionHtml(recuento) : '')+
            (baliza ? vaCbLeyendaBalizamientoHtml(recuento) : '') + vaCbPie(gps ? 'Posiciones de cámara' : 'Solo en vídeo · sin GPS asociado');
        const section=showMapLegend('contencion',html,30,{titulo:'Contención y balizamiento'});
        if (baliza) vaCbEnlazarDesplegable(section);
    } else {
        VA_CB.abierto=false;
        hideMapLegend('contencion');
    }
    for (const [grupo,clave,titulo,orden] of [['marcas_viales','marcas','Marcas Viales',25],['firmes','firme','Firmes',20]]) {
        if (isVisionCategoryVisible(grupo) && VISION.layers[grupo]?.getVisible() &&
            VISION.observations.some(o=>o.group===grupo && FichasAlauda.enCapa(o))) {
            showMapLegend(clave,gps ? mapLegendRow({token:'--ia',forma:'circulo',etiqueta:'Posición de la cámara'}) :
                vaCbPie('Solo en vídeo · sin GPS asociado'),orden,{titulo});
        } else hideMapLegend(clave);
    }
    renderSignLegend();
}

function renderSignLegend() {
    if (!isVisionCategoryVisible('senales') || !VISION.layers.senales?.getVisible() ||
        !VISION.observations.some(o=>o.group==='senales' && FichasAlauda.enCapa(o))) return hideSignLegend();
    const gps = window.AlaudaPrograma?.ficha?.sincronizado;
    const html = gps ? '<strong>Estado:</strong>' + mapLegendRow({token:'--control-borde',etiqueta:'Sin evaluar'})
        + vaCbPie('GPS de cámara · Lectura visual en ficha') : vaCbPie('Solo en vídeo · sin GPS asociado');
    showMapLegend('senales',html,10,{titulo:'Señalización'});
}

document.addEventListener('alauda-estudio-listo',renderContencionBalizamientoLegends);
