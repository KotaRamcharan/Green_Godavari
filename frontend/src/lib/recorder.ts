// Adaptive voice recorder optimized for Telugu, English & mixed speech.
// Applies voice-band filtering, noise-robust VAD, soft-limited RMS normalization,
// gentle dead-air trimming, and 16 kHz mono 16-bit PCM WAV output (with safe fallback).

export interface RecordedAudio {
  data: string; // base64 (no data URL prefix)
  mimeType: string;
  durationMs: number;
}

export interface RecorderCallbacks {
  onLevel: (level: number, speaking: boolean, heardSpeech?: boolean) => void;
  onElapsed: (seconds: number) => void;
  onFinish: (audio: RecordedAudio | null, reason: 'speech' | 'silence' | 'cancel' | 'error') => void;
}

export interface RecorderHandle {
  stop: (discard?: boolean) => void;
}

const TARGET_SAMPLE_RATE = 16000;
const SILENCE_AFTER_SPEECH_MS = 2800; // Gives breathing room for multi-item Telugu/English lists
const NO_SPEECH_TIMEOUT_MS = 12000;
const MAX_RECORDING_MS = 90000;
const MIN_SPEECH_FRAMES = 3; // ~50ms sustained energy rejects coughs/desk taps

function pickMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const m of candidates) {
    if (MediaRecorder.isTypeSupported(m)) return m;
  }
  return '';
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x2000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize) as unknown as number[]);
  }
  return btoa(binary);
}

/** Trim excessive leading/trailing silence while keeping a 400ms consonant pad. */
function trimDeadAir(pcm: Float32Array): Float32Array {
  const pad = Math.round(TARGET_SAMPLE_RATE * 0.4);
  const frameLen = Math.round(TARGET_SAMPLE_RATE * 0.02);
  let activePeak = 0;
  for (let i = 0; i < pcm.length; i += 4) {
    const a = Math.abs(pcm[i]);
    if (a > activePeak) activePeak = a;
  }
  const thresh = Math.max(0.008, Math.min(0.03, activePeak * 0.06));

  let start = 0;
  for (let i = 0; i < pcm.length; i += frameLen) {
    let max = 0;
    const end = Math.min(pcm.length, i + frameLen);
    for (let j = i; j < end; j++) {
      const a = Math.abs(pcm[j]);
      if (a > max) max = a;
    }
    if (max >= thresh) {
      start = Math.max(0, i - pad);
      break;
    }
  }

  let end = pcm.length;
  for (let i = pcm.length - frameLen; i >= start; i -= frameLen) {
    let max = 0;
    const stop = Math.min(pcm.length, i + frameLen);
    for (let j = Math.max(0, i); j < stop; j++) {
      const a = Math.abs(pcm[j]);
      if (a > max) max = a;
    }
    if (max >= thresh) {
      end = Math.min(pcm.length, stop + pad);
      break;
    }
  }

  if (end - start < TARGET_SAMPLE_RATE * 0.25) return pcm;
  return pcm.subarray(start, end);
}

function encodeWav16k(rawPcm: Float32Array): string {
  const pcm = trimDeadAir(rawPcm);
  const buffer = new ArrayBuffer(44 + pcm.length * 2);
  const view = new DataView(buffer);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcm.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // Linear PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, TARGET_SAMPLE_RATE, true);
  view.setUint32(28, TARGET_SAMPLE_RATE * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, pcm.length * 2, true);

  // Active-speech RMS normalization so quiet speakers are crystal clear
  // even when there is a single loud tap/pop in the clip.
  let activeSq = 0;
  let activeCount = 0;
  let allSq = 0;
  for (let i = 0; i < pcm.length; i++) {
    const s = pcm[i];
    const sq = s * s;
    allSq += sq;
    if (Math.abs(s) > 0.015) {
      activeSq += sq;
      activeCount++;
    }
  }
  const refRms = activeCount > 200
    ? Math.sqrt(activeSq / activeCount)
    : Math.sqrt(allSq / Math.max(1, pcm.length));
  const targetRms = 0.14;
  const gain = refRms > 0.004 ? Math.min(5.0, Math.max(1.0, targetRms / refRms)) : 1.0;

  for (let i = 0; i < pcm.length; i++) {
    let sample = pcm[i] * gain;
    // Soft limiter above 0.85 prevents harsh clipping on loud syllables/pops
    const abs = Math.abs(sample);
    if (abs > 0.85) {
      sample = Math.sign(sample) * (0.85 + 0.13 * Math.tanh((abs - 0.85) / 0.25));
    }
    sample = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
  }

  return bytesToBase64(new Uint8Array(buffer));
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const out = String(reader.result || '');
      const idx = out.indexOf(',');
      resolve(idx >= 0 ? out.slice(idx + 1) : out);
    };
    reader.onerror = () => reject(new Error('Failed to read audio blob'));
    reader.readAsDataURL(blob);
  });
}

async function convertBlobToWav(blob: Blob): Promise<string> {
  const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioCtx) throw new Error('AudioContext unavailable');

  const decodeCtx = new AudioCtx();
  try {
    const arrayBuf = await blob.arrayBuffer();
    const decoded = await decodeCtx.decodeAudioData(arrayBuf.slice(0));
    const frameCount = Math.max(1, Math.ceil(decoded.duration * TARGET_SAMPLE_RATE));
    const offline = new OfflineAudioContext(1, frameCount, TARGET_SAMPLE_RATE);

    const source = offline.createBufferSource();
    source.buffer = decoded;

    // Voice-band filter: removes fan/engine rumble (<85 Hz) and high hiss (>7.8 kHz)
    const highpass = offline.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 85;
    highpass.Q.value = 0.707;

    const lowpass = offline.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 7800;
    lowpass.Q.value = 0.707;

    source.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(offline.destination);
    source.start(0);

    const rendered = await offline.startRendering();
    return encodeWav16k(rendered.getChannelData(0));
  } finally {
    await decodeCtx.close().catch(() => {});
  }
}

