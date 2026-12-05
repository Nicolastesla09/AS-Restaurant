import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { city, hoursText, statusText, storeOpen, type Lang, type StoreKind } from '../../../story/city.ts';

interface StorePanelProps {
  open: boolean;
  lang: Lang;
  localSec: number;
  /** Rain or a storm: the pub patio is closed, as in the weather rules. */
  rainy: boolean;
  onShow: (id: StoreKind) => void;
  onClose: () => void;
}

const TEXT = {
  vi: { title: 'Phố', group: 'Cửa hàng ven phố', close: 'Đóng', show: 'Xem trên bản đồ', hours: 'Giờ mở cửa', patioClosed: 'Hiên ngoài đang đóng vì mưa.', patioOpen: 'Hiên ngoài đang mở.', films: 'Đang chiếu' },
  en: { title: 'Street', group: 'Shops along the street', close: 'Close', show: 'Show on the map', hours: 'Hours', patioClosed: 'The patio is closed because of the rain.', patioOpen: 'The patio is open.', films: 'Now showing' },
};

/** Small info cards of the four places around the corner (v6.1 8.6): name, hours, open or closed, a line about it and a button that moves the camera. */
export const StorePanel: React.FC<StorePanelProps> = ({ open, lang, localSec, rainy, onShow, onClose }) => {
  const closeRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  const t = TEXT[lang];
  return (
    <section role="region" aria-labelledby="street-title" data-testid="store-panel" className="mx-4 mt-3 rounded-2xl border-2 border-[#2B2440]/25 paper-surface p-4 text-[#241916]">
      <div className="flex items-start justify-between gap-2">
        <h3 id="street-title" className="font-display text-lg font-bold">
          {t.title}
        </h3>
        <button ref={closeRef} type="button" onClick={onClose} aria-label={t.close} className="min-h-[44px] min-w-[44px] rounded-xl border border-[#5E463E]/20 bg-white inline-flex items-center justify-center">
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
      <ul className="mt-2 space-y-2" aria-label={t.group}>
        {city.stores.map((s) => (
          <li key={s.id} data-testid={`store-card-${s.id}`} data-open={storeOpen(s, localSec) ? 'yes' : 'no'} className="rounded-xl border border-[#5E463E]/20 bg-white p-3">
            <h4 className="text-sm font-bold">{s.name[lang]}</h4>
            <p className="text-xs text-[#5E463E]">
              {t.hours}: {hoursText(s)} · {statusText(s, localSec, lang)}
            </p>
            <p className="mt-1 text-sm">{s.blurb[lang]}</p>
            {s.kind === 'pub' && <p className="text-xs">{rainy ? t.patioClosed : t.patioOpen}</p>}
            {s.films && (
              <p className="text-xs">
                {t.films}: {s.films.join(' · ')}
              </p>
            )}
            <button type="button" onClick={() => onShow(s.id)} className="mt-1 min-h-[44px] rounded-xl border border-[#5E463E]/25 bg-white px-3 text-sm font-semibold" data-testid={`store-show-${s.id}`}>
              {t.show}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
};
