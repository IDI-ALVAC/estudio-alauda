// El programa de la N-110 llama a estas rutas; aquí se resuelven con los recursos de esta edición.
(() => {
    'use strict';
    const base = new URL('./', document.currentScript.src);
    const original = window.fetch.bind(window);
    const vacias = {
        '/api/coex-status':{state:'no_layers',layers:[],warnings:[]}, '/api/plugins':{plugins:[]},
        '/api/nubes-list':{nubes:[],cases:[]}, '/api/mapillary-token':{token:''},
        '/api/session':{token:'consulta-alauda'}, '/api/estado-servicios':{gis:true,informes:true,ia:false,whisper:false,gemelo:false}
    };
    window.fetch = async (input,opts={}) => {
        const url = new URL(input instanceof Request ? input.url : input, location.href);
        if (url.origin !== base.origin) return original(input,opts);
        const ruta = url.pathname.startsWith(base.pathname) ? '/' + url.pathname.slice(base.pathname.length) : url.pathname;
        if (/^\/data\/cache\/coex_(accidentes|expedientes|denuncias|incidencias)\.geojson$/.test(ruta))
            return Response.json({type:'FeatureCollection',features:[],fuente:'Sin registros GeoCOEX en esta entrega.'});
        if (!ruta.startsWith('/api/')) return original(input,opts);
        url.pathname = ruta;
        const signal = opts.signal || (input instanceof Request ? input.signal : null);
        signal?.throwIfAborted();
        const local = await window.AlaudaEscritorio?.responder?.(url,opts);
        const datos = local || await window.AlaudaAPI?.responder?.(url,opts);
        signal?.throwIfAborted();
        if (datos) return datos;
        if (Object.hasOwn(vacias,ruta)) return Response.json(vacias[ruta]);
        return Response.json({ok:false,disponible:false,error:'Sin datos preparados para esta consulta en Alauda.'},{status:404});
    };
    const entrada = new URL(location.href);
    entrada.searchParams.set('read_only','1');
    if (!entrada.searchParams.has('video')) entrada.searchParams.set('video','M-612.mp4');
    if (!entrada.searchParams.has('abrir_estudio')) entrada.searchParams.set('abrir_estudio','1');
    history.replaceState(null,'',entrada);
})();
