# Estudio de carretera de Alauda

Sirva esta carpeta como contenido estático. La entrada es `index.html`. Los recursos, capítulos y descargas usan rutas relativas al directorio del estudio. La aplicación se ha probado bajo `/estudio-n110/alauda/`.

| Recorrido | Fotografías del montaje | Cadencia | Capítulos H.264 | Fotos con análisis automático | Fotografías revisadas para Señalización | Posición |
|---|---:|---:|---:|---:|---:|---|
| M-612 | 1.462 | 2 fps | 19 | 295 | 9 | Una fila del proveedor por foto. Sin PK acreditado. |
| N-630 | 523 | 5 fps | 3 | 108 | 9 | Una fila del proveedor por foto. PK en las filas con referencia. |
| CU-V-3321 | 3.504 | 5 fps | 16 | 705 | 13 | La planta conserva 3.502 filas; se consulta por separado del vídeo. |

El tiempo pertenece al montaje de fotos 360°. La posición del vehículo en M-612 y N-630 identifica dónde se tomó la foto. La localización del objeto observado queda sin medir. En CU-V-3321 se desconoce qué dos fotos carecen de posición. Las cuatro categorías arrancan apagadas y distinguen la propuesta automática, la observación visual y el contraste disponible. Los recuentos se refieren a figuras en fotografías, con posible repetición de un mismo objeto.

El mapa y el gemelo del recorrido utilizan la polilínea del proveedor, la cartografía IGN, la ortofoto PNOA y el terreno MDT5. La intervisibilidad calcula la recta entre dos puntos sobre el terreno desnudo y excluye edificios, vehículos y vegetación. La medición sobre fotograma se expresa en píxeles. La distancia real en la calzada requiere una referencia adicional.

**Informe → Generar informe** abre las variantes técnica, resumen y conservación. En la misma pantalla puede consultar las páginas del PDF o descargarlo. Las correcciones del etiquetador y las notas del informe se guardan en el navegador que las crea. Descargue el JSON de etiquetas o el HTML de revisión para conservarlos como archivos propios. Las tres secuencias carecen de audio de cámara.

El [manifiesto](manifiesto.json) enumera los recursos, tamaños y huellas SHA-256. El [índice de capítulos](media/capitulos.json) indica los límites de tiempo de cada archivo y la [cobertura por carretera](datos/cobertura.json) recoge el análisis y las figuras de cada categoría.
