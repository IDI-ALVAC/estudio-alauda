// Respuestas de Estudio para los tres montajes de fotografías de Alauda.
(() => {
    'use strict';
    const root = new URL('./', document.currentScript.src);
    const roads = ['M-612', 'N-630', 'CU-V-3321'];
    const domains = {'Firmes':'firme', 'Señalización':'senal', 'Marcas Viales':'marcas_viales',
        'Contención y balizamiento':'contencion_balizamiento'};
    const source = 'CSV de posiciones de Alauda';
    const sourceZ = 'IGN/CNIG · MDT5, cota del terreno natural';
    const independent = 'Planta independiente de 3.502 filas. Las 3.504 fotografías carecen de correspondencia acreditada.';
    const hashOk = digest => /^[a-f0-9]{64}$/.test(digest);
    const fc = features => ({type:'FeatureCollection', features});
    const reply = (data,status=200) => Response.json(data,{status});
    const allowed = new Set(roads.map(road => road+'.mp4'));
    const rows = new Map(), studyCache = new Map(), observationCache = new Map();
    let cataloguePromise;
    async function read(path) {
        const answer = await fetch(new URL(path,root));
        if (!answer.ok) throw Error('Recurso de Alauda sin acceso: '+path);
        return answer;
    }
    const jsonFile = async path => (await read(path)).json();
    function memo(cache,key,load) {
        if (!cache.has(key)) cache.set(key,load().catch(error=>{cache.delete(key);throw error;}));
        return cache.get(key);
    }
    function formatPk(p) {
        const rounded = Math.round(p*1000);
        return Math.floor(rounded/1000)+'+'+String(rounded%1000).padStart(3,'0');
    }
    function referenciasPk(road,trace) {
        const filas=[];
        for(const [i,p] of trace.puntos.entries()){
            if(Number.isFinite(p.pk) && Number.isFinite(p.metros))
                filas.push({p,i,pk:p.pk+p.metros/1000});
        }
        if(!filas.length)return [];
        const muestra=new Set([filas[0],filas.at(-1)]);
        const valores=filas.map(f=>f.pk);
        for(let km=Math.ceil(Math.min(...valores));km<=Math.floor(Math.max(...valores));km++){
            const cercana=filas.reduce((a,b)=>Math.abs(a.pk-km)<=Math.abs(b.pk-km)?a:b);
            muestra.add(cercana);
        }
        return [...muestra].sort((a,b)=>a.i-b.i).map(({p,i,pk})=>({
            type:'Feature',geometry:{type:'Point',coordinates:[p.lon,p.lat]},properties:{
                nombre:road+' · PK '+formatPk(pk)+' · fila '+(i+1),tipo:'Fila de posición del proveedor',
                carretera:road,pk,fila:i+1,fuente:source,origen:trace.csv_sha256,
                uso:trace.independiente?'Planta independiente del montaje':'Posición por fotografía'
            }
        }));
    }
    async function loadCatalogue() {
        const [coverage,media,index] = await Promise.all(['datos/cobertura.json','media/capitulos.json','datos-nativos/indice.json'].map(jsonFile));
        const result = new Map();
        for (const road of roads) {
            const c=coverage.find(v=>v.via===road), m=media.carreteras[road], i=index[road];
            const name=road+'.mp4', sha=c?.video_sha256;
            if (!hashOk(sha) || sha!==i?.fuente_sha256 || c.indice_sha256!==i.indice_sha256 ||
                m?.fotogramas!==c.fotogramas || m.fps!==c.fps || i.figuras!==Object.values(c.figuras).reduce((a,b)=>a+b,0))
                throw Error('La identidad del vídeo y la de sus figuras difieren en '+road);
            let frame=0, size=0;
            for (const [k,p] of m.capitulos.entries()) {
                if (!hashOk(p.sha256) || p.src!=='media/'+road+'/'+String(k+1).padStart(2,'0')+'.mp4' ||
                    p.primer_fotograma!==frame || p.inicio!==frame/m.fps || p.fin!==(frame+p.fotogramas)/m.fps ||
                    !Number.isInteger(p.fotogramas) || p.fotogramas<=0 || p.bytes<=0)
                    throw Error('Se interrumpe la sucesión verificada de capítulos en '+road);
                frame+=p.fotogramas;size+=p.bytes;
            }
            if (!frame || frame!==c.fotogramas || m.duracion!==frame/c.fps) throw Error('Montaje incompleto de '+road);
            const trace=await jsonFile('datos/'+road+'-traza.json');
            if (trace.carretera!==road || trace.video_sha256!==sha || trace.puntos.length!==c.posiciones ||
                trace.independiente!==c.posicion_independiente || trace.fps!==c.fps || trace.fotogramas!==c.fotogramas)
                throw Error('Las filas del proveedor corresponden a otra identidad.');
            const pk=p=>Number.isFinite(p.pk)&&Number.isFinite(p.metros)?p.pk+p.metros/1000:null;
            const first=pk(trace.puntos[0]), last=pk(trace.puntos.at(-1)), sync=!trace.independiente;
            let label=road+' · PK sin confirmar';
            if (first!==null && last!==null) label=road+(sync?' · PK ':' · PK sin confirmar en fotos · PK ')+
                formatPk(first)+'–'+formatPk(last)+(sync?'':' en planta');
            const playback={available:true,proxy:true,source_sha256:sha,proxy_sha256:m.capitulos[0].sha256,
                url:'/media/playback/'+sha+'.h264.mp4',public_url:new URL(m.capitulos[0].src,root).href,
                codec:'h264',source_size:i.dimensiones,proxy_size:[1280,640],fps:c.fps,
                frame_count:c.fotogramas,duration:m.duracion};
            const row={name,label,sha256:sha,size,apto_estudio:true,motivos:[],
                medios:{video:true,audio:false,geo:sync,resolucion:'1280×640',fps:c.fps,duracion:m.duracion,codec:'h264'},
                track:{found:sync,source,points:sync?c.posiciones:0,fresh:true},playback,
                automatic_video:false,vision_video_masks:false,nube:{available:false},review_points:i.review_points,
                conteos:c.figuras,fotogramas_analizados:c.fotos_analizadas};
            result.set(name,{road,row,c,m,i,trace,referencias:referenciasPk(road,trace)});
        }
        for (const [name,info] of result) rows.set(name,info);
        return result;
    }
    const catalogue=()=>cataloguePromise ||= loadCatalogue().catch(error=>{cataloguePromise=null;throw error;});
    async function estudio(name) {
        if (!allowed.has(name)) throw Error('La identidad no figura en las tres series de Alauda.');
        return memo(studyCache,name,async()=>{
            const {road,row,c,m,i,trace}=(await catalogue()).get(name);
            const territory=await jsonFile('territorio/recursos/'+road+'/corredor.json');
            if (territory.carretera!==road || territory.csv_sha256!==trace.csv_sha256 ||
                territory.sincronizado===trace.independiente || territory.puntos.length!==trace.puntos.length)
                throw Error('El terreno y el CSV proceden de diferentes recorridos.');
            const traza=trace.puntos.map((p,n)=>{
                const ground=territory.puntos[n], pk=Number.isFinite(p.pk)&&Number.isFinite(p.metros)?p.pk+p.metros/1000:null;
                if (![p.lon,p.lat,ground[2]].every(Number.isFinite) || ground[4]!==p.pk || ground[5]!==p.metros)
                    throw Error('No coincide la identificación de la fila '+(n+1)+' del corredor.');
                const q={lon:p.lon,lat:p.lat,t:trace.independiente?null:n/c.fps,pk,segment:0,distancia_m:ground[2],
                    medidas:[{nombre:'Fila del proveedor',valor:n+1,unidad:'',fuente:source},
                        {nombre:'Distancia acumulada en planta',valor:ground[2],unidad:'m',fuente:'CSV · ETRS89 / UTM 30N'}]};
                if (pk!==null) q.medidas.push({nombre:'PK del proveedor',valor:pk,unidad:'km',fuente:source});
                if (Number.isFinite(ground[3])) Object.assign(q,{z:ground[3],fuenteZ:sourceZ});
                return q;
            });
            const reportes=Object.fromEntries(['tecnico','resumen','conservacion'].map(v=>[v,{
                pdf:'informe/'+road+'-'+v+'.pdf',html:'informe/'+road+'-'+v+'.html'}]));
            return {name,road,sha256:row.sha256,label:row.label,fuente:source+' · '+trace.csv_sha256,fuenteZ:sourceZ,
                sincronizado:!trace.independiente, fps:c.fps, fotogramas:c.fotogramas,duracion:m.duracion, traza,
                cobertura:c,capitulos:m.capitulos,review_points:i.review_points, reportes,
                terrenoUrl:new URL('territorio/recursos/'+road+'/superficie.json',root).href};
        });
    }
    function track(d,row) {
        const points=d.sincronizado?d.traza.map(p=>({t:p.t,lon:p.lon,lat:p.lat,pk:p.pk,
            ele:p.z,fuente_z:p.fuenteZ,segment:0})):[], coords=points.map(p=>[p.lon,p.lat]);
        const xs=points.map(p=>p.lon),ys=points.map(p=>p.lat);
        return {ok:true,found:points.length>0,video:d.name,video_sha256:d.sha256,source:d.fuente,
            message:d.sincronizado?'Una fila de Alauda por fotografía. Tiempo de montaje.':independent,
            posicion_proveedor:d.sincronizado?{proveedor:'Alauda',muestreo:'fotograma',tiempo:'montaje'}:null,
            duration:d.duracion,point_count:points.length,length_km:points.length?d.traza.at(-1).distancia_m/1000:0,
            bbox:coords.length?[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]:null,
            geojson:{type:'Feature',properties:{fuente:source},geometry:{type:'MultiLineString',coordinates:coords.length?[coords]:[]}},
            points,cached:true,medios:row.medios};
    }
    function groupFor(category,label) {
        // El hito HB sigue siendo balizamiento aunque su soporte sea una barrera.
        if (category==='Contención y balizamiento' && /^HB\b/i.test(label)) return 'balizamiento';
        if (category==='Contención y balizamiento')
            return /^(BA|BH|IPN|PS|CP|PR)\b/.test(label) || /barrera|pretil/i.test(label)?'contencion':'balizamiento';
        return {'Firmes':'firmes','Señalización':'senales','Marcas Viales':'marcas_viales'}[category];
    }
    const sourceId=(category,origin)=>domains[category]+' · '+origin;
    async function loadObservations(name) {
        const {i,c}=(await catalogue()).get(name),d=await estudio(name);
        const bytes=await (await read(i.recurso)).arrayBuffer();
        const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
        if (digest!==i.sha256) throw Error('No coincide la huella de las figuras de '+d.road);
        const buffer=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
        const items=await new Response(buffer).json();
        if (items.road!==d.road || items.sha256!==d.sha256 || items.indice!==c.indice_sha256 || items.figuras.length!==i.figuras)
            throw Error('El archivo de figuras corresponde a otra serie.');
        const observations=[],elementos=[],sources=new Map();
        for (const item of items.figuras) {
            const frame=item.f,t=frame/d.fps,id=item.id,group=groupFor(item.categoria,item.clase);
            const p=d.sincronizado?d.traza[frame]:null,camara=p?{lon:p.lon,lat:p.lat,pk_km:p.pk}:null;
            const sid=sourceId(item.categoria,item.origen);
            if (!sources.has(sid)) sources.set(sid,{id:sid,domain:domains[item.categoria],
                label:item.categoria+' · '+item.origen,sha256:i.sha256,kind:'prepared',parameters:{source_fps:d.fps}});
            const mask=item.anillos?{source:'alauda_pinhole_panorama',coordinate_system:'image_normalized',
                transform:{image_size:i.dimensiones},
                video_sha256:d.sha256,paths:item.anillos}:null;
            const obs={id,frame,t,source_fps:d.fps,source:sid,source_video:name,association:'verified',
                domain:domains[item.categoria],group,class_name:item.clase,class_label:item.clase,origen:item.origen,
                fuente:item.fuente,vista:item.vista,review_status:'pendiente',evaluation_complete:false,
                position_reference:p?'video_camera':'unavailable',lat:p?.lat??null,lon:p?.lon??null,pk:p?.pk??null,
                road:d.road,bbox:item.bbox??null,segmentation:mask,geometry_type:mask?'segmentation':item.bbox?'bbox':'sin delimitar'};
            if (Number.isFinite(item.confianza)) obs.confidence=item.confianza;
            if (item.resultado || item.contraste) obs.state=item.resultado || item.contraste;
            observations.push(obs);
            if (item.foto) {
                elementos.push({id,grupo:group,clase:item.clase,descripcion:item.clase,lado:'sin determinar',
                    t,pts_s:t,frame,camara,aviso_posicion:p?'':independent,
                    vinculos:[{fuente_sha256:i.sha256,id,frame}],evidencias:[{id,frame,t,pts_s:t,camara,
                        origen:item.origen,imagen_sha256:item.foto_sha256,image_url:item.foto}]});
            }
        }
        return {ok:true,association:'verified',video:name,video_sha256:d.sha256,observations,sources:[...sources.values()],
            warnings:[d.sincronizado?'La posición del CSV corresponde a la fotografía.':independent,
                'Procedencia por figura: propuesta V2, localizador óptico, inventario o revisión visual.'],
            inventario_contrastado:{version:1,video:name,video_sha256:d.sha256,sha256:i.sha256,marcas:[],
                disponible:elementos.length>0,mostrar_acceso_fichas:elementos.length>0,elementos}};
    }
    const observations=name=>memo(observationCache,name,()=>loadObservations(name));
    const maskSource=mask=>mask?.source==='alauda_pinhole_panorama';
    function aligned(entry) {
        if (typeof VIDEO==='undefined' || !maskSource(entry?.mask)) return false;
        const row=rows.get(VIDEO.currentName),item=entry.item,player=VIDEO.el;
        if (!row || !player || !item || VIDEO.sourceSha!==row.row.sha256 || entry.mask.video_sha256!==row.row.sha256 ||
            item.source_video!==row.row.name || item.t!==item.frame/row.c.fps || item.source_fps!==row.c.fps ||
            player.videoWidth!==1280 || player.videoHeight!==640) return false;
        const piece=row.m.capitulos.find(p=>p.primer_fotograma<=item.frame && item.frame<p.primer_fotograma+p.fotogramas);
        if (!piece) return false;
        const local=window.AlaudaEscritorio?.videoURL?.(row.row.name);
        return player.currentSrc===new URL(piece.src,root).href || !!local && player.currentSrc===new URL(local,root).href;
    }
    let lastImage;
    async function evidence(name,id) {
        const obs=(await observations(name)).observations.find(o=>o.id===id);
        if (!obs) return reply({ok:false,error:'La figura no pertenece a esta serie.'},404);
        if (lastImage?.id===id && lastImage.video===name) return reply(lastImage);
        const road=rows.get(name).road, frame=await AlaudaPages.capturar(road,obs.frame);
        let crop=frame;
        if (obs.bbox) {
            const img=new Image();img.src=frame;await img.decode();
            const [bx,by,bw,bh]=obs.bbox, w=img.naturalWidth,h=img.naturalHeight,margin=4;
            const x=Math.max(0,Math.floor(bx*w)-margin),y=Math.max(0,Math.floor(by*h)-margin);
            const canvas=document.createElement('canvas');
            canvas.width=Math.min(w,Math.ceil((bx+bw)*w)+margin)-x;
            canvas.height=Math.min(h,Math.ceil((by+bh)*h)+margin)-y;
            canvas.getContext('2d').drawImage(img,x,y,canvas.width,canvas.height,0,0,canvas.width,canvas.height);
            crop=canvas.toDataURL('image/jpeg',.92);
        }
        lastImage={ok:true,video:name,video_sha256:rows.get(name).row.sha256,id,t:obs.t,frame:obs.frame,bbox:obs.bbox,
            segmentation:!!obs.segmentation,origen:obs.origen,imagenes:{frame,crop}};
        return reply(lastImage);
    }
    const apiNames=new Set(['catalog','eje','ejes-recorrido','markerposts','markerposts-bbox','inventory',
        'videos','media-videos','study-videos','playback','track','video-track','media-telemetry','study-analysis',
        'vision-capabilities','vision-detections','vision-tracking','vision-video-masks','signs-cache','detection-evidence','firme-tramos']);
    async function responder(url,opts={}) {
        const api=url.pathname.replace(/^\/api\//,'');
        if (!apiNames.has(api)) return null;
        if ((opts.method||'GET').toUpperCase()!=='GET') return reply({ok:false,error:'Consulta de solo lectura.'},405);
        try {
            const cat=await catalogue(),file=url.searchParams.get('file'),info=cat.get(file);
            if (file&&!info) return reply({ok:false,error:'Serie ajena al catálogo de Alauda.'},404);
            if (['videos','media-videos','study-videos'].includes(api)) return reply({ok:true,videos:info?[info.row]:[...cat.values()].map(v=>v.row)});
            if (api==='vision-capabilities') return reply({available:true,domains:Object.entries(domains).map(([label,id])=>({id,label,classes:[],models:[]})),
                datasets:[],catalog_source:'Alauda · resultados preparados',inference_executed:false});
            if (api==='catalog') return reply({roads:roads.map(name=>({name,denominacion:name})),road_count:roads.length,
                resolved_road_count:roads.length,unresolved_roads:[]});
            if (api==='inventory') return reply({ok:true,senalizacion:[],inventario:[],fuente:'Inventario por vídeo en vision-detections.'});
            if (api==='markerposts' || api==='markerposts-bbox') {
                const road=url.searchParams.get('road'),bbox=url.searchParams.get('bbox')?.split(',').map(Number);
                if(bbox && (bbox.length!==4 || !bbox.every(Number.isFinite))) return reply({ok:false,error:'Extensión de mapa no válida.'},400);
                const features=[...cat.values()].filter(info=>!road || info.road===road).flatMap(info=>info.referencias).filter(f=>{
                    const [x,y]=f.geometry.coordinates;
                    return !bbox || x>=bbox[0]&&y>=bbox[1]&&x<=bbox[2]&&y<=bbox[3];
                });
                return reply({...fc(features),fuente:'Filas del CSV de Alauda en los extremos y próximas a cada kilómetro entero.'});
            }
            if (api==='eje' || api==='ejes-recorrido') {
                const road=url.searchParams.get('road'),selected=api==='eje'?roads.filter(r=>r===road):roads;
                const features=selected.map(r=>({type:'Feature',properties:{matricula:r,carretera:r,denominacion:r,
                    tipo:'Traza del proveedor',fuente:source},geometry:{type:'LineString',
                    coordinates:cat.get(r+'.mp4').trace.puntos.map(p=>[p.lon,p.lat])}}));
                return reply(fc(features));
            }
            if (!info) return reply({ok:false,error:'Falta la identidad del montaje.'},400);
            if (api==='playback') return reply(info.row.playback);
            if (api==='vision-tracking') return reply({ok:false,available:false,error:'Sin pistas de seguimiento por objeto acreditadas.'},404);
            if (api==='vision-video-masks') return reply({video:file,video_sha256:info.row.sha256,observations:[],
                motivo:'Máscaras por fotograma en vision-detections.'});
            if (api==='firme-tramos') return reply({...fc([]),metadata:{video:file,motivo:'Sin clasificación de firme por hectómetro.'}});
            if (api==='signs-cache') return reply({ok:true,video:file,video_sha256:info.row.sha256,signs:[],total:0,
                geojson:fc([]),warnings:['Inventario visual y localizador óptico identificados con su procedencia en las categorías.']});
            if (api==='study-analysis') return reply({ok:true,video:file,video_sha256:info.row.sha256,medios:info.row.medios,
                fotogramas_analizados:info.c.fotos_analizadas,conteos:info.c.figuras});
            if (api==='detection-evidence') return url.searchParams.has('id')?await evidence(file,url.searchParams.get('id')):reply({items:{},video:file});
            if (api==='vision-detections') return reply(await observations(file));
            return reply(track(await estudio(file),info.row));
        } catch(e) {return reply({ok:false,error:e.message},422);}
    }
    window.AlaudaAPI={responder,estudio,esMascara:maskSource,anillos:mask=>maskSource(mask)?{version:2,paths:[mask.paths]}:null,alineada:aligned};
})();
