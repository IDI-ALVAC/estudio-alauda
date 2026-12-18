// Fichas laterales de Estudio para las series fotográficas de Alauda.
(() => {
    'use strict';
    const el = id => document.getElementById(id);
    const capas = {
        firmes:'Firmes', senales:'Señalización', marcas_viales:'Marcas Viales',
        contencion_balizamiento:'Contención y balizamiento'
    };
    const categoria = o => o.domain === 'contencion_balizamiento' ? o.domain : visionCategory(o.domain, o);
    const nombre = o => window.SenalesAlauda?.consulta(o)?.titulo || vaCbRotulo(o);
    const corto = (texto, limite) => texto.length > limite ? texto.slice(0,limite-1).trimEnd()+'…' : texto;
    const segundos = o => o.t.toFixed(2).replace('.', ',') + ' s';
    const origen = o => o.origen === 'Propuesta V2' ? 'Propuesta automática V2' : o.origen;
    const pk = o => AlaudaPrograma.pkEnTiempo(o.t)?.replace(o.road + ' ', '') || 'PK sin confirmar';
    const actual = o => o && VISION.resultContext?.name === VIDEO.currentName &&
        o.source_video === VIDEO.currentName && AlaudaPrograma.ficha?.name === o.source_video &&
        o.t === o.frame / AlaudaPrograma.ficha.fps;
    const enCapa = o => isVisionCategoryVisible(o.group) && !vaTipoOculto(o.group, o)
        && visionObservationSelected(o, el('vision-domain').value, el('vision-class').value);
    const situada = o => AlaudaPrograma.ficha.sincronizado && o.position_reference === 'video_camera' && visionHasPosition(o);
    const posicion = o => situada(o) ? ol.proj.fromLonLat([o.lon, o.lat]) : undefined;
    const fotoOptica = o => inventarioEstudio.porId.get(o.id)?.evidencias.find(m => m.frame === o.frame && m.t === o.t);
    const porTiempo = (a,b) => a.frame - b.frame || a.id.localeCompare(b.id);
    const nuevo = (tipo, texto, clase) => {
        const nodo = document.createElement(tipo);
        if (texto) nodo.textContent = texto;
        if (clase) nodo.className = clase;
        return nodo;
    };
    function boton(id, texto, accion) {
        const b = nuevo('button', texto, 'f-btn secondary');
        if (id) b.id = id;
        b.type = 'button';
        b.onclick = accion;
        return b;
    }

    // Misma composición lateral de la demo N-110. El aro marca la cámara y
    // se omite tanto en grupos de posiciones distintas como en Cuenca.
    const mostrar = showPopup, cerrar = closePopup, evidencia = showDetectionEvidence;
    function cambiarPanel() {
        const vista = map.getView(), centro = vista.getCenter(), res = vista.getResolution();
        const origen = map.getCoordinateFromPixel([0, 0]);
        toggleResults();
        setTimeout(() => {
            map.updateSize();
            const c = vista.getCenter(), esquina = map.getCoordinateFromPixel([0, 0]);
            if (esquina && origen && c && centro && c[0] === centro[0] && c[1] === centro[1] && res === vista.getResolution())
                vista.setCenter([c[0]+origen[0]-esquina[0], c[1]+origen[1]-esquina[1]]);
            if (popupOverlay.getPosition()) popupOverlay.panIntoView({margin:40, animation:{duration:180}});
        }, 300);
    }
    showPopup = (coord, titulo, cuerpo, acciones='') => {
        const popup = el('popup');
        if (!popup.dataset.lateral) {
            const aro = nuevo('div');
            aro.id = 'ficha-ancla';
            popupOverlay.setElement(aro);
            popupOverlay.setPositioning('center-center');
            popupOverlay.setOffset([0, 0]);
            el('results-panel').insertBefore(popup, el('results-list'));
            popup.dataset.lateral = '1';
        }
        mostrar(coord, titulo, cuerpo, acciones);
        popup.scrollTop = 0;
        if (!resultsOpen) {
            popup.dataset.abrioPanel = '1';
            cambiarPanel();
        }
    };
    detectionPopupAlFrente = () => true;
    closePopup = () => {
        cerrar();
        if (el('planta-ficha') || el('alauda-fichas-grupo')) {
            el('popup-body').replaceChildren();
            el('popup-actions').replaceChildren();
            el('popup-title').textContent = 'Información';
            setMapCoordinateReference(null);
            APP_STATE.selectedFeature = null;
        }
        if (el('popup').dataset.abrioPanel) {
            delete el('popup').dataset.abrioPanel;
            if (resultsOpen && !document.querySelector('#results-list > :not(#rp-empty)')) cambiarPanel();
        }
    };

    function ir(o) {
        if (!actual(o)) return;
        el('study-vision-details').close();
        VIDEO.el.pause();
        toggleStudyVideo(true);
        if (seekStudyVideo(o.t)) closePopup();
        else showToast('Espera a que se cargue el montaje para ver esta fotografía.');
    }

    // La caja y el contorno ya están en coordenadas normalizadas del panorama.
    // Una referencia visual sin delimitación nunca adquiere una caja.
    function resaltar(canvas, imagen, o) {
        canvas.width = imagen.naturalWidth;
        canvas.height = imagen.naturalHeight;
        canvas.dataset.frame = o.frame;
        if (!o.bbox && !o.segmentation) return;
        const ctx = canvas.getContext('2d');
        const w = canvas.width, h = canvas.height;
        const anillos = o.segmentation && visionMaskRings(o.segmentation)?.paths.flat();
        ctx.beginPath();
        if (anillos?.length) {
            for (const anillo of anillos) {
                anillo.forEach(([x,y], i) => i ? ctx.lineTo(x*w,y*h) : ctx.moveTo(x*w,y*h));
                ctx.closePath();
            }
        } else {
            const [x,y,a,b] = o.bbox;
            ctx.rect(x*w, y*h, a*w, b*h);
        }
        ctx.lineWidth = 3;
        ctx.fillStyle = 'rgba(255,208,0,.3)';
        ctx.strokeStyle = '#ffdb28';
        ctx.fill('evenodd');
        ctx.stroke();
    }
    async function fotografia(panel, o) {
        const figura = nuevo('div', '', 'alauda-imagen');
        const mensaje = nuevo('p', 'Cargando fotografía…');
        const cambiar = boton('detection-photo-toggle', 'Ver recorte', () => cargar(!completa));
        const enlace = fotoOptica(o)?.image_url;
        const referencia = enlace && AlaudaPrograma.fotoRevision(o.source_video, enlace);
        const detalle = referencia && PlantaAlauda.detalleFoto(o);
        const vigente = () => panel.isConnected && actual(o) && el('popup').style.display !== 'none'
            && DETECTION_VIEW.generation === generacion;
        const generacion = DETECTION_VIEW.generation;
        let completa = !referencia && !o.bbox, datos;
        panel.append(figura, mensaje);
        cambiar.disabled = true;
        if (referencia || o.bbox) el('popup-actions').append(cambiar);
        async function cargar(entera) {
            cambiar.disabled = true;
            mensaje.hidden = false;
            mensaje.textContent = 'Cargando fotografía…';
            try {
                if (!datos && (entera || !referencia)) {
                    const consulta = new URLSearchParams({file:o.source_video,id:o.id});
                    const r = await fetch('/api/detection-evidence?' + consulta);
                    if (!r.ok) throw Error((await r.json()).error || 'Fotografía no disponible.');
                    datos = await r.json();
                    if (datos.id !== o.id || datos.frame !== o.frame || datos.video !== o.source_video ||
                        datos.t !== o.t || datos.video_sha256 !== AlaudaPrograma.ficha?.sha256) {
                        datos = null;
                        throw Error('La fotografía no corresponde al montaje.');
                    }
                }
                if (!vigente()) return;
                const foto = new Image();
                foto.alt = (entera ? 'Fotograma completo' : referencia ? 'Referencia óptica' : 'Recorte') +
                    ' · ' + o.road + ' · ' + nombre(o) + ' · fotograma ' + o.frame;
                foto.src = entera ? datos.imagenes.frame : referencia || datos.imagenes.crop;
                await foto.decode();
                if (!vigente()) return;
                foto.id = 'detection-photo';
                foto.dataset.frame = o.frame;
                foto.dataset.vista = entera ? 'frame' : referencia ? 'optica' : 'crop';
                figura.classList.remove('ampliada');
                figura.replaceChildren(foto);
                if (!entera && detalle && new URL(detalle.src,document.baseURI).pathname === new URL(foto.src).pathname) {
                    // Ampliación de lectura de la hoja óptica. Conserva la imagen completa y su identidad.
                    const {x,y,lado} = detalle;
                    foto.style.setProperty('--hoja', 100 * foto.naturalWidth / lado + '%');
                    foto.style.setProperty('--x', -100 * x / lado + '%');
                    foto.style.setProperty('--y', -100 * y / lado + '%');
                    const ampliar = boton('alauda-lamina', '', () => {
                        const zoom = figura.classList.toggle('ampliada');
                        ampliar.textContent = zoom ? 'Ver lámina' : 'Ver detalle';
                    });
                    figura.append(ampliar);
                    ampliar.click();
                }
                if (entera) {
                    const marca = nuevo('canvas');
                    marca.setAttribute('aria-hidden', 'true');
                    resaltar(marca, foto, o);
                    figura.append(marca);
                }
                completa = entera;
                cambiar.textContent = completa ? (referencia ? 'Ver referencia óptica' : 'Ver recorte') : 'Fotograma completo';
                mensaje.hidden = true;
            } catch (error) {
                if (vigente()) {
                    mensaje.textContent = 'No se pudo mostrar la fotografía. ' + error.message;
                    mensaje.append(boton('detection-retry', 'Reintentar', () => cargar(entera)));
                }
            } finally {
                if (vigente()) cambiar.disabled = !figura.firstChild;
            }
        }
        await cargar(completa);
    }

    function ficha(o, grupo=null, desdeMapa=false) {
        if (!actual(o)) return;
        cancelDetectionPopup();
        el('study-vision-details').close();
        const coord = posicion(o);
        setMapCoordinateReference(coord);
        const feature = new ol.Feature({...o});
        if (coord) feature.setGeometry(new ol.geom.Point(coord));
        APP_STATE.selectedFeature = feature;
        const icono = PlantaAlauda.pictograma(o);
        const lectura = window.SenalesAlauda?.consulta(o);
        const titulo = nombre(o);
        showPopup(coord, titulo, '<section id="planta-ficha"></section>', buildPopupActions(o, coord, feature));
        if (revisionLateralActiva()) revisionLateralMarcar([{feature}]);
        const panel = el('planta-ficha');
        Object.assign(panel.dataset, {id:o.id, frame:o.frame, origen:o.origen, categoria:categoria(o), carretera:o.road});
        if (icono) {
            const tira = nuevo('div');
            tira.style.cssText = 'display:flex;justify-content:center;gap:6px';
            for (const src of [icono,...lectura.otros]) {
                const pictograma = new Image(54,54);
                pictograma.src = src;
                pictograma.alt = src===icono ? titulo : lectura.nota;
                pictograma.className = 'alauda-pictograma';
                pictograma.style.cssText = 'margin:2px 0 4px;object-fit:contain';
                tira.append(pictograma);
            }
            panel.append(tira);
        }
        el('popup-actions').prepend(boton('detection-video', 'Ver en vídeo', () => ir(o)));
        fotografia(panel, o);
        const fila = (etiqueta,valor) => {
            const linea = nuevo('div', '', 'popup-row');
            linea.append(nuevo('span',etiqueta,'popup-k'), nuevo('span',valor,'popup-v'));
            panel.append(linea);
        };
        fila('Nombre', titulo);
        if (lectura) {
            fila('Revisión visual', lectura.nota);
            if (lectura.margen) fila('Margen', lectura.margen);
            fila(o.bbox ? 'Propuesta inicial' : 'Registro inicial', o.class_name);
        }
        fila('Posición', coord ? 'GPS de cámara · posición del elemento sin medir' :
            'Sin posición GPS vinculada a la foto. Planta independiente del vídeo.');
        if (coord) {
            fila('Latitud',o.lat.toFixed(6));
            fila('Longitud',o.lon.toFixed(6));
        }
        fila(o.state ? 'Contraste óptico' : 'Estado aparente', o.state ? o.state.replaceAll('_',' ') : 'Sin evaluar');
        fila('Tiempo', segundos(o));
        fila('Carretera',o.road + (coord ? ' · ' + pk(o) : ''));
        fila('Foto', (o.frame+1) + ' · Fotograma ' + o.frame);
        fila('Categoría',capas[categoria(o)]);
        fila('Fuente',origen(o));
        if (o.vista) fila('Vista', ({dcha:'derecha', izq:'izquierda', frente:'frontal'})[o.vista] || o.vista);
        if (Number.isFinite(o.confidence)) fila('Confianza', o.confidence.toFixed(2).replace('.',','));
        if (o.id === 'b1cedcfdc5376652ac5de2ef17c572d60de779406b6aff24a3d9e8a243821466') {
            panel.append(nuevo('p', 'Revisión visual · El recuadro cae sobre el cielo. Esta propuesta no acredita una fisura en el firme.', 'alauda-aviso'));
        }
        const iguales = VISION.observations.filter(a => (a.frame === o.frame ||
            (desdeMapa && coord && a.lat === o.lat && a.lon === o.lon)) && (!desdeMapa || enCapa(a)));
        if (desdeMapa && !revisionLateralActiva()) {
            populateResults(iguales.map(a => {
                const punto = new ol.Feature({...a, class_label:nombre(a), estado_aparente:'Sin evaluar'});
                if (situada(a)) punto.setGeometry(new ol.geom.Point(posicion(a)));
                return {feature:punto,layer:VISION.layers[a.group]};
            }));
            for (const [i,card] of el('results-list').querySelectorAll('.result-card').entries()) {
                card.dataset.observacion = iguales[i].id;
                card.classList.toggle('selected', iguales[i] === o);
                card.tabIndex = 0;
                card.setAttribute('role','button');
                card.onkeydown = e => {
                    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); card.click(); }
                };
            }
        }
        if (iguales.length > 1) {
            const otros = nuevo('select', '', 'f-input');
            otros.id = 'alauda-mismo-fotograma';
            otros.setAttribute('aria-label', coord ? 'Figuras en esta posición de cámara' : 'Figuras en este fotograma');
            iguales.forEach((a,i) => {
                const vista = a.vista && iguales.some(b => b !== a && nombre(b) === nombre(a)) ? a.vista + ' · ' : '';
                const opcion = new Option((i+1) + ' · ' + vista + segundos(a) + ' · ' + corto(nombre(a),32), a.id);
                opcion.title = nombre(a) + ' · ' + origen(a);
                otros.add(opcion);
            });
            otros.value = o.id;
            otros.onchange = () => ficha(iguales[otros.selectedIndex], grupo, desdeMapa);
            panel.append(nuevo('p', iguales.length + (coord ? ' fichas en esta posición de cámara' : ' fichas en este fotograma')), otros);
        }
        const detalle = nuevo('details');
        detalle.append(nuevo('summary', 'Identificador de la observación'), nuevo('code', o.id));
        panel.append(detalle);
        if (grupo) el('popup-actions').append(boton('alauda-volver-grupo', 'Volver al grupo', () => seleccionarGrupo(grupo, o.id)));
        if (!desdeMapa) el('popup-actions').append(boton('alauda-volver-lista', 'Volver a resultados', () => {
            closePopup();
            abrirResultados();
        }));
    }
    showDetectionEvidence = (feature, coord, opciones) => {
        const p = opciones?.observacion || feature.getProperties();
        if (!p.source_video) return evidencia(feature, coord, opciones);
        const o = VISION.observations.find(a => a.id === p.id && a.source_video === p.source_video);
        if (o && actual(o)) ficha(o, null, true);
    };

    // El índice de alauda-puntos distingue coincidencias GPS exactas de los
    // símbolos próximos que se agrupan por la escala actual.
    function seleccionarGrupo(grupo, elegido) {
        if (grupo.get('video') !== VIDEO.currentName) return;
        const fichas = PlantaAlauda.coincidentes(grupo).map(f => f.obs)
            .filter(o => actual(o) && situada(o) && enCapa(o));
        if (!fichas.length) return closePopup();
        if (fichas.length === 1 || (!elegido && (grupo.get('fichas').length === 1 ||
            (grupo.get('alauda_tipo')==='senales' && !grupo.get('alauda_resumen')))))
            return ficha(fichas[0], fichas.length > 1 ? grupo : null, true);
        cancelDetectionPopup();
        el('study-vision-details').close();
        const n = new Set(fichas.map(o => o.lon + ',' + o.lat)).size;
        const coord = n === 1 ? posicion(fichas[0]) : undefined;
        setMapCoordinateReference(coord);
        APP_STATE.selectedFeature = null;
        showPopup(coord, fichas.length + ' fichas de cámara',
            '<p></p><label for="alauda-fichas-grupo">Observación</label><select class="f-input" id="alauda-fichas-grupo"></select>');
        el('popup-body').querySelector('p').textContent = n === 1 ? 'Las fichas comparten una posición GPS de la cámara.' :
            'Se agrupan ' + n + ' posiciones próximas de cámara. Acerca el mapa para separarlas.';
        const lista = el('alauda-fichas-grupo');
        fichas.forEach((o,i) => {
            const opcion = new Option((i+1) + ' · ' + segundos(o) + ' · ' + corto(nombre(o),21), o.id);
            opcion.title = nombre(o) + ' · ' + origen(o);
            lista.add(opcion);
        });
        if (elegido && fichas.some(o => o.id === elegido)) lista.value = elegido;
        const seleccion = () => fichas[lista.selectedIndex];
        const resumen = nuevo('p', '', 'sec-hint');
        const optica = boton('alauda-abrir-optica', 'Ver referencia óptica', () => {
            const o = seleccion();
            closePopup();
            abrirActivoInventario(o.id);
        });
        el('popup-body').append(resumen);
        el('popup-actions').append(boton('alauda-abrir-ficha','Abrir ficha', () => ficha(seleccion(),grupo,true)),optica);
        lista.onchange = () => {
            const o = seleccion();
            resumen.textContent = [o.road, pk(o), 'Fotograma ' + o.frame, capas[categoria(o)], nombre(o), origen(o)].join(' · ');
            optica.hidden = !fotoOptica(o);
        };
        lista.onchange();
    }

    const tamano = 24;
    let pagina = 0;
    function abrirResultados() {
        openStudyVisionDetails();
        el('alauda-resultados').open = true;
        el('study-vision-details').scrollTop = 0;
    }
    function listar() {
        const lista = el('vision-observations'), filtro = el('alauda-categoria');
        const activos = VISION_CATEGORIES.some(isVisionCategoryVisible);
        filtro.options[0].text = activos ? 'Capas activas' : 'Todas las categorías';
        const busqueda = el('alauda-buscar').value.trim().toLocaleLowerCase('es');
        const registros = VISION.observations.filter(o => {
            if (!actual(o)) return false;
            if (filtro.value ? filtro.value !== categoria(o) : activos && !enCapa(o)) return false;
            if (!busqueda) return true;
            if (/^f?\d{1,5}$/.test(busqueda)) return o.frame === Number(busqueda.replace('f', ''));
            return [nombre(o), o.class_name, o.id, origen(o), segundos(o), pk(o)].join(' ').toLocaleLowerCase('es').includes(busqueda);
        }).sort(porTiempo);
        const total = registros.length;
        pagina = Math.min(pagina, Math.max(0, Math.ceil(total / tamano)-1));
        const inicio = pagina*tamano, fin = Math.min(inicio + tamano, total);
        el('alauda-anterior').disabled = pagina === 0;
        el('alauda-siguiente').disabled = fin === total;
        el('alauda-cuenta').textContent = total ? (inicio+1) + '–' + fin + ' de ' + total : 'Sin coincidencias';
        lista.replaceChildren();
        for (const o of registros.slice(inicio,fin)) {
            const item = nuevo('article');
            Object.assign(item.dataset, {id:o.id, frame:o.frame, categoria:categoria(o), origen:o.origen});
            const acciones = nuevo('div', '', 'vision-action-row');
            acciones.append(boton('', 'Ver fotografía', () => ficha(o)), boton('', 'Ver en vídeo', () => ir(o)));
            item.append(nuevo('strong', nombre(o)),
                nuevo('p', capas[categoria(o)] + ' · ' + origen(o)),
                nuevo('p', 'Foto ' + (o.frame+1) + ' · Fotograma ' + o.frame + ' · ' + segundos(o) + ' · ' + (situada(o) ? pk(o) : 'Sin posición GPS')),
                acciones);
            lista.append(item);
        }
        lista.scrollTop = 0;
        const f = AlaudaPrograma.ficha;
        if (f && VISION.readState === 'ready') {
            el('vision-status').textContent = f.road + ' · ' + VISION.observations.length +
                ' observaciones. ' + (f.sincronizado ? 'Las posiciones corresponden a la cámara.' :
                    'Planta y vídeo independientes. Las fotos carecen de posición acreditada.');
        }
    }
    function instalar() {
        const panel = nuevo('details');
        panel.id = 'alauda-resultados';
        panel.open = true;
        panel.innerHTML = '<summary>Resultados del recorrido</summary>' +
            '<select id="alauda-categoria" class="f-input" aria-label="Categoría de las fichas"><option value="">Todas las categorías</option></select>' +
            '<input type="search" class="f-input" id="alauda-buscar" aria-label="Buscar observaciones" placeholder="Fotograma, tipo, PK o identificador">' +
            '<div class="alauda-paginas"><button type="button" class="f-btn secondary" id="alauda-anterior">Anterior</button>' +
            '<span role="status" id="alauda-cuenta"></span><button type="button" class="f-btn secondary" id="alauda-siguiente">Siguiente</button></div>';
        el('vision-status').after(panel);
        panel.append(el('vision-observations'));
        for (const [k,v] of Object.entries(capas)) el('alauda-categoria').add(new Option(v,k));
        const recargar = () => { pagina=0; listar(); };
        el('alauda-categoria').onchange = recargar;
        el('alauda-buscar').oninput = recargar;
        el('alauda-anterior').onclick = () => { pagina--; listar(); };
        el('alauda-siguiente').onclick = () => { pagina++; listar(); };
        el('vision-count-origin').onclick = abrirResultados;
        const aplicar = applyVisionFilters;
        applyVisionFilters = () => {
            aplicar();
            listar();
            if (el('results-list').querySelector('[data-observacion]')) clearResults();
            if (el('alauda-fichas-grupo') || (el('planta-ficha') &&
                !VISION.observations.some(o => o.id === el('planta-ficha').dataset.id && actual(o) && enCapa(o)))) closePopup();
            refrescarRevisionLateral();
        };
        const grupo = ordenMapaAbrirGrupo;
        ordenMapaAbrirGrupo = f => f.get('orden_grupo') === 'alauda' ?
            (PlantaAlauda.abrirGrupo(f) || seleccionarGrupo(f)) : grupo(f);
        document.addEventListener('study-video-changed', () => {
            if (el('results-list').querySelector('[data-observacion]')) clearResults();
            if (el('planta-ficha') || el('alauda-fichas-grupo')) closePopup();
            el('inventario-contrastado').open = false;
            el('alauda-categoria').value = '';
            el('alauda-buscar').value = '';
            panel.open = true;
            recargar();
        });
        document.addEventListener('alauda-estudio-listo', listar);
        recargar();
    }
    window.FichasAlauda = {
        abrir:o => ficha(o,null,true), actual, enCapa, posicion, fotoOptica, nombre, cambiarPanel,
        verCamaras() {
            setVisionCategoryVisibility('marcas_viales',true,{allTypes:true});
            el('alauda-categoria').value = 'marcas_viales';
            el('alauda-buscar').value = '';
            pagina = 0;
            listar();
            abrirResultados();
        }
    };
    document.addEventListener('DOMContentLoaded', instalar, {once:true});
})();
