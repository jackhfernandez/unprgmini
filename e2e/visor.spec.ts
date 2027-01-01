import { expect, test } from '@playwright/test';

test('dibuja el campus completo y permite girar y cambiar de tema', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'UNPRG Mini' })).toBeVisible();
  const canvas = page.getByRole('region', { name: 'Maqueta interactiva' }).locator('canvas').first();
  const rendered = () => canvas.evaluate((element: HTMLCanvasElement) => {
    const image = element.getContext('2d')?.getImageData(0, 0, element.width, element.height);
    return image?.data.some((value, index) => index % 4 === 3 && value > 0) ?? false;
  });
  await expect.poll(rendered).toBe(true);
  await page.getByRole('button', { name: 'Girar a la derecha' }).click();
  await expect(page.getByLabel('Ángulo de giro')).toHaveText('45°');
  await page.getByRole('button', { name: 'Restablecer orientación' }).click();
  await expect(page.getByLabel('Ángulo de giro')).toHaveText('0°');
  await page.getByRole('button', { name: 'Ambiente' }).click();
  const ambiente = page.getByRole('dialog', { name: 'Ambiente' });
  await expect(ambiente).toBeVisible();
  await ambiente.getByRole('button', { name: 'Noche', exact: true }).click();
  await expect(ambiente.getByRole('button', { name: 'Noche', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.viewer')).toHaveAttribute('data-theme', 'night');
  await page.keyboard.press('Escape');
  await expect(ambiente).toBeHidden();
  await page.getByRole('button', { name: 'Cómo moverse' }).click();
  await expect(page.getByRole('dialog')).toContainText('volúmenes orientativos');
  await page.getByRole('button', { name: 'Cerrar ayuda' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  expect(errors).toEqual([]);
});

test('encuentra el acceso y abre la ficha desde un enlace directo', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Buscar un lugar' }).click();
  const input = page.getByRole('searchbox', { name: 'Buscar un lugar' });
  await expect(input).toBeFocused();
  await input.fill('aula sin datos');
  await expect(page.getByText('No hay resultados.', { exact: false })).toBeVisible();
  await input.fill('2 de mayo');
  await page.getByRole('button', { name: 'Entrada principal', exact: true }).click();
  await expect(page).toHaveURL(/\?lugar=entrada-juan-xxiii$/);
  await expect(page.getByRole('heading', { name: 'Entrada principal' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Entrada principal' })).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar ficha' }).click();
  await expect(page).not.toHaveURL(/lugar=/);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Entrada principal' })).toBeVisible();
});

test('respeta el movimiento reducido y responde al gesto de escritorio o móvil', async ({ page, context, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'Animación' })).toHaveAttribute('aria-pressed', 'false');
  // Las etiquetas empiezan apagadas; se encienden para usar un pin como referencia del gesto.
  await page.getByRole('button', { name: 'Etiquetas' }).click();
  const marker = page.getByRole('button', { name: 'Ver entrada principal' });
  await expect(marker).toBeVisible();
  const before = await marker.boundingBox();
  expect(before).not.toBeNull();
  if (isMobile) {
    const touch = await context.newCDPSession(page);
    // Iniciar el gesto en el mapa, por debajo de las etiquetas del directorio.
    const y = Math.round(page.viewportSize()!.height * 0.82);
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: 150, y, id: 0 }, { x: 225, y, id: 1 }],
    });
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: 125, y, id: 0 }, { x: 250, y, id: 1 }],
    });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(async () => (await marker.boundingBox())?.y ?? Infinity).toBeLessThan(before!.y - 15);
    return;
  }
  await page.mouse.move(420, 520);
  await page.mouse.down();
  await page.mouse.move(470, 545, { steps: 4 });
  await page.mouse.up();
  const after = await marker.boundingBox();
  expect(after?.x).toBeCloseTo(before!.x + 50);
  expect(after?.y).toBeCloseTo(before!.y + 25);
});

