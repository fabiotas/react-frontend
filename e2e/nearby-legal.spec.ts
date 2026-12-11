import { test, expect } from '@playwright/test';

const base = { description: 'Área de teste', address: 'Rua de teste', amenities: [], maxGuests: 10, pricePerDay: 100, images: [] };
const near = { ...base, _id: '1', name: 'Área próxima', coordinates: { latitude: -22.92, longitude: -47.06 } };
const far = { ...base, _id: '2', name: 'Área distante', coordinates: { latitude: -23, longitude: -47.06 } };
const noCoordinates = { ...base, _id: '3', name: 'Área sem coordenadas' };
const catalog = { success: true, data: [far, near, noCoordinates] };

test('localização usa 5 km inicialmente e permite alterar o raio sem buscar a posição de novo', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: -22.9, longitude: -47.06 });
  await page.route('**/api/auth/me', route => route.fulfill({ status: 401, json: {} }));
  await page.route('**/api/areas', route => route.fulfill({ json: catalog }));
  let locationRequests = 0;
  await page.route('**/api/areas?*', route => {
    locationRequests++;
    expect(route.request().method()).toBe('GET');
    expect([...new URL(route.request().url()).searchParams.keys()].sort()).toEqual(['limit', 'located', 'page']);
    return route.fulfill({ json: { success: true, data: [far, near], pagination: { totalPages: 1 } } });
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: near.name })).toBeVisible();
  expect(locationRequests).toBe(0);
  await page.getByRole('button', { name: 'Ver áreas perto de mim' }).click();
  await expect(page.getByRole('heading', { name: 'Áreas em até 5 km' })).toBeVisible();
  await expect(page.getByRole('heading', { name: near.name })).toBeVisible();
  await expect(page.getByRole('heading', { name: far.name })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: noCoordinates.name })).toHaveCount(0);
  const radius = page.getByRole('combobox', { name: 'Raio da busca' });
  await expect(radius).toHaveValue('5');
  await radius.selectOption('20');
  await expect(page.getByRole('heading', { name: 'Áreas em até 20 km' })).toBeVisible();
  await expect(page.getByRole('heading', { name: far.name })).toBeVisible();
  await expect(page.getByRole('heading', { name: noCoordinates.name })).toHaveCount(0);
  await radius.selectOption('5');
  await expect(page.getByRole('heading', { name: far.name })).toHaveCount(0);
  expect(locationRequests).toBe(1);
  await page.getByRole('button', { name: 'Remover localização' }).click();
  await expect(page.getByRole('heading', { name: noCoordinates.name })).toBeVisible();
});

test('recusa de localização mantém o catálogo', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition: (_success: unknown, error: (value: { code: number }) => void) => error({ code: 1 }) },
    });
  });
  await page.route('**/api/auth/me', route => route.fulfill({ status: 401, json: {} }));
  await page.route('**/api/areas', route => route.fulfill({ json: catalog }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Ver áreas perto de mim' }).click();
  await expect(page.getByText(/permissão recusada/)).toBeVisible();
  await expect(page.getByRole('heading', { name: far.name })).toBeVisible();
  await expect(page.getByRole('heading', { name: noCoordinates.name })).toBeVisible();
});

test('cadastro exige aceite explícito e envia a versão dos termos', async ({ page }) => {
  await page.route('**/api/auth/me', route => route.fulfill({ status: 401, json: {} }));
  let requests = 0;
  await page.route('**/api/auth/register', route => {
    requests++;
    expect(route.request().postDataJSON()).toMatchObject({ acceptedTerms: true, termsVersion: '2026-12-11' });
    return route.fulfill({ status: 400, json: { message: 'Resposta de teste' } });
  });
  await page.goto('/register');
  const signup = page.getByRole('button', { name: 'Criar conta' });
  await page.locator('#name').fill('Pessoa de teste');
  await page.locator('#email').fill('qa@example.test');
  await page.locator('#password').fill('Teste#123');
  await page.locator('#confirmPassword').fill('Teste#123');
  await signup.click();
  expect(requests).toBe(0);
  await expect(page.getByRole('link', { name: 'Política de Privacidade' })).toHaveAttribute('href', '/privacidade');
  await page.locator('#accept-terms').check();
  await signup.click();
  await expect.poll(() => requests).toBe(1);
  await page.goto('/privacidade');
  await expect(page.getByRole('heading', { name: 'Localização do visitante' })).toBeVisible();
});

