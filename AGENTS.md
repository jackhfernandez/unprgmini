# UNPRG Mini — instrucciones para agentes

Visor educativo, no oficial, de la Ciudad Universitaria de la Universidad Nacional Pedro Ruiz Gallo en Lambayeque. Empieza por [contexto del proyecto](docs/contexto.md), [arquitectura](docs/arquitectura.md), [fuentes y levantamiento](docs/datos.md) y el [tablero de tareas](docs/tareas.md). El [índice](docs/README.md) reúne el resto: funciones, decisiones (ADR), despliegue y glosario.

Antes de escribir cualquier línea de código, ejecuta `git fetch origin` e integra los cambios remotos pertinentes en tu rama. Revisa primero el estado de Git y conserva los cambios locales; en un `main` limpio, actualízalo con `git merge --ff-only origin/main`. Si no puedes descargar o integrar el remoto sin afectar trabajo ajeno, resuelve ese bloqueo antes de escribir código.

## Decisiones del proyecto

- Demo estática en español: React, TypeScript, Vite y CSS. Canvas 2D para la maqueta isométrica en pixel art; HTML para controles, directorio y fichas. Nada en el visor requiere credenciales ni un servicio de mapas en tiempo real.
- El mapa abre a pantalla completa entre la puerta de Juan XXIII con 2 de Mayo y la Plaza del Saber. Hay un botón para ver el campus completo. El referente visual es Tiny Lima; usar arte y nombre propios.
- `src/data/campus.geojson` contiene geometría OSM importada. `src/data/places.json` contiene el directorio con IDs estables que se comparten como `?lugar=...` y la procedencia que muestra cada ficha. Indica en la procedencia si falta confirmar la identificación en campo. La cobertura del dibujo está en `src/data/campus.ts`.
- Distingue geometría abierta, arte aproximado y lugares verificados. Hoy se dibuja todo el perímetro OSM; si la cobertura se recorta, lo que quede fuera se muestra con trama. Los edificios sin identificar no tienen ficha; nunca inventes un nombre, piso, acceso, horario o disponibilidad.
- Las capturas en `../unprgmini_resources/` son referencias locales. No copies ni calques imágenes o datos de Google Maps para el repositorio o el visor. Añade solo fotos propias o material cuya publicación se haya autorizado; conserva fuente y licencia.
- `../fotos_unprg/` contiene la hoja y el primer levantamiento; `../unprg_fotos_ubicacion/` contiene las fotos con EXIF. Mantén el arte y los contornos de campo en `src/data/landmarks.ts` y `src/data/levantamiento.ts`, separados del GeoJSON OSM. Si no se ha confirmado una ubicación, permite una ficha sin pin; no le asignes la huella del vecino. Las rampas y rebajes observados no acreditan la accesibilidad de un recorrido completo.
- Revisa los metadatos disponibles de cada foto aportada y documenta archivo, fecha, coordenadas y método de ubicación cuando consten. El EXIF ubica la cámara, no necesariamente el edificio; contrasta la fachada, su dirección y el entorno antes de asociar una huella, y registra la precisión o las limitaciones conocidas.
- Los lugares públicos de Lambayeque se dibujan como entorno con su propia geometría `src/data/lambayeque.geojson`; los que no tienen huella en OSM, como el Museo Brüning o el paradero de micros a Chiclayo, van en `fieldUrban` de `src/data/levantamiento.ts`. El perímetro universitario y las rutas desde la entrada conservan su alcance de campus.
- La losa señalada frente a H056, cerca de la Plaza del Saber, se representa como un cuadrángulo sin marcas ni porterías: antes se usaba para fútbol y actualmente sirve para un taller de danzas según el colaborador. Su grupo de bailarines y sus movimientos son ambientación, no horarios ni eventos reales.
- GitHub Pages sirve `/unprgmini/`. Mantén los enlaces directos en parámetros de URL y los recursos compatibles con esa ruta base. La API posterior vivirá aparte; primero deberán existir fuentes autorizadas para aulas y horarios.
- Los recorridos desde la entrada son orientativos y terminan en el camino conectado más cercano a la ficha. No uses senderos peatonales como rutas ciclistas sin una indicación explícita ni presentes la geometría OSM como permiso de acceso al campus.
- Las ubicaciones importantes, como la portada principal, no deben quedar tapadas. En los giros en que un árbol o un muro queda delante y las cubre, ese objeto se dibuja casi transparente; en los demás giros se ve normal. No veles todo: solo lo que cubre la ubicación en ese giro.
- Las calles de Lambayeque dentro del mapa llevan casas y edificios de ambientación, con menos detalle que los lugares y sin ficha, nombre ni datos. No son construcciones reales: no las presentes como geometría abierta. Si desde un giro tapan el campus, un lote detallado o la vereda del Comedor, se velan solo en ese giro, como el muro.
- Caminar y Bicicleta colocan al personaje donde se toca la maqueta. Las flechas y los botones de dirección lo mueven con la cámara; la bicicleta es más rápida. Los partidos por turnos y el recojo en bus son ambientación, y de noche no debe haber partidos; el cuadrángulo junto al Coliseo queda transitable y reservado como paradero de llegada hasta que se indique su recorrido.
- Hay estudiantes de ambientación en todo el campus: entran y salen de las facultades y unidades académicas, aunque hay más gente en los pabellones. En una parte de cada vuelta, una docena sale por el portón junto al Comedor para hacer fila en su vereda. Caminan por los senderos y el borde de las vías internas; nadie atraviesa edificios, canchas, árboles, objetos ni el muro. Sus puertas, la fila y la hora no describen accesos, cupos ni horarios reales.
- El control **Ambiente** ofrece cuatro horas (`amanecer`, `día`, `anochecer`, `noche`) y cinco climas de ambientación propios de Lambayeque (`despejado`, `nublado`, `garúa`, `lluvia`, `ventarrón` con árboles al viento), sin datos en vivo ni servicios externos. El `Theme` día/noche se deriva de la hora (`themeForTimeOfDay`) y la tecla `N` sigue alternando entre día y noche.

