import React from 'react';
import { ChefHat, CloudSun, QrCode, Store } from 'lucide-react';
import { SHOP_CONFIG } from '../../config/shopConfig';
import type { TabId } from '../../types';

interface NavigationProps {
  activeTab: TabId;
  activeKitchenCount: number;
  brbActive: boolean;
  customerKioskOnly: boolean;
  onSelectTab: (tab: TabId) => void;
  onExitCustomerKiosk: () => void;
}

const NAV_ITEMS: Array<{
  id: TabId;
  mobileLabel: string;
  desktopLabel: string;
  icon: React.ReactNode;
}> = [
  { id: 'sim', mobileLabel: 'Sim', desktopLabel: 'Phoenix Sim', icon: <Store className="w-4 h-4" /> },
  {
    id: 'kiosk',
    mobileLabel: 'Kiosk & BRB',
    desktopLabel: 'Kiosk & BRB',
    icon: <QrCode className="w-4 h-4" />,
  },
  {
    id: 'advisor',
    mobileLabel: 'Prep Advisor',
    desktopLabel: 'Prep Advisor',
    icon: <CloudSun className="w-4 h-4" />,
  },
  {
    id: 'kitchen',
    mobileLabel: 'Kitchen',
    desktopLabel: 'Kitchen Queue',
    icon: <ChefHat className="w-4 h-4" />,
  },
];

export const Navigation: React.FC<NavigationProps> = ({
  activeTab,
  activeKitchenCount,
  brbActive,
  customerKioskOnly,
  onSelectTab,
  onExitCustomerKiosk,
}) => {
  return (
    <>
      {/* Top Brand & Desktop Bar */}
      <header className="sticky top-0 z-40 bg-[#FFF8F0]/92 backdrop-blur-md border-b border-[#2B1E1A]/10">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#D95D39] text-[#FFF8F0] flex items-center justify-center font-display font-bold text-lg shadow-sm shrink-0">
              AS
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-lg sm:text-xl font-display font-bold text-[#2B1E1A] truncate">
                  {SHOP_CONFIG.shopName}
                </h1>
                {brbActive && (
                  <span className="px-2 py-0.5 rounded-full bg-[#D95D39] text-[#FFF8F0] text-[10px] font-extrabold uppercase tracking-wider shrink-0">
                    BRB QR
                  </span>
                )}
              </div>
              <p className="text-xs text-[#7A5C52] truncate">{SHOP_CONFIG.shopSubtitle}</p>
            </div>
          </div>

          {customerKioskOnly ? (
            <button
              type="button"
              onClick={onExitCustomerKiosk}
              className="px-3 py-1.5 rounded-xl bg-[#F6EBDC] text-[#2B1E1A] text-xs font-bold hover:bg-[#EAD8C0] transition-colors shrink-0"
            >
              Owner View
            </button>
          ) : (
            <nav className="hidden sm:flex items-center gap-1.5 bg-[#F6EBDC] p-1 rounded-2xl border border-[#2B1E1A]/10">
              {NAV_ITEMS.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    id={`nav-desktop-${item.id}`}
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                      active
                        ? 'bg-[#2B1E1A] text-[#FFF8F0] shadow-sm'
                        : 'text-[#7A5C52] hover:text-[#2B1E1A]'
                    }`}
                  >
                    {item.icon}
                    <span>{item.desktopLabel}</span>
                    {item.id === 'kitchen' && activeKitchenCount > 0 && (
                      <span
                        className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                          active
                            ? 'bg-[#D95D39] text-[#FFF8F0]'
                            : 'bg-[#D95D39]/15 text-[#D95D39]'
                        }`}
                      >
                        {activeKitchenCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          )}
        </div>
      </header>

      {/* Mobile Bottom Tab Bar */}
      {!customerKioskOnly && (
        <nav
          aria-label="Mobile Navigation"
          className="sm:hidden fixed bottom-0 inset-x-0 z-40 bg-[#FFF8F0]/96 backdrop-blur-md border-t border-[#2B1E1A]/10 safe-bottom-pad px-2 pt-1.5"
        >
          <div className="grid grid-cols-4 gap-1">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  id={`nav-mobile-${item.id}`}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`relative flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-2xl transition-colors ${
                    active ? 'bg-[#D95D39]/12 text-[#D95D39]' : 'text-[#7A5C52]'
                  }`}
                >
                  <div className="relative">
                    {item.icon}
                    {item.id === 'kitchen' && activeKitchenCount > 0 && (
                      <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#D95D39] text-[#FFF8F0] text-[10px] font-extrabold flex items-center justify-center">
                        {activeKitchenCount}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-bold leading-none truncate max-w-full">
                    {item.mobileLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </>
  );
};
