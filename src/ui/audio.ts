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
function tone(freqs: number[], dur = 0.09) {
  if (!soundOn) return;
  try {
    ctx ??= new AudioContext();
    let t = ctx.currentTime;
    for (const f of freqs) {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02);
      t += dur * 0.9;
    }
  } catch { /* audio not available */ }
}
export const sound = {
  good: () => tone([660, 880]),
  soft: () => tone([440, 392], 0.12), // a gentle "not yet", not a buzzer
  done: () => tone([523, 659, 784, 1047], 0.1),
};
