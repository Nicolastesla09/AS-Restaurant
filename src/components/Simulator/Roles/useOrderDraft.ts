import { useState } from 'react';
import { banhMiContent, gameMenuItems } from '../../../content/index.ts';
import { defaultOptions, type TrayOptions } from './orderTrayModel.ts';

/** The order a guest or the cashier is putting together: the dish, the bánh mì options (preset to the dish defaults) and the drink. */
export function useOrderDraft() {
  const [dish, setDish] = useState<string | null>(null);
  const [drink, setDrink] = useState<string | null>(null);
  const [options, setOptions] = useState<TrayOptions | null>(null);
  const pick = (id: string) => {
    setDish(id);
    setOptions(gameMenuItems.find((m) => m.id === id)?.builder === 'banh_mi' ? defaultOptions(banhMiContent, id) : null);
  };
  const reset = () => {
    setDish(null);
    setDrink(null);
    setOptions(null);
  };
  return { dish, drink, options, setDrink, setOptions, pick, reset };
}
