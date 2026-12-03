// Les fenêtres « Suivi des budgets » et « Catégories » de Gérer, avec une API simulée.
import { test, expect } from '@playwright/test';
import { brancherApi, ouvrirSession } from './api-simulee.js';

const ENTETES = { 'access-control-allow-origin': 'http://127.0.0.1:5199', 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS' };
const BUDGETS = [
  { id: 1, nom: 'Courses', somme: 400, compte: 'tous', mois: 'Novembre', annee: 2026, type: 'Categorie', regle_id: 3 },
  { id: 2, nom: 'Logement', somme: 900, compte: 'tous', mois: 'Novembre', annee: 2026, type: 'Categorie' },
  { id: 3, nom: 'Sorties', somme: 150, compte: 'Compte courant', mois: 'Novembre', annee: 2026, type: 'Categorie' },
  { id: 4, nom: 'Sorties', somme: 30, compte: 'tous', mois: 'Octobre', annee: 2026, type: 'Categorie' },
];

async function ouvrir(page, { largeur = 1440, hauteur = 900 } = {}) {
  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.envois = [];
  await page.setViewportSize({ width: largeur, height: hauteur });
  await brancherApi(page);
  await page.route(/api\.kleea\.test\/api\/categories\/[^/]+$/, (route) => route.fulfill({ status: 200, headers: ENTETES, contentType: 'application/json', body: JSON.stringify({ all: ['Salaire', 'Courses', 'Logement', 'Sorties', 'Loisirs', 'Virement interne'] }) }));
  await page.route(/api\.kleea\.test\/get-budgets\//, (route) => route.fulfill({ status: 200, headers: ENTETES, contentType: 'application/json', body: JSON.stringify(BUDGETS) }));
  await page.route(/api\.kleea\.test\/(update-budget|api\/categories\/(assign-group|delete-group))/, (route) => {
    const requete = route.request();
    if (requete.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: ENTETES });
    page.envois.push({ url: new URL(requete.url()).pathname + new URL(requete.url()).search, corps: requete.postDataJSON() });
    return route.fulfill({ status: 200, headers: ENTETES, contentType: 'application/json', body: '{}' });
  });
  await ouvrirSession(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Gérer' }).locator('visible=true').first().click({ timeout: 30_000 });
  return erreurs;
}

const fenetre = (page, nom) => page.getByRole('dialog', { name: nom });

test('le suivi des budgets montre ce qu’il reste, en orange au-delà de 80 %, et se ferme avec Échap', async ({ page }) => {
  const erreurs = await ouvrir(page);
  await page.getByRole('button', { name: /Suivi des budgets/ }).click();
  const suivi = fenetre(page, 'Suivi des budgets');
  await expect(suivi.getByRole('tab', { name: 'Novembre' })).toHaveAttribute('aria-selected', 'true');
  // Total du mois : 812,50 € sur 1 450 €.
  await expect(suivi.getByRole('region', { name: 'Total du mois' })).toContainText(/813 € dépensés sur 1\s450 €/);
  // Logement passe en premier : 800 € sur 900 €, à surveiller.
  const lignes = suivi.getByRole('listitem');
  await expect(lignes.first()).toContainText('Logement');
  await expect(lignes.first()).toContainText('reste 100 €');
  await expect(lignes.first().getByText('reste 100 €')).toHaveClass(/text-amber-400/);
  await expect(suivi.getByText('1 à surveiller')).toBeVisible();
  // Les boutons sont visibles sans survol.
  await expect(suivi.getByRole('button', { name: 'Modifier le budget Courses' })).toBeVisible();
  await page.screenshot({ path: 'test-results/suivi-budgets.png' });

  // La hauteur ne change pas d'un mois à l'autre, même avec moins de budgets.
  const hauteur = await suivi.evaluate((e) => e.offsetHeight);
  await suivi.getByRole('tab', { name: 'Octobre' }).click();
  await expect(lignes.first()).toContainText('dépassé de 15 €');
  expect(await suivi.evaluate((e) => e.offsetHeight)).toBe(hauteur);

  await page.keyboard.press('Escape');
  await expect(suivi).toHaveCount(0);
  expect(erreurs).toEqual([]);
});

test('un budget se modifie avec la liste des catégories, pas un champ libre', async ({ page }) => {
  await ouvrir(page);
  await page.getByRole('button', { name: /Suivi des budgets/ }).click();
  const suivi = fenetre(page, 'Suivi des budgets');
  await suivi.getByRole('button', { name: 'Modifier le budget Sorties' }).click();
  // La liste s'ouvre par-dessus la fenêtre, et un clic y choisit la catégorie.
  await suivi.getByRole('textbox', { name: 'Catégorie du budget' }).click();
  await page.getByRole('listbox').getByRole('option', { name: 'Loisirs' }).click();
  await suivi.getByRole('spinbutton', { name: 'Montant du budget' }).fill('200');
  await suivi.getByRole('button', { name: 'Enregistrer' }).click();
  await expect.poll(() => page.envois[0]).toMatchObject({ url: '/update-budget?old_name=Sorties', corps: { nom: 'Loisirs', somme: 200, mois: 'Novembre', annee: 2026, compte: 'Compte courant' } });
});

test('sur téléphone, les budgets se suivent mois par mois', async ({ page }) => {
  const erreurs = await ouvrir(page, { largeur: 390, hauteur: 844 });
  await page.getByRole('button', { name: /^Budgets \(/ }).locator('visible=true').first().click();
  const lignes = page.getByRole('listitem').locator('visible=true').filter({ hasText: /reste|dépassé/ });
  await expect(lignes).toHaveCount(3);
  await expect(page.getByText('Octobre').locator('visible=true').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: 'test-results/suivi-budgets-mobile.png', fullPage: true });
  expect(erreurs).toEqual([]);
});

test('les catégories tiennent sur une ligne chacune, et un groupe ne se supprime qu’après confirmation', async ({ page }) => {
  const erreurs = await ouvrir(page);
  await page.getByRole('button', { name: /Gérer mes catégories/ }).click();
  const categories = fenetre(page, 'Catégories');
  await expect(categories.getByRole('textbox', { name: 'Groupe de Courses' })).toBeVisible();
  // Pas de croix de suppression sur les onglets de groupe.
  await expect(categories.getByRole('tablist', { name: 'Groupes' }).getByRole('button')).toHaveCount(0);
  // Le groupe se change depuis la ligne : la liste s'ouvre par-dessus la fenêtre.
  await categories.getByRole('textbox', { name: 'Groupe de Courses' }).click();
  await page.getByRole('listbox').getByRole('option', { name: 'Vie courante' }).click();
  await expect.poll(() => page.envois[0]).toMatchObject({ url: '/api/categories/assign-group', corps: { nom: 'Courses', groupe: 'Vie courante' } });
  page.envois.length = 0;
  await page.screenshot({ path: 'test-results/gestion-categories.png' });

  const hauteur = await categories.evaluate((e) => e.offsetHeight);
  await categories.getByRole('tab', { name: /^Transports/ }).click();
  expect(await categories.evaluate((e) => e.offsetHeight)).toBe(hauteur);
  await categories.getByRole('button', { name: 'Supprimer le groupe' }).click();
  await expect(categories.getByText('Supprimer « Transports » ? Il est vide.')).toBeVisible();
  expect(page.envois).toEqual([]);
  await categories.getByRole('button', { name: 'Supprimer le groupe' }).click();
  await expect.poll(() => page.envois[0]?.url).toBe('/api/categories/delete-group');
  await expect(categories.getByRole('tab', { name: /^Transports/ })).toHaveCount(0);

  await page.keyboard.press('Escape');
  await expect(categories).toHaveCount(0);
  expect(erreurs).toEqual([]);
});

test('Échap ferme d’abord la fenêtre de l’icône, puis celle des catégories', async ({ page }) => {
  await ouvrir(page);
  await page.getByRole('button', { name: /Gérer mes catégories/ }).click();
  await fenetre(page, 'Catégories').getByRole('button', { name: "Modifier l'icône et la couleur de Courses" }).click();
  await expect(page.getByText('Personnaliser')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Personnaliser')).toHaveCount(0);
  await expect(fenetre(page, 'Catégories')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(fenetre(page, 'Catégories')).toHaveCount(0);
});
