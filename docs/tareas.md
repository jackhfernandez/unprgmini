# Tareas de UNPRG Mini

Marca `[x]` al verificar cada resultado. Las tareas de datos pueden trabajarse en paralelo al visor.

## 1. Contexto y datos

- [x] Documentar objetivo, decisiones, referentes y plan de evolución.
- [x] Revisar enlace a Google Maps y las dos capturas locales; registrar su rol y procedencia.
- [x] Importar el perímetro, la puerta de Juan XXIII con 2 de Mayo y la geometría abierta de referencia.
- [x] Publicar en el directorio local la ficha de la entrada y documentar la recolección sin planos.
- [ ] Observar en campo los accesos y confirmar de 8 a 12 lugares con sus nombres, siglas y posiciones; comenzar con cuatro adicionales a la entrada.
- [ ] Conseguir fotos de fachada y de entrada propias o con autorización de publicación.

## 2. Maqueta y cobertura

- [x] Implementar proyección isométrica, base pixelada y ocho orientaciones sobre una misma geometría.
- [x] Mostrar el sector piloto y señalar como «Por dibujar» el resto del campus.
- [x] Diferenciar los volúmenes estimados de los lugares con ficha verificada.
- [ ] Ajustar fachadas, techos, parques y escala de los primeros edificios usando material de campo.
- [ ] Revisar con un estudiante que el sector piloto se reconozca y ampliar la cobertura por sectores.

## 3. Visor

- [x] Añadir arrastre, rueda, pellizco, giro, restablecimiento, minimapa y ayuda de teclado.
- [x] Añadir búsqueda local, ficha seleccionable con fuente y enlace compartible.
- [x] Añadir etiquetas, día/noche y una animación ambiental que respete la preferencia de movimiento.
- [ ] Revisar el uso de gestos en un teléfono físico y probar la búsqueda de dos destinos con estudiantes.
- [ ] Incorporar una foto propia y una referencia de llegada cuando haya material autorizado.

## 4. Verificación y publicación

- [x] Crear README breve, reglas para agentes, tablero y comandos locales.
- [x] Añadir pruebas de datos, proyección, búsqueda y enlaces; cubrir los flujos de visor con Playwright.
- [x] Verificar la compilación, seis pruebas unitarias y seis de navegador (incluido arrastre o pellizco), y revisar la vista inicial en escritorio y móvil emulado.
- [x] Configurar GitHub Actions para compilar y publicar en GitHub Pages al actualizar `main`.
- [x] Confirmar el [primer despliegue público](https://github.com/jackhfernandez/unprgmini/actions/runs/49923104055): HTTP 200 y enlace directo de la entrada funcional en un navegador.

## 5. Evolución

- [ ] Validar las rutas peatonales principales y accesos accesibles; probar una guía «Primer día».
- [ ] Acordar con la universidad las fuentes de aulas, pisos, horarios y disponibilidad.
- [ ] Implementar el cliente de búsqueda de aulas y una API separada de GitHub Pages.
