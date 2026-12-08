// Grands écrans : l'analyse par catégorie ne s'affiche sous le Flux mensuel que si l'écran est assez haut,
// pour que la liste des opérations garde de la place (iMac 24" : 2240 × ~1130 utiles).
import { test, expect } from '@playwright/test';
import { brancherApi, ouvrirSession } from './api-simulee.js';

async function ouvrir(page, width, height) {
  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.setViewportSize({ width, height });
  await brancherApi(page);
  await ouvrirSession(page);
  await page.goto('/');
  await expect(page.getByLabel('Chargement du tableau de bord')).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'Flux mensuel' })).toBeVisible();
  await expect(page.getByText('Virement livret').locator('visible=true').first()).toBeVisible();
  return erreurs;
}

// La zone qui défile sous l'en-tête du Flux mensuel, où s'affichent les opérations.
const hauteurListe = (page) => page.evaluate(() => {
  const titre = [...document.querySelectorAll('h3')].find((e) => e.textContent.trim() === 'Flux mensuel' && e.offsetParent);
  const zone = titre.closest('.border-b').parentElement.querySelector('.overflow-y-auto');
  return zone.getBoundingClientRect().height;
});
const analyseACote = (page) => page.getByRole('heading', { name: /Analyse par Catégorie/i }).locator('visible=true');

for (const [width, height] of [[2240, 1130], [2560, 1000]]) {
  test(`large mais pas assez haut (${width} × ${height}) : l'analyse reste dans son onglet, la liste garde la place`, async ({ page }) => {
    const erreurs = await ouvrir(page, width, height);
    await expect(analyseACote(page)).toHaveCount(0);
    await expect(page.locator('button[title="Catégories"]:visible')).toHaveCount(1);
    expect(await hauteurListe(page)).toBeGreaterThan(350);
    await page.screenshot({ path: `test-results/dashboard-${width}x${height}.png` });
    expect(erreurs).toEqual([]);
  });
}

test("iMac (2240 × 1130) : l'onglet Catégories s'ouvre et affiche l'analyse", async ({ page }) => {
  const erreurs = await ouvrir(page, 2240, 1130);
  await page.locator('button[title="Catégories"]:visible').click();
  await expect(analyseACote(page)).toHaveCount(1);
  await page.waitForTimeout(300);
  await expect(analyseACote(page)).toHaveCount(1);
  expect(erreurs).toEqual([]);
});

test('écran large et haut (2560 × 1440) : l’analyse s’affiche sous la liste, qui reste lisible', async ({ page }) => {
  const erreurs = await ouvrir(page, 2560, 1440);
  await expect(analyseACote(page)).toHaveCount(1);
  await expect(page.locator('button[title="Catégories"]:visible')).toHaveCount(0);
  expect(await hauteurListe(page)).toBeGreaterThan(300);
  await page.screenshot({ path: 'test-results/dashboard-2560x1440.png' });
  expect(erreurs).toEqual([]);
});
