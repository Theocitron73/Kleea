// Page Importer sur téléphone : l'aperçu se lit en lignes, sans défiler sur le côté.
import { test, expect } from '@playwright/test';
import { brancherApi, ouvrirSession } from './api-simulee.js';

const ENTETES = { 'access-control-allow-origin': 'http://127.0.0.1:5199', 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS' };
const LIGNES = [
  { date: '2026-11-25', nom: 'CARTE 24/11/26 BOULANGERIE DU MARCHE SAINT JEAN DE VEDAS CB*4412', montant: -12.4, categorie: 'Courses' },
  { date: '2026-11-25', nom: 'VIR SEPA PRIME ANNUELLE', montant: 2140, categorie: 'Salaire' },
  { date: '2026-11-24', nom: 'VIREMENT VERS LIVRET', montant: -300, categorie: 'Virement interne' },
  { date: '2026-11-23', nom: 'CB PARKING GARE', montant: -3, categorie: 'Sorties' },
  { date: '2026-11-23', nom: 'CB PARKING GARE', montant: -3, categorie: 'Sorties' },
  { date: '2026-11-04', nom: 'LOYER', montant: -800, categorie: 'Logement' },
];

async function chargerFichier(page, width = 390) {
  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.setViewportSize({ width, height: 844 });
  await brancherApi(page);
  await page.route(/api\.kleea\.test\/import-csv/, (route) => (route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: ENTETES })
    : route.fulfill({ status: 200, headers: ENTETES, contentType: 'application/json', body: JSON.stringify(LIGNES) })));
  await ouvrirSession(page);
  await page.goto('/');
  if (width < 768) {
    await page.locator('.barre-onglets-mobile').getByRole('button', { name: 'Plus' }).click({ timeout: 30_000 });
    await page.getByRole('dialog', { name: 'Plus' }).getByRole('button', { name: 'Importer' }).click();
  } else {
    await page.getByRole('button', { name: 'Importer', exact: true }).first().click({ timeout: 30_000 });
  }
  await page.locator('#fileInputDesktop').setInputFiles({ name: 'releve.csv', mimeType: 'text/csv', buffer: Buffer.from('date;nom;montant') });
  return erreurs;
}

const apercu = (page) => page.getByRole('region', { name: "Aperçu de l'import" });

for (const width of [390, 360]) {
  test(`l'aperçu tient dans l'écran (${width} px) et la pastille montre les nouvelles opérations`, async ({ page }) => {
    const erreurs = await chargerFichier(page, width);
    await expect(apercu(page).getByText('VIR SEPA PRIME ANNUELLE')).toBeVisible();
    await expect(page.locator('table')).toBeHidden();
    const debordements = await apercu(page).evaluate((zone) => [...zone.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > window.innerWidth).length);
    expect(debordements).toBe(0);
    // La pastille n'est plus coupée par le bord de l'onglet.
    const pastille = page.getByTitle('Opérations à importer');
    await expect(pastille).toHaveText('5');
    // Les trois onglets se lisent en entier.
    expect(await page.locator('.onglets-mobile > button').evaluateAll((l) => l.filter((b) => b.scrollWidth > b.clientWidth).map((b) => b.textContent))).toEqual([]);
    // Le message d'information ne dépasse pas de l'écran.
    const message = await page.locator('[data-sonner-toast]').first().boundingBox();
    expect(message.x + message.width).toBeLessThanOrEqual(width);
    const [p, o] = await pastille.evaluate((e) => [e, e.closest('button')].map((x) => x.getBoundingClientRect().right));
    expect(p).toBeLessThanOrEqual(o);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `test-results/import-${width}.png` });
    // Le bouton d'import reste au-dessus de la barre de navigation.
    await apercu(page).getByRole('button', { name: 'Importer 5 opérations' }).click({ trial: true });
    expect(erreurs).toEqual([]);
  });
}

test('les opérations déjà importées sont repliées, une ligne ouvre son détail', async ({ page }) => {
  const erreurs = await chargerFichier(page);
  await expect(apercu(page).getByText('LOYER')).toHaveCount(0);
  await apercu(page).getByRole('button', { name: '1 déjà importée, ignorée' }).click();
  await expect(apercu(page).getByText('LOYER')).toBeVisible();
  await expect(apercu(page).getByText('Doublon possible')).toHaveCount(1);
  await apercu(page).getByRole('button', { name: /BOULANGERIE/ }).click();
  const detail = page.getByRole('dialog', { name: /BOULANGERIE/ });
  await expect(detail.getByRole('button', { name: 'BOULANGERIE' })).toBeVisible();
  // Le mot-clé vise la catégorie de l'opération, modifiable sur place.
  await expect(detail.getByRole('textbox', { name: 'Catégorie du mot-clé' })).toHaveValue('Courses');
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/import-detail.png' });
  const envoi = page.waitForRequest((r) => r.method() === 'PUT' && r.url().includes('/config-categories/update'));
  await detail.getByRole('button', { name: 'BOULANGERIE' }).click();
  expect((await envoi).postDataJSON()).toMatchObject({ categorie: 'Courses', keywords: ['boulangerie:both'] });
  await expect(detail).toHaveCount(0);
  await apercu(page).getByRole('button', { name: 'Annuler' }).click();
  await expect(apercu(page)).toHaveCount(0);
  expect(erreurs).toEqual([]);
});

test("sur ordinateur, l'aperçu reste un tableau", async ({ page }) => {
  await chargerFichier(page, 1440);
  await expect(page.locator('table').getByText('VIR SEPA PRIME ANNUELLE')).toBeVisible();
  await expect(apercu(page)).toBeHidden();
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/import-1440.png' });
});
