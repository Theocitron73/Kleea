import { useState } from 'react';
import { Check, Pencil, Repeat, Trash2, X } from 'lucide-react';
import { CategoryIcon, getCleanCategoryName } from '../categoryIcons';
import { budgetSurTousLesComptes, depenseDuBudget, etatBudget } from '../utils/finance';

const euros = (n) => `${Math.round(n).toLocaleString('fr-FR')} €`;

// Une couleur par niveau, la même pour le texte et la barre.
const COULEURS = {
  ok: { texte: 'text-emerald-400', barre: 'bg-emerald-400' },
  attention: { texte: 'text-amber-400', barre: 'bg-amber-400' },
  depasse: { texte: 'text-rose-400', barre: 'bg-rose-500' },
};
const ORDRE = { depasse: 0, attention: 1, ok: 2 };

function Barre({ pourcentage, niveau, libelle }) {
  return (
    <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden" role="meter" aria-label={libelle}
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(pourcentage, 100)}>
      <div className={`h-full rounded-full transition-[width] duration-500 ${COULEURS[niveau].barre}`} style={{ width: `${Math.min(pourcentage, 100)}%` }} />
    </div>
  );
}

function Reste({ reste, niveau }) {
  return (
    <span className={`text-xs font-medium ${COULEURS[niveau].texte}`}>
      {reste < 0 ? `dépassé de ${euros(-reste)}` : `reste ${euros(reste)}`}
    </span>
  );
}

/**
 * Le suivi des budgets d'un mois : le total du mois, puis chaque budget avec ce qu'il reste à dépenser.
 * Les budgets dépassés viennent en premier, puis ceux qui approchent de leur limite (80 %).
 */
