// Procedural Web Audio for the whole app (plan 10.4, spec/tasks/M8.md step 2). Nothing is downloaded: every sound is
// synthesised from oscillators and noise. The service is muted until the person taps once and can be muted again or set
// to a volume from the Mini Phoenix Settings panel. No sound carries information that is not also shown on screen.

export type Cue = 'sizzle' | 'lidClink' | 'phinDrip' | 'bell' | 'carEngine' | 'carDoor' | 'ding' | 'chime' | 'thunder';

/** C major pentatonic, two octaves (C4 D4 E4 G4 A4 C5 D5 E5 G5 A5), in Hz. */
export const PENTATONIC_HZ = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0] as const;
/** Melody of the music loop: indices into PENTATONIC_HZ, -1 is a rest. Eight bars of four beats, deliberately simple. */
export const MUSIC_MELODY = [
  2, -1, 4, 3, 2, -1, 1, -1,
  0, 1, 2, -1, 3, -1, -1, -1,
  4, -1, 5, 4, 3, -1, 2, -1,
  1, -1, 2, 1, 0, -1, -1, -1,
] as const;
/** Bass root per bar (indices into PENTATONIC_HZ, one octave down is applied when played). */
export const MUSIC_BASS = [0, 3, 0, 3] as const;
export const MUSIC_BPM = 72;

/** Frequency of a pentatonic degree (index into PENTATONIC_HZ). */
export const noteHz = (i: number): number => PENTATONIC_HZ[i] ?? PENTATONIC_HZ[0];

export interface SoundStats {
  state: 'none' | AudioContextState;
  muted: boolean;
  volume: number;
  ambience: boolean;
  played: Record<string, number>;
}

type AudioCtx = typeof AudioContext;

class SoundService {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfx: GainNode | null = null;
  private muted = true;
  private volume = 0.6;
  private ambience = false;
  private bedGain: GainNode | null = null;
  private cricketGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private bedSources: AudioScheduledSourceNode[] = [];
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private passTimer: ReturnType<typeof setTimeout> | null = null;
  private nextBeatAt = 0;
  private beat = 0;
  private night = 0;
  private played: Record<string, number> = {};
  private noise: AudioBuffer | null = null;

  // ------------------------------------------------------------------ state
  public setMuted(muted: boolean) {
    this.muted = muted;
    this.applyGain();
    if (muted) this.ctx?.suspend().catch(() => undefined);
    else if (this.ctx) this.ctx.resume().catch(() => undefined);
  }

  public isMuted(): boolean {
    return this.muted;
  }

  /** 0 to 1. */
  public setVolume(volume: number) {
    this.volume = Math.min(1, Math.max(0, Number.isFinite(volume) ? volume : 0.6));
    this.applyGain();
  }

  public getVolume(): number {
    return this.volume;
  }

  public stats(): SoundStats {
    return { state: this.ctx ? this.ctx.state : 'none', muted: this.muted, volume: this.volume, ambience: this.ambience, played: { ...this.played } };
  }

  private applyGain() {
    if (!this.master || !this.ctx) return;
    this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
  }