export async function startVoiceRecording(callbacks: RecorderCallbacks): Promise<RecorderHandle> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });

  const mimeType = pickMimeType();
  let recorder: MediaRecorder;
  let ctx: AudioContext | null = null;
  try {
    recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    ctx = AudioCtx ? new AudioCtx() : null;
    if (ctx && ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }
  } catch (err) {
    stream.getTracks().forEach((t) => t.stop());
    if (ctx) ctx.close().catch(() => {});
    throw err;
  }
  const chunks: Blob[] = [];

  let analyser: AnalyserNode | null = null;
  let sampleBuf: Float32Array<ArrayBuffer> | null = null;
  if (ctx) {
    // Filter the VAD analyser path so low rumble doesn't inflate the noise floor
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 95;
    analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(hp);
    hp.connect(analyser);
    sampleBuf = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
  }

  const startedAt = performance.now();
  let stopped = false;
  let discarded = false;
  let spoke = false;
  let consecutiveSpeech = 0;
  let lastSpeechAt = 0;
  let noiseFloor = 0.006;
  let finished = false;
  let rafId = 0;

  const elapsedTimer = window.setInterval(() => {
    callbacks.onElapsed(Math.floor((performance.now() - startedAt) / 1000));
  }, 1000);

  const cleanup = () => {
    if (rafId) cancelAnimationFrame(rafId);
    window.clearInterval(elapsedTimer);
    stream.getTracks().forEach((t) => t.stop());
    if (ctx) ctx.close().catch(() => {});
    callbacks.onLevel(0, false, false);
  };

  const stop = (cancel = false) => {
    if (stopped) return;
    stopped = true;
    discarded = cancel;
    // If user manually stopped after talking >300ms, always attempt transcription
    if (!cancel && performance.now() - startedAt > 300) {
      spoke = true;
    }
    if (recorder.state === 'recording') {
      try { recorder.requestData(); } catch { /* ignore */ }
      recorder.stop();
    } else if (recorder.state !== 'inactive') {
      recorder.stop();
    } else if (!finished) {
      finished = true;
      cleanup();
      callbacks.onFinish(null, cancel ? 'cancel' : 'silence');
    }
  };

  const monitor = () => {
    if (stopped || !analyser || !sampleBuf) return;
    analyser.getFloatTimeDomainData(sampleBuf);
    let sum = 0;
    for (let i = 0; i < sampleBuf.length; i++) sum += sampleBuf[i] * sampleBuf[i];
    const rms = Math.sqrt(sum / sampleBuf.length);
    const now = performance.now();
    const elapsed = now - startedAt;

    // Clamped adaptive noise floor — works in quiet rooms and noisy shops/kitchens
    if (!spoke || rms < Math.max(0.02, noiseFloor * 1.9)) {
      noiseFloor = Math.min(0.035, Math.max(0.0015, noiseFloor * 0.93 + rms * 0.07));
    }

    const speechThreshold = Math.max(0.0055, Math.min(0.075, noiseFloor * 2.5 + 0.003));
    const currentlySpeaking = rms > speechThreshold;

    if (currentlySpeaking) {
      consecutiveSpeech++;
      if (consecutiveSpeech >= MIN_SPEECH_FRAMES) {
        spoke = true;
      }
      if (spoke) lastSpeechAt = now;
    } else {
      consecutiveSpeech = 0;
    }

    const normalized = Math.min(1, Math.max(0, (rms - noiseFloor * 0.6) / Math.max(0.04, speechThreshold * 4.2)));
    callbacks.onLevel(normalized, currentlySpeaking, spoke);

    if (spoke && lastSpeechAt > 0 && now - lastSpeechAt > SILENCE_AFTER_SPEECH_MS) {
      stop(false);
      return;
    }
    if (!spoke && elapsed > NO_SPEECH_TIMEOUT_MS) {
      stop(false);
      return;
    }
    if (elapsed > MAX_RECORDING_MS) {
      stop(false);
      return;
    }

    rafId = requestAnimationFrame(monitor);
  };

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  recorder.onstop = async () => {
    if (finished) return;
    finished = true;
    const durationMs = Math.round(performance.now() - startedAt);
    const usedMime = recorder.mimeType || mimeType || 'audio/webm';
    const rawBlob = new Blob(chunks, { type: usedMime });
    cleanup();

    if (discarded) {
      callbacks.onFinish(null, 'cancel');
      return;
    }
    if (!spoke || rawBlob.size < 600) {
      callbacks.onFinish(null, 'silence');
      return;
    }

    try {
      // Preferred: voice-band filtered, trimmed, RMS-normalized 16 kHz mono WAV
      const wavBase64 = await convertBlobToWav(rawBlob);
      callbacks.onFinish({ data: wavBase64, mimeType: 'audio/wav', durationMs }, 'speech');
    } catch {
      // Fallback: never drop user speech if decodeAudioData fails on a quirky device
      try {
        const rawBase64 = await blobToBase64(rawBlob);
        callbacks.onFinish({ data: rawBase64, mimeType: usedMime.split(';')[0].trim() || 'audio/webm', durationMs }, 'speech');
      } catch {
        callbacks.onFinish(null, 'error');
      }
    }
  };

  recorder.start(150);
  if (analyser) rafId = requestAnimationFrame(monitor);

  return { stop };
}
