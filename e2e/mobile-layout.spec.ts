import { test, expect, type Locator, type Page } from '@playwright/test';

const owner = {
  _id: '1234567890abcdef12345678', name: 'Proprietário com nome comprido para testar o painel',
  email: 'proprietariocomenderecodeemailmuitocomprido@example.test', role: 'admin', active: true,
  approvalStatus: 'approved', createdAt: '2026-12-01T12:00:00Z',
};
const area = {
  _id: 'abcdef1234567890abcdef12', name: 'Área de teste', description: 'Descrição da área', address: 'Endereço de teste',
  pricePerDay: 100, maxGuests: 10, amenities: [], faqs: [], images: [], owner: owner._id,
  approvalStatus: 'approved', active: true, coordinates: { latitude: -21.18, longitude: -47.75 },
};

async function mockOwner(page: Page) {
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    const data = path === '/api/auth/me' ? owner : path === '/api/areas/my' ? [area] : [];
    return route.fulfill({ json: { success: true, data } });
  });
}

async function expectHorizontalFit(locator: Locator) {
  await expect.poll(() => locator.evaluate(element => {
    const { left, right } = element.getBoundingClientRect();
    return left >= 0 && right <= document.documentElement.clientWidth;
  })).toBe(true);
}

test.use({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });

test('cabeçalho público mantém o cadastro dentro da tela de 320 px', async ({ page }) => {
  await page.route('**/api/areas', route => route.fulfill({ json: { success: true, data: [] } }));
  await page.route('**/api/auth/me', route => route.fulfill({ status: 401, json: {} }));
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Navegação principal' });
  await expectHorizontalFit(nav.getByRole('link', { name: 'Entrar' }));
  await expectHorizontalFit(nav.getByRole('link', { name: 'Cadastrar' }));
  await nav.getByRole('link', { name: 'Cadastrar' }).click();
  await expect(page.getByRole('checkbox', { name: /aceito os Termos/ })).toBeVisible();
});

test('perfil e menu do proprietário cabem no celular e permitem chegar ao botão Sair', async ({ page }) => {
  await mockOwner(page);
  await page.goto('/profile');
  await expectHorizontalFit(page.getByText(owner.email, { exact: true }).last());
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.getByRole('button', { name: 'Abrir menu' }).click();
  const menu = page.getByRole('navigation', { name: 'Menu do proprietário' });
  const logout = menu.getByRole('button', { name: 'Sair' });
  await logout.scrollIntoViewIfNeeded();
  await expect(logout).toBeInViewport();
  await expect.poll(() => menu.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
});

test('a edição de área mantém os campos acima das ações no celular', async ({ page }) => {
  await mockOwner(page);
  await page.goto('/areas');
  await page.getByTitle('Editar', { exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Editar Área' });
  const latitude = dialog.getByRole('textbox', { name: 'Latitude' });
  const save = dialog.getByRole('button', { name: 'Salvar Alterações' });
  await latitude.scrollIntoViewIfNeeded();
  await expectHorizontalFit(latitude);
  await expect(save).toBeInViewport();
  const [fieldBox, saveBox] = await Promise.all([latitude.boundingBox(), save.boundingBox()]);
  expect(fieldBox!.y + fieldBox!.height).toBeLessThanOrEqual(saveBox!.y);
});

