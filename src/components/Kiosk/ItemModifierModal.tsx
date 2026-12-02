import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Flame,
  Info,
  Minus,
  Plus,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { COMBO_DRINK_OPTIONS, COMBO_MAIN_OPTIONS } from '../../data/menuData.ts';
import type { AllergenId, MenuItem, OrderModifiers, SpiceLevel } from '../../types/index.ts';

interface ItemModifierModalProps {
  item: MenuItem | null;
  portionStock: Record<string, number>;
  onClose: () => void;
  onAdd: (item: MenuItem, quantity: number, modifiers: OrderModifiers) => void;
}

const SPICE_LEVELS: SpiceLevel[] = [
  'No Spice',
  'Mild',
  'AZ Hot (Extra Jalapeño)',
  'Saigon Fire (Chili Oil)',
];

const ALLERGEN_OPTIONS: Array<{ id: AllergenId; label: string }> = [
  { id: 'peanuts', label: 'Peanut allergy' },
  { id: 'shellfish', label: 'Shellfish allergy' },
  { id: 'gluten', label: 'Gluten / wheat allergy' },
  { id: 'dairy', label: 'Dairy allergy' },
];

export const ItemModifierModal: React.FC<ItemModifierModalProps> = ({
  item,
  portionStock,
  onClose,
  onAdd,
}) => {
  const [quantity, setQuantity] = useState(1);
  const [noCilantro, setNoCilantro] = useState(false);
  const [noPateSwapGarlicMayo, setNoPateSwapGarlicMayo] = useState(false);
  const [extraCrispyRiceCrust, setExtraCrispyRiceCrust] = useState(false);
  const [skipPeanutTopping, setSkipPeanutTopping] = useState(false);
  const [allergyAlert, setAllergyAlert] = useState(false);
  const [declaredAllergens, setDeclaredAllergens] = useState<AllergenId[]>([]);
  const [allergyNote, setAllergyNote] = useState('');
  const [spiceLevel, setSpiceLevel] = useState<SpiceLevel>('Mild');
  const [comboMainId, setComboMainId] = useState(COMBO_MAIN_OPTIONS[1]?.id ?? 'bm-bbq-pork');
  const [comboDrinkId, setComboDrinkId] = useState(COMBO_DRINK_OPTIONS[0]?.id ?? 'ref-ca-phe-sua-da');
  const [note, setNote] = useState('');

  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!item) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus();

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      previousFocusRef.current?.focus();
    };
  }, [item, onClose]);

  if (!item) return null;

  const maxAvailable = item.isCombo
    ? Math.min(portionStock[comboMainId] ?? 0, portionStock[comboDrinkId] ?? 0)
    : (portionStock[item.id] ?? 0);

  const toggleAllergen = (id: AllergenId) => {
    setDeclaredAllergens((prev) => {
      const next = prev.includes(id) ? prev.filter((a) => a !== id) : [...prev, id];
      if (next.length > 0) setAllergyAlert(true);
      return next;
    });
  };

  const handleConfirm = () => {
    if (maxAvailable <= 0) return;
    onAdd(item, Math.min(quantity, maxAvailable), {
      noCilantro,
      noPateSwapGarlicMayo,
      extraCrispyRiceCrust,
      skipPeanutTopping,
      allergyAlert: allergyAlert || declaredAllergens.length > 0,
      declaredAllergens,
      allergyNote: allergyNote.trim() || undefined,
      spiceLevel: item.supportsSpice ? spiceLevel : 'No Spice',
      comboMainId: item.isCombo ? comboMainId : undefined,
      comboDrinkId: item.isCombo ? comboDrinkId : undefined,
      note: note.trim() || undefined,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#241916]/60 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modifier-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto bg-[#FAF5EE] rounded-t-3xl sm:rounded-3xl border border-[#E5D9CC] shadow-2xl p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#C24522]">
              {item.nameVi}
            </div>
            <h3
              id="modifier-modal-title"
              className="text-xl font-display font-bold text-[#241916]"
            >
              {item.nameEn}
            </h3>
            <p className="text-xs text-[#5E463E] mt-1 leading-relaxed">{item.description}</p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full bg-[#F3EAE0] text-[#5E463E] hover:text-[#241916]"
            aria-label="Close customization"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Ingredients, Sauces & Shared Equipment Disclosure */}
        <div className="mt-4 rounded-2xl bg-[#FFFDF9] border border-[#E5D9CC] p-3 text-xs space-y-1.5">
          <div className="flex items-center gap-1.5 font-bold text-[#241916]">
            <Info className="w-3.5 h-3.5 text-[#C24522]" />
            <span>Ingredients, Sauces &amp; Kitchen Prep</span>
          </div>
          <div className="text-[#5E463E]">
            <strong className="text-[#241916]">Ingredients:</strong>{' '}
            {item.allergyInfo.ingredients.join(', ')}
          </div>
          {item.allergyInfo.sauces.length > 0 && (
            <div
              className={`rounded-lg px-2 py-1 ${
                item.allergyInfo.containsPeanutSauce
                  ? 'bg-[#FEF3DC] text-[#9A5714] border border-[#F4A261]/50 font-semibold'
                  : 'text-[#5E463E]'
              }`}
            >
              <strong>Sauces:</strong> {item.allergyInfo.sauces.join(', ')}
            </div>
          )}
          <div className="text-[11px] text-[#5E463E]">
            <strong>Shared equipment:</strong> {item.allergyInfo.sharedEquipmentNote}
          </div>
        </div>

        <div className="mt-4 space-y-4">
          {/* Combo Selections */}
          {item.isCombo && (
            <div className="rounded-2xl bg-[#FFFDF9] border border-[#E5D9CC] p-3.5 space-y-3">
              <div>
                <label
                  htmlFor="combo-main-select"
                  className="block text-xs font-bold uppercase tracking-wider text-[#5E463E] mb-1.5"
                >
                  Choose Your Bánh Mì
                </label>
                <select
                  id="combo-main-select"
                  value={comboMainId}
                  onChange={(e) => setComboMainId(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#FAF5EE] border border-[#E5D9CC] text-sm font-semibold text-[#241916]"
                >
                  {COMBO_MAIN_OPTIONS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nameEn} ({portionStock[m.id] ?? 0} left)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="combo-drink-select"
                  className="block text-xs font-bold uppercase tracking-wider text-[#5E463E] mb-1.5"
                >
                  Choose Your Iced Drink
                </label>
                <select
                  id="combo-drink-select"
                  value={comboDrinkId}
                  onChange={(e) => setComboDrinkId(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#FAF5EE] border border-[#E5D9CC] text-sm font-semibold text-[#241916]"
                >
                  {COMBO_DRINK_OPTIONS.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.nameEn} ({portionStock[d.id] ?? 0} left)
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Taste Preferences */}
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#5E463E] mb-2">
              Preferences
            </div>
            <div className="space-y-2">
              {item.supportsNoCilantro && (
                <button
                  id="mod-no-cilantro"
                  type="button"
                  onClick={() => setNoCilantro((v) => !v)}
                  className={`w-full min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-2xl border text-left transition-all ${
                    noCilantro
                      ? 'bg-[#C24522]/10 border-[#C24522] text-[#241916]'
                      : 'bg-[#FFFDF9] border-[#E5D9CC] text-[#241916]'
                  }`}
                >
                  <div>
                    <div className="text-sm font-bold">No Cilantro (Không ngò)</div>
                    <div className="text-[11px] text-[#5E463E]">
                      Highlighted on kitchen ticket
                    </div>
                  </div>
                  <div
                    className={`w-6 h-6 rounded-lg flex items-center justify-center ${
                      noCilantro ? 'bg-[#C24522] text-white' : 'border border-[#5E463E]/30 bg-white'
                    }`}
                  >
                    {noCilantro && <Check className="w-4 h-4" />}
                  </div>
                </button>
              )}

              {item.supportsNoPate && (
                <button
                  id="mod-no-pate"
                  type="button"
                  onClick={() => setNoPateSwapGarlicMayo((v) => !v)}
                  className={`w-full min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-2xl border text-left transition-all ${
                    noPateSwapGarlicMayo
                      ? 'bg-[#C24522]/10 border-[#C24522] text-[#241916]'
                      : 'bg-[#FFFDF9] border-[#E5D9CC] text-[#241916]'
                  }`}
                >
                  <div>
                    <div className="text-sm font-bold">No Pâté / Swap for Garlic Mayo</div>
                    <div className="text-[11px] text-[#5E463E]">
                      Roasted-garlic aioli instead of liver pâté
                    </div>
                  </div>
                  <div
                    className={`w-6 h-6 rounded-lg flex items-center justify-center ${
                      noPateSwapGarlicMayo
                        ? 'bg-[#C24522] text-white'
                        : 'border border-[#5E463E]/30 bg-white'
                    }`}
                  >
                    {noPateSwapGarlicMayo && <Check className="w-4 h-4" />}
                  </div>
                </button>
              )}

              {item.supportsCrispyCrust && (
                <button
                  id="mod-crispy-crust"
                  type="button"
                  onClick={() => setExtraCrispyRiceCrust((v) => !v)}
                  className={`w-full min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-2xl border text-left transition-all ${
                    extraCrispyRiceCrust
                      ? 'bg-[#FEF3DC] border-[#C24522] text-[#241916]'
                      : 'bg-[#FFFDF9] border-[#E5D9CC] text-[#241916]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#C24522] shrink-0" />
                    <div>
                      <div className="text-sm font-bold">Extra Crispy Rice Crust (Cháy giòn)</div>
                      <div className="text-[11px] text-[#5E463E]">
                        Extra 90s sear on the claypot bottom
                      </div>
                    </div>
                  </div>
                  <div
                    className={`w-6 h-6 rounded-lg flex items-center justify-center ${
                      extraCrispyRiceCrust
                        ? 'bg-[#C24522] text-white'
                        : 'border border-[#5E463E]/30 bg-white'
                    }`}
                  >
                    {extraCrispyRiceCrust && <Check className="w-4 h-4" />}
                  </div>
                </button>
              )}

              {item.allergyInfo.hasPeanutTopping && (
                <button
                  id="mod-skip-peanut-topping"
                  type="button"
                  onClick={() => setSkipPeanutTopping((v) => !v)}
                  className={`w-full min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-2xl border text-left transition-all ${
                    skipPeanutTopping
                      ? 'bg-[#C24522]/10 border-[#C24522] text-[#241916]'
                      : 'bg-[#FFFDF9] border-[#E5D9CC] text-[#241916]'
                  }`}
                >
                  <div>
                    <div className="text-sm font-bold">Skip peanut topping (Preference)</div>
                    <div className="text-[11px] text-[#5E463E]">
                      Omit crushed peanut garnish (not an allergy protocol)
                    </div>
                  </div>
                  <div
                    className={`w-6 h-6 rounded-lg flex items-center justify-center ${
                      skipPeanutTopping
                        ? 'bg-[#C24522] text-white'
                        : 'border border-[#5E463E]/30 bg-white'
                    }`}
                  >
                    {skipPeanutTopping && <Check className="w-4 h-4" />}
                  </div>
                </button>
              )}
            </div>
          </div>

          {/* Separate Allergy Declaration & Kitchen Review */}
          <div className="rounded-2xl bg-[#FFFDF9] border border-[#C24522]/35 p-3.5 space-y-2.5">
            <button
              id="mod-declare-allergy"
              type="button"
              onClick={() => setAllergyAlert((v) => !v)}
              className="w-full min-h-[40px] flex items-center justify-between gap-2 text-left"
            >
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-[#C24522] shrink-0" />
                <div>
                  <div className="text-sm font-bold text-[#241916]">
                    Tell the kitchen about an allergy
                  </div>
                  <div className="text-[11px] text-[#5E463E]">
                    Requires visible kitchen review before Anh accepts your order
                  </div>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                  allergyAlert || declaredAllergens.length > 0
                    ? 'bg-[#C24522] text-[#FFFDF9]'
                    : 'bg-[#F3EAE0] text-[#5E463E]'
                }`}
              >
                {allergyAlert || declaredAllergens.length > 0 ? 'Review ON' : 'Add'}
              </span>
            </button>

            {(allergyAlert || declaredAllergens.length > 0) && (
              <div className="space-y-2.5 pt-2 border-t border-[#E5D9CC]">
                <div className="grid grid-cols-2 gap-2">
                  {ALLERGEN_OPTIONS.map((al) => {
                    const active = declaredAllergens.includes(al.id);
                    return (
                      <button
                        key={al.id}
                        id={`mod-allergen-${al.id}`}
                        type="button"
                        onClick={() => toggleAllergen(al.id)}
                        className={`min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-bold border text-left transition-colors ${
                          active
                            ? 'bg-[#C24522] text-[#FFFDF9] border-[#C24522]'
                            : 'bg-[#FAF5EE] text-[#241916] border-[#E5D9CC]'
                        }`}
                      >
                        {al.label}
                      </button>
                    );
                  })}
                </div>

                {item.allergyInfo.containsPeanutSauce && declaredAllergens.includes('peanuts') && (
                  <div className="rounded-xl bg-[#FEF3DC] border border-[#F4A261]/60 p-2.5 text-xs text-[#9A5714] flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      <strong>Heads up:</strong> {item.nameEn} includes{' '}
                      <strong>house peanut hoisin dipping sauce</strong>. Your order will pause in{' '}
                      <em>Awaiting kitchen review</em> so Anh can confirm a safe substitute or decline.
                    </span>
                  </div>
                )}

                <input
                  type="text"
                  value={allergyNote}
                  onChange={(e) => setAllergyNote(e.target.value)}
                  placeholder="Optional allergy details for Anh (e.g., severe peanut allergy)"
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF5EE] border border-[#E5D9CC] text-xs text-[#241916]"
                />
              </div>
            )}
          </div>

          {/* Spice Level */}
          {item.supportsSpice && (
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#5E463E] mb-2">
                <Flame className="w-3.5 h-3.5 text-[#C24522]" />
                <span>Spice Level</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {SPICE_LEVELS.map((lvl) => {
                  const active = spiceLevel === lvl;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setSpiceLevel(lvl)}
                      className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold border text-left transition-all ${
                        active
                          ? 'bg-[#241916] text-[#FFFDF9] border-[#241916]'
                          : 'bg-[#FFFDF9] text-[#241916] border-[#E5D9CC] hover:border-[#C24522]/40'
                      }`}
                    >
                      {lvl}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Kitchen Note */}
          <div>
            <label
              htmlFor="mod-item-note"
              className="block text-xs font-bold uppercase tracking-wider text-[#5E463E] mb-1.5"
            >
              Special Request (Optional)
            </label>
            <input
              id="mod-item-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., cut in half, sauce on the side"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFDF9] border border-[#E5D9CC] text-sm text-[#241916] placeholder:text-[#5E463E]/60"
            />
          </div>
        </div>

        {/* Footer Quantity + Add */}
        <div className="mt-6 pt-4 border-t border-[#E5D9CC] flex items-center gap-3">
          <div className="flex items-center gap-2 bg-[#F3EAE0] rounded-2xl p-1.5">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              className="w-9 h-9 rounded-xl bg-[#FFFDF9] flex items-center justify-center text-[#241916]"
              aria-label="Decrease quantity"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="w-6 text-center font-bold text-sm tabular-nums">{quantity}</span>
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.min(Math.max(1, maxAvailable), q + 1))}
              className="w-9 h-9 rounded-xl bg-[#FFFDF9] flex items-center justify-center text-[#241916]"
              aria-label="Increase quantity"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <button
            id="mod-add-to-order"
            type="button"
            disabled={maxAvailable <= 0}
            onClick={handleConfirm}
            className="flex-1 min-h-[44px] py-3 px-4 rounded-2xl bg-[#C24522] hover:bg-[#A23618] disabled:bg-[#E5D9CC] disabled:text-[#5E463E] text-[#FFFDF9] font-bold text-sm shadow-sm transition-colors"
          >
            {maxAvailable <= 0
              ? 'Sold Out'
              : `Add to Order • $${(item.price * quantity).toFixed(2)}`}
          </button>
        </div>
      </div>
    </div>
  );
};
