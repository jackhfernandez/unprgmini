# UNPRG Mini — documentación

Visor educativo y no oficial de la Ciudad Universitaria de la UNPRG en Lambayeque. Es un sitio estático: una maqueta isométrica en Canvas, un directorio de lugares y recorridos orientativos, sin backend.

## Empezar

1. [Ejecución local](operations/local-setup.md): instalar, ejecutar y probar.
2. [Contexto del proyecto](contexto.md): propósito, referentes y alcance.
3. [Contexto del sistema](architecture/c4-context.md): quién lo usa y cómo se divide.
4. [Glosario](glossary.md): huella, código H, giro, Radiografía y otros términos.
5. [Cómo aportar](../CONTRIBUTING.md): avisar de un error, enviar un lugar o preparar un PR.

## Funciones

| Función | Qué hace | Más detalle |
|---|---|---|
| [Explorar el campus](features/explorar-campus/README.md) | Mapa, cámara, modos y personaje | [Estados](features/explorar-campus/states.md) · [Flujos](features/explorar-campus/flows.md) |
| [Directorio](features/directorio/README.md) | Búsqueda, fichas y enlaces directos | [Datos](features/directorio/data.md) · [Flujos](features/directorio/flows.md) |
| [Recorridos](features/recorridos/README.md) | Camino orientativo desde una puerta del campus | [Flujos](features/recorridos/flows.md) |
| [Ambiente](features/ambiente/README.md) | Hora y clima elegidos por la persona | [Estados](features/ambiente/states.md) |
| [Vida del campus](features/vida-del-campus/README.md) | Estudiantes, almuerzo, partidos y bus simulados | [Estados](features/vida-del-campus/states.md) |
| [Datos cartográficos](features/datos-cartograficos/README.md) | Importación de OSM y levantamiento de campo | [Datos](features/datos-cartograficos/data.md) · [Flujos](features/datos-cartograficos/flows.md) |

## Decisiones

| ADR | Estado | Decisión |
|---|---|---|
| [0001](adr/0001-sitio-estatico-sin-backend.md) | aceptada | Sitio estático sin backend |
| [0002](adr/0002-canvas-2d-con-capa-de-animacion.md) | aceptada | Canvas 2D con capa de animación |
| [0003](adr/0003-datos-de-campo-separados-de-osm.md) | aceptada | Datos de campo separados de OSM |
| [0004](adr/0004-variantes-precalculadas-para-el-viento.md) | aceptada | Variantes precalculadas para el viento |
| [0005](adr/0005-ubicacion-del-visitante-solo-en-memoria.md) | aceptada | Ubicación del visitante solo en memoria |

## Referencia y operación

- [Arquitectura por módulo](arquitectura.md): responsabilidad de cada archivo, contratos y mediciones.
- [Datos y colaboración](datos.md): fuentes, levantamientos y cómo aportar un lugar.
- [Despliegue](architecture/deployment.md) y [cómo desplegar o revertir](operations/deploy-and-rollback.md).
- [Tareas](tareas.md): avance y pendientes.

No hay documentos de API, autenticación ni variables de entorno porque el visor no tiene nada de eso.

## Mantener la documentación al día

Cada documento indica en su cabecera el código que describe (`sources`) y el commit en que se contrastó (`verified`). Los que figuran como `draft` son anteriores a esta estructura y no se han contrastado línea por línea.

Con la skill `architecture-docs`, `/skill:architecture-docs check` lista los documentos cuyo código cambió y `/skill:architecture-docs update` ayuda a corregirlos.