test('las etiquetas visibles de lugares cercanos no se superponen', async ({ page }) => {
  await page.goto('./?lugar=posgrado');
  await expect(page.getByRole('heading', { name: 'Posgrado' })).toBeVisible();
  await expect(page.getByText(/Foto del letrero y coordenada de campo/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ver referencia' })).toHaveAttribute('href', 'https://www.openstreetmap.org/way/708346947');
  await page.getByRole('button', { name: 'Etiquetas' }).click();
  await expect.poll(() => page.locator('.map-pin:not([hidden])').count()).toBeGreaterThan(1);
  // Los íconos pueden tocarse al alejar; se comprueba que ninguna etiqueta visible tape otro pin u otra etiqueta.
  const collisions = () => page.locator('.map-pin:not([hidden])').evaluateAll((pins) => {
    const icons = pins.map((pin) => pin.querySelector('svg')!.getBoundingClientRect());
    const labels = pins.filter((pin) => !pin.hasAttribute('data-label-hidden'))
      .flatMap((pin) => pin.querySelector('span')?.getBoundingClientRect() ?? []);
    const touch = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    return labels.filter((label, i) => (
      label.left < 0 || label.right > window.innerWidth ||
      [...icons, ...labels.slice(i + 1)].some((other) => touch(label, other))
    )).length;
  });
  expect(await collisions()).toBe(0);
  await expect(page.getByRole('button', { name: 'Ver posgrado' }).locator('span')).toBeVisible();
  await page.getByRole('button', { name: 'Vista inicial' }).click();
  expect(await collisions()).toBe(0);
});

test('empieza con las etiquetas apagadas, las enciende y conserva el pin seleccionado al apagarlas', async ({ page }) => {
  await page.goto('./');
  const toggle = page.getByRole('button', { name: 'Etiquetas' });
  // Las etiquetas y los pines empiezan desactivados.
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.map-pin')).toHaveCount(0);
  await expect(page.locator('.street-label')).toHaveCount(0);
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => page.locator('.map-pin').count()).toBeGreaterThan(1);
  await expect(page.locator('.street-label').first()).toBeVisible();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.map-pin')).toHaveCount(0);
  await expect(page.locator('.street-label')).toHaveCount(0);
  // La selección desde el buscador mantiene visible el pin elegido aunque las etiquetas estén ocultas.
  await page.getByRole('button', { name: 'Buscar un lugar' }).click();
  await page.getByRole('searchbox', { name: 'Buscar un lugar' }).fill('posgrado');
  await page.getByRole('button', { name: 'Posgrado', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Posgrado' })).toBeVisible();
  const selected = page.getByRole('button', { name: 'Ver posgrado' });
  await expect(selected).toBeVisible();
  await expect(selected.locator('span')).toHaveText('Posgrado');
  await expect(selected.locator('span')).toBeVisible();
  await expect(page.locator('.map-pin')).toHaveCount(1);
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => page.locator('.map-pin:not([hidden])').count()).toBeGreaterThan(1);
  await expect(page.locator('.street-label').first()).toBeVisible();
});

test('la maqueta gana resolución con el zoom y permite cambiar de capa', async ({ page }) => {
  await page.goto('./');
  const canvas = page.getByRole('region', { name: 'Maqueta interactiva' }).locator('canvas').first();
  await page.getByRole('button', { name: 'Ver campus completo' }).click();
  const before = Number(await canvas.getAttribute('data-density'));
  const zoom = page.getByRole('button', { name: 'Acercar' });
  for (let step = 0; step < 6; step++) await zoom.click();
  await expect.poll(async () => Number(await canvas.getAttribute('data-density'))).toBeGreaterThan(before);
  const layers = page.getByRole('button', { name: 'Radiografía' });
  await layers.click();
  await expect(layers).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Caminos resaltados', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Maqueta' }).click();
  await expect(layers).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('button', { name: 'Maqueta' })).toHaveAttribute('aria-pressed', 'true');
});