  /** Creates the audio graph; returns null while muted, without Web Audio, or before a user gesture allowed it. */
  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const Ctor: AudioCtx | undefined = window.AudioContext || (window as unknown as { webkitAudioContext?: AudioCtx }).webkitAudioContext;
    if (!Ctor) return null;
    if (!this.ctx) {
      try {
        this.ctx = new Ctor();
      } catch {
        return null;
      }
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      const comp = this.ctx.createDynamicsCompressor();
      this.master.connect(comp);
      comp.connect(this.ctx.destination);
      this.sfx = this.ctx.createGain();
      this.sfx.gain.value = 1;
      this.sfx.connect(this.master);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => undefined);
    return this.ctx;
  }

  public unlock() {
    this.getContext();
  }

  private count(name: string) {
    this.played[name] = (this.played[name] ?? 0) + 1;
  }

  private out(): AudioNode {
    return this.sfx!;
  }

  private noiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noise) return this.noise;
    const len = Math.floor(ctx.sampleRate * 2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02; // brown noise: soft, low rumble
      d[i] = last * 3.5;
    }
    // make the loop seamless
    const fade = 512;
    for (let i = 0; i < fade; i++) {
      const k = i / fade;
      d[len - fade + i] = d[len - fade + i] * (1 - k) + d[i] * k;
    }
    this.noise = buf;
    return buf;
  }

  private tone(ctx: AudioContext, o: { type?: OscillatorType; freq: number; at: number; attack?: number; dur: number; gain: number; endFreq?: number; dest?: AudioNode }) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(o.freq, o.at);
    if (o.endFreq) osc.frequency.exponentialRampToValueAtTime(o.endFreq, o.at + o.dur);
    g.gain.setValueAtTime(0.0001, o.at);
    g.gain.exponentialRampToValueAtTime(o.gain, o.at + (o.attack ?? 0.012));
    g.gain.exponentialRampToValueAtTime(0.0001, o.at + o.dur);
    osc.connect(g);
    g.connect(o.dest ?? this.out());
    osc.start(o.at);
    osc.stop(o.at + o.dur + 0.03);
  }

  private burst(ctx: AudioContext, o: { at: number; dur: number; gain: number; freq: number; q: number; type?: BiquadFilterType; endFreq?: number }) {
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(ctx);
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = o.type ?? 'bandpass';
    f.frequency.setValueAtTime(o.freq, o.at);
    if (o.endFreq) f.frequency.exponentialRampToValueAtTime(o.endFreq, o.at + o.dur);
    f.Q.value = o.q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, o.at);
    g.gain.exponentialRampToValueAtTime(o.gain, o.at + Math.min(0.02, o.dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, o.at + o.dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.out());
    src.start(o.at, Math.random() * 1.5);
    src.stop(o.at + o.dur + 0.05);
  }

  // ------------------------------------------------------------------ cues
  /** Soft cash-register / payment chime */
  public playDing() {
    const ctx = this.getContext();
    if (!ctx) return;
    this.count('ding');
    const now = ctx.currentTime;
    [1046.5, 1318.5].forEach((freq, idx) => this.tone(ctx, { freq, at: now + idx * 0.065, attack: 0.015, dur: 0.35, gain: 0.08 }));
  }

  /** Gentle tap chime for QR scan, tabs, or mailbox Easter egg */
  public playTapChime() {
    const ctx = this.getContext();
    if (!ctx) return;
    this.count('tap');
    const now = ctx.currentTime;
    this.tone(ctx, { type: 'triangle', freq: 784, endFreq: 987.77, at: now, attack: 0.015, dur: 0.22, gain: 0.06 });
  }

  /** Claypot / grill sizzle: filtered noise that crackles for a moment. `intensity` 0 to 1. */
  public playSizzle(intensity = 0.6) {
    const ctx = this.getContext();
    if (!ctx) return;
    this.count('sizzle');
    const now = ctx.currentTime;
    const dur = 0.45 + intensity * 0.9;
    this.burst(ctx, { at: now, dur, gain: 0.05 + 0.05 * intensity, freq: 3400, endFreq: 2400, q: 1.1 });
    for (let i = 0; i < 4; i++) this.burst(ctx, { at: now + 0.05 + Math.random() * dur * 0.8, dur: 0.05, gain: 0.05, freq: 5200 + Math.random() * 1800, q: 6 });
  }

  /** Metal lid on clay: two bright inharmonic partials with a short tick. */
  public playLidClink() {
    const ctx = this.getContext();
    if (!ctx) return;
    this.count('lidClink');
    const now = ctx.currentTime;
    this.tone(ctx, { freq: 2240, at: now, attack: 0.003, dur: 0.38, gain: 0.06 });
    this.tone(ctx, { freq: 3380, at: now + 0.01, attack: 0.003, dur: 0.26, gain: 0.04 });
    this.tone(ctx, { freq: 1480, at: now + 0.09, attack: 0.003, dur: 0.3, gain: 0.035 });
    this.burst(ctx, { at: now, dur: 0.04, gain: 0.05, freq: 4800, q: 3 });
  }

  /** Phin filter coffee: a few soft drops falling into a glass. */
  public playPhinDrip() {
    const ctx = this.getContext();
    if (!ctx) return;
    this.count('phinDrip');
    const now = ctx.currentTime;
    [0, 0.34, 0.62, 1.05].forEach((dt, i) => this.tone(ctx, { freq: 780 - i * 40, endFreq: 360 - i * 20, at: now + dt, attack: 0.006, dur: 0.11, gain: 0.07 }));
  }

  /** Service bell: a bright bell with a long ring. */
  public playBell() {
    const ctx = this.getContext();
    if (!ctx) return;
    this.count('bell');
    const now = ctx.currentTime;
    [[1568, 0.07, 1.3], [2352, 0.045, 0.9], [3136, 0.03, 0.6], [4180, 0.015, 0.35]].forEach(([freq, gain, dur]) => this.tone(ctx, { freq, at: now, attack: 0.004, dur, gain }));
  }

  /** A car pulling away or arriving: a low, rising engine note with road hiss. */
  public playCarEngine() {
    const ctx = this.getContext();
    if (!ctx) return;
    this.count('carEngine');
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(52, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 1.1);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(180, now);
    lp.frequency.exponentialRampToValueAtTime(360, now + 1.1);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.07, now + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.out());
    osc.start(now);
    osc.stop(now + 1.5);
    this.burst(ctx, { at: now, dur: 1.2, gain: 0.018, freq: 900, q: 0.6, type: 'lowpass' });
  }

  /** Car door: a short dull thunk. */
  public playCarDoor() {
    const ctx = this.getContext();
    if (!ctx) return;
    this.count('carDoor');
    const now = ctx.currentTime;
    this.tone(ctx, { freq: 150, endFreq: 62, at: now, attack: 0.004, dur: 0.16, gain: 0.12 });
    this.burst(ctx, { at: now, dur: 0.07, gain: 0.07, freq: 900, q: 0.8, type: 'lowpass' });
    this.tone(ctx, { freq: 1900, at: now + 0.09, attack: 0.002, dur: 0.05, gain: 0.02 });
  }

  /** Warm three-note chime when opening the heartfelt letter */
  public playLetterChime() {
    const ctx = this.getContext();
    if (!ctx) return;
    this.count('letter');
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => this.tone(ctx, { freq, at: now + idx * 0.09, attack: 0.02, dur: 0.55, gain: 0.055 }));
  }

  /** One of the named cues (used by the Mini Phoenix event mapping). */
  public play(cue: Cue) {
    switch (cue) {
      case 'sizzle': return this.playSizzle();
      case 'lidClink': return this.playLidClink();
      case 'phinDrip': return this.playPhinDrip();
      case 'bell': return this.playBell();
      case 'carEngine': return this.playCarEngine();
      case 'carDoor': return this.playCarDoor();
      case 'ding': return this.playDing();
      case 'chime': return this.playTapChime();
      case 'thunder': return this.playThunder();
    }
  }

  // ------------------------------------------------------------------ ambience: street bed, crickets, music loop
  /** Night amount 0 to 1: the street bed thins out and crickets come in. */
  public setNight(amount: number) {
    this.night = Math.min(1, Math.max(0, amount));
    if (this.ctx && this.bedGain && this.cricketGain) {
      this.bedGain.gain.setTargetAtTime(0.1 * (1 - 0.55 * this.night), this.ctx.currentTime, 0.5);
      this.cricketGain.gain.setTargetAtTime(0.012 * this.night, this.ctx.currentTime, 0.5);
    }
  }

  public isAmbienceOn(): boolean {
    return this.ambience;
  }

  /** Starts the street bed and the music loop (after a user gesture, while not muted). */
  public startAmbience() {
    const ctx = this.getContext();
    if (!ctx || this.ambience) return;
    this.ambience = true;
    // street bed: low brown-noise rumble with a slow breathing filter
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(ctx);
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.07;
    lfoGain.gain.value = 160;
    lfo.connect(lfoGain);
    lfoGain.connect(lp.frequency);
    this.bedGain = ctx.createGain();
    this.bedGain.gain.value = 0.1 * (1 - 0.55 * this.night);
    src.connect(lp);
    lp.connect(this.bedGain);
    this.bedGain.connect(this.master!);
    src.start();
    lfo.start();
    // crickets: a pulsing high tone, only audible at night
    const cricket = ctx.createOscillator();
    cricket.frequency.value = 4300;
    const pulse = ctx.createGain();
    pulse.gain.value = 0;
    const pulseLfo = ctx.createOscillator();
    pulseLfo.frequency.value = 9;
    const pulseDepth = ctx.createGain();
    pulseDepth.gain.value = 0.5;
    pulseLfo.connect(pulseDepth);
    pulseDepth.connect(pulse.gain);
    this.cricketGain = ctx.createGain();
    this.cricketGain.gain.value = 0.012 * this.night;
    cricket.connect(pulse);
    pulse.connect(this.cricketGain);
    this.cricketGain.connect(this.master!);
    cricket.start();
    pulseLfo.start();
    this.bedSources = [src, lfo, cricket, pulseLfo];
    this.applyWeatherBed();
    // music: soft plucks through a small echo
    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = 0.55;
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 60 / MUSIC_BPM * 0.75;
    const fb = ctx.createGain();
    fb.gain.value = 0.3;
    delay.connect(fb);
    fb.connect(delay);
    this.musicGain.connect(this.master!);
    this.musicGain.connect(delay);
    delay.connect(this.master!);
    this.beat = 0;
    this.nextBeatAt = ctx.currentTime + 0.4;
    const spb = 60 / MUSIC_BPM / 2; // eighth notes
    this.musicTimer = setInterval(() => {
      const c = this.ctx;
      if (!c || !this.musicGain) return;
      while (this.nextBeatAt < c.currentTime + 0.6) {
        const idx = MUSIC_MELODY[this.beat % MUSIC_MELODY.length];
        if (idx >= 0) this.tone(c, { type: 'triangle', freq: noteHz(idx), at: this.nextBeatAt, attack: 0.012, dur: 1.1, gain: 0.05, dest: this.musicGain });
        if (this.beat % 8 === 0) {
          const bar = Math.floor(this.beat / 8) % MUSIC_BASS.length;
          this.tone(c, { freq: noteHz(MUSIC_BASS[bar] ?? 0) / 2, at: this.nextBeatAt, attack: 0.03, dur: 2.2, gain: 0.06, dest: this.musicGain });
        }
        this.beat += 1;
        this.nextBeatAt += spb;
      }
    }, 200);
    this.schedulePass();
  }

  private schedulePass() {
    if (this.passTimer) clearTimeout(this.passTimer);
    this.passTimer = setTimeout(() => {
      const ctx = this.ctx;
      if (ctx && this.ambience && !this.muted) {
        // a car passing in the distance
        const now = ctx.currentTime;
        this.burst(ctx, { at: now, dur: 3.2, gain: 0.03, freq: 300, endFreq: 900, q: 0.7 });
        this.count('pass');
      }
      if (this.ambience) this.schedulePass();
    }, 9000 + Math.random() * 9000);
  }

  // ------------------------------------------------------------------ weather beds and thunder (v6.1 6), all synthesised
  private weatherBed = { rain: 0, wind: 0, dust: 0, heat: 0 };
  private weatherGains: { rain: GainNode; wind: GainNode; dust: GainNode; heat: GainNode } | null = null;

  /** Sets the weather beds (0..1 each). Silent until the first tap; they follow the master volume and the mute. */
  public setWeatherBed(bed: { rain: number; wind: number; dust: number; heat: number }) {
    this.weatherBed = bed;
    this.applyWeatherBed();
  }

  private applyWeatherBed() {
    const ctx = this.ctx;
    if (!ctx || !this.ambience) return;
    if (!this.weatherGains) {
      const mk = (type: BiquadFilterType, freq: number, q: number) => {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer(ctx);
        src.loop = true;
        const f = ctx.createBiquadFilter();
        f.type = type;
        f.frequency.value = freq;
        f.Q.value = q;
        const g = ctx.createGain();
        g.gain.value = 0;
        src.connect(f);
        f.connect(g);
        g.connect(this.master!);
        src.start();
        this.bedSources.push(src);
        return g;
      };
      this.weatherGains = {
        rain: mk('bandpass', 3200, 0.5),
        wind: mk('lowpass', 420, 0.7),
        dust: mk('bandpass', 1100, 0.6),
        heat: mk('lowpass', 160, 1.2),
      };
    }
    const b = this.weatherBed;
    const g = this.weatherGains;
    const t = ctx.currentTime;
    g.rain.gain.setTargetAtTime(0.09 * b.rain, t, 0.8);
    g.wind.gain.setTargetAtTime(0.12 * b.wind, t, 0.8);
    g.dust.gain.setTargetAtTime(0.07 * b.dust, t, 0.8);
    g.heat.gain.setTargetAtTime(0.03 * b.heat, t, 0.8);
  }

  private playThunder() {
    const ctx = this.getContext();
    if (!ctx || this.muted) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(380, ctx.currentTime + 0.35);
    lp.frequency.exponentialRampToValueAtTime(70, ctx.currentTime + 2.6);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, ctx.currentTime);
    g.gain.linearRampToValueAtTime(0.32, ctx.currentTime + 0.5); // the sound arrives after the light
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 2.8);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.master!);
    src.start(ctx.currentTime + 0.35, Math.random() * 0.5);
    src.stop(ctx.currentTime + 3);
  }

  public stopAmbience() {
    if (!this.ambience) return;
    this.ambience = false;
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
    if (this.passTimer) clearTimeout(this.passTimer);
    this.passTimer = null;
    for (const s of this.bedSources) {
      try {
        s.stop();
      } catch {
        /* already stopped */
      }
    }
    this.bedSources = [];
    this.bedGain?.disconnect();
    this.cricketGain?.disconnect();
    this.musicGain?.disconnect();
    this.bedGain = this.cricketGain = this.musicGain = null;
    this.weatherGains = null;
  }

  /** Stops everything and releases the audio context (unmount). */
  public dispose() {
    this.stopAmbience();
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
    this.master = null;
    this.sfx = null;
  }
}

export const soundService = new SoundService();
