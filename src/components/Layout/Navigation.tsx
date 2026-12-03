import React from 'react';
import { ChefHat, ClipboardList, ExternalLink, QrCode, Store } from 'lucide-react';
import { SHOP_CONFIG } from '../../config/shopConfig.ts';
import type { TabId } from '../../types/index.ts';

interface NavigationProps {
  activeTab: TabId;
  activeKitchenCount: number;
  allergyAlertCount: number;
  brbActive: boolean;
  onSelectTab: (tab: TabId) => void;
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
    mobileLabel: 'Prep Sheet',
    desktopLabel: 'Prep Sheet',
    icon: <ClipboardList className="w-4 h-4" />,
  },
  {
    id: 'kitchen',
    mobileLabel: 'Kitchen',
    desktopLabel: 'Kitchen iPad',
    icon: <ChefHat className="w-4 h-4" />,
  },
];

export const Navigation: React.FC<NavigationProps> = ({
  activeTab,
  activeKitchenCount,
  allergyAlertCount,
  brbActive,
  onSelectTab,
}) => {
  return (
    <>
      <header className="sticky top-0 z-40 bg-[#FAF5EE]/95 backdrop-blur-md border-b border-[#E5D9CC]">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#C24522] text-[#FFFDF9] flex items-center justify-center font-display font-bold text-lg shadow-sm shrink-0">
              AS
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-lg sm:text-xl font-display font-bold text-[#241916] truncate">
                  {SHOP_CONFIG.shopName}
                </h1>
                {brbActive && (
                  <span className="px-2 py-0.5 rounded-full bg-[#C24522] text-[#FFFDF9] text-[10px] font-extrabold uppercase tracking-wider shrink-0">
                    Live BRB
                  </span>
                )}
              </div>
              <p className="text-xs text-[#5E463E] truncate">{SHOP_CONFIG.shopSubtitle}</p>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-2">
            <nav
              aria-label="Primary Navigation"
              className="flex items-center gap-1.5 bg-[#F3EAE0] p-1 rounded-2xl border border-[#E5D9CC]"
            >
              {NAV_ITEMS.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    id={`nav-desktop-${item.id}`}
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    className={`min-h-[38px] flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      active
                        ? 'bg-[#241916] text-[#FFFDF9] shadow-sm'
                        : 'text-[#5E463E] hover:text-[#241916]'
                    }`}
                  >
                    {item.icon}
                    <span>{item.desktopLabel}</span>
                    {item.id === 'kitchen' && activeKitchenCount > 0 && (
                      <span
                        className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
                          allergyAlertCount > 0
                            ? 'bg-[#C24522] text-[#FFFDF9]'
                            : active
                              ? 'bg-[#C24522] text-[#FFFDF9]'
                              : 'bg-[#C24522]/15 text-[#A23618]'
                        }`}
                      >
                        {activeKitchenCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <a
              href={`${import.meta.env.BASE_URL}kiosk.html`}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FFFDF9] border border-[#E5D9CC] text-xs font-bold text-[#2F5E45] hover:border-[#2F5E45]"
              title="Open standalone Public Customer QR Menu"
            >
              <span>Public QR</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="sm:hidden fixed bottom-0 inset-x-0 z-40 bg-[#FAF5EE]/96 backdrop-blur-md border-t border-[#E5D9CC] safe-bottom-pad px-2 pt-1.5"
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
                className={`relative min-h-[48px] flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-2xl transition-colors ${
                  active ? 'bg-[#C24522]/12 text-[#C24522]' : 'text-[#5E463E]'
                }`}
              >
                <div className="relative">
                  {item.icon}
                  {item.id === 'kitchen' && activeKitchenCount > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#C24522] text-[#FFFDF9] text-[10px] font-extrabold flex items-center justify-center tabular-nums">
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
    </>
  );
};