test('elige un recorrido a pie o en bicicleta desde la ficha', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./?lugar=plaza-del-saber');
  const walking = page.getByRole('button', { name: 'A pie', exact: true });
  const cycling = page.getByRole('button', { name: 'En bicicleta', exact: true });
  const route = page.locator('.mini-route');
  await walking.click();
  await expect(walking).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(/Recorrido orientativo: \d+ m/)).toBeVisible();
  await expect(route).toHaveCount(1);
  const points = await route.getAttribute('points');
  await page.getByRole('button', { name: 'Acercar' }).click();
  await page.getByRole('button', { name: 'Girar a la derecha' }).click();
  await expect(route).toHaveAttribute('points', points!);
  await cycling.click();
  await expect(cycling).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(/No hay un recorrido en bicicleta confirmado/)).toBeVisible();
  await expect(route).toHaveCount(0);
});

test('calcula el recorrido desde la Puerta de Posgrado y avisa si falta un tramo', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./?lugar=bienestar-universitario');
  const section = page.getByRole('region', { name: 'Cómo llegar' });
  await section.getByRole('button', { name: 'A pie', exact: true }).click();
  await expect(section.getByText(/\d+ m desde la entrada principal .* Desde ahí faltan unos \d+ m en línea recta/)).toBeVisible();
  const route = page.locator('.mini-route');
  const fromEntrance = await route.getAttribute('points');
  const posgrado = section.getByRole('button', { name: 'Puerta de Posgrado' });
  await posgrado.click();
  await expect(posgrado).toHaveAttribute('aria-pressed', 'true');
  await expect(section.getByText(/\d+ m desde la Puerta de Posgrado/)).toBeVisible();
  await expect(route).not.toHaveAttribute('points', fromEntrance!);
});

