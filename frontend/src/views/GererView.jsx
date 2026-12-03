import { useEffect, useState } from 'react';
import DatePicker from 'react-datepicker';
import { SketchPicker } from 'react-color';
import { 
  Filter, User, Search, Calendar, Calendar1, Database, List, Brain, X, 
  Trash2, Plus, CreditCard, Tag, ArrowUpDown, Pencil, MoreHorizontal, 
  WalletCards, Check, Activity, ChevronRight, Edit3, Layers, Settings2, 
  Eye, EyeOff, Edit2, Download, Target, Scissors, RotateCcw, Sparkles, Wallet 
} from 'lucide-react';
import { 
  CategoryIcon, getCleanCategoryName, LucideIconPicker, 
  getCategoryIconInfo, getCategoryGroup 
} from '../categoryIcons';
import SplitTransactionModal from '../components/SplitTransactionModal';
import ListeOperations from '../components/ListeOperations';
import { ChoixRepetition } from '../components/ReglesRecurrentes';
import { Repeat } from 'lucide-react';
import { toast } from 'sonner';
import api from '../axios';
import Fenetre from '../components/Fenetre';
import SuiviBudgets from '../components/SuiviBudgets';
import GestionCategories from '../components/GestionCategories';

// Normalisation des mois sans accents

