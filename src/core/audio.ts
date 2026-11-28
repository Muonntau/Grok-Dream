const BASE = [98, 123.47, 146.83, 196, 246.94];

export class Choir {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private oscs: OscillatorNode[] = [];
  private stopped = false;

  get alive() {
    return this.ctx !== null;
  }

  start() {
    if (this.ctx) {
      void this.ctx.resume().catch(() => undefined);
      return;
    }
    const Ctor = window.AudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    const master = ctx.createGain();
    master.gain.value = 0.0001;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 720;
    filter.Q.value = 0.55;
    filter.connect(master);
    master.connect(ctx.destination);
    BASE.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      const gain = ctx.createGain();
      gain.gain.value = i === 0 ? 0.22 : 0.12;
      osc.connect(gain);
      gain.connect(filter);
      osc.start();
      this.oscs.push(osc);
    });
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 90;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();
    this.oscs.push(lfo);
    master.gain.exponentialRampToValueAtTime(0.09, ctx.currentTime + 0.8);
    this.ctx = ctx;
    this.master = master;
    this.filter = filter;
    this.stopped = false;
    void ctx.resume().catch(() => undefined);
  }

  mood(fold: number, height: number) {
    if (!this.ctx || !this.filter) return;
    const t = this.ctx.currentTime;
    this.filter.frequency.setTargetAtTime(380 + height * 1600, t, 0.18);
    this.oscs.forEach((osc, i) => {
      if (i >= BASE.length) return;
      osc.frequency.setTargetAtTime(BASE[i] * (0.82 + fold * 0.4), t, 0.25);
    });
  }

  stop() {
    if (!this.ctx || !this.master || this.stopped) {
      this.ctx = null;
      return;
    }
    this.stopped = true;
    const ctx = this.ctx;
    const oscs = this.oscs;
    const now = ctx.currentTime;
    const current = Math.max(0.0001, this.master.gain.value);
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(current, now);
    this.master.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    window.setTimeout(() => {
      for (const osc of oscs) {
        try {
          osc.stop();
        } catch {
          /* already stopped */
        }
      }
      void ctx.close().catch(() => undefined);
    }, 240);
    this.ctx = null;
    this.master = null;
    this.filter = null;
    this.oscs = [];
  }
}
