import { expect, test } from '@playwright/test';

// Navegación básica: desde el falso login se llega a los dos paneles, con los usuarios de la demo.
test('desde el inicio se entra al panel de la familia', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Elige el tipo de perfil con el que iniciar sesión')).toBeVisible();
  await page.getByLabel('Entrar como familia').click();
  // El texto «Panel principal de la familia» ya no existe (nueva interfaz KAIRÓS)
  await expect(page.getByText('Hola, familia')).toBeVisible({ timeout: 15_000 });
});

test('desde el inicio se entra al panel de la terapeuta', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Entrar como terapeuta').click();
  // La pantalla de la terapeuta carga sus datos de Supabase antes de pintarse: se da más margen que el de por defecto.
  await expect(page.getByText('Hola, Javier')).toBeVisible({ timeout: 15_000 });
});
