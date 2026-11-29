// Web Audio synthesizer matching Pyxel PSG specs

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return audioCtx;
}

const NOTE_FREQS: Record<string, number> = {
  'c-1': 8.18, 'c#-1': 8.66, 'd-1': 9.18, 'd#-1': 9.72, 'e-1': 10.30, 'f-1': 10.91, 'f#-1': 11.56, 'g-1': 12.25, 'g#-1': 12.98, 'a-1': 13.75, 'a#-1': 14.57, 'b-1': 15.43,
  'c0': 16.35, 'c#0': 17.32, 'd0': 18.35, 'd#0': 19.45, 'e0': 20.60, 'f0': 21.83, 'f#0': 23.12, 'g0': 24.50, 'g#0': 25.96, 'a0': 27.50, 'a#0': 29.14, 'b0': 30.87,
  'c1': 32.70, 'c#1': 34.65, 'd1': 36.71, 'd#1': 38.89, 'e1': 41.20, 'f1': 43.65, 'f#1': 46.25, 'g1': 49.00, 'g#1': 51.91, 'a1': 55.00, 'a#1': 58.27, 'b1': 61.74,
  'c2': 65.41, 'c#2': 69.30, 'd2': 73.42, 'd#2': 77.78, 'e2': 82.41, 'f2': 87.31, 'f#2': 92.50, 'g2': 98.00, 'g#2': 103.83, 'a2': 110.00, 'a#2': 116.54, 'b2': 123.47,
  'c3': 130.81, 'c#3': 138.59, 'd3': 146.83, 'd#3': 155.56, 'e3': 164.81, 'f3': 174.61, 'f#3': 185.00, 'g3': 196.00, 'g#3': 207.65, 'a3': 220.00, 'a#3': 233.08, 'b3': 246.94,
  'c4': 261.63, 'c#4': 277.18, 'd4': 293.66, 'd#4': 311.13, 'e4': 329.63, 'f4': 349.23, 'f#4': 369.99, 'g4': 392.00, 'g#4': 415.30, 'a4': 440.00, 'a#4': 466.16, 'b4': 493.88,
  'c5': 523.25,
};

export function playWavBase64(base64: string): HTMLAudioElement {
  const audio = new Audio(`data:audio/wav;base64,${base64}`);
  audio.play().catch(err => console.warn("Audio playback error:", err));
  return audio;
}

export function playPyxelSoundLive(
  notesStr: string,
  tonesStr: string,
  volumesStr: string,
  effectsStr: string,
  speed: number
) {
  const ctx = getAudioContext();
  const notes = notesStr.trim().split(/\s+/).filter(Boolean);
  const tones = tonesStr.trim().split(/\s+/).filter(Boolean);
  const volumes = volumesStr.trim().split(/\s+/).filter(Boolean);
  const effects = effectsStr.trim().split(/\s+/).filter(Boolean);

  if (notes.length === 0) return;

  const noteDuration = Math.max(0.02, (speed * (1 / 120)));
  const startTime = ctx.currentTime + 0.01;

  for (let i = 0; i < notes.length; i++) {
    const note = notes[i].toLowerCase();
    const tone = (tones[i % tones.length] || 's').toLowerCase();
    const volRaw = parseInt(volumes[i % volumes.length] || '7', 10);
    const effect = (effects[i % effects.length] || 'n').toLowerCase();

    if (note === 'r' || volRaw <= 0) continue;

    const freq = NOTE_FREQS[note] || 440;
    const noteStart = startTime + i * noteDuration;
    const noteEnd = noteStart + noteDuration;

    if (tone === 'n') {
      // Noise generator
      const bufferSize = ctx.sampleRate * noteDuration;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let j = 0; j < bufferSize; j++) {
        data[j] = Math.random() * 2 - 1;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const gain = ctx.createGain();
      const peakVol = (volRaw / 7) * 0.2;
      gain.gain.setValueAtTime(peakVol, noteStart);
      gain.gain.exponentialRampToValueAtTime(0.0001, noteEnd);

      noise.connect(gain);
      gain.connect(ctx.destination);
      noise.start(noteStart);
      noise.stop(noteEnd);
    } else {
      // Tone oscillator (square, triangle, pulse/sawtooth)
      const osc = ctx.createOscillator();
      if (tone === 's') osc.type = 'square';
      else if (tone === 't') osc.type = 'triangle';
      else osc.type = 'sawtooth';

      osc.frequency.setValueAtTime(freq, noteStart);

      if (effect === 's' && i < notes.length - 1) {
        const nextNote = notes[i + 1].toLowerCase();
        const nextFreq = NOTE_FREQS[nextNote] || freq;
        osc.frequency.linearRampToValueAtTime(nextFreq, noteEnd);
      } else if (effect === 'v') {
        const vibRate = 20;
        const vibDepth = freq * 0.05;
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.frequency.setValueAtTime(vibRate, noteStart);
        lfoGain.gain.setValueAtTime(vibDepth, noteStart);
        lfo.connect(osc.frequency);
        lfo.start(noteStart);
        lfo.stop(noteEnd);
      }

      const gain = ctx.createGain();
      const peakVol = (volRaw / 7) * 0.15;

      if (effect === 'f') {
        gain.gain.setValueAtTime(peakVol, noteStart);
        gain.gain.exponentialRampToValueAtTime(0.0001, noteEnd);
      } else {
        gain.gain.setValueAtTime(peakVol, noteStart);
        gain.gain.setValueAtTime(peakVol, noteEnd - 0.005);
        gain.gain.linearRampToValueAtTime(0.0001, noteEnd);
      }

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(noteStart);
      osc.stop(noteEnd);
    }
  }
}
