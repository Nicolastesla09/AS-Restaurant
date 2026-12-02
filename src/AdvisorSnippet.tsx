import React from 'react';
import { ArrowRight, ChefHat, CloudSun } from 'lucide-react';
import { calculatePrepPlan } from './services/prepCalculator';
import type { WeatherState } from './types';

interface AdvisorPanelPlaceholderProps {
  weather: WeatherState;
  covers: number;
  activeKitchenCount: number;
  onOpenAdvisor: () => void;
  onOpenKitchen: () => void;
}

export const AdvisorPanelPlaceholder: React.FC<AdvisorPanelPlaceholderProps> = ({
  weather,
  covers,
  activeKitchenCount,
  onOpenAdvisor,
  onOpenKitchen,
}) => {
  const plan = calculatePrepPlan(covers, weather);

  return (
    <div className="bg-[#FFFDF9] border border-[#2B1E1A]/10 rounded-2xl p-4 shadow-sm space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CloudSun className="w-4 h-4 text-[#D95D39]" />
          <span className="text-xs font-extrabold uppercase tracking-wider text-[#7A5C52]">
            Today&apos;s Prep Snapshot ({covers} orders)
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenAdvisor}
          className="text-xs font-bold text-[#D95D39] hover:underline flex items-center gap-0.5"
        >
          Advisor <ArrowRight className="w-3 h-3" />
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-[#F6EBDC]/75 p-2">
          <div className="text-[10px] font-semibold text-[#7A5C52]">Baguettes</div>
          <div className="text-sm font-display font-bold text-[#2B1E1A]">
            {plan.items[0].quantityDisplay}
          </div>
        </div>
        <div className="rounded-xl bg-[#F6EBDC]/75 p-2">
          <div className="text-[10px] font-semibold text-[#7A5C52]">Cơm Niêu</div>
          <div className="text-sm font-display font-bold text-[#2B1E1A]">
            {plan.items[2].quantityDisplay}
          </div>
        </div>
        <div className="rounded-xl bg-[#F6EBDC]/75 p-2">
          <div className="text-[10px] font-semibold text-[#7A5C52]">Iced Drinks</div>
          <div className="text-sm font-display font-bold text-[#2B1E1A]">
            {plan.items[4].quantityDisplay.split(' ')[0]} L
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenKitchen}
        className="w-full py-2 px-3 rounded-xl bg-[#E6F0EA] text-[#3D6B52] text-xs font-bold flex items-center justify-between hover:bg-[#d8e8df] transition-colors"
      >
        <span className="flex items-center gap-1.5">
          <ChefHat className="w-3.5 h-3.5" />
          Live Kitchen Queue
        </span>
        <span>{activeKitchenCount} active ticket(s) →</span>
      </button>
    </div>
  );
};
