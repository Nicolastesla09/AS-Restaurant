import React, { useEffect, useRef } from 'react';
import { ScrollText, X } from 'lucide-react';
import { ASSIST_CHOICES, type NameMode, type Prefs, type QualityPref } from './prefs.ts';
import type { HudText } from './text.ts';

interface SettingsPanelProps {
  open: boolean;
  prefs: Prefs;
  t: HudText;
  /** Whether the system asks for reduced motion (only shown, never changed here). */
  reducedMotion: boolean;
  /** True once sound has actually started (the first tap happened). */
  soundLive: boolean;
  /** Tier the automatic quality control is using right now. */
  activeQuality?: QualityPref;
  onPrefs: (next: Prefs) => void;
  /** Chơi lại cốt truyện: forgets the finished objectives and restarts the chapter. */
  onReplayStory?: () => void;
  onOpenCredits: () => void;
  onClose: () => void;
  /** Phone mode switch: "Chế độ điện thoại" on a phone, "Giả lập điện thoại" elsewhere (testing). */
  phone?: { active: boolean; simulate: boolean; onToggle: () => void };
}

const FIELD = 'min-h-[44px] rounded-lg border border-[#5E463E]/25 bg-white px-2 text-sm text-[#241916]';

/** Settings (plan 10.1): name tags, sound and volume, quality, credits. Preferences are kept on this device. */
export const SettingsPanel: React.FC<SettingsPanelProps> = ({ open, prefs, t, reducedMotion, soundLive, activeQuality, onPrefs, onReplayStory, onOpenCredits, onClose, phone }) => {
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
  return (
    <section role="region" aria-labelledby="settings-title" data-testid="settings-panel" className="mx-4 mt-3 rounded-2xl border-2 border-[#2B2440]/25 paper-surface p-4 text-[#241916]">
      <div className="flex items-start justify-between gap-2">
        <h3 id="settings-title" className="font-display text-lg font-bold">
          {t.settingsTitle}
        </h3>
        <button ref={closeRef} type="button" onClick={onClose} aria-label={t.settingsClose} className="min-h-[44px] min-w-[44px] rounded-xl border border-[#5E463E]/20 bg-white inline-flex items-center justify-center">
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-2 space-y-3">
        <label className="flex items-center gap-3 min-h-[44px] text-sm font-semibold">
          <span className="w-32">{t.nameTags}</span>
          <select
            value={prefs.nameMode}
            onChange={(e) => onPrefs({ ...prefs, nameMode: e.target.value as NameMode })}
            className="flex-1 min-h-[44px] rounded-xl border border-[#5E463E]/30 bg-white px-2"
            data-testid="pref-nametags"
          >
            <option value="all">{t.nameModeAll}</option>
            <option value="staff">{t.nameModeStaff}</option>
            <option value="off">{t.nameModeOff}</option>
          </select>
        </label>
        <label className="flex items-center gap-3 min-h-[44px] text-sm font-semibold">
          <span className="w-32">{t.assistLabel}</span>
          <select
            value={prefs.assistSec}
            onChange={(e) => onPrefs({ ...prefs, assistSec: Number(e.target.value) })}
            className="flex-1 min-h-[44px] rounded-xl border border-[#5E463E]/30 bg-white px-2"
            data-testid="pref-assist"
          >
            {ASSIST_CHOICES.map((n) => (
              <option key={n} value={n}>
                {t.assistSeconds.replace('{n}', String(n))}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-3 min-h-[44px] text-sm font-semibold">
          <span className="w-32">{t.guidanceLabel}</span>
          <select
            value={prefs.guidance}
            onChange={(e) => onPrefs({ ...prefs, guidance: e.target.value as Prefs['guidance'] })}
            className="flex-1 min-h-[44px] rounded-xl border border-[#5E463E]/30 bg-white px-2"
            data-testid="pref-guidance"
          >
            <option value="auto">{t.guidanceAuto}</option>
            <option value="story">{t.guidanceStory}</option>
            <option value="stuck">{t.guidanceStuck}</option>
            <option value="off">{t.guidanceOff}</option>
          </select>
        </label>
        {onReplayStory && (
          <button type="button" onClick={onReplayStory} className="min-h-[44px] rounded-xl border border-[#5E463E]/30 bg-white px-3 text-sm font-semibold text-[#5E463E] self-start" data-testid="story-replay">
            {t.storyReplay}
          </button>
        )}

        <div>
          <label className="flex items-center gap-3 min-h-[44px] text-sm font-semibold">
            <input type="checkbox" className="w-5 h-5" checked={prefs.soundOn} onChange={(e) => onPrefs({ ...prefs, soundOn: e.target.checked })} data-testid="pref-sound" />
            {t.sound}
            <span className="text-xs font-normal text-[#5E463E]" data-testid="sound-state">
              {prefs.soundOn ? (soundLive ? '· ON' : '· …') : '· OFF'}
            </span>
          </label>
          <label className="flex items-center gap-3 min-h-[44px] text-sm font-semibold">
            <span className="w-24">{t.volume}</span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(prefs.volume * 100)}
              onChange={(e) => onPrefs({ ...prefs, volume: Number(e.target.value) / 100 })}
              aria-valuetext={`${Math.round(prefs.volume * 100)}%`}
              className="flex-1 min-h-[44px]"
              data-testid="pref-volume"
              disabled={!prefs.soundOn}
            />
            <span className="w-10 tabular-nums text-right text-xs text-[#5E463E]">{Math.round(prefs.volume * 100)}%</span>
          </label>
          <p className="text-xs text-[#5E463E]">{t.soundNote}</p>
        </div>

        <div>
          <label className="flex items-center gap-3 min-h-[44px] text-sm font-semibold">
            <span className="w-24">{t.quality}</span>
            <select value={prefs.quality} onChange={(e) => onPrefs({ ...prefs, quality: e.target.value as QualityPref })} className={FIELD} data-testid="pref-quality">
              <option value="auto">{t.qualityAuto}</option>
              <option value="saver">{t.qualitySaver}</option>
              <option value="low">{t.qualityLow}</option>
              <option value="medium">{t.qualityMedium}</option>
              <option value="high">{t.qualityHigh}</option>
            </select>
          </label>
          <p className="text-xs text-[#5E463E]">{t.qualityHelp}</p>
          {prefs.quality === 'auto' && activeQuality && activeQuality !== 'auto' ? (
            <p className="text-xs text-[#5E463E]" data-testid="quality-now">
              {t.qualityNow}: {{ saver: t.qualitySaver, low: t.qualityLow, medium: t.qualityMedium, high: t.qualityHigh }[activeQuality]}
            </p>
          ) : null}
        </div>

        {phone && (
          <label className="flex items-center gap-3 min-h-[44px] text-sm font-semibold">
            <input type="checkbox" className="w-5 h-5" checked={phone.active} onChange={phone.onToggle} data-testid="pref-phone" />
            {phone.simulate ? t.phone.settingSim : t.phone.setting}
          </label>
        )}

        <p className="text-xs text-[#5E463E]" data-testid="motion-note">
          {t.motionNote} {reducedMotion ? t.motionOn : t.motionOff}
        </p>

        <button type="button" onClick={onOpenCredits} className="min-h-[44px] px-3 rounded-xl border border-[#5E463E]/20 text-[#5E463E] bg-white text-sm font-semibold inline-flex items-center gap-1.5">
          <ScrollText className="w-4 h-4" aria-hidden="true" />
          {t.credits}
        </button>
      </div>
    </section>
  );
};
