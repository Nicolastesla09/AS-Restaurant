import React, { useState } from 'react';
import { AlertTriangle, Check, Flame, Minus, Plus, Sparkles, X } from 'lucide-react';
import type { MenuItem, OrderModifiers, SpiceLevel } from '../../types';

interface ItemModifierModalProps {
  item: MenuItem | null;
  onClose: () => void;
  onAdd: (item: MenuItem, quantity: number, modifiers: OrderModifiers) => void;
}

const SPICE_LEVELS: SpiceLevel[] = [
  'No Spice',
  'Mild',
  'AZ Hot (Extra Jalapeño)',
  'Saigon Fire (Chili Oil)',
];

export const ItemModifierModal: React.FC<ItemModifierModalProps> = ({
  item,
  onClose,
  onAdd,
}) => {
  const [quantity, setQuantity] = useState(1);
  const [noCilantro, setNoCilantro] = useState(false);
  const [noPateSwapGarlicMayo, setNoPateSwapGarlicMayo] = useState(false);
  const [extraCrispyRiceCrust, setExtraCrispyRiceCrust] = useState(false);
  const [noPeanuts, setNoPeanuts] = useState(false);
  const [spiceLevel, setSpiceLevel] = useState<SpiceLevel>('Mild');
  const [note, setNote] = useState('');

  if (!item) return null;

  const handleConfirm = () => {
    onAdd(item, quantity, {
      noCilantro,
      noPateSwapGarlicMayo,
      extraCrispyRiceCrust,
      noPeanuts,
      spiceLevel: item.supportsSpice ? spiceLevel : 'No Spice',
      note: note.trim() || undefined,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#2B1E1A]/55 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modifier-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto bg-[#FFF8F0] rounded-t-3xl sm:rounded-3xl border border-[#2B1E1A]/15 shadow-2xl p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#D95D39]">
              {item.nameVi}
            </div>
            <h3
              id="modifier-modal-title"
              className="text-xl font-display font-bold text-[#2B1E1A]"
            >
              {item.nameEn}
            </h3>
            <p className="text-xs text-[#7A5C52] mt-1 leading-relaxed">{item.description}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-[#F6EBDC] text-[#7A5C52] hover:text-[#2B1E1A]"
            aria-label="Close customization"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          {/* Quick Phoenix/US Modifiers */}
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#7A5C52] mb-2">
              Quick Customizations
            </div>
            <div className="space-y-2">
              {item.supportsNoCilantro && (
                <button
                  id="mod-no-cilantro"
                  type="button"
                  onClick={() => setNoCilantro((v) => !v)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl border text-left transition-all ${
                    noCilantro
                      ? 'bg-[#D95D39]/12 border-[#D95D39] text-[#2B1E1A]'
                      : 'bg-[#FFFDF9] border-[#2B1E1A]/12 text-[#2B1E1A]'
                  }`}
                >
                  <div>
                    <div className="text-sm font-bold">No Cilantro (Không ngò)</div>
                    <div className="text-[11px] text-[#7A5C52]">
                      Highlighted brightly for kitchen ticket
                    </div>
                  </div>
                  <div
                    className={`w-6 h-6 rounded-lg flex items-center justify-center ${
                      noCilantro
                        ? 'bg-[#D95D39] text-white'
                        : 'border border-[#2B1E1A]/20 bg-white'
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
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl border text-left transition-all ${
                    noPateSwapGarlicMayo
                      ? 'bg-[#D95D39]/12 border-[#D95D39] text-[#2B1E1A]'
                      : 'bg-[#FFFDF9] border-[#2B1E1A]/12 text-[#2B1E1A]'
                  }`}
                >
                  <div>
                    <div className="text-sm font-bold">No Pâté / Swap for Garlic Mayo</div>
                    <div className="text-[11px] text-[#7A5C52]">
                      Savory house roasted-garlic aioli instead of liver pâté
                    </div>
                  </div>
                  <div
                    className={`w-6 h-6 rounded-lg flex items-center justify-center ${
                      noPateSwapGarlicMayo
                        ? 'bg-[#D95D39] text-white'
                        : 'border border-[#2B1E1A]/20 bg-white'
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
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl border text-left transition-all ${
                    extraCrispyRiceCrust
                      ? 'bg-[#F4A261]/20 border-[#D95D39] text-[#2B1E1A]'
                      : 'bg-[#FFFDF9] border-[#2B1E1A]/12 text-[#2B1E1A]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#D95D39] shrink-0" />
                    <div>
                      <div className="text-sm font-bold">Extra Crispy Rice Crust (Cháy giòn)</div>
                      <div className="text-[11px] text-[#7A5C52]">
                        Extra 90s sear on the claypot bottom
                      </div>
                    </div>
                  </div>
                  <div
                    className={`w-6 h-6 rounded-lg flex items-center justify-center ${
                      extraCrispyRiceCrust
                        ? 'bg-[#D95D39] text-white'
                        : 'border border-[#2B1E1A]/20 bg-white'
                    }`}
                  >
                    {extraCrispyRiceCrust && <Check className="w-4 h-4" />}
                  </div>
                </button>
              )}

              {item.supportsNoPeanuts && (
                <button
                  id="mod-no-peanuts"
                  type="button"
                  onClick={() => setNoPeanuts((v) => !v)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl border text-left transition-all ${
                    noPeanuts
                      ? 'bg-[#D95D39]/15 border-[#D95D39] text-[#2B1E1A]'
                      : 'bg-[#FFFDF9] border-[#2B1E1A]/12 text-[#2B1E1A]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-[#D95D39] shrink-0" />
                    <div>
                      <div className="text-sm font-bold">No Peanuts (Dị ứng đậu phộng)</div>
                      <div className="text-[11px] text-[#7A5C52]">
                        Prepared with clean utensils & peanut-free sauce
                      </div>
                    </div>
                  </div>
                  <div
                    className={`w-6 h-6 rounded-lg flex items-center justify-center ${
                      noPeanuts
                        ? 'bg-[#D95D39] text-white'
                        : 'border border-[#2B1E1A]/20 bg-white'
                    }`}
                  >
                    {noPeanuts && <Check className="w-4 h-4" />}
                  </div>
                </button>
              )}
            </div>
          </div>

          {/* Spice Level */}
          {item.supportsSpice && (
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#7A5C52] mb-2">
                <Flame className="w-3.5 h-3.5 text-[#D95D39]" />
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
                      className={`px-3 py-2 rounded-xl text-xs font-bold border text-left transition-all ${
                        active
                          ? 'bg-[#2B1E1A] text-[#FFF8F0] border-[#2B1E1A]'
                          : 'bg-[#FFFDF9] text-[#2B1E1A] border-[#2B1E1A]/12 hover:border-[#D95D39]/40'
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
              className="block text-xs font-bold uppercase tracking-wider text-[#7A5C52] mb-1.5"
            >
              Special Request (Optional)
            </label>
            <input
              id="mod-item-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., cut in half, sauce on the side"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFDF9] border border-[#2B1E1A]/15 text-sm text-[#2B1E1A] placeholder:text-[#7A5C52]/60 focus:outline-none focus:border-[#D95D39]"
            />
          </div>
        </div>

        {/* Footer Quantity + Add */}
        <div className="mt-6 pt-4 border-t border-[#2B1E1A]/10 flex items-center gap-3">
          <div className="flex items-center gap-2 bg-[#F6EBDC] rounded-2xl p-1.5">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              className="w-8 h-8 rounded-xl bg-[#FFFDF9] flex items-center justify-center text-[#2B1E1A]"
              aria-label="Decrease quantity"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="w-6 text-center font-bold text-sm">{quantity}</span>
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.min(12, q + 1))}
              className="w-8 h-8 rounded-xl bg-[#FFFDF9] flex items-center justify-center text-[#2B1E1A]"
              aria-label="Increase quantity"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <button
            id="mod-add-to-order"
            type="button"
            onClick={handleConfirm}
            className="flex-1 py-3 px-4 rounded-2xl bg-[#D95D39] hover:bg-[#B84725] text-[#FFF8F0] font-bold text-sm shadow-md transition-all active:scale-[0.98]"
          >
            Add to Order • ${(item.price * quantity).toFixed(2)}
          </button>
        </div>
      </div>
    </div>
  );
};