test('abre una ficha de pabellón en el mapa y una pendiente sin pin', async ({ page }) => {
  await page.goto('./?lugar=pabellon-4');
  await expect(page.getByRole('heading', { name: 'Pabellón 4' })).toBeVisible();
  await expect(page.locator('.map-highlight polygon')).toBeVisible();
  await page.goto('./?lugar=arquitectura');
  await expect(page.getByRole('heading', { name: 'Edificio nuevo de Arquitectura' })).toBeVisible();
  await expect(page.getByText(/contorno aproximado de campo/)).toBeVisible();
  await expect(page.getByText(/Acceso observado/)).toBeVisible();
  await expect(page.locator('.map-highlight polygon')).toBeVisible();
  await page.goto('./?lugar=faceac');
  await expect(page.getByRole('heading', { name: 'Facultad de Ciencias Económicas, Administrativas y Contables' })).toBeVisible();
  await expect(page.getByText(/huella exacta está pendiente/)).toBeVisible();
  // Reúne los tres edificios identificados, aunque falte saber cuál lleva el letrero.
  await expect(page.locator('.map-highlight polygon')).toHaveCount(3);
  await expect(page.locator('.member-list button')).toHaveCount(3);
  for (const [id, name] of [['parque-infantil-lambayeque', 'Parque Infantil de Lambayeque'], ['plaza-armas-lambayeque', 'Plaza de Armas de Lambayeque']]) {
    await page.goto(`./?lugar=${id}`);
    await expect(page.getByRole('heading', { name })).toBeVisible();
    await expect(page.locator('.map-highlight polygon')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Cómo llegar' })).toHaveCount(0);
  }
});

test('encuentra las huellas aportadas y conserva sus enlaces en el visor', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await page.getByRole('button', { name: 'Buscar un lugar' }).click();
  const search = page.getByRole('searchbox', { name: 'Buscar un lugar' });
  await search.fill('H038');
  await page.getByRole('button', { name: 'Comedor Universitario', exact: true }).click();
  await expect(page).toHaveURL(/\?lugar=comedor-universitario$/);
  await expect(page.locator('.map-highlight polygon')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Comedor Universitario', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ver referencia' })).toHaveAttribute('href', 'https://www.openstreetmap.org/way/1209870897');

  await page.goto('./?lugar=quiosco-electronica');
  await expect(page.getByRole('heading', { name: 'Quiosco', exact: true })).toBeVisible();
  await expect(page.getByText(/vende útiles de escritorio y bebidas/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ver quiosco', exact: true })).toBeVisible();
  await expect(page.locator('.map-highlight circle')).toBeVisible();
  // Sin etiquetas ni ficha abierta, tocar el techo del propio modelo vuelve a abrirla.
  for (let step = 0; step < 3; step++) await page.getByRole('button', { name: 'Acercar' }).click();
  await page.getByRole('button', { name: 'Cerrar ficha' }).click();
  const map = page.getByRole('region', { name: 'Maqueta interactiva' });
  const box = await map.boundingBox();
  expect(box).not.toBeNull();
  const baseScale = Math.min(box!.width / (box!.width < 620 ? 555 : 875), box!.height / 525);
  const zoom = 1.65 * 1.23 ** 3;
  await map.click({ position: { x: box!.width / 2, y: box!.height / 2 - 2.66 * 0.9 * baseScale * zoom } });
  await expect(page.getByRole('heading', { name: 'Quiosco', exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\?lugar=quiosco-electronica$/);

  await page.goto('./?lugar=edificio-h012');
  await expect(page.getByRole('heading', { name: 'Facultad de Agronomía' })).toBeVisible();
  await expect(page.getByText(/^Edificio H012 · a unos \d+ m de /)).toBeVisible();
  await expect(page.locator('.map-highlight polygon')).toHaveCount(2);

  await page.goto('./?lugar=unidad-ejecutora-inversiones');
  await expect(page.getByRole('heading', { name: 'Unidad Ejecutora de Inversiones' })).toBeVisible();
  await expect(page.locator('.map-pin')).toHaveCount(0);

  await page.goto('./?lugar=decanato-medicina-humana');
  await expect(page.getByRole('heading', { name: 'Decanato de la Facultad de Medicina Humana' })).toBeVisible();
  await expect(page.locator('.map-highlight polygon')).toBeVisible();

  await page.goto('./?lugar=museo-historia-natural');
  await expect(page.getByRole('heading', { name: 'Museo de Historia Natural' })).toBeVisible();
  await expect(page.locator('.map-highlight polygon')).toBeVisible();
  for (let step = 0; step < 3; step++) await page.getByRole('button', { name: 'Acercar' }).click();
  await page.getByRole('button', { name: 'Cerrar ficha' }).click();
  const museumMap = page.getByRole('region', { name: 'Maqueta interactiva' });
  const museumBox = await museumMap.boundingBox();
  expect(museumBox).not.toBeNull();
  const museumBaseScale = Math.min(museumBox!.width / (museumBox!.width < 620 ? 555 : 875), museumBox!.height / 525);
  await museumMap.click({ position: { x: museumBox!.width / 2, y: museumBox!.height / 2 - 3.1 * museumBaseScale * 1.65 * 1.23 ** 3 } });
  await expect(page.getByRole('heading', { name: 'Museo de Historia Natural' })).toBeVisible();

  // Entorno: cada ficha marca su lote y los volúmenes que tiene dentro.
  for (const [id, name, outlines] of [
    ['museo-bruning', 'Museo Arqueológico Nacional Brüning', 3],
    ['iglesia-san-pedro-lambayeque', 'Iglesia San Pedro de Lambayeque', 2],
    ['hospital-belen', 'Hospital Belén de Lambayeque', 7],
    ['mercado-modelo-lambayeque', 'Mercado Modelo de Lambayeque', 6],
    ['metro-lambayeque', 'Metro Lambayeque', 3],
    ['paradero-micros-chiclayo', 'Paradero de micros a Chiclayo', 1],
  ] as const) {
    await page.goto(`./?lugar=${id}`);
    await expect(page.getByRole('heading', { name })).toBeVisible();
    await expect(page.locator('.map-highlight polygon')).toHaveCount(outlines);
    await page.getByRole('button', { name: 'Cerrar ficha' }).click();
    await expect(page.getByRole('heading', { name })).toHaveCount(0);
    const box = await museumMap.boundingBox();
    await museumMap.click({ position: { x: box!.width / 2, y: box!.height / 2 } });
    await expect(page.getByRole('heading', { name })).toBeVisible();
  }
});

test('anima carros y personas en el canvas sin errores de consola', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('./');
  const traffic = page.getByRole('region', { name: 'Maqueta interactiva' }).locator('canvas').nth(1);
  await expect(traffic).toBeVisible();

  const snapshot = () => traffic.evaluate((element: HTMLCanvasElement) => {
    const image = element.getContext('2d')?.getImageData(0, 0, element.width, element.height);
    if (!image) return '';
    let nonZero = 0;
    let hash = 0;
    for (let i = 0; i < image.data.length; i += 4) {
      if (image.data[i + 3] > 0) {
        nonZero++;
        hash = (hash * 31 + i + image.data[i] + image.data[i + 1] + image.data[i + 2]) >>> 0;
      }
    }
    return `${nonZero}:${hash}`;
  });

  await expect.poll(async () => Number((await snapshot()).split(':')[0])).toBeGreaterThan(20);
  const first = await snapshot();
  await expect.poll(snapshot).not.toBe(first);

  await page.getByRole('button', { name: 'Animación' }).click();
  await expect(traffic).toHaveAttribute('data-ambient', 'still');
  await page.getByRole('button', { name: 'Radiografía' }).click();
  await expect(traffic).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('coloca al personaje con un toque y lo dirige con teclado o botones', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  const walking = page.getByRole('button', { name: 'Caminar', exact: true });
  const cycling = page.getByRole('button', { name: 'Bicicleta', exact: true });
  const map = page.getByRole('region', { name: 'Maqueta interactiva' });
  const layer = map.locator('canvas').nth(1);
  const picture = () => layer.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  const basePicture = () => map.locator('canvas').first().evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  const pad = page.getByRole('group', { name: 'Mover personaje' });
  await expect(walking).toBeVisible();
  await expect(cycling).toBeVisible();
  await walking.click();
  await expect(map).toHaveAttribute('data-exploring', 'walking');
  await expect(map).toBeFocused();
  await expect(pad).toHaveCount(0);
  const beforePlacement = await picture();
  const box = await map.boundingBox();
  expect(box).not.toBeNull();
  const position = { x: box!.width * 0.56, y: box!.height * 0.57 };
  if (isMobile) await map.tap({ position });
  else await map.click({ position });
  await expect(pad).toBeVisible();
  await expect.poll(picture).not.toBe(beforePlacement);
  expect(await layer.evaluate((canvas: HTMLCanvasElement, { x, y }) => {
    const scale = canvas.width / canvas.clientWidth;
    const pixels = canvas.getContext('2d')!.getImageData((x - 5) * scale, (y - 8) * scale, 10 * scale, 12 * scale).data;
    return pixels.some((value, index) => index % 4 === 3 && value > 100);
  }, position)).toBe(true);
  await expect(page.locator('.place-panel')).toHaveCount(0);
  await page.getByRole('button', { name: 'Girar a la derecha' }).click();
  const beforeMoving = await basePicture();
  await page.keyboard.down('ArrowLeft');
  await expect(pad.getByRole('button', { name: 'Mover a la izquierda' })).toHaveAttribute('data-held', 'true');
  await expect.poll(basePicture).not.toBe(beforeMoving);
  await page.keyboard.up('ArrowLeft');
  const moved = await picture();
  await cycling.click();
  await expect(map).toHaveAttribute('data-exploring', 'cycling');
  await expect.poll(picture).not.toBe(moved);
  await expect(cycling).toHaveAttribute('aria-pressed', 'true');
  await expect(walking).toHaveAttribute('aria-pressed', 'false');
  const beforeCycling = await basePicture();
  const direction = pad.getByRole('button', { name: 'Mover arriba' });
  if (isMobile) await direction.tap();
  else await direction.click();
  await expect.poll(basePicture).not.toBe(beforeCycling);
  await page.keyboard.press('Escape');
  await expect(pad).toHaveCount(0);
  await walking.click();
  await expect(pad).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(pad).toBeVisible();
});

test('muestra los partidos del primer turno en el Coliseo y la losa 1 con el ambiente en pausa', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const court of ['coliseo-deportivo', 'losa-1']) {
    await page.goto(`./?lugar=${court}`);
    await expect(page.locator('.map-highlight polygon')).toBeVisible();
    await page.getByRole('button', { name: 'Cerrar ficha' }).click();
    const courtLayer = page.getByRole('region', { name: 'Maqueta interactiva' }).locator('canvas').nth(1);
    await expect(courtLayer).toHaveAttribute('data-ambient', 'still');
    await expect.poll(() => courtLayer.evaluate((canvas: HTMLCanvasElement) => {
      const size = 105;
      const pixels = canvas.getContext('2d')!.getImageData((canvas.width - size) / 2, (canvas.height - size) / 2, size, size).data;
      let uniforms = 0;
      for (let index = 0; index < pixels.length; index += 4) {
        if (pixels[index + 3] > 200 && (pixels[index + 1] > 120 || pixels[index] > 170)) uniforms++;
      }
      return uniforms;
    })).toBeGreaterThan(12);
  }
});

