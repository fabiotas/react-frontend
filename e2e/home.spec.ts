import { test, expect } from '@playwright/test';

const area = {
  _id: 'abcdef1234567890abcdef12',
  name: 'Boa Vista',
  description: 'Espaço de lazer para a família',
  address: 'Rua de Teste, 1',
  bairro: 'Centro',
  nomeCidade: 'Campinas',
  maxGuests: 30,
  amenities: ['Piscina', 'Churrasqueira'],
  pricePerDay: 150,
  images: ['/qa/cover.svg'],
  whatsapp: '19987654321',
  showWhatsapp: true,
  active: true,
  faqs: [],
  createdAt: '2032-12-01T12:00:00Z',
  updatedAt: '2032-12-01T12:00:00Z',
};

test('vitrine móvel mostra uma área e mantém datas no contato com o proprietário', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date('2032-12-01T15:00:00Z'));
  await page.route('**/api/areas', route => route.fulfill({ json: { success: true, data: [area] } }));
  await page.route('**/api/areas/' + area._id, route => route.fulfill({ json: { success: true, data: area } }));
  await page.route('**/api/areas/' + area._id + '/availability?*', route => {
    const dates = new URL(route.request().url()).searchParams;
    return route.fulfill({ json: { success: true, data: { available: dates.get('firstDay') !== '2032-12-18' } } });
  });
  await page.route('**/qa/cover.svg', route => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="250"/>',
  }));

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Explore as áreas' })).toBeVisible();
  await expect(page.getByRole('img', { name: area.name })).toBeInViewport();
  await expect(page.getByText('Centro · Campinas', { exact: true })).toBeVisible();
  await expect(page.getByText('Até 30 pessoas')).toBeVisible();
  await expect(page.getByText('Piscina', { exact: true })).toBeVisible();

  const start = page.getByLabel('Data inicial (opcional)');
  await start.fill('2032-12-18');
  await expect(page.getByRole('heading', { name: 'Nenhuma área encontrada' })).toBeVisible();
  await page.getByRole('button', { name: 'Alterar datas' }).click();
  await expect(start).toBeFocused();
  await page.getByRole('button', { name: 'Ver todas as áreas' }).click();
  await expect(page.getByRole('heading', { name: 'Explore as áreas' })).toBeVisible();

  await start.fill('2032-12-19');
  await page.getByLabel('Último dia (opcional)').fill('2032-12-20');
  await expect(page.getByText('1 área com agenda livre')).toBeVisible();
  await expect(page.getByText('Total do período')).toBeVisible();
  await expect(page.getByText(/R\$\s*300,00/)).toBeVisible();
  await page.getByRole('link', { name: 'Ver detalhes' }).click();
  const contact = page.getByRole('link', { name: 'Falar com o proprietário no WhatsApp' });
  await expect(contact).toBeVisible();
  const whatsapp = new URL((await contact.getAttribute('href'))!);
  expect(whatsapp.pathname).toBe('/5519987654321');
  expect(whatsapp.searchParams.get('text')).toContain('de 19/12/2032 a 20/12/2032');
});

