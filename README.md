# UNPRG Mini

Maqueta interactiva en pixel art de la Ciudad Universitaria de Lambayeque, inspirada en [Tiny Lima](https://www.tinylima.com/). Demo no oficial de la Universidad Nacional Pedro Ruiz Gallo: empieza entre la entrada de Juan XXIII y la Plaza del Saber, acerca el mapa para ver más detalle y explora los cuatro pabellones en Z. Los edificios sin ficha son volúmenes orientativos tomados de OpenStreetMap.

**Demo:** <https://jackhfernandez.github.io/unprgmini/>

## Ejecutar

Con Node.js 24 LTS y npm:

```sh
npm ci
npm run dev
```

Abre `http://localhost:5173/unprgmini/`. Para comprobar la compilación de producción usa `npm run build` y `npm run preview`.

```sh
npm run check
npm test
npx playwright install chromium
npm run test:e2e
```

[Cómo aportar](CONTRIBUTING.md) · [Índice de documentación](docs/README.md) · [Contexto y referencias](docs/contexto.md) · [Arquitectura](docs/arquitectura.md) · [Cómo aportar datos](docs/datos.md) · [Tareas](docs/tareas.md)

Para regenerar los metadatos del levantamiento se necesita Python 3 y Pillow 10 o posterior:

```sh
python3 scripts/extraer-metadatos.py ../unprg_fotos_ubicacion \
  docs/levantamientos/2026-12-19-metadatos.csv \
  --bbox -79.9103 -6.7097 -79.9033 -6.7035
node scripts/plano-huellas.mjs
```

## Licencia

El código tiene la licencia [MIT](LICENSE), que no cubre los datos cartográficos ni las tipografías Geist y Tiny5 (OFL 1.1).

Datos cartográficos © [colaboradores de OpenStreetMap](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