## Actualización automática de documentación

Tras **cada cambio**, actualiza la documentación relevante **sin esperar a que te lo pidan**, en el mismo commit que el cambio:

1. En `docs/tareas.md`, marca `[x]` solo lo implementado y verificado. Registra pendientes nuevos y cualquier prueba que haya cambiado. Un punto bloqueado por datos reales permanece abierto.
2. Actualiza `docs/arquitectura.md` si cambian contratos, módulos, datos de entrada o el despliegue. Actualiza `docs/datos.md` si cambian cobertura, fuentes o formato de aportes.
3. Si cambia una decisión de producto, actualiza `docs/contexto.md` y este archivo. Si cambia la instalación o ejecución, actualiza `README.md`.
4. Los documentos de `docs/` declaran en su cabecera el código que describen (`sources`) y el commit en que se contrastaron (`verified`). Si cambias uno de esos archivos, revisa el documento de su función en `docs/features/`, corrígelo y pon en `verified` el commit de código que contrastaste. Una decisión técnica nueva o que contradiga una anterior va en un ADR nuevo en `docs/adr/`; no reescribas la decisión de uno aceptado.
5. Si el comportamiento y la documentación descriptiva siguen correctos, registra la verificación o el avance concreto en `docs/tareas.md`; evita cambios cosméticos solo para tocar archivos.

## Verificación y commits

- Ejecuta `npm run check`, `npm test` y `npm run test:e2e` para cambios en el visor y verifica `npm run build`. Playwright ejecuta la compilación y prueba su versión servida en `/unprgmini/`.
- Usa Playwright para comprobaciones de navegador; compara móvil y escritorio si modificas la maqueta o la interfaz. Prueba enlaces directos si cambias selección, URL o catálogo.
- Una vez comprobado que el cambio funciona y pasan las pruebas, haz commits cortos con títulos concretos, sube la rama a `origin` y publica en `main` mediante un PR. El repositorio fusiona automáticamente los PR listos que cumplen `Aprobar-merge`. Confirma GitHub Actions y la URL pública antes de marcar el despliegue como completado.
- Tras confirmar la fusión, actualiza `main` y elimina la rama del cambio y las demás ramas locales y remotas de `origin` cuyos commits estén integrados en `main`. Conserva `main` y las ramas con trabajo pendiente o en uso.