test('anima estudiantes en los pabellones y evacúa las aulas en modo nocturno', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('./?lugar=pabellon-1');
  await expect(page.getByRole('heading', { name: 'Pabellón 1' })).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar ficha' }).click();
  const dynamic = page.getByRole('region', { name: 'Maqueta interactiva' }).locator('canvas').nth(1);
  await expect(dynamic).toBeVisible();

  const snapshot = () => dynamic.evaluate((element: HTMLCanvasElement) => {
    const image = element.getContext('2d')?.getImageData(0, 0, element.width, element.height);
    if (!image) return '';
    let nonZero = 0;
    let hash = 0;
    for (let i = 0; i < image.data.length; i += 4) {
      if (image.data[i + 3] > 0) {
        nonZero++;
        hash = (hash * 31 + i + image.data[i] + image.data[i + 1] + image.data[i + 2]) >>> 0;
      }
    }
    return `${nonZero}:${hash}`;
  });

  await expect.poll(async () => Number((await snapshot()).split(':')[0])).toBeGreaterThan(50);
  const firstDay = await snapshot();
  await expect.poll(snapshot).not.toBe(firstDay);

  await page.getByRole('button', { name: 'Animación' }).click();
  await expect(dynamic).toHaveAttribute('data-ambient', 'still');
  await page.getByRole('button', { name: 'Radiografía' }).click();
  await expect(dynamic).toHaveCount(0);
  await page.getByRole('button', { name: 'Radiografía' }).click();
  await page.getByRole('button', { name: 'Animación' }).click();

  await page.getByRole('button', { name: 'Ambiente' }).click();
  const ambiente = page.getByRole('dialog', { name: 'Ambiente' });
  await expect(ambiente).toBeVisible();
  await ambiente.getByRole('button', { name: 'Noche', exact: true }).click();
  await expect(ambiente.getByRole('button', { name: 'Noche', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.viewer')).toHaveAttribute('data-theme', 'night');
  await page.keyboard.press('Escape');
  await expect(dynamic).toBeVisible();
  await expect.poll(async () => Number((await snapshot()).split(':')[0])).toBeGreaterThan(50);
  const firstNight = await snapshot();
  await expect.poll(snapshot).not.toBe(firstNight);
  expect(errors).toEqual([]);
});

test('alterna día y noche con N, selecciona climas en Ambiente y oculta efectos en Radiografía', async ({ page }) => {
  await page.goto('./');
  const viewer = page.locator('.viewer');
  const dynamic = page.getByRole('region', { name: 'Maqueta interactiva' }).locator('canvas').nth(1);
  const toggle = page.getByRole('button', { name: 'Ambiente' });
  const ambiente = page.getByRole('dialog', { name: 'Ambiente' });

  await expect(viewer).toHaveAttribute('data-theme', 'day');
  await expect(viewer).toHaveAttribute('data-time', 'dia');
  await expect(viewer).toHaveAttribute('data-weather', 'despejado');

  await page.keyboard.press('n');
  await expect(viewer).toHaveAttribute('data-theme', 'night');
  await expect(viewer).toHaveAttribute('data-time', 'noche');
  await page.keyboard.press('n');
  await expect(viewer).toHaveAttribute('data-theme', 'day');
  await expect(viewer).toHaveAttribute('data-time', 'dia');

  await toggle.click();
  await expect(ambiente).toBeVisible();
  await ambiente.getByRole('button', { name: 'Lluvia', exact: true }).click();
  await expect(ambiente.getByRole('button', { name: 'Lluvia', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(viewer).toHaveAttribute('data-weather', 'lluvia');

  await ambiente.getByRole('button', { name: 'Ventarrón', exact: true }).click();
  await expect(ambiente.getByRole('button', { name: 'Ventarrón', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(viewer).toHaveAttribute('data-weather', 'ventarron');

  await page.keyboard.press('Escape');
  await expect(ambiente).toBeHidden();
  await expect(toggle).toBeFocused();

  await expect(dynamic).toBeVisible();
  await page.getByRole('button', { name: 'Radiografía' }).click();
  await expect(dynamic).toHaveCount(0);
});

test('avisa cuando el enlace apunta a un lugar que no existe', async ({ page }) => {
  await page.goto('./?lugar=no-existe');
  const notice = page.getByRole('alert');
  await expect(notice).toContainText('No encontramos ese lugar');
  await notice.getByRole('button', { name: 'Buscar lugar' }).click();
  await expect(notice).toHaveCount(0);
  await expect(page).not.toHaveURL(/lugar=/);
  await expect(page.getByRole('searchbox', { name: 'Buscar un lugar' })).toBeFocused();

  await page.goto('./?lugar=tampoco-existe');
  await notice.getByRole('button', { name: 'Cerrar aviso' }).click();
  await expect(notice).toHaveCount(0);
  await expect(page).not.toHaveURL(/lugar=/);
});

test('la ficha abierta no tapa los resultados de la búsqueda', async ({ page, isMobile }) => {
  await page.goto('./?lugar=bienestar-universitario');
  const detail = page.getByRole('complementary', { name: 'Bienestar Universitario' });
  await expect(detail).toBeVisible();
  await page.getByRole('button', { name: 'Buscar un lugar' }).click();
  // En móvil ocupan el mismo espacio: la ficha espera y vuelve al cerrar la búsqueda.
  if (isMobile) await expect(detail).toBeHidden();
  await page.getByRole('searchbox', { name: 'Buscar un lugar' }).fill('facultad');
  const results = page.locator('.search-results button');
  await expect(results.nth(9)).toBeAttached();
  for (const index of [0, 5, 9]) await results.nth(index).click({ trial: true });
  await page.keyboard.press('Escape');
  await expect(detail).toBeVisible();
});

test('sugiere un lugar parecido cuando la búsqueda tiene un error', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Buscar un lugar' }).click();
  const search = page.getByRole('searchbox', { name: 'Buscar un lugar' });
  await search.fill('baño');
  await expect(page.getByRole('button', { name: 'Servicios Higiénicos', exact: true })).toBeVisible();
  await search.fill('bibloteca');
  await expect(page.getByText('Quizá buscas:', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Biblioteca', exact: true }).click();
  await expect(page).toHaveURL(/\?lugar=biblioteca$/);
});

test('reúne los edificios de una facultad en una sola ficha', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await page.getByRole('button', { name: 'Buscar un lugar' }).click();
  await page.getByRole('searchbox', { name: 'Buscar un lugar' }).fill('fachse');
  const results = page.locator('.search-results button');
  await expect(results).toHaveCount(1);
  await expect(results).toContainText('9 edificios');
  await results.click();
  await expect(page).toHaveURL(/\?lugar=fachse$/);
  await expect(page.locator('.map-highlight polygon')).toHaveCount(9);
  const members = page.locator('.member-list button');
  await expect(members).toHaveCount(9);
  await members.first().click();
  await expect(page).toHaveURL(/\?lugar=edificio-h\d{3}$/);
  await expect(page.locator('.map-highlight polygon')).toHaveCount(1);
  await page.getByRole('button', { name: 'Ver sus 9 edificios' }).click();
  await expect(page).toHaveURL(/\?lugar=fachse$/);
});

test('la ficha de una facultad muestra todos los números y no tapa Caminar ni Bicicleta', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./?lugar=fachse');
  const numbers = page.locator('.map-pin b');
  await expect(numbers).toHaveText(['1', '2', '3', '4', '5', '6', '7', '8', '9']);
  const boxes = await numbers.evaluateAll((items) => items.map((item) => item.getBoundingClientRect().toJSON() as DOMRect));
  boxes.forEach((box, index) => {
    for (const other of boxes.slice(index + 1)) {
      const overlapX = Math.min(box.right, other.right) - Math.max(box.left, other.left);
      const overlapY = Math.min(box.bottom, other.bottom) - Math.max(box.top, other.top);
      expect(Math.min(overlapX, overlapY)).toBeLessThan(1);
    }
  });
  const panel = await page.getByRole('complementary').boundingBox();
  const tools = await page.getByRole('navigation', { name: 'Explorar la maqueta' }).boundingBox();
  expect(panel!.y).toBeGreaterThanOrEqual(tools!.y + tools!.height);
});

test('la ficha de Informática señala la obra y dónde atienden mientras tanto', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./?lugar=ingenieria-computacion-informatica');
  await expect(page.getByText(/siguen en construcción.*atiende en el Edificio de Electrónica/)).toBeVisible();
  await expect(page.locator('.map-highlight polygon')).toHaveCount(2);
  await expect(page.locator('.member-list button')).toHaveCount(2);
});

test('muestra la ubicación solo al tocar «Estoy aquí» y no la agrega al enlace', async ({ page, context }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ longitude: -79.90656, latitude: -6.70683, accuracy: 12 });
  await page.addInitScript(() => {
    const read = Geolocation.prototype.getCurrentPosition;
    Object.assign(window, { readings: 0 });
    Geolocation.prototype.getCurrentPosition = function (...args) {
      (window as unknown as { readings: number }).readings++;
      return read.apply(this, args);
    };
  });
  await page.goto('./');
  await expect(page.locator('.map-here')).toHaveCount(0);
  const readings = () => page.evaluate(() => (window as unknown as { readings: number }).readings);
  expect(await readings()).toBe(0);
  const url = page.url();
  await page.getByRole('button', { name: 'Estoy aquí' }).click();
  await expect(page.getByRole('img', { name: 'Tu ubicación aproximada' })).toBeVisible();
  expect(await readings()).toBe(1);
  expect(page.url()).toBe(url);
  await context.setGeolocation({ longitude: -79.8391, latitude: -6.7714, accuracy: 12 });
  await page.getByRole('button', { name: 'Actualizar' }).click();
  await expect(page.getByText('Estás fuera de la zona que cubre el mapa.')).toBeVisible();
  await expect(page.locator('.map-here')).toHaveCount(0);
  await context.setGeolocation({ longitude: -79.90656, latitude: -6.70683, accuracy: 1800 });
  await page.getByRole('button', { name: 'Actualizar' }).click();
  await expect(page.getByText(/solo da una ubicación muy aproximada/)).toBeVisible();
  await expect(page.locator('.map-here')).toHaveCount(0);
  await page.getByRole('button', { name: 'Quitar mi ubicación' }).click();
  await expect(page.getByRole('heading', { name: 'Estoy aquí' })).toHaveCount(0);
});

test('explica cómo seguir cuando se niega el permiso de ubicación', async ({ page }) => {
  await page.addInitScript(() => {
    Geolocation.prototype.getCurrentPosition = (_, fail) => fail?.({ code: 1 } as GeolocationPositionError);
  });
  await page.goto('./');
  await page.getByRole('button', { name: 'Estoy aquí' }).click();
  await expect(page.getByText(/No diste permiso para usar tu ubicación/)).toBeVisible();
  await expect(page.locator('.map-here')).toHaveCount(0);
});
