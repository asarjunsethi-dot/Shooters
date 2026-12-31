/** Wind, sea, birds, crickets and footsteps, all made on the spot. Starts on the first touch. */
import { clamp } from './util';
export class Sound {
  private ac?: AudioContext; private out?: GainNode; private noise?: AudioBuffer; private wind?: GainNode; private sea?: GainNode; private next = 2; on = true;
  start() {
    if (this.ac) { void this.ac.resume(); return; } try { this.ac = new AudioContext(); } catch { return; }
    const ac = this.ac; this.out = ac.createGain(); this.out.gain.value = this.on ? 0.8 : 0; this.out.connect(ac.destination); this.noise = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const bed = (f: number, q: number, sway: number) => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(), o = ac.createOscillator(), m = ac.createGain(); s.buffer = this.noise!; s.loop = true; b.type = 'lowpass'; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; o.frequency.value = sway; m.gain.value = f * 0.45; o.connect(m).connect(b.frequency); s.connect(b).connect(g).connect(this.out!); s.start(); o.start(); return g; }; this.wind = bed(420, 0.8, 0.09); this.sea = bed(700, 0.4, 0.14);
  }
  set(on: boolean) { this.on = on; if (this.ac) this.out!.gain.setTargetAtTime(on ? 0.8 : 0, this.ac.currentTime, 0.05); }
  hush(quiet: boolean) { if (this.ac) void (quiet ? this.ac.suspend() : this.ac.resume()); }
  private puff(v: number, len: number, f: number, type: BiquadFilterType = 'lowpass') { const ac = this.ac; if (!ac) return; const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime; s.buffer = this.noise!; b.type = type; b.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len); s.connect(b).connect(g).connect(this.out!); s.start(t, Math.random() * 2, len); }
  private tone(v: number, len: number, a: number, b: number, at = 0) { const ac = this.ac; if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at; o.type = 'sine'; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + len * 0.25); g.gain.linearRampToValueAtTime(0, t + len); o.connect(g).connect(this.out!); o.start(t); o.stop(t + len); }
  foot(hard: boolean, v: number) { this.puff(0.05 + v * 0.05, hard ? 0.07 : 0.11, hard ? 1500 : 520 + Math.random() * 200); }
  land(v: number) { this.puff(clamp(v / 22, 0.08, 0.5), 0.2, 320); }
  splash(v: number) { this.puff(clamp(v / 20, 0.08, 0.4), 0.5, 1700, 'bandpass'); }
  found() { [523, 659, 784, 1047].forEach((f, i) => this.tone(0.07, 0.7, f, f, i * 0.13)); }
  update(dt: number, height: number, coast: number, night: number) {
    if (!this.ac) return; const t = this.ac.currentTime; this.wind!.gain.setTargetAtTime(0.045 + clamp(height / 160) * 0.16, t, 0.6); this.sea!.gain.setTargetAtTime(coast * 0.13, t, 0.6); this.next -= dt; if (this.next > 0) return;
    if (night > 0.5) { for (let i = 0; i < 4; i++) this.tone(0.012, 0.045, 4300, 4250, i * 0.07); this.next = 0.8 + Math.random() * 1.6; } else { if (height < 95) { const f = 2100 + Math.random() * 1700, n = 2 + Math.floor(Math.random() * 4); for (let i = 0; i < n; i++) this.tone(0.022, 0.09, f, f * (0.75 + Math.random() * 0.6), i * 0.12); } this.next = 1.6 + Math.random() * 5; }
  }
}
