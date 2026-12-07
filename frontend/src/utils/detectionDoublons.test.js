import assert from 'node:assert/strict';
import { test } from 'node:test';

import { findSingleDuplicate } from './detectionDoublons.js';

const enBase = [
  { id: 1, date: '2026-11-30', montant: -18.2, nom: 'FIGARO SAS', compte: 'CCP Theo' },
  { id: 2, date: '2026-12-03', montant: -14.99, nom: 'AMAZON PAYMENTS75PARIS2441535/', compte: 'CCP Aude' },
];

test("la même opération sur le même compte est un doublon", () => {
  const nouvelle = { date: '2026-12-01', montant: -18.2, nom: 'FIGARO SAS 84AVIGNON', compte: 'CCP Theo' };
  assert.equal(findSingleDuplicate(nouvelle, enBase, new Set(), 2)?.id, 1);
});

test("la même dépense payée sur un autre compte n'est pas un doublon", () => {
  const nouvelle = { date: '2026-11-30', montant: -18.2, nom: 'FIGARO SAS 84AVIGNON', compte: 'CCP Aude' };
  assert.equal(findSingleDuplicate(nouvelle, enBase, new Set(), 2), null);
});

test("un centime d'écart suffit à distinguer deux opérations", () => {
  const nouvelle = { date: '2026-12-03', montant: -14.98, nom: 'AMAZON PAYMENT', compte: 'CCP Aude' };
  assert.equal(findSingleDuplicate(nouvelle, enBase, new Set(), 2), null);
});

test("le nom du compte est comparé sans espaces ni casse", () => {
  const nouvelle = { date: '2026-11-30', montant: -18.2, nom: 'FIGARO SAS', compte: 'ccp-theo' };
  assert.equal(findSingleDuplicate(nouvelle, enBase, new Set(), 0.5)?.id, 1);
});
