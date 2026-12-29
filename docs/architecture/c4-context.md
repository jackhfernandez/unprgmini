---
title: Contexto del sistema (C4 nivel 1)
owner: jackhfernandez
sources:
  - vite.config.ts
  - src/App.tsx
  - src/data/campus.ts
  - scripts/import-osm.mjs
  - scripts/import-entorno-osm.mjs
verified: 5257a78
status: current
---

# Contexto del sistema

UNPRG Mini es un visor educativo y no oficial de la Ciudad Universitaria de la UNPRG en Lambayeque. Sirve para explorar una maqueta y ubicar lugares. El propósito y el alcance están en [contexto del proyecto](../contexto.md).

```mermaid
flowchart LR
    visitante(["Estudiante o visitante"])
    colaborador(["Colaborador de campo"])
    dev(["Desarrollador"])
    visor["UNPRG Mini<br/>Sitio estático en GitHub Pages"]
    repo["Repositorio en GitHub<br/>Código, datos y Actions"]
    osm["OpenStreetMap<br/>(externo)"]
    visitante -->|"Explora, busca y comparte enlaces"| visor
    colaborador -->|"Envía nombres, fotos y ubicaciones"| dev
    dev -->|"Propone cambios por PR"| repo
    repo -->|"Verifica y publica dist"| visor
    osm -->|"Entrega geometría al importar"| repo
    visor -->|"Enlaza la atribución y las referencias"| osm
```

| Actor o sistema | Papel | Integración |
|---|---|---|
| Estudiante o visitante | Usa el visor sin cuenta | Navegador, HTTPS |
| Colaborador de campo | Identifica lugares y aporta fotos | Fuera del sistema; formatos en [datos](../datos.md) |
| Desarrollador | Incorpora datos y código | Git y PR en GitHub |
| GitHub Actions y Pages | Verifican, fusionan y sirven el sitio | `.github/workflows/pages.yml`; ver [despliegue](deployment.md) |
| OpenStreetMap | Origen de la geometría abierta | API 0.6 por HTTPS, solo al ejecutar los scripts de importación en un equipo de desarrollo |

## Un solo contenedor

No hay un documento de contenedores (C4 nivel 2) porque solo existe uno: la aplicación React que Vite compila en `dist`. El catálogo y la geometría se incluyen en la compilación (`src/data/campus.ts` importa los archivos con `?raw`), así que el navegador no consulta ningún servicio de datos.

Dentro del visor, cada capacidad tiene su documento:

```mermaid
flowchart TB
    subgraph visor["UNPRG Mini en el navegador"]
        app["App.tsx<br/>Estado, controles y URL"]
        mapa["MapSurface.tsx<br/>Dos canvas y gestos"]
        escena["scene.ts<br/>Escena y dibujo base"]
        vida["Simulación de ambiente<br/>Personas, partidos y bus"]
        dominio["domain/campus.ts<br/>Lugares y búsqueda"]
        datos["src/data<br/>OSM, fichas y levantamiento"]
    end
    app -->|"Pasa cámara, modo y ambiente"| mapa
    app -->|"Busca lugares"| dominio
    mapa -->|"Dibuja la base"| escena
    mapa -->|"Pide posiciones por cuadro"| vida
    app -->|"Lee directorio y geometría"| datos
```

[Explorar el campus](../features/explorar-campus/README.md) · [Directorio](../features/directorio/README.md) · [Recorridos](../features/recorridos/README.md) · [Ambiente](../features/ambiente/README.md) · [Vida del campus](../features/vida-del-campus/README.md) · [Datos cartográficos](../features/datos-cartograficos/README.md)

El detalle por módulo está en [arquitectura](../arquitectura.md).

## Datos personales y seguridad

El código del visor no tiene inicio de sesión, cookies, almacenamiento local, analítica ni variables de entorno. El único dato que lee de la URL es `?lugar=<id>` (`src/App.tsx:placeFromLocation`). Las fotos originales del levantamiento no se publican; los CSV sí incluyen las coordenadas de la cámara.

## Preguntas abiertas

- Fuente autorizada, contrato y alojamiento de la futura API de aulas y horarios: `TBD (responsable: jackhfernandez)`.
