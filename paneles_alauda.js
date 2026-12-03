'use strict';
(() => {
    const source=el('carretera'),road=el('study-road-body').querySelector('.estudio-sec');
    const extra=document.createElement('optgroup');
    extra.label='Consultas del recorrido';
    extra.append(new Option('Datos y posiciones del recorrido…','__fuentes'),new Option('Inventario, análisis y revisión…','__revision'));
    source.append(extra);
    const dialog=el('study-vision-details');
    const header=dialog.querySelector('header');
    dialog.replaceChildren(header);
    document.body.append(dialog);
    const sources=document.createElement('div'), review=document.createElement('div');
    for (const control of [el('study-alauda-open'),el('video-track-info'),road.querySelector('#ir-frame').closest('details')])sources.append(control);
    const admission=el('alauda-admision');
    for(const control of [el('cobertura'),el('alauda-inventario-senales'),el('automatic-road-plan'),el('study-open-inventory'),
        el('study-open-review-points'),el('study-compare-points')])review.append(control);
    dialog.append(sources,review);
    function display(group){
        const viewingSources=group==='__fuentes';
        el('study-vision-details-title').textContent=viewingSources?'Datos y fuentes del recorrido':'Datos y revisión';
        sources.hidden=!viewingSources;review.hidden=viewingSources;
        if(!dialog.open)dialog.showModal();
    }
    // Los controles integrados abren el mapa, el vídeo, el informe o la ficha de anexo.
    dialog.addEventListener('click',e=>{
        const b=e.target.closest('button');
        if(b && (b.dataset.page || b.closest('#alauda-lista-anexos,#fotos-anexas-listado,#alauda-inventario-senales,#automatic-road-plan') || /^study-go-|^cenital-video$/.test(b.id)))dialog.close();
    },true);
    el('study-cenital').addEventListener('change',()=>dialog.close());
    const load=source.onchange;
    source.onchange=e=>{
        if(!source.value.startsWith('__'))return load(e);
        const choice=source.value;source.value=track?.carretera || 'M-612';display(choice);
    };
    function link(n,group,label){
        n.tabIndex=0;n.title=label;n.setAttribute('role','button');n.setAttribute('aria-haspopup','dialog');
        n.onclick=()=>display(group);
        n.onkeydown=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();n.click();}};
    }
    const status=el('video-status');
    link(status,'__fuentes','Consultar posición, vista cenital');
    link(el('vision-count-origin'),'__revision','Abrir el inventario, las señales y la revisión');
    function ready(){
        if(!track)return;
        status.style.display='block';
        const icon=document.createElement('i');icon.className='fa-solid fa-circle-check';icon.style.color='var(--success)';
        const description=track.independiente?'Planta independiente · posiciones de Alauda':'Posición por fotograma de Alauda';
        status.replaceChildren(icon,document.createTextNode(' '+description));
        el('estado').textContent='';
        for(const [key,qualifier] of [['senales','del inventario de señales'],['contencion_balizamiento','detecciones']]){
            const count=el('vision-count-'+key);
            count.textContent=parseInt(count.textContent,10)+' '+qualifier;
        }
        if(admission && !admission.childElementCount)admission.hidden=true;
    }
    if(admission)new MutationObserver(()=>{admission.hidden=!admission.childElementCount;}).observe(admission,{childList:true});
    document.addEventListener('alauda-carretera',ready);
    document.addEventListener('alauda-descargar-carretera',()=>{if(dialog.open)dialog.close();status.style.display='none';});
    if(track)ready();
})();
