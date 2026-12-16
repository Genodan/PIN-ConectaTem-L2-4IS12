import { expect, Page, test } from '@playwright/test';

// UT 1797 · Mejora para móviles. Se recorren las pantallas de la terapeuta y de la familia con el ancho de un
// teléfono (375×812) y se comprueba que no hay scroll horizontal y que lo que se toca con el dedo mide al menos 44 px.
test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

const ZONA_TACTIL_MINIMA = 44;

type Informe = { ancho: number; anchoDocumento: number; pequenos: string[]; fuera: string[] };

// Mide la pantalla que se ve ahora: elementos táctiles menores de 44 px y elementos que se salen del ancho.
// (document.scrollWidth no sirve por sí solo: la app recorta lo que sobra, así que se mira cada elemento.)
const medirPantalla = (page: Page, minimo: number): Promise<Informe> =>
  page.evaluate((min) => {
    const ancho = window.innerWidth;
    const etiqueta = (e: Element) =>
      (e.getAttribute('aria-label') || (e as HTMLElement).innerText || e.tagName).trim().replace(/\n/g, ' ').slice(0, 30);
    const pequenos: string[] = [];
    const fuera: string[] = [];

    document
      .querySelectorAll('a,button,select,input,textarea,[role=button],[role=tab],[role=link],[tabindex="0"]')
      .forEach((e) => {
        const r = e.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return;
        const estilo = getComputedStyle(e);
        if (estilo.visibility === 'hidden' || estilo.display === 'none') return;
        if (r.height < min - 0.5 || r.width < min - 0.5) {
          pequenos.push(`${etiqueta(e)} ${Math.round(r.width)}×${Math.round(r.height)}`);
        }
      });

    document.querySelectorAll('body *').forEach((e) => {
      const r = e.getBoundingClientRect();
      if (r.width === 0 || (r.right <= ancho + 1 && r.left >= -1)) return;
      // Lo que está dentro de un carrusel con scroll horizontal propio no cuenta
      let padre = e.parentElement;
      while (padre) {
        const desborde = getComputedStyle(padre).overflowX;
        if ((desborde === 'auto' || desborde === 'scroll') && padre.scrollWidth > padre.clientWidth) return;
        padre = padre.parentElement;
      }
      fuera.push(`${etiqueta(e)} (borde derecho en ${Math.round(r.right)})`);
    });

    return { ancho, anchoDocumento: document.documentElement.scrollWidth, pequenos, fuera: fuera.slice(0, 10) };
  }, minimo);

const comprobarPantalla = async (page: Page, nombre: string) => {
  // Margen para que termine de pintarse (los datos llegan de Supabase)
  await page.waitForTimeout(1_500);
  const informe = await medirPantalla(page, ZONA_TACTIL_MINIMA);
  expect(informe.anchoDocumento, `${nombre}: la página es más ancha que la pantalla`).toBeLessThanOrEqual(informe.ancho);
  expect(informe.fuera, `${nombre}: hay elementos fuera de la pantalla`).toEqual([]);
  expect(informe.pequenos, `${nombre}: hay elementos táctiles de menos de ${ZONA_TACTIL_MINIMA} px`).toEqual([]);
};

test('la familia recorre sus pantallas en el móvil sin scroll horizontal', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Entrar como familia').click();
  // El selector de «Simulación de Login» está oculto (Cmd+Ctrl+T): se espera al saludo
  await expect(page.getByText('Hola, familia')).toBeVisible({ timeout: 15_000 });
  await comprobarPantalla(page, 'Familia · Inicio');

  // Menú flotante de abajo: Inicio · Mis tareas · Mi terapeuta
  const menu = page.getByRole('tablist');
  await expect(menu).toBeVisible();

  await menu.getByRole('tab', { name: 'Mis tareas' }).click();
  await expect(page).toHaveURL(/\/familia\/tareas/);
  await comprobarPantalla(page, 'Familia · Mis tareas');

  await menu.getByRole('tab', { name: 'Mi terapeuta' }).click();
  await expect(page).toHaveURL(/\/familia\/mensajes/);
  await comprobarPantalla(page, 'Familia · Mi terapeuta');

  await menu.getByRole('tab', { name: 'Inicio' }).click();
  await expect(page).toHaveURL(/\/familia\/?$/);
  await comprobarPantalla(page, 'Familia · Inicio (de vuelta)');
});

test('la terapeuta recorre sus pantallas en el móvil sin scroll horizontal', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  await page.getByLabel('Entrar como terapeuta').click();
  // La pantalla de la terapeuta carga sus datos de Supabase antes de pintarse: se da más margen
  await expect(page.getByText('Hola, Javier')).toBeVisible({ timeout: 15_000 });
  await comprobarPantalla(page, 'Terapeuta · Inicio');

  // Menú flotante de abajo: Inicio · Pacientes · Módulos · Evidencias
  const menu = page.getByRole('tablist');
  await expect(menu).toBeVisible();

  await menu.getByRole('tab', { name: 'Pacientes' }).click();
  await expect(page).toHaveURL(/\/terapeuta\/pacientes/);
  await comprobarPantalla(page, 'Terapeuta · Pacientes (lista)');

  // En móvil la lista y la ficha no se ven a la vez: se abre la ficha de un paciente y se vuelve con «← Pacientes»
  const primerPaciente = page.getByTestId('paciente-listado').first();
  if (await primerPaciente.isVisible()) {
    await primerPaciente.click();
    await expect(page.getByTestId('volver-a-pacientes')).toBeVisible();
    await comprobarPantalla(page, 'Terapeuta · Pacientes (ficha)');
    await page.getByTestId('volver-a-pacientes').click();
    await expect(page.getByTestId('volver-a-pacientes')).toBeHidden();
  }

  await menu.getByRole('tab', { name: 'Módulos' }).click();
  await expect(page).toHaveURL(/\/terapeuta\/practicas/);
  await comprobarPantalla(page, 'Terapeuta · Módulos');

  await menu.getByRole('tab', { name: 'Evidencias' }).click();
  await expect(page).toHaveURL(/\/terapeuta\/evidencias/);
  await comprobarPantalla(page, 'Terapeuta · Evidencias');

  await menu.getByRole('tab', { name: 'Inicio' }).click();
  await expect(page).toHaveURL(/\/terapeuta\/?$/);
  await comprobarPantalla(page, 'Terapeuta · Inicio (de vuelta)');
});