export default function GererView(props) {
  const {
    filters, setFilters, fetchTransactions, comptes = [], soldesTries = [],
    handleProfilChange, handleCompteChange, selectedCompte, moisListe = [], availablePeriods = [], statsFiltrées = { revenus: 0, depenses: 0, solde: 0 },
    isApprendreActive, setIsApprendreActive, showLearningList, setShowLearningList,
    elementsAppris = [], fetchMemoire, handleDeleteMemory,
    newTx, setNewTx, selectedDate, setSelectedDate, submitQuickTransaction,
    setShowExportModal, searchTerm, setSearchTerm, transactionsFiltrees = [],
    selectedIds = [], toggleAll, toggleSelect, handleSort, sortConfig,
    updateCell, categoriesVisibles = [], toutesLesCategories = [],
    categoriesPerso = [], masquees = [], setMasquees, addCategory,
    handleUpdateCategory, removeCategory, toggleVisibility,
    allPrevisionsAnnee = [], allocations = [], budgets = [],
    formBudget, setFormBudget, handleAddBudget, showBudgetDetails,
    setShowBudgetDetails, selectedBudgetYear, setSelectedBudgetYear,
    optionsAnnees = [], listeMoisDisponibles = [], selectedBudgetMonth,
    setSelectedBudgetMonth, setEditingBudget,
    handleUpdateBudget, confirmDelete2, CustomSelect,
    toutesLesTransactions = [], userManagedGroups = [],
    setUserManagedGroups, handleAssignGroup, handleDeleteGroup
  } = props;

  // --- ÉTATS COMMUNS SPLIT & UNSPLIT ---
  const [splittingTx, setSplittingTx] = useState(null);
  const [unsplitModal, setUnsplitModal] = useState({ show: false, splitId: null, txName: '' });

  // --- ÉTATS GESTION DES CATÉGORIES ---
  const [showListPopover, setShowListPopover] = useState(false);

  // Sélecteur d'icône & couleur (Création)
  const [selectedIconName, setSelectedIconName] = useState('Tag');
  const [selectedCatColor, setSelectedCatColor] = useState('#818cf8');
  const [showIconPicker, setShowIconPicker] = useState(false);
  const [showCatColorPicker, setShowCatColorPicker] = useState(false);

  // Édition d'une catégorie
  const [editingCat, setEditingCat] = useState(null);
  const [showEditIconPicker, setShowEditIconPicker] = useState(false);
  const [showEditColorPicker, setShowEditColorPicker] = useState(false);

  // --- ÉTATS SPÉCIFIQUES MOBILE ---
  const [activeSection, setActiveSection] = useState('transactions'); // 'transactions' | 'tools' | 'budgets'
  const [showFilters, setShowFilters] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState(null);

  // --- VIRTUALISEURS TANSTACK (DESKTOP & MOBILE) ---

  // Exécution de l'annulation d'un Split (Unsplit)
  const executeUnsplit = async () => {
    if (!unsplitModal.splitId) return;
    try {
      await api.post(`/transactions/unsplit/${unsplitModal.splitId}`);
      toast.success("Division annulée : écriture originale restaurée ! 🔄");
      if (typeof fetchTransactions === 'function') {
        fetchTransactions();
      }
      setUnsplitModal({ show: false, splitId: null, txName: '' });
    } catch (err) {
      toast.error(err.response?.data?.detail || "Erreur lors de l'annulation de la Division.");
    }
  };

  // Échap ferme la fenêtre de l'icône et de la couleur, sans fermer celle des catégories en dessous.
  useEffect(() => {
    if (!editingCat) return undefined;
    const touche = (e) => { if (e.key === 'Escape') setEditingCat(null); };
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  }, [editingCat]);

  const handleCreateCategoryAction = (inputElementId) => {
    const input = document.getElementById(inputElementId);
    if (input && input.value.trim()) {
      addCategory(input.value.trim(), selectedIconName, selectedCatColor);
      input.value = '';
      setSelectedIconName('Tag');
      setSelectedCatColor('#818cf8');
    }
  };

  const handleSaveMobileTx = async () => {
    if (!editingTransaction) return;
    try {
      await updateCell(editingTransaction.id, 'nom', editingTransaction.nom);
      await updateCell(editingTransaction.id, 'montant', parseFloat(editingTransaction.montant));
      await updateCell(editingTransaction.id, 'compte', editingTransaction.compte);
      await updateCell(editingTransaction.id, 'categorie', editingTransaction.categorie);
      await updateCell(editingTransaction.id, 'mois', editingTransaction.mois);
      await updateCell(editingTransaction.id, 'enveloppe', editingTransaction.enveloppe);
      await updateCell(editingTransaction.id, 'prevision_id', editingTransaction.prevision_id ? parseInt(editingTransaction.prevision_id) : null);
      toast.success("Transaction modifiée ! ✨");
    } catch  {
      toast.error("Erreur lors de la modification.");
    }
    setEditingTransaction(null);
  };

  // Le suivi des budgets, dans la fenêtre du bureau comme dans la liste mobile.
  const propsSuiviBudgets = {
    budgets, transactions: toutesLesTransactions, CustomSelect,
    annee: selectedBudgetYear || new Date().getFullYear(), optionsAnnees, onChoisirAnnee: setSelectedBudgetYear,
    mois: selectedBudgetMonth, moisDisponibles: listeMoisDisponibles, onChoisirMois: setSelectedBudgetMonth,
    categories: toutesLesCategories.filter((c) => !masquees.includes(c)),
    onModifier: handleUpdateBudget, onSupprimer: confirmDelete2,
  };

  const comptesDisponiblesMobile = (comptes || []).filter(c => 
    !filters?.profil || filters.profil === 'Tous' || c.groupe?.toLowerCase().trim() === filters.profil.toLowerCase().trim()
  );

  return (
    <div className="w-full select-none">

      {/* =========================================================================
          1. AFFICHAGE DESKTOP (100% IDENTIQUE AU DESIGN D'ORIGINE)
          ========================================================================= */}
      <div className="hidden lg:flex flex-col animate-in fade-in duration-500 h-[calc(100vh-120px)] menu-gauche:h-[calc(100vh-4rem)]! px-4">
        
        {/* HEADER DESKTOP */}
        <div className="mb-6 px-2 shrink-0">
          <h1 className="text-2xl font-black text-[var(--text-main)] tracking-tight">Historique & Gestion</h1>
          <p className="text-[var(--text-main)]/40 text-[11px] font-bold uppercase tracking-widest italic">
            Contrôle total de vos flux financiers
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-17 gap-4 flex-1 min-h-0">
          
          {/* COLONNE 1 : GESTION DES CATÉGORIES & BUDGETS (4 colonnes) */}
          <div className="col-span-1 lg:col-span-4 flex flex-col gap-4 order-2 lg:order-1">
            <div className="z-[2000] bg-[var(--glass-bg)] backdrop-blur-[var(--glass-blur)] border border-white/10 p-5 rounded-[var(--radius)] shrink-0">
              <div className="flex items-center justify-between mb-6 relative">
                <div>
                  <h3 className="text-[var(--text-main)] text-[11px] font-black uppercase tracking-widest flex items-center gap-2">
                    Catégories Personnalisées
                  </h3>
                  <p className="text-[9px] text-[var(--text-main)]/20 font-bold uppercase">Ajouter une catégorie</p>
                </div>
              </div>

              {/* Bloc création catégorie Desktop */}
              <div className="bg-black/40 border border-white/5 rounded-[var(--radius)] p-4">
                <div className="flex items-center gap-3 mb-4">
                  <div className="relative">
                    <button 
                      type="button"
                      onClick={() => setShowIconPicker(!showIconPicker)}
                      className="w-12 h-12 bg-white/5 border border-white/10 rounded-2xl flex items-center justify-center hover:bg-white/10 hover:border-indigo-500/40 transition-all cursor-pointer shadow-inner"
                      title="Changer d'icône"
                    >
                      <CategoryIcon name={selectedIconName} showBg={false} size={20} style={{ color: selectedCatColor }} />
                    </button>

                    {showIconPicker && (
                      <LucideIconPicker 
                        selectedIcon={selectedIconName}
                        onSelectIcon={(iconName) => {
                          setSelectedIconName(iconName);
                          setShowIconPicker(false);
                        }}
                        onClose={() => setShowIconPicker(false)}
                      />
                    )}
                  </div>

                  <div className="relative">
                    <button 
                      type="button"
                      onClick={() => setShowCatColorPicker(!showCatColorPicker)}
                      className="w-8 h-8 rounded-xl border border-white/20 hover:scale-110 active:scale-95 transition-all cursor-pointer shadow-md"
                      style={{ backgroundColor: selectedCatColor }}
                      title="Changer la couleur"
                    />

                    {showCatColorPicker && (
                      <div className="absolute z-[110] top-10 left-0 animate-in zoom-in-95 duration-150">
                        <div className="fixed inset-0" onClick={() => setShowCatColorPicker(false)} />
                        <div className="relative border border-white/20 rounded-2xl overflow-hidden shadow-2xl">
                          <SketchPicker 
                            color={selectedCatColor} 
                            onChange={(c) => setSelectedCatColor(c.hex)} 
                            disableAlpha 
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <input 
                    type="text" 
                    id="catInputDesktop"
                    placeholder="Nouvel intitulé..." 
                    className="flex-1 bg-transparent text-[var(--text-main)] text-sm font-medium outline-none placeholder:text-white/20"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleCreateCategoryAction('catInputDesktop');
                    }}
                  />
                </div>

                <button 
                  type="button"
                  onClick={() => handleCreateCategoryAction('catInputDesktop')}
                  className="w-full bg-[var(--primary)] text-white text-[10px] font-black py-3 rounded-xl uppercase tracking-widest flex items-center justify-center gap-2 cursor-pointer shadow-lg active:scale-95 transition-all"
                >
                  <Plus size={14} /> Créer la catégorie
                </button>
              </div>

              {/* Bouton Gérer les catégories Desktop */}
              <div className="mt-4">
                <button 
                  type="button"
                  onClick={() => setShowListPopover(!showListPopover)}
                  className="w-full flex items-center justify-between p-3 bg-[var(--glass-bg)] border border-white/10 rounded-xl hover:bg-white/[0.05] transition-all group cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-[var(--primary)]/10 rounded-lg group-hover:bg-[var(--primary)]/20 transition-colors">
                      <Settings2 size={14} className="text-[var(--secondary)]" />
                    </div>
                    <div className="text-left">
                      <p className="text-[10px] font-black text-[var(--text-main)] uppercase tracking-widest leading-tight">
                        Gérer mes catégories
                      </p>
                      <p className="text-[9px] text-[var(--text-main)]/40 font-bold uppercase tracking-wider mt-0.5">
                        {toutesLesCategories.length} catégories • {masquees.length} masquées
                      </p>
                    </div>
                  </div>
                  <ChevronRight size={14} className="text-[var(--text-main)]/20 group-hover:translate-x-0.5 group-hover:text-[var(--text-main)] transition-all shrink-0" />
                </button>
              </div>
            </div>

            {/* Objectifs Budgets Desktop */}
            <div className="z-[1000] bg-[var(--glass-bg)] backdrop-blur-[var(--glass-blur)] border border-white/10 p-5 rounded-[var(--radius)] flex flex-col">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <h3 className="text-[var(--text-main)] text-[11px] font-black uppercase tracking-widest flex items-center gap-2">
                    <Target size={14} className="text-[var(--secondary)]" /> Objectifs Budget
                  </h3>
                  <p className="text-[9px] text-[var(--text-main)]/20 font-bold uppercase tracking-tighter">Définir vos limites par catégorie</p>
                </div>
                <div className="px-2 py-1 bg-[var(--primary)]/10 rounded-md border border-[var(--primary)]/20">
                  <span className="text-[10px] font-mono font-bold text-[var(--secondary)]">{budgets.length}</span>
                </div>
              </div>

              <div className="bg-black/40 border border-white/5 rounded-2xl p-3 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <CustomSelect 
                    label="Compte associé"
                    value={formBudget.compte || 'tous'}
                    icon={Search}
                    options={[
                      { v: 'tous', l: 'Tous les comptes' },
                      ...soldesTries.map(s => ({ v: s.compte, l: s.compte }))
                    ]}
                    onChange={(val) => setFormBudget({...formBudget, compte: val})}
                  />
                  
                  <CustomSelect 
                    label="Mois du budget"
                    value={formBudget.mois || filters.mois}
                    icon={Calendar}
                    options={moisListe}
                    onChange={(val) => setFormBudget({...formBudget, mois: val})}
                  />
                </div>

                <div className="grid grid-cols-12 gap-2 items-end">
                  <div className="col-span-8">
                    <CustomSelect 
                      label="Catégorie"
                      value={formBudget.nom}
                      icon={Tag}
                      options={toutesLesCategories.filter(c => !masquees.includes(c)).map(cat => ({ v: cat, l: cat }))}
                      onChange={(val) => setFormBudget({...formBudget, nom: val})}
                    />
                  </div>

                  <div className="col-span-4 bg-[var(--glass-bg)] rounded-xl border border-white/10 px-3 flex items-center h-[38px] mb-[1px]">
                    <div className="flex flex-col w-full">
                      <label className="block text-[6px] uppercase font-black text-[var(--text-main)]/20 leading-none mb-1">Budget</label>
                      <div className="flex items-center">
                        <input 
                          type="number"
                          placeholder="0"
                          value={formBudget.somme}
                          onChange={(e) => setFormBudget({...formBudget, somme: e.target.value})}
                          className="w-full bg-transparent text-[var(--text-main)] text-[11px] font-mono font-bold outline-none placeholder:text-[var(--text-main)]/10"
                        />
                        <span className="text-[9px] font-bold text-[var(--text-main)]/20 ml-1">€</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-2">
                  <ChoixRepetition valeur={formBudget.repeter} onChange={(v) => setFormBudget({ ...formBudget, repeter: v })} libelleUneFois="Ce mois" taille="h-[30px] w-full [&>button]:flex-1 [&>button]:justify-center" />
                </div>

                <button 
                  type="button"
                  onClick={handleAddBudget}
                  className="w-full mt-1 py-2.5 bg-[var(--primary)] hover:bg-indigo-600 text-[var(--text-main)] text-[9px] font-black uppercase tracking-[0.2em] rounded-xl transition-all flex items-center justify-center gap-2 shadow-lg shadow-[var(--primary)]/20 active:scale-[0.98] cursor-pointer"
                >
                  <Plus size={14} strokeWidth={3} /> Fixer le budget
                </button>
              </div>

              {/* Bouton suivi des budgets Desktop */}
              <div className="mt-2">
                <button 
                  type="button"
                  onClick={() => setShowBudgetDetails(true)}
                  className="w-full flex items-center justify-between p-3 bg-[var(--glass-bg)] border border-white/10 rounded-xl hover:bg-[var(--glass-bg)]/80 transition-all group cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-[var(--primary)]/10 rounded-lg group-hover:bg-[var(--primary)]/20 transition-colors">
                      <Activity size={14} className="text-[var(--secondary)]" />
                    </div>
                    <div className="text-left">
                      <p className="text-[10px] font-black text-[var(--text-main)] uppercase tracking-widest">Suivi des budgets</p>
                      <p className="text-[9px] text-[var(--text-main)]/40 font-bold uppercase">{budgets.length} objectif{budgets.length > 1 ? 's' : ''} au total</p>
                    </div>
                  </div>
                  <ChevronRight size={14} className="text-[var(--text-main)]/20 group-hover:translate-x-0.5 transition-transform" />
                </button>
              </div>
            </div>
          </div>

          {/* COLONNE 2 : FILTRES & RÉSUMÉ MENSUEL (3 colonnes) */}
          <div className="col-span-1 lg:col-span-3 order-1 lg:order-0">
            <div className="bg-[var(--glass-bg)] backdrop-blur-[var(--glass-blur)] border border-white/10 p-5 rounded-[var(--radius)] flex flex-col shadow-2xl overflow-hidden">
              <div className="flex-1 overflow-y-auto custom-scrollbar flex flex-col">
                <div className="flex flex-col gap-4">
                  <div className="flex items-center gap-2 mb-1">
                    <Filter size={14} className="text-[var(--secondary)]" />
                    <h3 className="text-[var(--text-main)] text-xs font-black uppercase tracking-widest">Filtrer</h3>
                  </div>
                  
                  <div className="space-y-3">
                    <CustomSelect 
                      label="Profil cible"
                      value={filters.profil}
                      icon={User}
                      options={['Tous', ...new Set(comptes.map(c => c.groupe))].map(p => ({ v: p, l: p }))}
                      onChange={handleProfilChange}
                    />

                    <CustomSelect 
                      label="Compte bancaire"
                      value={selectedCompte}
                      icon={Search}
                      options={[
                        { v: 'tous', l: 'Tous les comptes' },
                        ...soldesTries.map(s => ({ v: s.compte, l: s.compte }))
                      ]}
                      onChange={handleCompteChange}
                    />

                    <CustomSelect 
                      label="Mois"
                      value={filters.mois}
                      icon={Calendar}
                      options={moisListe}
                      onChange={(val) => setFilters({...filters, mois: val})}
                    />

                    <CustomSelect 
                      label="Année"
                      value={filters.annee}
                      icon={Calendar1}
                      options={[...new Set(availablePeriods.map(p => p.annee))].sort((a, b) => b - a).map(year => ({ v: year, l: year.toString() }))}
                      onChange={(val) => setFilters({...filters, annee: val})}
                    />
                  </div>
                </div>

                {/* Résumé Mensuel */}
                <div className="py-4 border-y border-white/5 my-4">
                  <div className="flex items-center justify-between mb-3 px-1">
                    <p className="text-[9px] font-black text-[var(--text-main)]/20 uppercase tracking-[0.2em]">Résumé Mensuel</p>
                    <span className={`text-[9px] px-2 py-0.5 rounded-full font-bold uppercase tracking-tighter ${statsFiltrées.solde >= 0 ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'}`}>
                      {statsFiltrées.solde >= 0 ? 'Excédent' : 'Déficit'}
                    </span>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-3 bg-[var(--glass-bg)] rounded-2xl border border-white/5">
                      <div className="flex items-center gap-1.5 mb-1">
                        <span className="text-[8px] font-bold text-[var(--text-main)]/30 uppercase">Entrées</span>
                      </div>
                      <p className="text-[14px] font-mono font-black text-emerald-400 truncate">
                        {statsFiltrées.revenus.toLocaleString('fr-FR')}€
                      </p>
                    </div>

                    <div className="p-3 bg-[var(--glass-bg)] rounded-2xl border border-white/5">
                      <div className="flex items-center gap-1.5 mb-1">
                        <span className="text-[8px] font-bold text-[var(--text-main)]/30 uppercase">Sorties</span>
                      </div>
                      <p className="text-[14px] font-mono font-black text-rose-400 truncate">
                        {statsFiltrées.depenses.toLocaleString('fr-FR')}€
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 px-1">
                    <div className="h-1.5 w-full bg-[var(--glass-bg)] rounded-full overflow-hidden flex">
                      <div 
                        className="h-full bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.3)] transition-all duration-700"
                        style={{ width: `${(statsFiltrées.revenus / (statsFiltrées.revenus + statsFiltrées.depenses || 1)) * 100}%` }}
                      />
                      <div 
                        className="h-full bg-rose-500/30 transition-all duration-700"
                        style={{ width: `${(statsFiltrées.depenses / (statsFiltrées.revenus + statsFiltrées.depenses || 1)) * 100}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Bloc Mémoire */}
                <div className="pt-2 relative">
                  <div className="flex items-center gap-2 mb-1">
                    <Database size={12} className="text-[var(--secondary)]/50" />
                    <span className="text-[10px] font-black text-[var(--text-main)]/20 uppercase tracking-[0.15em]">Apprentissage</span>
                  </div>
                  <p className="text-[9px] text-[var(--text-main)]/50 leading-relaxed mb-3">
                    Mémorise tes habitudes pour catégoriser automatiquement tes prochains imports CSV.
                  </p>

                  <div className="flex items-center gap-3 p-3 bg-[var(--glass-bg)] rounded-2xl border border-white/10 hover:bg-[var(--glass-bg)] transition-all group relative">
                    <div className="p-2 bg-[var(--primary)]/10 rounded-xl group-hover:scale-110 transition-transform">
                      <Brain size={18} className="text-[var(--secondary)]" />
                    </div>
                    <div className="flex flex-col flex-1">
                      <span className="text-[11px] font-black text-[var(--text-main)] uppercase leading-none">Apprentissage</span>
                      <span className="text-[9px] text-[var(--text-main)]/30 font-bold uppercase mt-1">
                        {isApprendreActive ? "Activé" : "Désactivé"}
                      </span>
                    </div>

                    <button 
                      type="button"
                      onClick={() => {
                        const newState = !showLearningList;
                        setShowLearningList(newState);
                        if (newState) fetchMemoire();
                      }}
                      className={`p-2 rounded-lg border transition-all z-20 cursor-pointer ${showLearningList ? 'bg-[var(--primary)] border-[var(--primary)] text-white' : 'bg-[var(--glass-bg)] border-white/5 text-[var(--text-main)]/40 hover:bg-[var(--glass-bg)]'}`}
                    >
                      <List size={14} />
                    </button>
                    
                    <button 
                      type="button"
                      onClick={() => setIsApprendreActive(!isApprendreActive)}
                      className={`w-10 h-5 rounded-full transition-all relative flex-shrink-0 cursor-pointer ${isApprendreActive ? 'bg-[var(--primary)] shadow-[0_0_15px_color-mix(in_srgb,var(--primary)_30%,transparent)]' : 'bg-[var(--glass-bg)]'}`}
                    >
                      <div className={`absolute top-1 w-3 h-3 bg-white rounded-full transition-all duration-300 ${isApprendreActive ? 'left-6' : 'left-1'}`} />
                    </button>

                    {/* Panneau mémoire déroulant Desktop */}
                    {showLearningList && (
                      <div className="absolute bottom-full left-0 right-0 mb-2 z-50 bg-[var(--surface)] border border-white/10 rounded-2xl shadow-2xl p-2.5 animate-in fade-in zoom-in-95 duration-200 origin-bottom backdrop-blur-[var(--glass-blur)]">
                        <div className="flex justify-between items-center px-2 py-1 mb-2 border-b border-white/5">
                          <div className="flex items-center gap-1.5">
                            <Database size={11} className="text-[var(--secondary)]" />
                            <span className="text-[8.5px] font-black uppercase text-[var(--text-main)]/50 tracking-widest">
                              Base Mémoire ({elementsAppris.length})
                            </span>
                          </div>
                          <button onClick={() => setShowLearningList(false)} className="p-0.5 hover:bg-white/5 rounded-sm text-white/30 hover:text-white transition-colors cursor-pointer">
                            <X size={12} />
                          </button>
                        </div>
                        
                        <div className="space-y-1.5 max-h-52 overflow-y-auto custom-scrollbar px-0.5">
                          {elementsAppris.length > 0 ? (
                            elementsAppris.map((item, i) => (
                              <div key={i} className="flex justify-between items-center p-2 bg-white/[0.02] hover:bg-white/[0.05] rounded-xl border border-white/5 group/item transition-colors">
                                <span className="text-[9.5px] text-white/85 font-bold uppercase truncate pr-2 flex-1" title={item.nom}>
                                  {item.nom}
                                </span>
                                <div className="flex items-center gap-2 shrink-0">
                                  <div className="flex items-center gap-1.5 bg-white/[0.04] border border-white/10 px-2 py-1 rounded-lg shadow-sm">
                                    <CategoryIcon name={item.categorie} size={12} />
                                    <span className="text-[8.5px] font-black uppercase text-white/80 tracking-tight">
                                      {getCleanCategoryName(item.categorie)}
                                    </span>
                                  </div>
                                  <button onClick={() => handleDeleteMemory(item.nom)} className="opacity-0 group-hover/item:opacity-100 transition-opacity p-1 hover:bg-rose-500/20 rounded-md text-rose-400 hover:text-rose-300 cursor-pointer" title="Supprimer cet apprentissage">
                                    <Trash2 size={11} />
                                  </button>
                                </div>
                              </div>
                            ))
                          ) : (
                            <p className="text-[8.5px] text-center py-4 text-white/20 uppercase font-bold tracking-wider">
                              Aucune règle mémorisée
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* COLONNE 3 : NOUVELLE TRANSACTION & TABLEAU VIRTUALISÉ (10 colonnes) */}
          <div className="col-span-12 lg:col-span-10 flex flex-col h-full min-h-0">
            
            {/* Saisie rapide Desktop */}
            <div className="mb-4 p-4 bg-[var(--glass-bg)] border border-white/10 rounded-[var(--radius)] shrink-0">
              <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/5">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-[var(--primary)]/10 rounded-lg border border-[var(--primary)]/20">
                    <Plus size={14} className="text-[var(--secondary)]" />
                  </div>
                  <div>
                    <h3 className="text-[var(--text-main)] font-bold text-[13px] tracking-wide">Nouvelle Transaction</h3>
                    <p className="text-[9px] text-[var(--text-main)]/30 uppercase tracking-widest font-medium">Saisie express</p>
                  </div>
                </div>
                <div className="px-3 py-1 bg-[var(--secondary)]/5 rounded-full border border-[var(--secondary)]/10 text-[9px] text-secondary-300/50 font-bold tracking-widest italic uppercase">
                  ⚡ Auto-save Ready
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex-[2] min-w-[200px] flex items-center gap-2 px-4 py-2 bg-black/20 rounded-2xl border border-white/5">
                  <input 
                    type="text" 
                    id="quick-nom"
                    placeholder="Libellé..." 
                    className="bg-transparent border-none outline-none text-[var(--text-main)] text-[13px] font-bold w-full placeholder:text-[var(--text-main)]/10"
                  />
                  <div className="w-[1px] h-4 bg-[var(--glass-bg)] mx-2" />
                  <input 
                    type="number" 
                    id="quick-montant"
                    placeholder="0.00" 
                    className="bg-transparent border-none outline-none text-[var(--text-main)] text-[13px] font-mono font-bold w-20 text-right placeholder:text-[var(--text-main)]/10"
                  />
                  <span className="text-[var(--text-main)]/20 font-bold text-xs">€</span>
                </div>

                <div className="w-40">
                  <CustomSelect 
                    value={newTx.compte}
                    icon={CreditCard}
                    options={soldesTries.map(s => ({ v: s.compte, l: s.compte }))}
                    onChange={(val) => setNewTx({...newTx, compte: val})}
                  />
                </div>

                <div className="w-48">
                  <CustomSelect 
                    value={newTx.categorie}
                    icon={Tag}
                    options={categoriesVisibles.map(cat => ({ v: cat, l: cat }))}
                    onChange={(val) => setNewTx({...newTx, categorie: val})}
                  />
                </div>

                <div className="w-40 flex items-center gap-2 px-3 py-2 bg-[var(--glass-bg)] rounded-xl border border-white/5 hover:border-[var(--primary)]/30 transition-all relative">
                  <Calendar size={14} className="text-[var(--secondary)]" />
                  <DatePicker
                    selected={selectedDate}
                    onChange={(date) => setSelectedDate(date)}
                    dateFormat="dd/MM/yyyy"
                    className="bg-transparent border-none outline-none text-[var(--text-main)] text-[12px] font-bold w-full cursor-pointer"
                    calendarClassName="custom-calendar-dark"
                  />
                </div>

                <button 
                  type="button"
                  onClick={submitQuickTransaction}
                  className="ml-auto bg-[var(--primary)] hover:bg-indigo-600 text-[var(--text-main)] p-3 rounded-2xl transition-all shadow-lg shadow-[var(--primary)]/20 active:scale-95 group cursor-pointer"
                >
                  <Plus size={20} className="group-hover:rotate-90 transition-transform" />
                </button>
              </div>
            </div>

            {/* Tableau Desktop */}
            <div className="bg-[var(--glass-bg)] border border-white/10 rounded-[var(--radius)] flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="px-4 py-3 shrink-0 border-b border-white/5 bg-white/[0.02] flex items-center justify-between">
                <div className="flex items-center">
                  <div className="flex items-center gap-2 border-r border-white/10 pr-6 mr-6">
                    <span className="text-[9px] font-black uppercase tracking-[0.2em] text-[var(--text-main)]/30">Vue active</span>
                  </div>

                  <div className="flex items-center divide-x divide-white/10">
                    <div className="flex items-center gap-2 pr-6">
                      <User size={10} className="text-[var(--text-main)]/20" />
                      <span className="text-[10px] font-bold text-secondary-100/60 uppercase tracking-tight">{filters.profil}</span>
                    </div>

                    <div className="flex items-center gap-2 px-6">
                      <Search size={10} className="text-[var(--text-main)]/20" />
                      <span className="text-[10px] font-bold text-secondary-100/60 uppercase tracking-tight">
                        {selectedCompte === 'tous' ? 'Tous les comptes' : selectedCompte}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 pl-6">
                      <Calendar size={10} className="text-[var(--text-main)]/20" />
                      <span className="text-[10px] font-black text-[var(--secondary)] uppercase tracking-tighter">
                        {filters.mois} {filters.annee}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowExportModal(true)}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer shadow-sm active:scale-95"
                    title="Exporter en Excel ou CSV"
                  >
                    <Download size={12} strokeWidth={2.5} />
                    <span>Exporter</span>
                  </button>

                  <div className="relative group/search">
                    <Search 
                      size={12} 
                      className={`absolute left-3 top-1/2 -translate-y-1/2 transition-colors ${searchTerm ? 'text-[var(--secondary)]' : 'text-[var(--text-main)]/20'}`} 
                    />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="RECHERCHER..."
                      className="bg-[var(--glass-bg)] border border-white/5 rounded-full py-1.5 pl-8 pr-4 text-[10px] font-bold text-[var(--text-main)] outline-none w-32 focus:w-64 focus:bg-white/[0.08] focus:border-[var(--primary)]/30 transition-all placeholder:text-[var(--text-main)]/10 tracking-widest"
                    />
                    {searchTerm && (
                      <button onClick={() => setSearchTerm("")} className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 hover:bg-[var(--glass-bg)] rounded-full cursor-pointer">
                        <X size={10} className="text-[var(--text-main)]/30" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2 bg-[var(--glass-bg)] px-3 py-1.5 rounded-full border border-white/5 min-w-[100px] justify-center">
                    <span className="text-[9px] font-black text-[var(--secondary)]">{transactionsFiltrees.length}</span>
                    <span className="text-[9px] font-medium text-[var(--text-main)]/30 uppercase tracking-widest">Résultats</span>
                  </div>
                </div>
              </div>

              {/* Opérations, regroupées par jour */}
              <ListeOperations
                transactions={transactionsFiltrees}
                selectedIds={selectedIds}
                toggleSelect={toggleSelect}
                toggleAll={toggleAll}
                updateCell={updateCell}
                categoriesVisibles={categoriesVisibles}
                allPrevisionsAnnee={allPrevisionsAnnee}
                comptes={comptes}
                filters={filters}
                allocations={allocations}
                onDiviser={setSplittingTx}
                onAnnulerDivision={(t) => setUnsplitModal({ show: true, splitId: t.split_id, txName: t.nom })}
                sortConfig={sortConfig}
                onTrier={handleSort}
              />
            </div>
          </div>

        </div>
      </div>

      {/* =========================================================================
          2. AFFICHAGE MOBILE (SOUS-ONGLETS, CARTES & TIROIR DE FILTRES)
          ========================================================================= */}
      <div className="flex lg:hidden flex-col min-h-screen text-[var(--text-main)] pb-4 px-0.5 pt-2">
        
        {/* Header mobile avec bouton filtres */}
        <div className="flex items-center justify-between mb-3 px-1">
          <div>
            <h1 className="text-2xl font-black tracking-tight leading-none">Historique</h1>
            <p className="text-[var(--text-main)]/45 text-[13px] font-medium mt-1">
              {filters?.profil || 'Tous'} • {filters?.mois} {filters?.annee}
            </p>
          </div>
          
          <button 
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            className={`p-2.5 rounded-xl border flex items-center gap-2 transition-all cursor-pointer ${
              showFilters || (selectedCompte && selectedCompte !== 'tous')
                ? 'bg-[var(--primary)] border-[var(--primary)] text-white shadow-lg' 
                : 'bg-[var(--glass-bg)] border-white/10 text-white/60'
            }`}
          >
            <Filter size={14} />
            <span className="text-[13px] font-bold max-w-[9rem] truncate">
              {selectedCompte && selectedCompte !== 'tous' ? selectedCompte : 'Filtres'}
            </span>
          </button>
        </div>

        {/* Résumé mensuel express mobile */}
        <div className="grid grid-cols-3 gap-2 mb-3 bg-[var(--glass-bg)] border border-white/10 p-2.5 rounded-2xl">
          <div className="text-center">
            <p className="text-[12px] font-semibold text-white/45">Entrées</p>
            <p className="text-[15px] font-mono font-black text-emerald-400 mt-0.5">+{statsFiltrées.revenus.toFixed(0)}€</p>
          </div>
          <div className="text-center border-x border-white/5">
            <p className="text-[12px] font-semibold text-white/45">Sorties</p>
            <p className="text-[15px] font-mono font-black text-rose-400 mt-0.5">-{statsFiltrées.depenses.toFixed(0)}€</p>
          </div>
          <div className="text-center">
            <p className="text-[12px] font-semibold text-white/45">Solde</p>
            <p className={`text-[15px] font-mono font-black mt-0.5 ${statsFiltrées.solde >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {statsFiltrées.solde.toFixed(0)}€
            </p>
          </div>
        </div>

        {/* Volet de filtres dépliable mobile */}
        {showFilters && (
          <div className="mb-4 bg-[var(--surface)] border border-[var(--primary)]/40 rounded-2xl p-4 space-y-3.5 animate-in slide-in-from-top-4 duration-200 relative z-30 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-white/5">
              <span className="text-[10px] font-black uppercase tracking-wider text-[var(--secondary)]">Filtres Actifs</span>
              <button type="button" onClick={() => setShowFilters(false)} className="text-white/40 hover:text-white p-1">
                <X size={14} />
              </button>
            </div>
            
            <div className="flex flex-col gap-3">
              <CustomSelect 
                label="Profil cible"
                value={filters.profil || 'Tous'}
                icon={User}
                options={['Tous', ...new Set(comptes.map(c => c.groupe).filter(Boolean))].map(p => ({ v: p, l: p }))}
                onChange={handleProfilChange}
                className="p-2.5 rounded-xl text-[10px]"
              />

              <CustomSelect 
                label="Compte bancaire"
                value={selectedCompte || 'tous'}
                icon={Search}
                options={[
                  { v: 'tous', l: 'Tous les comptes' },
                  ...comptesDisponiblesMobile.map(s => ({ v: s.compte, l: s.compte }))
                ]}
                onChange={handleCompteChange}
                className="p-2.5 rounded-xl text-[10px]"
              />

              <div className="grid grid-cols-2 gap-2.5">
                <CustomSelect 
                  label="Mois"
                  value={filters.mois}
                  icon={Calendar}
                  options={moisListe}
                  onChange={(val) => setFilters(f => ({ ...f, mois: val }))}
                  className="p-2 rounded-xl text-[10px]"
                />

                <CustomSelect 
                  label="Année"
                  value={filters.annee}
                  icon={Calendar}
                  options={[...new Set(availablePeriods.map(p => p.annee))].sort((a, b) => b - a).map(year => ({ v: year.toString(), l: year.toString() }))}
                  onChange={(val) => setFilters(f => ({ ...f, annee: val }))}
                  className="p-2 rounded-xl text-[10px]"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowFilters(false)}
              className="w-full py-2 bg-white/10 text-white font-black text-[9px] uppercase tracking-widest rounded-xl transition-colors mt-1 cursor-pointer"
            >
              Fermer les filtres
            </button>
          </div>
        )}

        {/* 3 sous-onglets mobile */}
        <div className="onglets-mobile flex border-b border-white/5 mb-3.5 select-none shrink-0">
          <button 
            type="button"
            onClick={() => setActiveSection('transactions')}
            className={`flex-1 py-2.5 text-center text-[9.5px] font-black uppercase tracking-wider transition-all border-b-2 cursor-pointer ${
              activeSection === 'transactions' 
                ? 'border-[var(--secondary)] text-[var(--secondary)]' 
                : 'border-transparent text-white/40'
            }`}
          >
            Flux ({transactionsFiltrees.length})
          </button>
          <button 
            type="button"
            onClick={() => setActiveSection('tools')}
            className={`flex-1 py-2.5 text-center text-[9.5px] font-black uppercase tracking-wider transition-all border-b-2 cursor-pointer ${
              activeSection === 'tools' 
                ? 'border-[var(--secondary)] text-[var(--secondary)]' 
                : 'border-transparent text-white/40'
            }`}
          >
            Catégories
          </button>
          <button 
            type="button"
            onClick={() => setActiveSection('budgets')}
            className={`flex-1 py-2.5 text-center text-[9.5px] font-black uppercase tracking-wider transition-all border-b-2 cursor-pointer ${
              activeSection === 'budgets' 
                ? 'border-[var(--secondary)] text-[var(--secondary)]' 
                : 'border-transparent text-white/40'
            }`}
          >
            Budgets ({budgets.length})
          </button>
        </div>

        {/* CONTENU MOBILE - SECTION 1 : FLUX */}
        {activeSection === 'transactions' && (
          <div className="space-y-3 flex-1 flex flex-col min-h-0 animate-in fade-in duration-200">
            <div className="relative shrink-0">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/20" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm && setSearchTerm(e.target.value)}
                placeholder="Rechercher dans l'historique…"
                className="w-full bg-[var(--glass-bg)] border border-white/10 rounded-xl py-2.5 pl-9 pr-8 text-[15px] font-medium text-white outline-none placeholder:text-white/30"
              />
              {searchTerm && (
                <button type="button" onClick={() => setSearchTerm && setSearchTerm("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40">
                  <X size={12} />
                </button>
              )}
            </div>

            {/* Les mêmes lignes que sur ordinateur, en deux étages ; « Modifier » ouvre la fenêtre d'édition complète. */}
            {/* Toute la hauteur entre les deux barres : une fois la page descendue, la liste occupe l'écran. */}
            <div className="mt-1 h-[calc(100dvh-var(--barre-haut,3.5rem)-var(--barre-bas,3.5rem)-1.5rem)] min-h-[380px] flex flex-col">
              <ListeOperations
                mobile
                transactions={transactionsFiltrees}
                selectedIds={selectedIds}
                toggleSelect={toggleSelect}
                toggleAll={toggleAll}
                updateCell={updateCell}
                categoriesVisibles={categoriesVisibles}
                allPrevisionsAnnee={allPrevisionsAnnee}
                comptes={comptes}
                filters={filters}
                allocations={allocations}
                onDiviser={setSplittingTx}
                onAnnulerDivision={(t) => setUnsplitModal({ show: true, splitId: t.split_id, txName: t.nom })}
                onModifier={(t) => setEditingTransaction({ ...t })}
                sortConfig={sortConfig}
                onTrier={handleSort}
              />
            </div>
          </div>
        )}

        {/* CONTENU MOBILE - SECTION 2 : CATÉGORIES & SAISIE */}
        {activeSection === 'tools' && (
          <div className="space-y-4 animate-in fade-in duration-200">
            {/* Saisie express */}
            <div className="bg-[var(--glass-bg)] border border-white/10 p-4 rounded-2xl">
              <h3 className="text-[10px] font-black uppercase text-[var(--secondary)] tracking-widest mb-3 flex items-center gap-2">
                <Plus size={12} /> Nouvelle Transaction Express
              </h3>
              
              <div className="space-y-3">
                <input 
                  type="text" 
                  id="quick-nom-mobile"
                  placeholder="Nom du flux..." 
                  className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2 text-xs font-bold text-white outline-none"
                />
                
                <div className="grid grid-cols-2 gap-3 items-end">
                  <div className="relative">
                    <label className="text-[8px] uppercase font-black text-white/30 block mb-1">Montant (€)</label>
                    <input 
                      type="number" 
                      id="quick-montant-mobile"
                      placeholder="0.00" 
                      className="w-full bg-black/30 border border-white/10 rounded-xl pl-3 pr-6 py-2.5 text-xs font-mono font-bold text-white outline-none"
                    />
                    <span className="absolute right-3 top-[65%] -translate-y-1/2 text-[10px] text-white/30 font-bold">€</span>
                  </div>
                  
                  <CustomSelect 
                    value={newTx.compte}
                    options={(comptesDisponiblesMobile.length > 0 ? comptesDisponiblesMobile : comptes).map(s => ({ v: s.compte, l: s.compte }))}
                    onChange={(val) => setNewTx({...newTx, compte: val})}
                    icon={CreditCard}
                    className="p-2.5 rounded-xl text-[10px]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3 items-end">
                  <CustomSelect 
                    value={newTx.categorie}
                    options={categoriesVisibles.map(cat => ({ v: cat, l: cat }))}
                    onChange={(val) => setNewTx({...newTx, categorie: val})}
                    icon={Tag}
                    className="p-2.5 rounded-xl text-[10px]"
                  />

                  <div className="bg-black/30 border border-white/10 rounded-xl px-2 py-2 h-[38px] flex items-center justify-center relative">
                    <Calendar size={12} className="text-[var(--secondary)] absolute left-3" />
                    <DatePicker
                      selected={selectedDate}
                      onChange={(date) => setSelectedDate(date)}
                      dateFormat="dd/MM/yyyy"
                      className="bg-transparent border-none outline-none text-center w-full cursor-pointer text-xs font-bold text-white pl-5"
                    />
                  </div>
                </div>

                <button 
                  type="button"
                  onClick={() => {
                    const label = document.getElementById('quick-nom-mobile')?.value?.trim();
                    const amt = document.getElementById('quick-montant-mobile')?.value?.trim();
                    if (label && amt) {
                      const elN = document.getElementById('quick-nom');
                      const elM = document.getElementById('quick-montant');
                      if (elN) elN.value = label;
                      if (elM) elM.value = amt;
                      submitQuickTransaction();
                      const qnm = document.getElementById('quick-nom-mobile');
                      const qmm = document.getElementById('quick-montant-mobile');
                      if (qnm) qnm.value = '';
                      if (qmm) qmm.value = '';
                      toast.success(`Transaction ajoutée : ${label}`);
                    } else {
                      toast.warning("Veuillez renseigner le libellé et le montant.");
                    }
                  }}
                  className="w-full bg-[var(--primary)] text-white text-[10px] font-black py-2.5 rounded-xl uppercase tracking-widest mt-2 shadow-lg cursor-pointer"
                >
                  Valider et Enregistrer
                </button>
              </div>
            </div>

            {/* Créer une catégorie */}
            <div className="bg-[var(--glass-bg)] border border-white/10 p-4 rounded-2xl relative">
              <h3 className="text-[10px] font-black uppercase text-white/80 tracking-widest mb-3 flex items-center gap-2">
                <Sparkles size={12} className="text-secondary-400" /> Créer une Catégorie
              </h3>

              <div className="bg-black/40 border border-white/5 rounded-2xl p-3 space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="relative">
                    <button 
                      type="button"
                      onClick={() => setShowIconPicker(!showIconPicker)}
                      className="w-10 h-10 bg-white/5 border border-white/10 rounded-xl flex items-center justify-center hover:bg-white/10 transition-all cursor-pointer shadow-inner shrink-0"
                      title="Changer d'icône"
                    >
                      <CategoryIcon name={selectedIconName} size={16} color={selectedCatColor} />
                    </button>

                    {showIconPicker && (
                      <LucideIconPicker 
                        selectedIcon={selectedIconName}
                        onSelectIcon={(iconName) => {
                          setSelectedIconName(iconName);
                          setShowIconPicker(false);
                        }}
                        onClose={() => setShowIconPicker(false)}
                      />
                    )}
                  </div>

                  <div className="relative">
                    <button 
                      type="button"
                      onClick={() => setShowCatColorPicker(!showCatColorPicker)}
                      className="w-7 h-7 rounded-lg border border-white/20 hover:scale-110 active:scale-95 transition-all cursor-pointer shadow-md shrink-0"
                      style={{ backgroundColor: selectedCatColor }}
                      title="Changer la couleur"
                    />

                    {showCatColorPicker && (
                      <div className="fixed inset-0 z-[10001] flex items-center justify-center p-4 bg-black/70 backdrop-blur-[var(--glass-blur)]">
                        <div className="fixed inset-0" onClick={() => setShowCatColorPicker(false)} />
                        <div className="relative border border-white/20 rounded-2xl overflow-hidden shadow-2xl z-10 animate-in zoom-in-95">
                          <SketchPicker 
                            color={selectedCatColor} 
                            onChange={(c) => setSelectedCatColor(c.hex)} 
                            disableAlpha 
                          />
                          <button
                            type="button"
                            onClick={() => setShowCatColorPicker(false)}
                            className="w-full py-2 bg-indigo-600 text-white font-black text-xs uppercase tracking-wider cursor-pointer"
                          >
                            Confirmer la couleur
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <input 
                    type="text" 
                    id="catInputMobile"
                    placeholder="Intitulé (ex: Cinéma)..." 
                    className="flex-1 bg-transparent border-b border-white/10 text-xs font-bold text-white outline-none px-2 py-1 placeholder:text-white/20 focus:border-indigo-400 transition-colors"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleCreateCategoryAction('catInputMobile');
                    }}
                  />
                </div>

                <button 
                  type="button"
                  onClick={() => handleCreateCategoryAction('catInputMobile')}
                  className="w-full bg-[var(--primary)] text-white text-[10px] font-black py-2.5 rounded-xl uppercase tracking-widest flex items-center justify-center gap-1.5 shadow-lg active:scale-95 transition-all cursor-pointer"
                >
                  <Plus size={13} strokeWidth={3} /> Créer la catégorie
                </button>
              </div>
            </div>

            {/* Bouton pour ouvrir la modale complète des catégories */}
            <div className="p-1">
              <button
                type="button"
                onClick={() => setShowListPopover(true)}
                className="w-full py-3 px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white text-[10px] font-black uppercase tracking-wider flex items-center justify-between cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Settings2 size={14} className="text-[var(--secondary)]" />
                  <span>Gérer toutes mes catégories ({toutesLesCategories.length})</span>
                </div>
                <ChevronRight size={13} className="text-white/40" />
              </button>
            </div>
          </div>
        )}

        {/* CONTENU MOBILE - SECTION 3 : BUDGETS */}
        {activeSection === 'budgets' && (
          <div className="space-y-4 animate-in fade-in duration-200">
            <div className="bg-[var(--glass-bg)] border border-white/10 p-4 rounded-2xl">
              <h3 className="text-[10px] font-black uppercase text-[var(--secondary)] tracking-widest mb-3 flex items-center gap-2">
                <Target size={12} /> Définir un Budget
              </h3>
              
              <div className="space-y-3.5">
                <div className="grid grid-cols-2 gap-3">
                  <CustomSelect 
                    value={formBudget.compte || 'tous'}
                    options={[
                      { v: 'tous', l: 'Tous les comptes' },
                      ...comptesDisponiblesMobile.map(s => ({ v: s.compte, l: s.compte }))
                    ]}
                    onChange={(val) => setFormBudget({...formBudget, compte: val})}
                    icon={Search}
                    className="p-2.5 rounded-xl text-[10px]"
                  />
                  
                  <CustomSelect 
                    value={formBudget.mois || filters.mois}
                    options={moisListe}
                    onChange={(val) => setFormBudget({...formBudget, mois: val})}
                    icon={Calendar}
                    className="p-2.5 rounded-xl text-[10px]"
                  />
                </div>

                <div className="grid grid-cols-12 gap-3 items-end">
                  <div className="col-span-8">
                    <CustomSelect 
                      value={formBudget.nom}
                      options={toutesLesCategories
                        .filter(c => !masquees.includes(c))
                        .map(cat => ({ v: cat, l: cat }))
                      }
                      onChange={(val) => setFormBudget({...formBudget, nom: val})}
                      icon={Tag}
                      className="p-2.5 rounded-xl text-[10px]"
                    />
                  </div>
                  
                  <div className="col-span-4 relative">
                    <label className="text-[8px] uppercase font-black text-white/30 block mb-1">Limite (€)</label>
                    <input 
                      type="number"
                      placeholder="0"
                      value={formBudget.somme}
                      onChange={(e) => setFormBudget({...formBudget, somme: e.target.value})}
                      className="w-full bg-black/30 border border-white/10 rounded-xl px-2 py-2.5 text-xs font-mono font-bold text-white outline-none text-right pr-6"
                    />
                    <span className="absolute right-2 top-[65%] -translate-y-1/2 text-[9px] text-white/30 font-bold">€</span>
                  </div>
                </div>

                <ChoixRepetition valeur={formBudget.repeter} onChange={(v) => setFormBudget({ ...formBudget, repeter: v })} libelleUneFois="Ce mois" taille="h-[34px] w-full [&>button]:flex-1 [&>button]:justify-center" />

                <button 
                  type="button"
                  onClick={async () => {
                    if (!formBudget.nom || !formBudget.somme) {
                      toast.warning("Veuillez choisir une catégorie et une somme.");
                      return;
                    }
                    if (handleAddBudget) {
                      const recurrent = formBudget.repeter;
                      await handleAddBudget();
                      if (!recurrent) toast.success(`Budget fixé pour ${formBudget.nom} : ${formBudget.somme}€`);
                    }
                  }}
                  className="w-full bg-[var(--primary)] text-white text-[10px] font-black py-2.5 rounded-xl uppercase tracking-widest mt-1 cursor-pointer shadow-md"
                >
                  Fixer Objectif
                </button>
              </div>
            </div>

            {/* Suivi des budgets mobile : le même que la fenêtre du bureau */}
            <div className="bg-[var(--glass-bg)] border border-white/10 p-4 rounded-2xl flex flex-col">
              <h3 className="text-sm font-semibold text-[var(--text-main)] mb-3">Suivi des budgets</h3>
              <SuiviBudgets {...propsSuiviBudgets} />
            </div>
          </div>
        )}

      </div>

      {/* =========================================================================
          3. MODALES PARTAGÉES (EXÉCUTÉES UNE SEULE FOIS, FONCTIONNENT PC & MOBILE)
          ========================================================================= */}

      {/* CATÉGORIES */}
      {showListPopover && (
        <GestionCategories
          onFermer={() => setShowListPopover(false)}
          echap={!editingCat}
          CustomSelect={CustomSelect}
          toutesLesCategories={toutesLesCategories}
          categoriesPerso={categoriesPerso}
          masquees={masquees}
          setMasquees={setMasquees}
          toggleVisibility={toggleVisibility}
          removeCategory={removeCategory}
          onPersonnaliser={(cat) => {
            const info = getCategoryIconInfo(cat);
            setEditingCat({ nom: cat, icone: info.iconName || 'Tag', couleur: info.hex || '#818cf8', groupe: getCategoryGroup(cat) });
          }}
          userManagedGroups={userManagedGroups}
          setUserManagedGroups={setUserManagedGroups}
          handleAssignGroup={handleAssignGroup}
          handleDeleteGroup={handleDeleteGroup}
        />
      )}

      {/* SUIVI DES BUDGETS */}
      {showBudgetDetails && (
        <Fenetre
          titre="Suivi des budgets"
          sousTitre="Ce que vous avez dépensé, et ce qu'il reste, catégorie par catégorie"
          onFermer={() => { setShowBudgetDetails(false); setEditingBudget(null); }}
          largeur="max-w-xl"
          className="h-[min(640px,85vh)]"
        >
          <div className="px-5 pt-3 pb-4 flex-1 flex flex-col min-h-0">
            <SuiviBudgets {...propsSuiviBudgets} />
          </div>
        </Fenetre>
      )}

      {/* MODALE PERSONNALISER CATÉGORIE (ICÔNE ET COULEUR) */}
      {editingCat && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/80 backdrop-blur-[var(--glass-blur)] animate-in fade-in duration-200">
          <div className="absolute inset-0" onClick={() => setEditingCat(null)} />
          <div 
            className="relative w-full max-w-sm bg-[var(--surface)] border border-white/10 rounded-3xl p-6 shadow-2xl z-10 space-y-4 animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-white/5">
              <div>
                <h4 className="text-xs font-black uppercase text-secondary-400 tracking-widest">Personnaliser</h4>
                <p className="text-[10px] text-white/60 font-bold uppercase mt-0.5">{getCleanCategoryName(editingCat.nom)}</p>
              </div>
              <button type="button" onClick={() => setEditingCat(null)} className="text-white/40 hover:text-white p-1 rounded-lg">
                <X size={16} />
              </button>
            </div>

            <div className="flex items-center justify-center p-6 bg-white/[0.02] border border-white/5 rounded-2xl">
              <CategoryIcon name={editingCat.icone} size={38} color={editingCat.couleur} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="relative">
                <button 
                  type="button"
                  onClick={() => setShowEditIconPicker(!showEditIconPicker)}
                  className="w-full py-2.5 px-3 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-[10px] font-bold uppercase text-white flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <Tag size={13} />
                  <span>Icône</span>
                </button>

                {showEditIconPicker && (
                  <LucideIconPicker 
                    selectedIcon={editingCat.icone}
                    onSelectIcon={(icon) => {
                      setEditingCat({ ...editingCat, icone: icon });
                      setShowEditIconPicker(false);
                    }}
                    onClose={() => setShowEditIconPicker(false)}
                  />
                )}
              </div>

              <div className="relative">
                <button 
                  type="button"
                  onClick={() => setShowEditColorPicker(!showEditColorPicker)}
                  className="w-full py-2.5 px-3 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-[10px] font-bold uppercase text-white flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <div className="w-3.5 h-3.5 rounded-full border border-white/40" style={{ backgroundColor: editingCat.couleur }} />
                  <span>Couleur</span>
                </button>

                {showEditColorPicker && (
                  <div className="fixed inset-0 z-[10002] flex items-center justify-center p-4 bg-black/75 backdrop-blur-[var(--glass-blur)]">
                    <div className="fixed inset-0" onClick={() => setShowEditColorPicker(false)} />
                    <div className="relative border border-white/20 rounded-2xl overflow-hidden shadow-2xl z-10 animate-in zoom-in-95">
                      <SketchPicker 
                        color={editingCat.couleur} 
                        onChange={(c) => setEditingCat({ ...editingCat, couleur: c.hex })} 
                        disableAlpha 
                      />
                      <button
                        type="button"
                        onClick={() => setShowEditColorPicker(false)}
                        className="w-full py-2 bg-indigo-600 text-white font-black text-xs uppercase tracking-wider cursor-pointer"
                      >
                        Valider la couleur
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <button 
              type="button"
              onClick={async () => {
                if (handleUpdateCategory) {
                  await handleUpdateCategory(editingCat.nom, editingCat.icone, editingCat.couleur);
                  toast.success(`Catégorie "${editingCat.nom}" mise à jour !`);
                }
                setEditingCat(null);
              }}
              className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-black text-[10px] uppercase tracking-widest rounded-xl transition-all shadow-lg active:scale-95 cursor-pointer mt-2"
            >
              Enregistrer
            </button>
          </div>
        </div>
      )}

      {/* MODALE D'ÉDITION MOBILE DE TRANSACTION */}
      {editingTransaction && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/80 backdrop-blur-[var(--glass-blur)] animate-in fade-in duration-200">
          <div className="absolute inset-0" onClick={() => setEditingTransaction(null)} />
          <div 
            className="w-full max-w-md bg-[var(--surface)] border border-white/10 rounded-3xl p-6 overflow-visible space-y-4 animate-in fade-in zoom-in-95 duration-200 relative z-10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-white/5">
              <div>
                <h4 className="text-xs font-black uppercase text-[var(--secondary)] tracking-widest">Éditer la transaction</h4>
                <p className="text-[9px] text-white/30 uppercase font-black">Modification express</p>
              </div>
              <button 
                type="button"
                onClick={() => setEditingTransaction(null)} 
                className="p-1.5 bg-white/5 rounded-xl text-white/40 hover:text-white"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="text-[9px] uppercase font-black text-white/40 block mb-1">Désignation</label>
                <input 
                  type="text"
                  value={editingTransaction.nom || editingTransaction.libelle || ''}
                  onChange={(e) => setEditingTransaction({ ...editingTransaction, nom: e.target.value })}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2.5 text-xs font-bold text-white outline-none focus:border-[var(--primary)]/50 transition-colors"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 items-end">
                <div>
                  <label className="text-[9px] uppercase font-black text-white/40 block mb-1">Montant (€)</label>
                  <input 
                    type="number"
                    value={editingTransaction.montant}
                    onChange={(e) => setEditingTransaction({ ...editingTransaction, montant: e.target.value })}
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2.5 text-xs font-mono font-bold text-white outline-none focus:border-[var(--primary)]/50 transition-colors"
                  />
                </div>
                
                <CustomSelect 
                  label="Compte associé"
                  value={editingTransaction.compte}
                  options={(comptesDisponiblesMobile.length > 0 ? comptesDisponiblesMobile : comptes).map(s => ({ v: s.compte, l: s.compte }))}
                  onChange={(val) => setEditingTransaction({ ...editingTransaction, compte: val })}
                  icon={CreditCard}
                  className="p-2.5 rounded-xl text-[10px]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 items-end">
                <CustomSelect 
                  label="Catégorie"
                  value={editingTransaction.categorie || "Autre"}
                  options={categoriesVisibles.map(cat => ({ v: cat, l: cat }))}
                  onChange={(val) => setEditingTransaction({ ...editingTransaction, categorie: val })}
                  icon={Tag}
                  className="p-2.5 rounded-xl text-[10px]"
                />
                
                <CustomSelect 
                  label="Mois affecté"
                  value={editingTransaction.mois || "Janvier"}
                  options={moisListe}
                  onChange={(val) => setEditingTransaction({ ...editingTransaction, mois: val })}
                  icon={Calendar}
                  className="p-2.5 rounded-xl text-[10px]"
                />
              </div>

              {/* Enveloppe */}
              <CustomSelect 
                label="Enveloppe d'épargne"
                value={editingTransaction.enveloppe || ""}
                options={[
                  { v: "", l: "✕ Aucune enveloppe" },
                  ...Array.from(new Set(allocations.map(a => a.projet))).map(p => ({ v: p, l: p }))
                ]}
                onChange={(val) => setEditingTransaction({ ...editingTransaction, enveloppe: val })}
                icon={Wallet}
                className="p-2.5 rounded-xl text-[10px]"
              />
            </div>

            <div className="flex gap-2 pt-3">
              <button 
                type="button"
                onClick={() => setEditingTransaction(null)}
                className="flex-1 py-3 bg-white/5 text-white/70 text-[10px] font-black uppercase tracking-widest rounded-xl cursor-pointer"
              >
                Annuler
              </button>
              <button 
                type="button"
                onClick={handleSaveMobileTx}
                className="flex-1 py-3 bg-emerald-500 text-white text-[10px] font-black uppercase tracking-widest rounded-xl shadow-lg shadow-emerald-500/10 cursor-pointer"
              >
                Sauvegarder
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODALE D'ANNULATION DE DIVISION (UNSPLIT) */}
      {unsplitModal.show && (
        <div className="fixed inset-0 z-[10001] flex items-center justify-center p-4">
          <div 
            className="absolute inset-0 bg-black/80 backdrop-blur-[var(--glass-blur)] animate-in fade-in duration-200"
            onClick={() => setUnsplitModal({ show: false, splitId: null, txName: '' })}
          />
          
          <div className="relative bg-[var(--surface)] border border-white/10 rounded-3xl p-6 sm:p-8 max-w-sm w-full shadow-2xl z-10 animate-in zoom-in-95 duration-200 text-center">
            <div className="w-14 h-14 bg-secondary-500/10 border border-secondary-500/20 text-secondary-400 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-secondary-500/10">
              <RotateCcw size={24} />
            </div>

            <h3 className="text-base font-black text-white uppercase tracking-wider mb-2">
              Annuler la Division ?
            </h3>
            
            <p className="text-xs text-white/60 leading-relaxed mb-6">
              Voulez-vous fusionner à nouveau les sous-parties de <strong className="text-white">"{unsplitModal.txName}"</strong> ? 
              <br />
              <span className="text-[10px] text-white/40 block mt-2">
                Les lignes découpées seront supprimées et l'écriture originale sera restaurée dans votre historique.
              </span>
            </p>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setUnsplitModal({ show: false, splitId: null, txName: '' })}
                className="py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white/60 hover:text-white text-xs font-black uppercase tracking-wider transition-all cursor-pointer"
              >
                Garder découpé
              </button>
              
              <button
                type="button"
                onClick={executeUnsplit}
                className="py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-indigo-600/25 transition-all cursor-pointer active:scale-95"
              >
                Fusionner
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODALE DE DIVISION DE TRANSACTION (SPLIT) */}
      <SplitTransactionModal
        isOpen={Boolean(splittingTx)}
        onClose={() => setSplittingTx(null)}
        transaction={splittingTx}
        categoriesVisibles={categoriesVisibles}
        allocations={allocations}
        onSuccess={() => {
          if (typeof fetchTransactions === 'function') {
            fetchTransactions();
          }
        }}
      />

    </div>
  );
}