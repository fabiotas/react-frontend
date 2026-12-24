import { test, expect, type Page } from '@playwright/test';

const owner = { _id: '1234567890abcdef12345678', name: 'Teste QA', email: 'qa@example.test', role: 'user', active: true, approvalStatus: 'approved' };
const area = {
  _id: 'abcdef1234567890abcdef12', name: 'Boa Vista', description: 'Descrição da área',
  address: 'Endereço de teste', pricePerDay: 100, maxGuests: 10, amenities: [], faqs: [],
  images: ['/qa/a.gif', '/qa/b.gif'], shareImage: '/qa/a.gif', customShareImage: null,
  shareImageIndex: 0, owner: owner._id, approvalStatus: 'approved', active: true,
};
const pixel = Buffer.from('R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==', 'base64');
const ok = <T,>(data: T) => ({ json: { success: true, data } });

async function setup(page: Page) {
  await page.clock.setFixedTime(new Date('2032-12-19T15:00:00Z'));
  await page.route('**/api/auth/me', route => route.fulfill(ok(owner)));
  await page.route('**/api/areas/my', route => route.fulfill(ok([area])));
  await page.route('**/qa/*.gif', route => route.fulfill({ contentType: 'image/gif', body: pixel }));
}

for (const width of [390, 1440]) {
  test('editor preserva a imagem após erro de salvamento (' + width + 'px)', async ({ page }) => {
    await setup(page);
    await page.setViewportSize({ width, height: 844 });
    let saves = 0;
    await page.route('**/api/upload?folder=areas', route => route.fulfill({ status: 201, json: { success: true, url: '/qa/c.gif' } }));
    await page.route('**/api/areas/' + area._id, async route => {
      expect(route.request().postDataJSON().shareImage).toBe('/qa/c.gif');
      if (++saves === 1) {
        await route.fulfill({ status: 400, json: { success: false, message: 'Confira a imagem escolhida.' } });
      } else {
        await route.fulfill(ok(area));
      }
    });
    await page.goto('/areas');
    await page.getByTitle('Editar', { exact: true }).click();
    await page.getByRole('button', { name: 'Fotos e compartilhamento' }).click();
    await page.getByRole('button', { name: 'Usar foto 2 para compartilhamento' }).click();
    const preview = page.getByAltText('Prévia da imagem de compartilhamento');
    await expect(preview).toHaveAttribute('src', '/qa/b.gif');
    await page.getByTitle('Remover imagem', { exact: true }).first().click();
    await expect(preview).toHaveAttribute('src', '/qa/b.gif');
    await page.getByRole('radio', { name: 'Enviar imagem exclusiva' }).check();
    const input = page.locator('#share-image-upload');
    await input.setInputFiles({ name: 'grande.gif', mimeType: 'image/gif', buffer: Buffer.alloc(5 * 1024 * 1024 + 1) });
    await expect(page.getByText('Arquivo excede 5 MB', { exact: true })).toBeVisible();
    await input.setInputFiles({ name: 'foto.gif', mimeType: 'image/gif', buffer: pixel });
    await expect(preview).toHaveAttribute('src', '/qa/c.gif');
    await page.getByRole('button', { name: 'Perguntas frequentes', exact: true }).click();
    const save = page.getByRole('button', { name: 'Salvar Alterações', exact: true });
    await save.click();
    await expect(page.getByRole('alert').filter({ hasText: 'Confira a imagem escolhida.' })).toBeVisible();
    await save.click();
    await expect(page.getByRole('heading', { name: 'Editar Área' })).toHaveCount(0);
  });
}

