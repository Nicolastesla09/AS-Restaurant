// The host side of the closing beat (v6.1 2.2): the view's state (phase, fade, card), the speed that drops to 1x for the beat and
// comes back after, and the log lines. The 3D side is diorama/closingDirector.ts.
import { useCallback, useRef, useState } from 'react';
import type { BeatPhase } from '../../../diorama/closingBeat.ts';
import type { ClosingView } from './ClosingOverlay.tsx';

const LOG: Partial<Record<BeatPhase, { vi: string; en: string }>> = {
  hug: { vi: 'Loan Anh và Sơn ôm nhau, rồi cùng về nhà.', en: 'Loan Anh and Sơn hug, then head home together.' },
  kiss: { vi: 'Một cái hôn nhẹ lên má.', en: 'A light kiss on the cheek.' },
  lights: { vi: 'Đèn quán tắt.', en: 'The shop lights go off.' },
  walk: { vi: 'Hai người cùng đi bộ về nhà.', en: 'They walk home side by side.' },
  porch: { vi: 'Đèn hiên nhà sáng lên.', en: 'The porch light comes on.' },
  fade: { vi: 'Đèn hiên nhà sáng lên.', en: 'The porch light comes on.' },
  card: { vi: 'Hết một ngày ở AS. Ngủ ngon nha.', en: 'Another day at AS. Good night.' },
};

interface Args {
  speedByKind: React.MutableRefObject<Record<'story' | 'rehearsal', number>>;
  changeSpeed: (v: number) => void;
  pushLog: (...lines: string[]) => void;
  langRef: React.MutableRefObject<'vi' | 'en'>;
}

export function useClosingBeat(a: Args) {
  const [view, setView] = useState<ClosingView | null>(null);
  const [cardOpen, setCardOpen] = useState(true);
  const saved = useRef<number | null>(null);
  const onPhase = useCallback(
    (phase: BeatPhase, info: { skipped: boolean; reduced: boolean }) => {
      if (phase === 'gather') {
        // the beat runs at 1x; the speed the viewer chose comes back with the card
        saved.current = a.speedByKind.current.story;
        a.changeSpeed(1);
        setCardOpen(true);
      }
      if (phase === 'card' && saved.current !== null) {
        a.changeSpeed(saved.current);
        saved.current = null;
      }
      const line = LOG[phase];
      if (line) a.pushLog(line[a.langRef.current]);
      setView({ phase, reduced: info.reduced, skipped: info.skipped });
    },
    [a]
  );
  const clear = useCallback(() => {
    setView(null);
    setCardOpen(true);
  }, []);
  return { view, cardOpen, setCardOpen, onPhase, clear };
}
