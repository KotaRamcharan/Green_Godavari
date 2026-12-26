// Adaptive voice recorder optimized for Telugu, English & mixed speech.
// Captures clean mono audio, adapts to room noise floor, auto-stops after silence,
// and resamples to 16 kHz 16-bit PCM WAV (with safe raw-blob fallback).

export interface RecordedAudio {
  data: string; // base64 (no data URL prefix)
  mimeType: string;
  durationMs: number;
}

export interface RecorderCallbacks {
  onLevel: (level: number, speaking: boolean) => void;
  onElapsed: (seconds: number) => void;
  onFinish: (audio: RecordedAudio | null, reason: 'speech' | 'silence' | 'cancel' | 'error') => void;
}

export interface RecorderHandle {
  stop: (discard?: boolean) => void;
}

const TARGET_SAMPLE_RATE = 16000;
const SILENCE_AFTER_SPEECH_MS = 2200;
const NO_SPEECH_TIMEOUT_MS = 10000;
const MAX_RECORDING_MS = 60000;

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
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...Array.from(bytes.subarray(i, i + chunkSize)));
  }
  return btoa(binary);
}

function encodeWav16k(pcm: Float32Array): string {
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

  // Soft peak normalization so quiet speakers come through crystal-clear
  let peak = 0;
  for (let i = 0; i < pcm.length; i++) {
    const abs = Math.abs(pcm[i]);
    if (abs > peak) peak = abs;
  }
  const gain = peak > 0.005 && peak < 0.7 ? Math.min(3.5, 0.85 / peak) : 1;

  for (let i = 0; i < pcm.length; i++) {
    const sample = Math.max(-1, Math.min(1, pcm[i] * gain));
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
    source.connect(offline.destination);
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
  const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
  const chunks: Blob[] = [];

  const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
  const ctx: AudioContext | null = AudioCtx ? new AudioCtx() : null;
  if (ctx && ctx.state === 'suspended') {
    await ctx.resume().catch(() => {});
  }

  let analyser: AnalyserNode | null = null;
  let sampleBuf: Float32Array<ArrayBuffer> | null = null;
  if (ctx) {
    analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(analyser);
    sampleBuf = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
  }

  const startedAt = performance.now();
  let stopped = false;
  let discarded = false;
  let spoke = false;
  let lastSpeechAt = 0;
  let noiseFloor = 0.008;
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
    callbacks.onLevel(0, false);
  };

  const stop = (cancel = false) => {
    if (stopped) return;
    stopped = true;
    discarded = cancel;
    // If user manually stopped after talking >350ms, always attempt transcription
    if (!cancel && performance.now() - startedAt > 350) {
      spoke = true;
    }
    if (recorder.state !== 'inactive') {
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

    // Adaptive ambient noise floor: calibrate smoothly during quiet moments
    if (!spoke || rms < noiseFloor * 1.8) {
      noiseFloor = Math.max(0.002, noiseFloor * 0.92 + rms * 0.08);
    }

    const speechThreshold = Math.max(0.0085, noiseFloor * 2.8);
    const currentlySpeaking = rms > speechThreshold;

    if (currentlySpeaking) {
      spoke = true;
      lastSpeechAt = now;
    }

    const normalized = Math.min(1, Math.max(0, (rms - noiseFloor * 0.8) / Math.max(0.05, speechThreshold * 4.5)));
    callbacks.onLevel(normalized, spoke);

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
    if (!spoke || rawBlob.size < 800) {
      callbacks.onFinish(null, 'silence');
      return;
    }

    try {
      // Preferred: crisp 16 kHz mono normalized PCM WAV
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

  recorder.start(200);
  if (analyser) rafId = requestAnimationFrame(monitor);

  return { stop };
}
