'use strict';
const intervisibilidadPages=(()=>{
    let celdas;
    async function leer(carpeta) {
        const catalogo=await (await fetch(carpeta+'mdt5.json')).json();
        return Promise.all(catalogo.map(async t=>{
            const r=await fetch(carpeta+t.archivo);
            if(!r.ok)throw Error('Falta el recorte de terreno '+t.archivo);
            const z=new DataView(await r.arrayBuffer());
            if(z.byteLength!==4*t.columnas*t.filas)throw Error('El rasgo de terreno tiene dimensiones incoherentes.');
            return {...t,z};
        }));
    }
    function muestra(x,y,tiles) {
        for(const t of tiles){
            const cx=(x-t.x)/t.paso_x,cy=(t.y-y)/t.paso_y;
            if(cx<0 || cy<0 || cx>t.columnas-1 || cy>t.filas-1)continue;
            const ix=Math.min(Math.floor(cx),t.columnas-2),iy=Math.min(Math.floor(cy),t.filas-2),dx=cx-ix,dy=cy-iy;
            const at=(a,b)=>t.z.getFloat32(4*(b*t.columnas+a),true);
            const valores=[at(ix,iy),at(ix+1,iy),at(ix,iy+1),at(ix+1,iy+1)];
            if(!valores.every(Number.isFinite))continue;
            const [a,b,c,d]=valores;
            return (a*(1-dx)+b*dx)*(1-dy)+(c*(1-dx)+d*dx)*dy;
        }
        return null;
    }
    return async (p,corredor)=>{
        const centros=['a','b'].map(s=>p.has('fila_'+s)?corredor.puntos[Number(p.get('fila_'+s))-1].slice(0,2):
            [Number(p.get('x_'+s)),Number(p.get('y_'+s))]);
        const [a,b]=centros,longitud=Math.hypot(b[0]-a[0],b[1]-a[1]);
        const res={distancia_m:Math.round(longitud*100)/100,margen_minimo_m:null};
        if(longitud<10||longitud>2000)return {...res,estado:'distancia_fuera_de_rango'};
        if(!celdas)celdas=leer('recursos/'+encodeURIComponent(p.get('carretera'))+'/').catch(e=>{celdas=null;throw e;});
        const tiles=await celdas, pasos=Math.ceil(longitud/5),z=[];
        for(let i=0;i<=pasos;i++)z.push(muestra(a[0]+(b[0]-a[0])*i/pasos,a[1]+(b[1]-a[1])*i/pasos,tiles));
        res.muestras=z.length;res.muestras_con_cota=z.filter(v=>v!==null).length;
        if(res.muestras_con_cota!==res.muestras)return {...res,estado:'sin_cobertura'};
        const h0=z[0]+Number(p.get('altura_a')),h1=z.at(-1)+Number(p.get('altura_b'));
        let margen=Infinity,idx=0;
        for(let i=1;i<pasos;i++){
            const m=h0+(h1-h0)*i/pasos-z[i];
            if(m<margen){margen=m;idx=i;}
        }
        return {...res,estado:margen>0?'libre_estimada':'interceptada_estimada',margen_minimo_m:Math.round(margen*1000)/1000,
            distancia_al_minimo_m:Math.round(longitud*idx/pasos*100)/100};
    };
})();
