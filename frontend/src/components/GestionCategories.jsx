import { useState } from 'react';
import { Eye, EyeOff, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { CategoryIcon, getCategoryGroup, getCleanCategoryName } from '../categoryIcons';
import Fenetre from './Fenetre';

const estGeneral = (g) => ['général', 'general'].includes(String(g).toLowerCase());

/**
 * La fenêtre « Catégories » : une ligne par catégorie, rangées par groupe.
 * Sur chaque ligne : changer de groupe, modifier l'icône et la couleur, masquer, et supprimer une catégorie perso.
 * Un groupe se supprime depuis son onglet, après confirmation : ses catégories reviennent dans Général.
 */
export default function GestionCategories({
  onFermer, echap = true, CustomSelect,
  toutesLesCategories = [], categoriesPerso = [], masquees = [], setMasquees, toggleVisibility, removeCategory,
  onPersonnaliser, userManagedGroups = [], setUserManagedGroups, handleAssignGroup, handleDeleteGroup,
}) {
  const [recherche, setRecherche] = useState('');
  const [filtre, setFiltre] = useState('all');
  const [nouveauGroupe, setNouveauGroupe] = useState(null); // null : champ fermé
  const [confirmerSuppression, setConfirmerSuppression] = useState(false);

  const groupes = [...new Set([...userManagedGroups, ...toutesLesCategories.map(getCategoryGroup), 'Général'])].filter(Boolean);
  const compte = (g) => toutesLesCategories.filter((c) => getCategoryGroup(c) === g).length;
  const options = groupes.map((g) => ({ v: g, l: g }));

  const terme = recherche.trim().toLowerCase();
  const visibles = toutesLesCategories
    .filter((c) => (!terme || getCleanCategoryName(c).toLowerCase().includes(terme)) && (filtre === 'all' || getCategoryGroup(c) === filtre))
    .sort((a, b) => getCleanCategoryName(a).localeCompare(getCleanCategoryName(b)));
  const sections = filtre === 'all'
    ? groupes.map((g) => ({ g, cats: visibles.filter((c) => getCategoryGroup(c) === g) })).filter((s) => s.cats.length)
    : [{ g: filtre, cats: visibles }];

  const choisirFiltre = (g) => { setFiltre(g); setConfirmerSuppression(false); };
  const creerGroupe = () => {
    const nom = (nouveauGroupe || '').trim();
    if (!nom) return;
    if (!groupes.some((g) => g.toLowerCase() === nom.toLowerCase())) setUserManagedGroups?.((prev) => [...prev, nom]);
    choisirFiltre(groupes.find((g) => g.toLowerCase() === nom.toLowerCase()) || nom);
    setNouveauGroupe(null);
  };
  const supprimerGroupe = async () => {
    await handleDeleteGroup?.(filtre);
    choisirFiltre('all');
  };

  const puce = (actif) => `px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap border transition-colors cursor-pointer flex items-center gap-1.5 ${
    actif ? 'bg-[var(--primary)] text-white border-transparent' : 'border-white/10 text-[var(--text-main)]/60 hover:text-[var(--text-main)] hover:bg-white/5'
  }`;

  const ligne = (cat) => {
    const masquee = masquees.includes(cat);
    const perso = categoriesPerso.includes(cat);
    const nom = getCleanCategoryName(cat);
    return (
      <li key={cat} className="group flex flex-wrap sm:flex-nowrap items-center gap-x-2 gap-y-1.5 rounded-xl px-2.5 py-1.5 hover:bg-white/[0.03] transition-colors">
        <div className={`flex items-center gap-2.5 min-w-0 flex-1 ${masquee ? 'opacity-45' : ''}`}>
          <CategoryIcon name={cat} size={15} className="shrink-0" />
          <span className={`text-sm truncate ${masquee ? 'line-through text-[var(--text-main)]/60' : 'text-[var(--text-main)]'}`}>{nom}</span>
          {perso && <span className="text-[10px] px-1.5 py-px rounded bg-white/[0.06] text-[var(--text-main)]/50 shrink-0">perso</span>}
          {masquee && <span className="text-[10px] text-[var(--text-main)]/50 shrink-0">masquée</span>}
        </div>
        {CustomSelect && (
          <div className="w-full sm:w-40 order-last sm:order-none shrink-0">
            <CustomSelect value={getCategoryGroup(cat)} options={options} flottant ariaLabel={`Groupe de ${nom}`}
              onChange={(g) => handleAssignGroup?.(cat, g)} className="px-2.5 py-1 rounded-lg text-xs h-7" />
          </div>
        )}
        <div className="flex items-center gap-0.5 shrink-0 ml-auto">
          <button type="button" onClick={() => onPersonnaliser?.(cat)} aria-label={`Modifier l'icône et la couleur de ${nom}`} title="Icône et couleur"
            className="p-1.5 rounded-lg text-[var(--text-main)]/40 hover:text-[var(--text-main)] hover:bg-white/5 cursor-pointer">
            <Pencil size={13} />
          </button>
          <button type="button" onClick={() => toggleVisibility?.(cat)} aria-pressed={masquee}
            aria-label={masquee ? `Afficher ${nom}` : `Masquer ${nom}`} title={masquee ? 'Afficher' : 'Masquer'}
            className="p-1.5 rounded-lg text-[var(--text-main)]/40 hover:text-[var(--text-main)] hover:bg-white/5 cursor-pointer">
            {masquee ? <EyeOff size={13} /> : <Eye size={13} />}
          </button>
          {perso ? (
            <button type="button" onClick={() => removeCategory?.(cat)} aria-label={`Supprimer la catégorie ${nom}`} title="Supprimer"
              className="p-1.5 rounded-lg text-[var(--text-main)]/40 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer">
              <Trash2 size={13} />
            </button>
          ) : <span className="w-[25px]" aria-hidden="true" />}
        </div>
      </li>
    );
  };

  return (
    <Fenetre titre="Catégories" sousTitre={`${toutesLesCategories.length} catégories${masquees.length ? ` · ${masquees.length} masquée${masquees.length > 1 ? 's' : ''}` : ''}`}
      onFermer={onFermer} echap={echap} largeur="max-w-2xl" className="h-[min(760px,88vh)]">
      <div className="px-5 pt-3 space-y-3 shrink-0">
        <div className="flex items-center gap-2">
          <label className="flex-1 flex items-center gap-2 bg-black/30 rounded-lg border border-white/10 px-3 py-2 focus-within:border-[var(--primary)]/60 transition-colors">
            <Search size={14} className="text-[var(--text-main)]/40 shrink-0" />
            <span className="sr-only">Rechercher une catégorie</span>
            <input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Rechercher une catégorie"
              className="bg-transparent outline-none text-sm text-[var(--text-main)] placeholder:text-[var(--text-main)]/30 w-full" />
          </label>
          {nouveauGroupe === null ? (
            <button type="button" onClick={() => setNouveauGroupe('')}
              className="px-3 py-2 rounded-lg border border-white/10 text-sm text-[var(--text-main)]/80 hover:bg-white/5 flex items-center gap-1.5 cursor-pointer shrink-0">
              <Plus size={14} /> <span className="hidden sm:inline">Nouveau groupe</span>
            </button>
          ) : (
            <div className="flex items-center gap-1 rounded-lg border border-[var(--primary)]/50 bg-black/30 p-1 shrink-0">
              <input autoFocus value={nouveauGroupe} placeholder="Nom du groupe" aria-label="Nom du nouveau groupe"
                onChange={(e) => setNouveauGroupe(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') creerGroupe(); if (e.key === 'Escape') { e.stopPropagation(); setNouveauGroupe(null); } }}
                className="bg-transparent outline-none text-sm text-[var(--text-main)] px-2 w-28 sm:w-36 placeholder:text-[var(--text-main)]/30" />
              <button type="button" onClick={creerGroupe} className="px-2.5 py-1 rounded-md bg-[var(--primary)] text-white text-xs font-semibold cursor-pointer">Créer</button>
              <button type="button" onClick={() => setNouveauGroupe(null)} aria-label="Annuler" className="p-1 text-[var(--text-main)]/50 hover:text-[var(--text-main)] cursor-pointer"><X size={13} /></button>
            </div>
          )}
        </div>

        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1" role="tablist" aria-label="Groupes">
          <button type="button" role="tab" aria-selected={filtre === 'all'} onClick={() => choisirFiltre('all')} className={puce(filtre === 'all')}>
            Tous <span className="opacity-60">{toutesLesCategories.length}</span>
          </button>
          {groupes.map((g) => {
            const n = compte(g);
            return (
              <button key={g} type="button" role="tab" aria-selected={filtre === g} onClick={() => choisirFiltre(g)}
                className={`${puce(filtre === g)} ${n === 0 && filtre !== g ? 'opacity-50' : ''}`}>
                {g} <span className="opacity-60">{n}</span>
              </button>
            );
          })}
        </div>

        {filtre !== 'all' && !estGeneral(filtre) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-3 py-2 text-xs text-[var(--text-main)]/60">
            {confirmerSuppression ? (
              <>
                <span>Supprimer « {filtre} » ? {compte(filtre) ? `Ses ${compte(filtre)} catégories iront dans Général.` : 'Il est vide.'}</span>
                <span className="flex gap-1.5">
                  <button type="button" onClick={() => setConfirmerSuppression(false)} className="px-2.5 py-1 rounded-md hover:bg-white/5 cursor-pointer">Annuler</button>
                  <button type="button" onClick={supprimerGroupe} className="px-2.5 py-1 rounded-md bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 cursor-pointer">Supprimer le groupe</button>
                </span>
              </>
            ) : (
              <>
                <span>{compte(filtre) ? `${compte(filtre)} catégorie${compte(filtre) > 1 ? 's' : ''} dans ce groupe` : 'Groupe vide : changez le groupe d’une catégorie pour l’y ranger.'}</span>
                <button type="button" onClick={() => setConfirmerSuppression(true)}
                  className="px-2.5 py-1 rounded-md text-[var(--text-main)]/60 hover:text-rose-300 hover:bg-rose-500/10 flex items-center gap-1 cursor-pointer">
                  <Trash2 size={12} /> Supprimer le groupe
                </button>
              </>
            )}
          </div>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-3 py-2">
        {sections.length === 0 || visibles.length === 0 ? (
          filtre !== 'all' && !terme ? null : <p className="py-12 text-center text-sm text-[var(--text-main)]/40">Aucune catégorie trouvée.</p>
        ) : sections.map(({ g, cats }) => (
          <section key={g} aria-label={g} className="mb-2">
            {filtre === 'all' && (
              <h3 className="px-2.5 pt-2 pb-1 text-xs font-medium text-[var(--text-main)]/50">{g} <span className="opacity-60">· {cats.length}</span></h3>
            )}
            <ul>{cats.map(ligne)}</ul>
          </section>
        ))}
      </div>

      {masquees.length > 0 && (
        <div className="px-5 py-3 border-t border-white/5 flex items-center justify-between gap-3 text-xs text-[var(--text-main)]/50 shrink-0">
          <span>Les catégories masquées n’apparaissent plus dans les listes de choix.</span>
          <button type="button" onClick={() => setMasquees?.([])} className="px-2.5 py-1 rounded-md text-[var(--text-main)]/80 hover:bg-white/5 cursor-pointer shrink-0">Tout réafficher</button>
        </div>
      )}
    </Fenetre>
  );
}
