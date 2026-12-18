// Planta de Alauda. La posición de una ficha es siempre la de la cámara.
// Los desplazamientos de estilo solo ordenan la lectura y nunca se exportan.
(() => {
    'use strict';
    const vigiladas = new WeakSet(), estilos = new WeakMap();
    const elem = id => document.getElementById(id);
    const encuadrar = ordenMapaAbrirGrupo;
    let capa, pendiente = false, porCamara = new Map(), marco, sinCodigo;
    const iconos = new Map();
    const id60 = '7aee70629a6721592322af7ed1b8fb77597dee5f33df27198cde77f28cf7fb1e';

    function pictograma(o) {
        return window.SenalesAlauda?.consulta(o)?.icono || null;
    }
    function fichasVisibles() {
        const serie = window.AlaudaPrograma?.ficha, fichas = [];
        if (!serie?.sincronizado) return fichas;
        const dominio = elem('vision-domain').value, clase = elem('vision-class').value;
        for (const o of VISION.observations) {
            if (o.source_video !== VIDEO.currentName || serie.road !== o.road ||
                o.position_reference !== 'video_camera' || !visionHasPosition(o)) continue;
            const categoria = visionCategory(o.domain, o);
            if (!VISION.layers[categoria]?.getVisible() || !visionObservationSelected(o, dominio, clase)
                || vaTipoOculto(categoria, o)) continue;
            const lectura = window.SenalesAlauda?.consulta(o);
            const ficha = {id:o.id, obs:o, categoria, t:o.t, lectura, rotulo:lectura?.titulo || o.class_label || o.class_name,
                coord:ol.proj.fromLonLat([o.lon,o.lat])};
            // Cada fotografía inventariada tiene su propia observación. Evitar la
            // segunda copia y que un inventario vuelva a dar de alta lo filtrado.
            const optica = inventarioEstudio.porId.get(o.id);
            if (optica && !optica.posicion_elemento && optica.camara) ficha.optica = optica;
            fichas.push(ficha);
        }
        return fichas;
    }

    function abrirGrupo(f) {
        if (f.get('video') !== VIDEO.currentName) return false;
        return !!f.get('alauda_resumen') && encuadrar(f);
    }
    function coincidentes(f) {
        if (f.get('video') !== VIDEO.currentName) return [];
        const directas = f.get('fichas');
        if (f.get('alauda_resumen')) return directas;
        const todas = porCamara.get(directas[0].coord.join(',')) || [];
        return directas.concat(todas.filter(a => !directas.includes(a)));
    }
    // Ventanas de lectura de la hoja de inventario (x,y,lado en píxeles).
    // Estas miniaturas se revisan por ID, vista y foto. No son cajas de VA
    // ni se convierten en medidas, etiquetas de entrenamiento o códigos.
    const ventanas = {
        '0b4ec5defa2d185f03e21d37d1fe16d653b3a44fd7d6cb41bbaa82adeb39fd34':[909,235,34],
        'f7cf41e1fabde1854a881549ae6ee3419eabe7473aa34759f030c05d03be22fd':[22,1456,72],
        [id60]:[791,331,34],
        'a28ef4eb8845c96a7de8774bf825c5df19235d9be8036761fad3e1e2a19e4583':[743,318,22],
        'b35c326cecb1a3ef47d4a9d9c47ee97979de2587667d542efa6fd7183371f499':[767,318,20],
        '5f52f267b391b3143ccc928af15c19a7c5797873817705c148067d288bec4a7e':[532,886,36],
        '2d90df2dda8a7b5e7f88bcdd3173d7cca904419316d6fe9ca5ca5a49f3daa572':[687,342,20],
        '7e2aa13b6a96a3cb206ba697021fe6f983284dcae002a1bd97a691cf5ad28e8f':[471,345,20],
        'cb8e98c4fea505a93015305dc3005af88e385f020682eafbf8d1462b7aef108b':[154,1390,112],
        'e998e460fc2e95f2596682da9e68d318ef2049fa89ff1fc214f52f52ddad82a7':[765,856,88],
        '0004562824b107fc13b55965b2cb3a7fd6ffcad06f59f23db64bfa4a5d59b6c5':[112,1380,120],
        '14982d27873a24b2f28174cfd779e82e5969346d4793709d603f375d29e4d175':[666,855,92],
        '6dc5d6f22aa935e4b90f1f3d67f2b415846e34faa0a5dbe5ca07c198ea6056d5':[906,122,232],
        'f1661db26e6b640a71b832e63c9d3e2f5cb598578816eb63ac60c52de408ab81':[729,324,46],
        '777b71dd7b57e59b5f6a8b6b93ba53f2fe793a66ef99cdc7f55f7abb844aae08':[1116,863,57],
    };
    const lectores = new Map();
    function detalleFoto(o) {
        const ventana = ventanas[o?.id];
        if (!ventana || o.origen !== 'Inventario visual') return null;
        const [x,y,lado] = ventana;
        const src = 'analisis/senales/'+o.road+'_f'+String(o.frame).padStart(5,'0')+'.jpg';
        return {src,x,y,lado};
    }
    window.PlantaAlauda = {abrirGrupo, coincidentes, pictograma, detalleFoto};

    function punto(fichas, categoria, simbolo, estilo, resumen = false) {
        const referencia = !resumen && categoria==='senales' ? fichas[0] : fichas[Math.floor(fichas.length / 2)];
        const f = new ol.Feature({
            geometry:new ol.geom.Point(referencia.coord), orden_grupo:'alauda', video:VIDEO.currentName, fichas,
            n:fichas.length, position_reference:'video_camera', t:referencia.t,
            nombre:resumen ? ordenMapaNombreGrupo(categoria,fichas.length) : referencia.rotulo,
            alauda_tipo:categoria, alauda_simbolo:simbolo, alauda_resumen:resumen
        });
        estilos.set(f, estilo);
        return f;
    }
    function muestra(a) {
        const o = a.obs;
        return new ol.Feature({geometry:new ol.geom.Point(a.coord), ficha:a, position_reference:'video_camera',
            t:a.t, t0:a.t, bbox:o.bbox, lado:vaCbLadoImagen(o.bbox), class_name:o.class_name, domain:o.domain});
    }

    // Mismo umbral, orden temporal, radio, carriles y estilos de orden-mapa.js.
    // Una insignia puede caer entre dos fotos. Se conserva el GPS de la muestra
    // central en el índice y el centro de la agrupación solo en el dibujo.
    function insignias(fichas, res) {
        const familias = new Map();
        for (const a of fichas) {
            const categoria = ordenMapaCategoriaCapa(a.categoria);
            if (!familias.has(categoria)) familias.set(categoria, []);
            familias.get(categoria).push(muestra(a));
        }
        const capas = Array.from(familias, ([categoria, fs]) => ({
            categoria, capa:{getSource:() => ({getFeatures:() => fs})}
        }));
        const ocupadas = [];
        return ordenMapaAgrupar(res, capas).map(({categoria, miembros, centro, lado, t}) => {
            const dibujo = new ol.Feature({geometry:new ol.geom.Point(centro), orden_grupo:categoria,
                n:miembros.length, lado, t});
            const estilo = ordenMapaEstiloGrupo(dibujo, res);
            // Balizamiento y detecciones comparten carril. En una coincidencia
            // mover solo la etiqueta a la siguiente posición libre de lectura.
            const destino = ordenMapaPosicionGrupo(dibujo, res) || centro;
            const rumbo = Math.atan2(destino[1]-centro[1],destino[0]-centro[0]);
            let simbolo = destino;
            for (let fila=0; fila<12; fila++) {
                if (!ocupadas.some(p => Math.hypot(p[0]-simbolo[0],p[1]-simbolo[1]) < 26*res)) break;
                const giro = rumbo + [0,Math.PI/3,-Math.PI/3][fila%3];
                const d = 27*res*(1+Math.floor(fila/3));
                simbolo = [destino[0]+d*Math.cos(giro),destino[1]+d*Math.sin(giro)];
            }
            if (simbolo !== destino) {
                estilo[estilo.length-1].setGeometry(new ol.geom.Point(simbolo));
                if (estilo.length>1) estilo[0].setGeometry(new ol.geom.LineString([centro,simbolo]));
                else estilo.unshift(new ol.style.Style({zIndex:0,geometry:new ol.geom.LineString([centro,simbolo]),
                    stroke:new ol.style.Stroke({color:ordenMapaColor('--text2'),width:1,lineDash:[2,3]})}));
            }
            ocupadas.push(simbolo);
            const f = punto(miembros.map(m => m.get('ficha')), categoria, simbolo, estilo, true);
            ORDEN_MAPA.miembros.set(f, miembros);
            return f;
        });
    }

    // Reserva gráfica de la N-110 (ordenMapaFilasSenales). Sin poste ni
    // nivel acreditados se representa cada observación de forma independiente.
    // Se usa el tiempo propio de cada serie, sin el límite temporal de la demo.
    function posicionSenal(a, res, rot, puestos) {
        const [u,v] = ordenMapaPantalla(a.coord,res,rot);
        const dir = ordenMapaNormal(a.t) || [1,0];
        const izq = a.lectura?.margen ? a.lectura.margen === 'izquierda' :
            /margen izquierd|ramal izquierd/i.test(a.obs.class_name) || vaCbLadoImagen(a.obs.bbox) === 'izquierda';
        const [nx,ny] = ordenMapaPantalla(dir,izq ? -1 : 1,rot);
        const despeje = Math.max(42,ordenMapaSemiancho(res)+12) + 19*Math.abs(nx) + 18.5*Math.abs(ny);
        let x,y;
        buscar: for (let paso=0; paso<80; paso++) {
            for (let j=0; j<=2*paso; j++) {
                const m = Math.ceil(j/2)*(j%2 ? 1 : -1), d = despeje+38*(paso-Math.abs(m));
                x = u+d*nx-38*m*ny;
                y = v+d*ny+38*m*nx;
                if (!puestos.some(p => Math.abs(p.x-x)<38 && Math.abs(p.y-y)<37)) break buscar;
            }
        }
        puestos.push({x,y});
        const dx=x-u, dy=y-v;
        return [a.coord[0]+res*(Math.cos(rot)*dx+Math.sin(rot)*dy),
                a.coord[1]+res*(Math.sin(rot)*dx-Math.cos(rot)*dy)];
    }
    function senal(grupo, punta) {
        const a = grupo[0];
        const src = pictograma(a.obs), foto = detalleFoto(a.obs);
        if (src && !iconos.has(src)) iconos.set(src,new ol.style.Icon({src, ...a.lectura.tamano}));
        if (!src && foto && !lectores.has(a.id)) lectores.set(a.id,new ol.style.Icon({
            src:foto.src, size:[foto.lado,foto.lado], offset:[foto.x,foto.y], scale:29/foto.lado
        }));
        // Símbolo de consulta, sin silueta reglamentaria ni valor atribuido.
        sinCodigo ||= new ol.style.Icon({src:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(
            '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28">'+
            '<path stroke="#334858" stroke-width="2.6" d="M14 19v7M9 26h10"/>'+
            '<rect x="3" y="2" width="22" height="18" rx="4" fill="#334858"/>'+
            '<path stroke="white" fill="none" stroke-width="2.3" stroke-linecap="round" d="M11 8a3.1 2.8 0 1 1 5 2.2Q14 11.6 14 13"/>'+
            '<circle cx="14" cy="16.2" r="1.25" fill="white"/></svg>')});
        const color = signEstadoColor('sin_datos');
        marco ||= new ol.style.RegularShape({points:4, radius:22.3, angle:Math.PI/4,
            fill:new ol.style.Fill({color:'#fff'}), stroke:new ol.style.Stroke({color,width:2.5})});
        const geometry = new ol.geom.Point(punta);
        const estilo = [signOriginStyle(),
            new ol.style.Style({zIndex:0, geometry:new ol.geom.LineString([a.coord,punta]),
                stroke:new ol.style.Stroke({color:'rgba(26,39,51,0.75)', width:1.2, lineDash:[3,3]})}),
            new ol.style.Style({zIndex:2,geometry,image:marco}),
            new ol.style.Style({zIndex:3,geometry,image:src ? iconos.get(src) : lectores.get(a.id) || sinCodigo})];
        // En los dos paneles compuestos se ven ambos mensajes en el mismo anclaje.
        const extra = a.lectura?.otros[0];
        if (extra && !extra.endsWith('/s810-800.png')) {
            estilo.pop();
            [src,extra].forEach((url,i) => {
                const key = 'par'+i+url;
                if (!iconos.has(key)) iconos.set(key,new ol.style.Icon({
                    src:url, width:19, displacement:i ? [6,-6] : [-6,6]
                }));
                estilo.push(new ol.style.Style({zIndex:3+i,geometry,image:iconos.get(key)}));
            });
        }
        return punto(grupo,a.categoria,punta,estilo);
    }

    // Las cajas de balizamiento de una misma foto no son un solo elemento.
    // Separar sus símbolos en filas y mantener el hilo hasta la cámara.
    function baliza(a, res, ocupadas) {
        const m = muestra(a);
        let fila = 0, pos;
        do {
            pos = vaCbPuntaChincheta(m,res,fila++);
        } while (fila<80 && ocupadas.some(p => Math.hypot(p[0]-pos.punta[0],p[1]-pos.punta[1]) < VA_CB_ICONO_PX*res));
        ocupadas.push(pos.punta);
        const codigo = vaCbCodigo(a.obs.class_name);
        const color = vaCbColor(vaCbToken({domain:a.obs.domain,class_name:codigo}));
        const estilo = [];
        if (pos.desplazada) estilo.push(new ol.style.Style({geometry:new ol.geom.LineString([pos.origen,pos.punta]),
            stroke:new ol.style.Stroke({color:vaCbColor('--text2'), width:1, lineDash:[3,3]})}));
        if (pos.etiquetaDesplazada) estilo.push(new ol.style.Style({geometry:new ol.geom.Point(pos.ancla),
            image:new ol.style.Circle({radius:2.5, fill:new ol.style.Fill({color}), stroke:new ol.style.Stroke({color:'white',width:1})})}));
        estilo.push(new ol.style.Style({zIndex:1, geometry:new ol.geom.Point(pos.punta),image:vaCbIcono(codigo,color)}));
        return punto([a],a.categoria,pos.punta,estilo);
    }
    function detalle(fichas, res) {
        const rot = ordenMapaRotacion(), puestos = [], ocupadas = [], salida = [], grupos = new Map();
        const senales = new Map();
        for (const a of fichas) {
            if (a.categoria === 'senales') {
                // Solo reunir vistas identificadas del mismo objeto. Compartir GPS no basta.
                const clave=[...a.coord,a.obs.frame,a.lectura?.principal || a.id].join('|');
                if (!senales.has(clave)) senales.set(clave,[]);
                const vistas=senales.get(clave);
                if (a.lectura?.principal===a.id) vistas.unshift(a);
                else vistas.push(a);
            }
            else if (a.categoria === 'balizamiento') salida.push(baliza(a,res,ocupadas));
            else {
                // Compartir un símbolo de cámara no desduplica observaciones.
                const tipo = a.categoria === 'contencion' ? [a.obs.class_name,vaCbLadoImagen(a.obs.bbox)] : [];
                const clave = [a.categoria,...a.coord,...tipo].join('|');
                if (!grupos.has(clave)) grupos.set(clave,[]);
                grupos.get(clave).push(a);
            }
        }
        for (const vistas of senales.values()) salida.push(senal(vistas,posicionSenal(vistas[0],res,rot,puestos)));
        const bases = new Map();
        for (const grupo of grupos.values()) {
            const a = grupo[0];
            if (a.categoria === 'contencion') {
                const m = muestra(a);
                const estilo = vaCbEstiloTramo(m,res);
                salida.push(punto(grupo,a.categoria,vaCbGeometriaTramo(m,res).getCoordinates(),estilo));
            } else {
                if (!bases.has(a.categoria)) bases.set(a.categoria,visionObservationBaseStyle(a.categoria));
                salida.push(punto(grupo,a.categoria,a.coord,bases.get(a.categoria)));
            }
        }
        return salida;
    }
    function actualizar() {
        pendiente = false;
        const fuente = capa.getSource(), fichas = fichasVisibles(), res = map.getView().getResolution();
        porCamara = new Map();
        for (const a of fichas) {
            const key = a.coord.join(',');
            if (!porCamara.has(key)) porCamara.set(key,[]);
            porCamara.get(key).push(a);
        }
        const activas = fichas.filter(a => !a.lectura?.descartada);
        const puntos = ordenMapaAgrupa(res) ? insignias(activas,res) : detalle(activas,res);
        fuente.clear(true);
        if (puntos.length) fuente.addFeatures(puntos);
    }
    function programar() {
        if (!pendiente) { pendiente=true; requestAnimationFrame(actualizar); }
    }

    document.addEventListener('DOMContentLoaded', () => {
        const enlace = elem('inventario-foto');
        const imagen = document.createElement('img');
        imagen.id = 'alauda-foto-inventario';
        imagen.alt = 'Fotografía de contraste del elemento seleccionado';
        imagen.style.cssText = 'display:block;width:100%;height:auto;max-height:34vh;object-fit:contain';
        enlace.prepend(imagen);
        const sincronizarFoto = () => {
            const href = enlace.hidden ? null : enlace.getAttribute('href');
            if (href && imagen.getAttribute('src') !== href) imagen.src = href;
            if (!href) imagen.removeAttribute('src');
        };
        new MutationObserver(sincronizarFoto).observe(enlace, {attributes:true, attributeFilter:['href','hidden']});
        sincronizarFoto();
        capa = new ol.layer.Vector({source:new ol.source.Vector(),zIndex:112,renderBuffer:280,style:f=>estilos.get(f)});
        capa.set('alauda_grupos',true);
        map.addLayer(capa);
        function vigilar(layer) {
            if (vigiladas.has(layer) || !(layer===inventarioEstudio.capa || Object.values(VISION.layers).includes(layer))) return;
            vigiladas.add(layer);
            const anterior=layer.getStyleFunction();
            layer.setStyle((f,res) => {
                const camara = f.get('position_reference')==='video_camera' ||
                    (f.get('inventario_contrastado_id') && !f.get('es_elemento'));
                return camara ? null : anterior(f,res);
            });
            layer.on('change',programar);
            layer.on('change:visible',programar);
            programar();
        }
        const candidatas = ordenMapaCandidatas;
        ordenMapaCandidatas = () => candidatas().filter(({capa:layer})=>!vigiladas.has(layer));
        map.getLayers().getArray().forEach(vigilar);
        map.getLayers().on('add', e=>vigilar(e.element));
        map.getLayers().on('remove', e=>{ if (vigiladas.has(e.element)) programar(); });
        map.getView().on(['change:resolution','change:rotation'],programar);
        programar();
    });
})();
