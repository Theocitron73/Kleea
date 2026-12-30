import { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Plus } from 'lucide-react';
import { CategoryIcon, getCleanCategoryName } from '../categoryIcons';
import { estTransfertInterne } from '../utils/finance';
import CustomSelect from './CustomSelect';
import EnteteJour from './EnteteJour';
import FeuilleMobile from './FeuilleMobile';

const euros = (n) => `${Number(n).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const couleurMontant = (t) => (estTransfertInterne('', t.categorie) ? 'text-violet-300' : t.montant < 0 ? 'text-rose-400' : 'text-emerald-400');
// Les dates et les numéros de carte changent à chaque opération : ils ne font pas de bons mots-clés.
const motsDuLibelle = (nom) => [...new Set((nom || '').split(/[^a-zA-Z0-9À-ÿ]+/).filter((m) => m.length >= 3 && !/\d/.test(m)))];

function parJour(lignes) {
  const jours = new Map();
  lignes.forEach((t) => jours.set(t.date, [...(jours.get(t.date) || []), t]));
  return [...jours].sort(([a], [b]) => String(b).localeCompare(String(a)));
}

/** L'aperçu d'import sur téléphone : les nouvelles opérations par jour, celles déjà en base repliées, l'action en bas. */
export default function ApercuImportMobile({ transactions, compte, totaux, categories = [], onAjouterMotCle, onAnnuler, onImporter }) {
  const [ouverte, setOuverte] = useState(null);
  const [cible, setCible] = useState('');
  const [dejaVisibles, setDejaVisibles] = useState(false);

  const nouvelles = useMemo(() => transactions.filter((t) => !t.isAlreadyImported), [transactions]);
  const deja = useMemo(() => transactions.filter((t) => t.isAlreadyImported), [transactions]);
  const jours = useMemo(() => parJour(nouvelles), [nouvelles]);
  // Les mots-clés vont par défaut à la catégorie proposée pour l'opération.
  const ouvrir = (t) => { setOuverte(t); setCible(t.categorie || 'Autre'); };

  const ligne = (t, cle) => (
    <button key={cle} type="button" onClick={() => ouvrir(t)}
      className={`relative w-full flex items-center gap-3 px-3 py-2 rounded-2xl text-left cursor-pointer active:bg-white/[0.06] after:content-[''] after:absolute after:left-[3.9rem] after:right-3 after:bottom-0 after:h-px after:bg-white/[0.08] ${t.isAlreadyImported ? 'opacity-55' : ''}`}>
      <CategoryIcon name={t.categorie || 'Autre'} size={18} className="w-10 h-10 shrink-0" />
      <span className="flex-1 min-w-0">
        <span className="block text-[14px] font-semibold text-[var(--text-main)] truncate">{t.nom}</span>
        <span className="block text-[12px] text-[var(--text-main)]/50 truncate">
          {t.isPotentialDuplicate && !t.isAlreadyImported && <span className="text-amber-300">Doublon possible · </span>}
          {getCleanCategoryName(t.categorie || 'Autre')}
        </span>
      </span>
      <span className={`shrink-0 text-[14px] font-semibold tabular-nums ${couleurMontant(t)}`}>{euros(t.montant)}</span>
      <ChevronRight size={16} className="shrink-0 text-[var(--text-main)]/25" aria-hidden="true" />
    </button>
  );

  return (
    <section aria-label="Aperçu de l'import" className="md:hidden">
      <div className="rounded-2xl bg-[var(--glass-bg)] border border-white/10 p-3">
        <p className="text-[13px] text-[var(--text-main)]/60">Vers <b className="font-semibold text-[var(--text-main)]">{compte}</b></p>
        <dl className="mt-2 grid grid-cols-3 gap-2">
          {totaux.map(({ label, val, color }) => (
            <div key={label} className="min-w-0">
              <dt className="text-[11px] text-[var(--text-main)]/50">{label}</dt>
              <dd className={`text-[13px] font-semibold tabular-nums truncate ${color}`}>{euros(val)}</dd>
            </div>
          ))}
        </dl>
      </div>

      {nouvelles.length === 0 && (
        <p className="py-8 text-center text-[13px] text-[var(--text-main)]/60">Toutes ces opérations sont déjà dans Kleea.</p>
      )}
      {jours.map(([date, lignes]) => (
        <div key={date}>
          <EnteteJour date={date} total={lignes.reduce((s, t) => s + t.montant, 0)} nombre={lignes.length} />
          {lignes.map(ligne)}
        </div>
      ))}

      {deja.length > 0 && (
        <div className="mt-4">
          <button type="button" aria-expanded={dejaVisibles} onClick={() => setDejaVisibles(!dejaVisibles)}
            className="w-full min-h-11 flex items-center gap-2 px-3 rounded-xl bg-white/[0.04] text-[13px] text-[var(--text-main)]/70 text-left cursor-pointer">
            <span className="flex-1">{deja.length > 1 ? `${deja.length} déjà importées, ignorées` : '1 déjà importée, ignorée'}</span>
            <ChevronDown size={16} aria-hidden="true" className={`shrink-0 transition-transform ${dejaVisibles ? 'rotate-180' : ''}`} />
          </button>
          {dejaVisibles && parJour(deja).map(([date, lignes]) => (
            <div key={date}>
              <EnteteJour date={date} total={lignes.reduce((s, t) => s + t.montant, 0)} nombre={lignes.length} />
              {lignes.map(ligne)}
            </div>
          ))}
        </div>
      )}

      <div className="sticky bottom-[calc(var(--barre-bas)+0.5rem)] z-20 mt-4 flex gap-2 p-2 rounded-2xl bg-[var(--surface)] border border-white/10 shadow-[0_10px_30px_rgba(0,0,0,0.5)]">
        <button type="button" onClick={onAnnuler} className="h-11 px-4 rounded-xl text-[13px] font-semibold text-[var(--text-main)]/70 cursor-pointer">Annuler</button>
        <button type="button" onClick={onImporter} disabled={nouvelles.length === 0}
          className="flex-1 h-11 flex items-center justify-center gap-2 rounded-xl bg-[var(--primary)] text-[var(--text-main)] text-[14px] font-semibold disabled:opacity-40 cursor-pointer">
          <Check size={16} aria-hidden="true" /> Importer {nouvelles.length} opération{nouvelles.length > 1 ? 's' : ''}
        </button>
      </div>

      {ouverte && (
        <FeuilleMobile titre={ouverte.nom} onFermer={() => setOuverte(null)}>
          <p className={`text-[22px] font-semibold tabular-nums ${couleurMontant(ouverte)}`}>{euros(ouverte.montant)}</p>
          <p className="mt-1 flex items-center gap-2 text-[13px] text-[var(--text-main)]/70">
            <CategoryIcon name={ouverte.categorie || 'Autre'} size={14} /> {getCleanCategoryName(ouverte.categorie || 'Autre')}
          </p>
          {ouverte.isAlreadyImported && (
            <p className="mt-3 text-[13px] text-[var(--text-main)]/60">Déjà dans Kleea{ouverte.matchedWith ? ` sous le nom « ${ouverte.matchedWith} »` : ''}. Elle ne sera pas importée une seconde fois.</p>
          )}
          {ouverte.isPotentialDuplicate && !ouverte.isAlreadyImported && (
            <p className="mt-3 text-[13px] text-amber-300">Une opération identique est dans le même import. Vérifiez qu'il s'agit bien de deux paiements.</p>
          )}
          <p className="mt-4 mb-2 text-[13px] text-[var(--text-main)]/60">Classer toutes les opérations contenant un de ces mots dans :</p>
          <CustomSelect value={cible} isCategory flottant ariaLabel="Catégorie du mot-clé" onChange={setCible}
            options={[...new Set([cible, ...categories])].map((c) => ({ v: c, l: c }))} />
          <div className="mt-2 flex flex-wrap gap-2">
            {motsDuLibelle(ouverte.nom).map((mot) => (
              <button key={mot} type="button" onClick={() => { onAjouterMotCle(cible, mot); setOuverte(null); }}
                className="min-h-10 px-3 flex items-center gap-1 rounded-xl bg-white/[0.06] border border-white/10 text-[13px] font-semibold text-[var(--text-main)] cursor-pointer active:bg-white/15">
                <Plus size={13} aria-hidden="true" /> {mot}
              </button>
            ))}
          </div>
        </FeuilleMobile>
      )}
    </section>
  );
}