export default function SuiviBudgets({
  budgets = [], transactions = [], annee, optionsAnnees = [], onChoisirAnnee, mois, moisDisponibles = [], onChoisirMois,
  categories = [], onModifier, onSupprimer, CustomSelect,
}) {
  const [edition, setEdition] = useState(null);

  const lignes = budgets
    .filter((b) => Number(b.Annee || b.annee) === Number(annee) && b.mois === mois)
    .map((b) => {
      const bAnnee = b.Annee || b.annee;
      const depense = depenseDuBudget({ ...b, annee: bAnnee }, transactions);
      return { b: { ...b, annee: bAnnee }, depense, cle: b.id || `${b.nom}-${b.compte}-${b.mois}-${bAnnee}`, ...etatBudget(depense, b.somme) };
    })
    .sort((x, y) => ORDRE[x.niveau] - ORDRE[y.niveau] || x.b.nom.localeCompare(y.b.nom));

  const totalBudget = lignes.reduce((s, l) => s + (parseFloat(l.b.somme) || 0), 0);
  const totalDepense = lignes.reduce((s, l) => s + l.depense, 0);
  const total = etatBudget(totalDepense, totalBudget);
  const depasses = lignes.filter((l) => l.niveau === 'depasse').length;
  const aSurveiller = lignes.filter((l) => l.niveau === 'attention').length;

  const enregistrer = () => {
    if (!edition.nom || !(parseFloat(edition.somme) > 0)) return;
    onModifier?.({ ...edition, somme: parseFloat(edition.somme) }, edition.ancienNom);
    setEdition(null);
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Période : l'année, puis les mois qui ont des budgets */}
      <div className="flex items-center gap-2 pb-3 shrink-0">
        {optionsAnnees.length > 1 && CustomSelect && (
          <div className="w-24 shrink-0">
            <CustomSelect value={annee} options={optionsAnnees} ariaLabel="Année des budgets"
              onChange={(v) => { onChoisirAnnee?.(Number(v)); setEdition(null); }} className="px-2.5 py-1.5 rounded-lg text-xs" />
          </div>
        )}
        <div className="flex gap-1 overflow-x-auto no-scrollbar" role="tablist" aria-label="Mois des budgets">
          {moisDisponibles.length ? moisDisponibles.map((m) => (
            <button key={m} type="button" role="tab" aria-selected={m === mois}
              onClick={() => { onChoisirMois?.(m); setEdition(null); }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap border transition-colors cursor-pointer ${
                m === mois
                  ? 'bg-[var(--primary)]/15 text-[var(--text-main)] border-[var(--primary)]/40'
                  : 'text-[var(--text-main)]/50 border-transparent hover:text-[var(--text-main)] hover:bg-white/5'
              }`}>
              {m}
            </button>
          )) : <span className="text-xs text-[var(--text-main)]/40 py-1.5">Aucun budget enregistré</span>}
        </div>
      </div>

      {lignes.length === 0 ? (
        <p className="text-sm text-center text-[var(--text-main)]/40 py-10">Aucun budget pour {mois ? `${mois} ${annee}` : 'cette période'}.</p>
      ) : (
        <>
          {/* Le mois en un coup d'œil */}
          <section aria-label="Total du mois" className="rounded-xl bg-white/[0.03] border border-white/5 p-3 mb-3 space-y-2 shrink-0">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm text-[var(--text-main)]/70">
                <span className="font-semibold text-[var(--text-main)]">{euros(totalDepense)}</span> dépensés sur {euros(totalBudget)}
              </span>
              <Reste reste={total.reste} niveau={total.niveau} />
            </div>
            <Barre pourcentage={total.pourcentage} niveau={total.niveau} libelle="Total du mois" />
            {(depasses > 0 || aSurveiller > 0) && (
              <p className="text-xs text-[var(--text-main)]/50">
                {[depasses && `${depasses} dépassé${depasses > 1 ? 's' : ''}`, aSurveiller && `${aSurveiller} à surveiller`].filter(Boolean).join(' · ')}
              </p>
            )}
          </section>

          <ul className="space-y-1 overflow-y-auto custom-scrollbar pr-1 -mr-1 min-h-0">
            {lignes.map(({ b, cle, depense, pourcentage, reste, niveau }) => {
              const nom = getCleanCategoryName(b.nom);
              if (edition?.cle === cle) {
                return (
                  <li key={cle} className="rounded-xl border border-[var(--primary)]/40 bg-white/[0.03] p-3 space-y-2">
                    {CustomSelect ? (
                      <CustomSelect value={edition.nom} options={categories.map((c) => ({ v: c, l: c }))} isCategory flottant
                        ariaLabel="Catégorie du budget" onChange={(v) => setEdition({ ...edition, nom: v })} className="px-2.5 py-2 rounded-lg text-xs" />
                    ) : null}
                    <div className="flex items-center gap-2">
                      <label className="relative flex-1">
                        <span className="sr-only">Montant du budget</span>
                        <input type="number" min="0" inputMode="decimal" autoFocus value={edition.somme}
                          onChange={(e) => setEdition({ ...edition, somme: e.target.value })}
                          onKeyDown={(e) => { if (e.key === 'Enter') enregistrer(); if (e.key === 'Escape') { e.stopPropagation(); setEdition(null); } }}
                          className="w-full bg-black/30 border border-white/10 rounded-lg pl-3 pr-7 py-2 text-sm font-mono text-[var(--text-main)] outline-none focus:border-[var(--primary)]" />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[var(--text-main)]/40">€</span>
                      </label>
                      <button type="button" onClick={enregistrer} className="px-3 py-2 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer">
                        <Check size={13} /> Enregistrer
                      </button>
                      <button type="button" onClick={() => setEdition(null)} aria-label="Annuler" className="p-2 rounded-lg text-[var(--text-main)]/50 hover:bg-white/5 cursor-pointer">
                        <X size={14} />
                      </button>
                    </div>
                  </li>
                );
              }
              return (
                <li key={cle} className="rounded-xl px-3 py-2.5 hover:bg-white/[0.03] transition-colors">
                  <div className="flex items-center gap-3">
                    <CategoryIcon name={b.nom} size={16} className="shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-sm font-medium text-[var(--text-main)] truncate flex items-center gap-1.5">
                          {nom}
                          {b.regle_id && <Repeat size={12} className="text-[var(--text-main)]/40 shrink-0" aria-label="Chaque mois" />}
                        </span>
                        <span className="text-sm font-mono text-[var(--text-main)]/80 whitespace-nowrap">
                          {euros(depense)} <span className="text-[var(--text-main)]/30">/</span> {euros(parseFloat(b.somme) || 0)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3 mt-0.5">
                        <span className="text-xs text-[var(--text-main)]/40 truncate">
                          {budgetSurTousLesComptes(b.compte) ? 'Tous les comptes' : b.compte}
                        </span>
                        <Reste reste={reste} niveau={niveau} />
                      </div>
                    </div>
                    {(onModifier || onSupprimer) && (
                      <div className="flex items-center shrink-0 -mr-1">
                        {onModifier && (
                          <button type="button" aria-label={`Modifier le budget ${nom}`} title="Modifier"
                            onClick={() => setEdition({ ...b, cle, ancienNom: b.nom, somme: String(b.somme) })}
                            className="p-1.5 rounded-lg text-[var(--text-main)]/40 hover:text-[var(--text-main)] hover:bg-white/5 cursor-pointer">
                            <Pencil size={13} />
                          </button>
                        )}
                        {onSupprimer && (
                          <button type="button" aria-label={`Supprimer le budget ${nom}`} title="Supprimer"
                            onClick={() => onSupprimer(b)}
                            className="p-1.5 rounded-lg text-[var(--text-main)]/40 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer">
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="mt-2 pl-7"><Barre pourcentage={pourcentage} niveau={niveau} libelle={`Budget ${nom}`} /></div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
