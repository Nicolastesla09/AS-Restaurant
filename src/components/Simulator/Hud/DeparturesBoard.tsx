import React, { useEffect, useRef } from 'react';
import { Plane, X } from 'lucide-react';
import { city, departures, STATUS_TEXT, type Lang } from '../../../story/city.ts';

interface BoardProps {
  open: boolean;
  lang: Lang;
  localSec: number;
  weather: Parameters<typeof departures>[2];
  onFly: (home: 'vn' | 'syd') => void;
  onClose: () => void;
}

const hhmm = (sec: number) => {
  const t = ((sec % 86400) + 86400) % 86400;
  return `${String(Math.floor(t / 3600)).padStart(2, '0')}:${String(Math.floor((t % 3600) / 60)).padStart(2, '0')}`;
};

/** The departures board (v6.1 9.3): a real table with a caption. The next six flights, connections shown because nothing flies direct. */
export const DeparturesBoard: React.FC<BoardProps> = ({ open, lang, localSec, weather, onFly, onClose }) => {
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
  const vi = lang === 'vi';
  const rows = departures(city.flights, localSec, weather);
  return (
    <section role="region" aria-labelledby="board-title" data-testid="departures-board" className="mx-4 mt-3 rounded-2xl border-2 border-[#2B2440]/25 bg-[#1B1730] p-3 text-[#FFE9B8]">
      <div className="flex items-start justify-between gap-2">
        <h3 id="board-title" className="font-display text-lg font-bold">
          {vi ? 'Khởi hành · Departures' : 'Departures · Khởi hành'}
        </h3>
        <button ref={closeRef} type="button" onClick={onClose} aria-label={vi ? 'Đóng bảng giờ bay' : 'Close the departures board'} className="min-h-[44px] min-w-[44px] rounded-xl border border-[#FFE9B8]/30 inline-flex items-center justify-center">
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
      <p className="text-xs opacity-80">{city.airport.name[lang]}</p>
      <div className="overflow-x-auto">
        <table className="mt-2 w-full text-sm" data-testid="departures-table">
          <caption className="sr-only">{vi ? 'Các chuyến bay sắp khởi hành' : 'Upcoming departures'}</caption>
          <thead>
            <tr className="text-left text-xs uppercase opacity-70">
              <th scope="col" className="pr-2">{vi ? 'Giờ' : 'Time'}</th>
              <th scope="col" className="pr-2">{vi ? 'Đến' : 'To'}</th>
              <th scope="col" className="pr-2">{vi ? 'Qua' : 'Via'}</th>
              <th scope="col" className="pr-2">{vi ? 'Cổng' : 'Gate'}</th>
              <th scope="col">{vi ? 'Tình trạng' : 'Status'}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.depSec}-${r.flight.gate}`} data-status={r.status} data-testid="departure-row" className="border-t border-[#FFE9B8]/15 align-top">
                <td className="pr-2 tabular-nums">
                  {hhmm(r.shownSec)}
                  {r.delayMin > 0 && <span className="block text-[10px] opacity-70 line-through">{hhmm(r.depSec)}</span>}
                </td>
                <td className="pr-2">
                  {r.flight.dest[lang]}
                  {r.flight.home && (
                    <button type="button" onClick={() => onFly(r.flight.home!)} className="mt-1 min-h-[44px] rounded-lg border border-[#FFE9B8]/40 px-2 text-xs font-semibold inline-flex items-center gap-1" data-testid={`fly-${r.flight.home}`}>
                      <Plane className="w-3.5 h-3.5" aria-hidden="true" />
                      {city.flyMoments[r.flight.home].button[lang]}
                    </button>
                  )}
                </td>
                <td className="pr-2">{r.flight.via ?? '—'}</td>
                <td className="pr-2">{r.flight.gate}</td>
                <td>{STATUS_TEXT[r.status][lang]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && <p className="text-sm">{vi ? 'Hết chuyến hôm nay.' : 'No more flights today.'}</p>}
    </section>
  );
};
