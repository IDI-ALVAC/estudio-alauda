'use strict';
(()=>{
    const informes=el('study-report-body').querySelector('.estudio-sec');
    const selector=informes.querySelector('#report-variant'),boton=informes.querySelector('[data-page=informe]');
    informes.replaceChildren(selector,boton);boton.textContent='Generar informe';boton.title='Consultar el informe preparado de la vía seleccionada';
    pages.informe=()=>('informe/index.html?variante='+encodeURIComponent(selector.value));
    const audio=el('study-locucion-body').querySelector('.estudio-sec');
    for(const c of audio.querySelectorAll('button,select')){
        c.disabled=true;c.title='El montaje carece de pista de audio. La distribución no incluye tomas de voz.';
    }
    const nota=el('transcript-status');nota.style.display='block';
    nota.textContent='El montaje de fotografías carece de pista de audio. Esta edición no distribuye locuciones ni transcripciones.';
    document.addEventListener('alauda-descargar-carretera',()=>{selector.value='tecnico';});
})();
