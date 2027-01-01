# Cómo aportar a UNPRG Mini

Gracias por ayudar a que sea más fácil ubicarse en la UNPRG. No hace falta programar: un nombre corregido o una foto de un letrero también sirven.

## Sin tocar código

Abre un [issue](https://github.com/jackhfernandez/unprgmini/issues) y cuenta qué encontraste.

- **Un error del mapa:** di qué lugar es, qué está mal y cómo debería ser. Ayuda el enlace de la ficha (botón **Copiar enlace**) o una captura.
- **Un lugar que falta:** nombre del cartel, sigla y ubicación. Si puedes, agrega una foto propia de la fachada y otra de la entrada. [Qué enviar si no hay planos](docs/datos.md#qué-enviar-si-no-hay-planos) explica los detalles.
- **Una falla del visor:** qué hiciste, qué pasó y en qué equipo y navegador.

Antes de subir una foto, revisa que no se distingan rostros, placas ni documentos.

## Con código

Necesitas Node.js 24 y Git actualizado. La [ejecución local](docs/operations/local-setup.md) tiene los pasos y los problemas frecuentes.

```sh
git clone https://github.com/jackhfernandez/unprgmini.git
cd unprgmini
npm ci
npm run dev
```

1. Mira el [tablero de tareas](docs/tareas.md) y los issues para no repetir trabajo. Si el cambio es grande, abre un issue antes de empezar.
2. Crea una rama desde `main` actualizado. Si no eres colaborador, hazlo en tu fork.
3. Haz el cambio con su prueba. Si cambias lo que se ve, revísalo en computadora y en celular.
4. Actualiza en el mismo commit la documentación que describe lo que cambiaste.
5. Ejecuta las comprobaciones:

   ```sh
   npm run check
   npm test
   npx playwright install chromium
   npm run test:e2e
   ```

6. Abre el PR **como borrador** y explica qué cambia para quien usa el mapa.

> [!IMPORTANT]
> Un PR de una rama de este repositorio se fusiona y se publica solo cuando pasa `verify` y deja de ser borrador. Márcalo como listo únicamente cuando quieras publicarlo. Los PR de forks los fusiona una persona.

## Reglas de los datos

- No inventes nombres, pisos, accesos ni horarios. Si algo no está confirmado, dilo en la ficha.
- No copies ni calques Google Maps. La geometría viene de OpenStreetMap o de levantamientos propios.
- No edites a mano `campus.geojson` ni `lambayeque.geojson`: se regeneran. Las fichas van en `src/data/places.json`.
- No cambies el `id` de una ficha: los enlaces compartidos dependen de él.
- Aporta solo fotos propias o con permiso, e indica su fuente.

Las decisiones del proyecto están en [AGENTS.md](AGENTS.md) y en los [ADR](docs/README.md#decisiones). Si usas un asistente de código, pídele que lea `AGENTS.md` primero.

## Licencia

El código y el arte propio tienen la licencia [MIT](LICENSE). Al enviar un aporte aceptas que se publique con ella.

La licencia MIT no cubre lo que viene de otros:

- **Datos de OpenStreetMap:** siguen con [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Están en `campus.geojson`, `lambayeque.geojson`, el plano numerado y su registro de huellas. Si los reutilizas, conserva el crédito «© colaboradores de OpenStreetMap».
- **Tipografías Geist y Tiny5:** tienen la licencia OFL 1.1.
- **Nombre y símbolos de la universidad:** pertenecen a la UNPRG. Este proyecto no es oficial.
