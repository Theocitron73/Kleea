import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

/**
 * Fenêtre au centre de l'écran : un titre, un sous-titre facultatif, une croix, et Échap ou un clic à côté pour fermer.
 * `className` peut fixer la hauteur (h-[…]) : la fenêtre ne bouge plus quand son contenu change, et la liste défile dedans.
 * `echap` à faux laisse Échap à une fenêtre ouverte par-dessus. `actions` se place à gauche de la croix.
 */
export default function Fenetre({ titre, sousTitre, onFermer, actions, largeur = 'max-w-lg', echap = true, className = '', children }) {
  const idTitre = useId();
  const boite = useRef(null);

  useEffect(() => {
    if (!echap) return undefined;
    const touche = (e) => { if (e.key === 'Escape') onFermer(); };
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  }, [echap, onFermer]);

  // Le focus entre dans la fenêtre à l'ouverture, et revient où il était à la fermeture.
  useEffect(() => {
    const avant = document.activeElement;
    boite.current?.focus({ preventScroll: true });
    return () => avant?.focus?.({ preventScroll: true });
  }, []);

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-[var(--glass-blur)] animate-in fade-in duration-200" onClick={onFermer} aria-hidden="true" />
      <div
        ref={boite}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitre}
        tabIndex={-1}
        className={`relative w-full ${largeur} max-h-[88vh] flex flex-col bg-[var(--surface)] border border-white/10 rounded-2xl shadow-2xl outline-none animate-in fade-in zoom-in-95 duration-200 ${className}`}
      >
        <div className="flex items-start gap-3 px-5 pt-4 pb-3 border-b border-white/5 shrink-0">
          <div className="flex-1 min-w-0">
            <h2 id={idTitre} className="text-[15px] font-semibold text-[var(--text-main)] leading-tight">{titre}</h2>
            {sousTitre && <p className="text-xs text-[var(--text-main)]/50 mt-0.5">{sousTitre}</p>}
          </div>
          {actions}
          <button type="button" onClick={onFermer} aria-label="Fermer"
            className="p-1.5 -mr-1 rounded-lg text-[var(--text-main)]/50 hover:text-[var(--text-main)] hover:bg-white/5 transition-colors cursor-pointer">
            <X size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
