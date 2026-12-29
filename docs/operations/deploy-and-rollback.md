---
title: Desplegar y revertir
owner: jackhfernandez
sources:
  - .github/workflows/pages.yml
verified: 5257a78
status: current
---

# Desplegar y revertir

## Desplegar

1. Sube la rama y abre un PR hacia `main`. Ábrelo como borrador si alguien debe leerlo antes.
2. `verify` se ejecuta en Actions. Si pasa y el PR no es borrador, `automerge` lo fusiona.
3. El workflow se lanza en `main`, vuelve a verificar y publica.

Para publicar otra vez el `main` actual sin cambios:

```bash
gh workflow run pages.yml --ref main
```

Los PR de forks no se fusionan solos; una persona con permiso debe hacerlo.

## Verificar

```bash
gh run list --workflow pages.yml --branch main --limit 3
curl -sI https://jackhfernandez.github.io/unprgmini/ | head -1
```

Abre después un enlace directo, por ejemplo <https://jackhfernandez.github.io/unprgmini/?lugar=entrada-juan-xxiii>, y comprueba que aparece su ficha.

## Revertir

`main` solo admite cambios por PR, así que la reversión sigue el mismo camino. Para deshacer un PR fusionado:

```bash
git switch main
git pull --ff-only
git log --merges --oneline -5
git switch -c revertir-cambio
git revert -m 1 <commit-de-fusion>
git push -u origin revertir-cambio
gh pr create --fill
```

No hay base de datos ni migraciones que deshacer: código y datos viajan en el mismo commit. Los enlaces a fichas creadas por el cambio revertido dejarán de abrir su ficha.

> Inferido: volver a ejecutar en Actions el último despliegue correcto republicaría esa versión, porque una repetición usa el mismo commit. Puede servir mientras se fusiona la reversión, pero el siguiente despliegue de `main` lo reemplaza. No se ha probado en este repositorio.

## Preguntas abiertas

- Quién vigila el sitio publicado y cómo se avisa de una caída: `TBD (responsable: jackhfernandez)`.
