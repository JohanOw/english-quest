// Speech synthesis (listening) and tiny sounds made with WebAudio: no audio files to download.
let rate = 0.95;
let soundOn = true;
export function configureAudio(o: { rate: number; sound: boolean }) { rate = o.rate; soundOn = o.sound; }

export const canSpeak = () => 'speechSynthesis' in window;
function voice(): SpeechSynthesisVoice | undefined {
  const vs = speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'));
  return vs.find((v) => v.lang === 'en-GB') ?? vs.find((v) => v.lang === 'en-US') ?? vs[0];
}
export function speak(text: string, slower = false): void {
  if (!canSpeak()) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const v = voice();
  if (v) u.voice = v;
  u.lang = v?.lang ?? 'en-GB';
  u.rate = slower ? rate * 0.8 : rate;
  speechSynthesis.speak(u);
}
export const stopSpeaking = () => canSpeak() && speechSynthesis.cancel();

let ctx: AudioContext | null = null;
interface Note { f: number; at: number; dur: number; type?: OscillatorType; vol?: number; to?: number }
/** Plays notes (start offset and length in seconds). Respects the sound setting; silent when audio is unavailable. */
function play(notes: Note[]) {
  if (!soundOn) return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    const t0 = ctx.currentTime;
    for (const n of notes) {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      const t = t0 + n.at; const vol = n.vol ?? 0.12;
      o.type = n.type ?? 'sine'; o.frequency.setValueAtTime(n.f, t);
      if (n.to) o.frequency.exponentialRampToValueAtTime(n.to, t + n.dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + n.dur);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + n.dur + 0.03);
    }
  } catch { /* audio not available */ }
}
const run = (freqs: number[], step: number, dur: number, type: OscillatorType = 'sine', vol = 0.12): Note[] => freqs.map((f, i) => ({ f, at: i * step, dur, type, vol }));
export const sound = {
  /** Bright, quick rising arpeggio with a high sparkle on top. */
  good: () => play([...run([784, 988, 1319], 0.065, 0.16, 'triangle', 0.13), { f: 2637, at: 0.2, dur: 0.14, vol: 0.04 }]),
  /** Short low soft buzz, not a harsh alarm. */
  soft: () => play([{ f: 130, to: 110, at: 0, dur: 0.18, type: 'sawtooth', vol: 0.05 }]),
  done: () => play(run([523, 659, 784, 1047], 0.09, 0.1)),
  /** Pip: a tiny two-part meow (rise then fall). */
  meow: () => play([{ f: 620, to: 900, at: 0, dur: 0.12, type: 'triangle', vol: 0.07 }, { f: 900, to: 560, at: 0.11, dur: 0.2, type: 'triangle', vol: 0.06 }]),
};