test('Reservas Recebidas inclui a locação da agenda e seu contato', async ({ page }) => {
  await setup(page);
  for (const endpoint of ['my', 'owner']) await page.route('**/api/bookings/' + endpoint, route => route.fulfill(ok([])));
  await page.route('**/api/bookings/owner/calendar-rentals', route => route.fulfill(ok([
    { _id: '1', areaName: area.name, firstDay: '2032-12-19', lastDay: '2032-12-20', renterPhone: '+5519987654321' },
  ])));
  await page.goto('/bookings');
  await expect(page.getByText(area.name, { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Reservas Recebidas (1)' }).click();
  await expect(page.getByText('19/12/2032 a 20/12/2032', { exact: false })).toBeVisible();
  await expect(page.getByRole('link', { name: '+5519987654321' })).toHaveAttribute('href', 'tel:+5519987654321');
});

test('a agenda mostra a visita recebida da API', async ({ page }) => {
  await setup(page);
  await page.route('**/api/visits?*', route => route.fulfill(ok([
    { _id: '1', area: area._id, areaName: area.name, date: '2032-12-19', startTime: '14:00', endTime: '14:30', name: 'Visitante QA' },
  ])));
  await page.goto('/visitas');
  await expect(page.getByText('Visitante QA', { exact: true })).toBeVisible();
});

test('Dashboard inclui a locação da agenda nos totais estimados e no gráfico', async ({ page }) => {
  await setup(page);
  for (const endpoint of ['my', 'owner']) await page.route('**/api/bookings/' + endpoint, route => route.fulfill(ok([])));
  await page.route('**/api/areas/**/owner-availability?*', route => route.fulfill(ok({ available: false })));
  await page.route('**/api/bookings/owner/calendar-rentals', route => route.fulfill(ok([
    { _id: '1', areaName: area.name, firstDay: '2032-12-19', lastDay: '2032-12-20' },
  ])));
  await page.goto('/dashboard');
  const total = page.getByText('Total de Reservas', { exact: true }).locator('..');
  await expect(total.getByText('1', { exact: true })).toBeVisible();
  await expect(total.getByText('1 confirmadas', { exact: true })).toBeVisible();
  const pending = page.getByText('Reservas Pendentes', { exact: true }).locator('..');
  await expect(pending.getByText('0', { exact: true })).toBeVisible();
  const revenue = page.getByText('Receita do Mês', { exact: true }).locator('..');
  await expect(revenue.getByText(/^R\$\s*200,00$/)).toBeVisible();
  await expect(revenue.getByText(/Inclui.*200,00 estimados/)).toBeVisible();
  const yearly = page.getByText('Receita do Ano', { exact: true }).locator('..');
  await expect(yearly.getByText(/^R\$\s*200,00$/)).toBeVisible();
  const chart = page.getByRole('heading', { name: 'Receita dos Últimos 6 Meses' }).locator('..');
  await expect(chart.getByText(/^R\$\s*200,00$/)).toBeVisible();
  await expect(page.getByText('1 reserva(s)', { exact: true })).toBeVisible();
  await expect(page.getByText('19/12/2032 a 20/12/2032 · Locação da agenda', { exact: true })).toBeVisible();
});

test('Dashboard separa provisão mensal e anual da receita registrada', async ({ page }) => {
  await setup(page);
  await page.route('**/api/bookings/my', route => route.fulfill(ok([])));
  await page.route('**/api/areas/**/owner-availability?*', route => route.fulfill(ok({ available: true })));
  await page.route('**/api/bookings/owner', route => route.fulfill(ok([
    { _id: '1', area, status: 'confirmed', checkIn: '2032-12-20T15:00:00Z', checkOut: '2032-12-21T15:00:00Z', createdAt: '2032-12-19', totalPrice: 500 },
    { _id: '2', area, status: 'pending', checkIn: '2032-12-22T15:00:00Z', checkOut: '2032-12-23T15:00:00Z', createdAt: '2032-12-19', totalPrice: 150 },
    { _id: '3', area, status: 'pending', checkIn: '2032-11-22T15:00:00Z', checkOut: '2032-11-23T15:00:00Z', createdAt: '2032-11-19', totalPrice: 250 },
  ])));
  await page.route('**/api/bookings/owner/calendar-rentals', route => route.fulfill(ok([
    { _id: '4', areaName: area.name, firstDay: '2032-12-31', lastDay: '2033-01-02' },
  ])));
  await page.goto('/dashboard');
  const provision = page.getByRole('region', { name: 'Provisão de receita' });
  await expect(provision.getByText(/^R\$\s*150,00$/)).toBeVisible();
  await expect(provision.getByText(/^R\$\s*400,00$/)).toBeVisible();
  const revenue = page.getByText('Receita do Mês', { exact: true }).locator('..');
  await expect(revenue.getByText(/^R\$\s*600,00$/)).toBeVisible();
  const yearly = page.getByText('Receita do Ano', { exact: true }).locator('..');
  await expect(yearly.getByText(/^R\$\s*600,00$/)).toBeVisible();
});


test('dashboard destaca o calendário e abre os detalhes da visita', async ({ page }) => {
  await setup(page);
  await page.route('**/api/visits?*', route => route.fulfill(ok([
    { _id: '1', area: area._id, areaName: area.name, date: '2032-12-20', startTime: '14:00', endTime: '14:30' },
  ])));
  await page.route('**/api/bookings/owner', route => route.fulfill(ok([
    { _id: '2', area: area._id, status: 'confirmed', checkIn: '2032-12-21T00:00:00.000Z', checkOut: '2032-12-22T00:00:00.000Z' },
    { _id: '3', area: area._id, status: 'cancelled', checkIn: '2032-12-23T00:00:00.000Z', checkOut: '2032-12-24T00:00:00.000Z' },
  ])));
  await page.route('**/api/bookings/owner/calendar-rentals', route => route.fulfill(ok([
    { _id: '4', areaId: area._id, areaName: area.name, firstDay: '2032-12-19', lastDay: '2032-12-19' },
  ])));
  await page.route('**/api/bookings/my', route => route.fulfill(ok([])));
  await page.route('**/api/areas/**/owner-availability?*', route => route.fulfill(ok({ available: true })));
  await page.goto('/dashboard');
  const rental = page.getByRole('button', { name: '19/12/2032, com reserva' });
  await expect(rental).toHaveClass(/bg-amber-100/);
  await expect(rental).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: '20/12/2032, 1 visita' })).toHaveClass(/bg-sky-50/);
  await expect(page.getByRole('button', { name: '21/12/2032, com reserva' })).toHaveClass(/bg-amber-100/);
  for (const day of ['22/12/2032', '23/12/2032']) {
    await expect(page.getByRole('button', { name: day, exact: true })).not.toHaveClass(/bg-amber-100/);
  }
  await page.getByRole('button', { name: '20/12/2032, 1 visita' }).click();
  await page.getByRole('link', { name: 'Ver visitas de 20/12/2032' }).click();
  await expect(page.getByRole('heading', { name: 'Visitas de 20/12/2032' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Visitas do dia' }).getByText('14:00–14:30 · Boa Vista')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Datas com visitas' }).getByRole('button', { name: '20/12/2032 1 visita' })).toHaveAttribute('aria-pressed', 'true');
});
