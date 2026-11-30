import { expect, test } from '@playwright/test';

// Cuentas de `make seed`: junta@ es administración. La clave de la web del club es la de desarrollo (compose.yaml).
const CLUB_WEB_KEY = process.env.CLUB_WEB_SERVICE_KEY ?? 'desarrollo-web-del-club-0123456789abcdef';

test.skip(
  ({ isMobile }) => isMobile,
  'Una sola pasada: la cuenta creada no puede crearse dos veces',
);

test('should give a student an account that logs into the club website', async ({
  page,
  playwright,
}) => {
  await page.goto('/?acceso=1');
  await page.getByLabel('Email').fill('junta@puertaelvira.test');
  await page.getByLabel('Contraseña').fill('desarrollo-junta');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: 'Resumen del club' })).toBeVisible();

  await page.getByRole('link', { name: /Usuarios/ }).click();
  await expect(page.getByRole('tab', { name: 'Personal' })).toHaveCount(0);
  const table = page.getByRole('table', { name: 'Cuentas de alumnos' });
  await table
    .getByRole('button', { name: /^Crear cuenta para/ })
    .first()
    .click();

  const sheet = page.getByRole('dialog', { name: 'Cuenta creada' });
  const row = sheet.getByRole('row').nth(1);
  const username = (await row.getByRole('cell').nth(1).textContent()) ?? '';
  const password = (await row.getByRole('cell').nth(2).textContent()) ?? '';
  expect(username).toMatch(/^[a-z0-9]+(\.[a-z0-9]+)*$/);
  await sheet.getByRole('button', { name: 'Hecho' }).click();

  // La web del club, desde su servidor y con su clave (sin la cookie del panel).
  const clubWeb = await playwright.request.newContext({
    baseURL: page.url(),
    extraHTTPHeaders: { Authorization: `Bearer ${CLUB_WEB_KEY}` },
  });
  const login = await clubWeb.post('/api/club-web/login', { data: { login: username, password } });
  expect(login.status()).toBe(200);
  expect((await login.json()).member).toMatchObject({
    kind: 'student',
    login: username,
    mustChangePassword: true,
  });
  await clubWeb.dispose();
});
