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
  await page.getByRole('button', { name: 'Modo nocturno' }).click();
  await expect(page.getByRole('button', { name: 'Modo nocturno' })).toHaveAttribute('aria-pressed', 'true');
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
  const marker = page.getByRole('button', { name: 'Ver entrada principal' });
  const before = await marker.boundingBox();
  expect(before).not.toBeNull();
  if (isMobile) {
    const touch = await context.newCDPSession(page);
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: 150, y: 495, id: 0 }, { x: 225, y: 495, id: 1 }],
    });
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: 125, y: 495, id: 0 }, { x: 250, y: 495, id: 1 }],
    });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const after = await marker.boundingBox();
    expect(after?.y).toBeLessThan(before!.y - 15);
    return;
  }
  await page.mouse.move(650, 495);
  await page.mouse.down();
  await page.mouse.move(700, 520, { steps: 4 });
  await page.mouse.up();
  const after = await marker.boundingBox();
  expect(after?.x).toBeCloseTo(before!.x + 50);
  expect(after?.y).toBeCloseTo(before!.y + 25);
});

test('las etiquetas visibles de lugares cercanos no se superponen', async ({ page }) => {
  await page.goto('./?lugar=posgrado');
  await expect(page.getByRole('heading', { name: 'Posgrado' })).toBeVisible();
  await expect(page.getByText(/Identificación local.*pendiente de confirmar en campo/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ver referencia' })).toHaveAttribute('href', 'https://www.openstreetmap.org/way/708346947');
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
  expect(await page.locator('.map-pin[data-label-hidden]').count()).toBeGreaterThan(0);
  expect(await collisions()).toBe(0);
  await expect(page.getByRole('button', { name: 'Ver posgrado' }).locator('span')).toBeVisible();
  await page.getByRole('button', { name: 'Vista inicial' }).click();
  expect(await collisions()).toBe(0);
});
