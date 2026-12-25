import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CheckCircle2, AlertCircle, Loader2, Mic, Send, Square, Trash2, Volume2, VolumeX, X } from 'lucide-react';
import api from '@/lib/api';

type SavedAction = { kind: string; status: 'saved' | 'skipped' | 'error'; summary: string };
type Turn = { role: 'user' | 'assistant'; content: string; actions?: SavedAction[] };
type MicMode = 'hd' | 'live';

const blobToBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const out = String(reader.result || '');
      const idx = out.indexOf(',');
      resolve(idx >= 0 ? out.slice(idx + 1) : out);
    };
    reader.onerror = () => reject(new Error('Failed to read audio'));
    reader.readAsDataURL(blob);
  });

const pickRecorderMime = () => {
  if (typeof MediaRecorder === 'undefined') return '';
  for (const m of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/ogg']) {
    if (MediaRecorder.isTypeSupported(m)) return m;
  }
  return '';
};

export default function VoiceAgent() {
  const qc = useQueryClient();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState('');
  const [lang, setLang] = useState<'te-IN' | 'en-IN'>('te-IN');
  const [micMode, setMicMode] = useState<MicMode>('hd');
  const [voiceOut, setVoiceOut] = useState(true);
  const [state, setState] = useState<'idle' | 'listening' | 'busy'>('idle');
  const [liveCaption, setLiveCaption] = useState('');
  const [level, setLevel] = useState(0);
  const [seconds, setSeconds] = useState(0);

  const turnsRef = useRef<HTMLDivElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const recRef = useRef<any>(null);
  const chunksRef = useRef<Blob[]>([]);
  const heardSpeechRef = useRef(false);
  const lastSoundRef = useRef(0);
  const cancelSendRef = useRef(false);
  const finalTextRef = useRef('');
  const silenceTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (turnsRef.current) turnsRef.current.scrollTop = turnsRef.current.scrollHeight;
  }, [turns, state, liveCaption]);

  useEffect(() => {
    return () => {
      cleanupAudio();
      if ('speechSynthesis' in window) speechSynthesis.cancel();
    };
  }, []);

  const cleanupAudio = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    if (silenceTimerRef.current) window.clearTimeout(silenceTimerRef.current);
    silenceTimerRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    recorderRef.current = null;
    recRef.current = null;
    setLevel(0);
    setSeconds(0);
  };

  const speak = (content: string) => {
    if (!voiceOut || !('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(content);
    u.lang = lang;
    const voices = speechSynthesis.getVoices();
    const match = voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()));
    if (match) u.voice = match;
    u.rate = 1.02;
    speechSynthesis.speak(u);
  };

  const addAssistantTurn = (reply: string, actions?: SavedAction[]) => {
    setTurns((t) => [...t, { role: 'assistant', content: reply, actions }]);
    speak(reply);
  };

  const sendToAgent = async (payload: { text?: string; audio?: { data: string; mimeType: string } }, userBubble: string) => {
    setText('');
    setLiveCaption('');
    setState('busy');
    const prior = turns.slice(-8).map((t) => ({ role: t.role, content: t.content.slice(0, 1500) }));
    setTurns((t) => [...t, { role: 'user', content: userBubble }]);
    try {
      const { data } = await api.post('/agent', { ...payload, lang, history: prior });
      addAssistantTurn(data.reply, Array.isArray(data.actions) ? data.actions : undefined);

      if (Array.isArray(data.mutatedQueries) && data.mutatedQueries.length) {
        data.mutatedQueries.forEach((key: string) => {
          qc.invalidateQueries({ queryKey: [key] });
        });
      }
      if (data.navigateTo) {
        navigate(data.navigateTo);
      }
    } catch (e: any) {
      const fallback = lang === 'en-IN' ? 'Could not reach assistant. Please try again.' : 'కనెక్షన్ లేదు. మళ్లీ ప్రయత్నించండి.';
      addAssistantTurn(e?.response?.data?.error ?? fallback);
    } finally {
      setState('idle');
    }
  };

  const stopRecording = (discard = false) => {
    cancelSendRef.current = discard;
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
      return;
    }
    if (recRef.current) {
      try {
        recRef.current.stop();
      } catch {
        // ignore
      }
      if (discard) {
        finalTextRef.current = '';
        setLiveCaption('');
        setState('idle');
      }
      cleanupAudio();
    }
  };

  const startLiveSpeech = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      addAssistantTurn(lang === 'en-IN' ? 'Live speech is not supported on this browser. Switch to HD Mic or type.' : 'ఈ బ్రౌజర్‌లో లైవ్ స్పీచ్ లేదు. HD Mic వాడండి లేదా టైప్ చేయండి.');
      return;
    }

    const rec = new SR();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 2;
    recRef.current = rec;
    finalTextRef.current = '';
    cancelSendRef.current = false;

    const scheduleAutoSend = () => {
      if (silenceTimerRef.current) window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = window.setTimeout(() => {
        if (recRef.current) {
          try { recRef.current.stop(); } catch { /* ignore */ }
        }
      }, 2800);
    };

    rec.onresult = (e: any) => {
      let interim = '';
      let finalStr = '';
      for (let i = 0; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finalStr += `${res[0].transcript} `;
        else interim += res[0].transcript;
      }
      finalTextRef.current = `${finalStr}${interim}`.trim();
      setLiveCaption(finalTextRef.current);
      scheduleAutoSend();
    };

    rec.onerror = (e: any) => {
      if (e.error === 'no-speech') return;
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        cancelSendRef.current = true;
        addAssistantTurn(lang === 'en-IN' ? 'Microphone access blocked. Allow mic permission in browser settings.' : 'మైక్ అనుమతి లేదు. బ్రౌజర్ సెట్టింగ్స్‌లో మైక్ ఆన్ చేయండి.');
      }
    };

    rec.onend = () => {
      const spoken = finalTextRef.current.trim();
      const cancelled = cancelSendRef.current;
      cleanupAudio();
      if (!cancelled && spoken) {
        void sendToAgent({ text: spoken.slice(0, 4000) }, spoken);
      } else {
        setLiveCaption('');
        setState('idle');
      }
    };

    setLiveCaption('');
    setState('listening');
    try {
      rec.start();
    } catch {
      cleanupAudio();
      setState('idle');
    }
  };

  const startHdMic = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      startLiveSpeech();
      return;
    }
    cancelSendRef.current = false;
    chunksRef.current = [];
    heardSpeechRef.current = false;
    lastSoundRef.current = Date.now();
    setLiveCaption('');
    setState('listening');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      const mimeType = pickRecorderMime();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        const usedMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: usedMime });
        const discarded = cancelSendRef.current;
        const heard = heardSpeechRef.current;
        cleanupAudio();
        if (discarded || blob.size < 1000) {
          setState('idle');
          return;
        }
        if (!heard && blob.size < 3500) {
          setState('idle');
          addAssistantTurn(lang === 'en-IN' ? 'Did not hear anything. Tap the mic and speak clearly.' : 'ఏమీ వినిపించలేదు. మైక్ నొక్కి స్పష్టంగా చెప్పండి.');
          return;
        }
        try {
          const data = await blobToBase64(blob);
          void sendToAgent(
            { audio: { data, mimeType: usedMime } },
            lang === 'en-IN' ? '🎤 Voice message' : '🎤 వాయిస్ సందేశం',
          );
        } catch {
          setState('idle');
        }
      };

      // Audio level meter + smart silence auto-submit (2.8s pause after user speaks)
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);
        const dataArr = new Uint8Array(analyser.frequencyBinCount);
        const startedAt = Date.now();

        const tick = () => {
          if (!recorderRef.current || recorderRef.current.state !== 'recording') return;
          analyser.getByteTimeDomainData(dataArr);
          let sum = 0;
          for (let i = 0; i < dataArr.length; i++) {
            const v = (dataArr[i] - 128) / 128;
            sum += v * v;
          }
          const rms = Math.sqrt(sum / dataArr.length);
          setLevel(Math.min(1, rms * 5.5));
          const now = Date.now();
          if (rms > 0.032) {
            heardSpeechRef.current = true;
            lastSoundRef.current = now;
          }
          // Auto-finish after 2.8s silence once user spoke, or max 90s clip for bulk entries
          if ((heardSpeechRef.current && now - lastSoundRef.current > 2800) || now - startedAt > 90_000) {
            stopRecording(false);
            return;
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      }

      timerRef.current = window.setInterval(() => setSeconds((s) => s + 1), 1000);
      recorder.start(250);
    } catch {
      cleanupAudio();
      setState('idle');
      addAssistantTurn(lang === 'en-IN' ? 'Microphone access blocked. Allow mic permission in browser settings.' : 'మైక్ అనుమతి లేదు. బ్రౌజర్ సెట్టింగ్స్‌లో మైక్ ఆన్ చేయండి.');
    }
  };

  const listen = () => {
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    if (state === 'busy') return;
    if (state === 'listening') {
      stopRecording(false);
      return;
    }
    if (micMode === 'hd') void startHdMic();
    else startLiveSpeech();
  };

  const wakeAndListen = () => {
    setOpen(true);
    listen();
  };

  const handleClose = () => {
    if (state === 'listening') stopRecording(true);
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    setOpen(false);
  };

  const handleTextSubmit = () => {
    const q = text.trim();
    if (!q || state === 'busy') return;
    if (state === 'listening') stopRecording(true);
    void sendToAgent({ text: q.slice(0, 4000) }, q);
  };

  if (!open) {
    return (
      <motion.button
        className="gg-mic"
        aria-label="Voice assistant"
        title="Tap to speak"
        whileTap={{ scale: 0.92 }}
        onClick={wakeAndListen}
      >
        <Mic size={24} />
      </motion.button>
    );
  }

  return (
    <motion.section
      className="gg-agent"
      initial={{ y: 60, opacity: 0, scale: 0.97 }}
      animate={{ y: 0, opacity: 1, scale: 1 }}
      transition={{ duration: 0.2 }}
    >
      <header className="gg-agent-head">
        <div className="gg-choice" style={{ gap: '0.3rem', padding: 0 }}>
          {([['te-IN', 'తెలుగు'], ['en-IN', 'English']] as const).map(([v, l]) => (
            <button key={v} type="button" aria-pressed={lang === v} onClick={() => setLang(v)} style={{ minHeight: 32, padding: '0.2rem 0.65rem', fontSize: '0.75rem' }}>
              {l}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setMicMode((m) => (m === 'hd' ? 'live' : 'hd'))}
            title={micMode === 'hd' ? 'HD Mic (best for Telugu + bulk speech)' : 'Live Text (browser captions)'}
            style={{ minHeight: 32, padding: '0.2rem 0.55rem', fontSize: '0.7rem' }}
          >
            {micMode === 'hd' ? 'HD Mic' : 'Live'}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm btn-icon"
            aria-label={voiceOut ? 'Mute replies' : 'Unmute replies'}
            onClick={() => {
              if (voiceOut && 'speechSynthesis' in window) speechSynthesis.cancel();
              setVoiceOut((v) => !v);
            }}
            style={{ minHeight: 32, width: 32, padding: 0 }}
          >
            {voiceOut ? <Volume2 size={14} /> : <VolumeX size={14} />}
          </button>
          {turns.length > 0 && (
            <button
              type="button"
              className="btn btn-ghost btn-sm btn-icon"
              aria-label="Clear conversation"
              onClick={() => setTurns([])}
              style={{ minHeight: 32, width: 32, padding: 0 }}
            >
              <Trash2 size={14} />
            </button>
          )}
          <button
            type="button"
            className="btn btn-outline btn-sm btn-icon"
            aria-label="Close"
            onClick={handleClose}
            style={{ minHeight: 32, width: 32, padding: 0 }}
          >
            <X size={15} />
          </button>
        </div>
      </header>

      <div className="gg-turns" ref={turnsRef} aria-live="polite">
        {!turns.length && (
          <p>
            {lang === 'en-IN'
              ? 'Listening automatically on tap. Try bulk entry: “Add 100 puri ₹5 to Hotel Grand Godavari and mark all staff present.”'
              : 'మైక్ నొక్కి వెంటనే చెప్పండి: “హోటల్ గ్రాండ్ గోదావరికి 100 పూరి 5 రూపాయలు, అందరు స్టాఫ్ ప్రెజెంట్ మార్క్ చెయ్యి.”'}
          </p>
        )}
        {turns.map((t, i) => (
          <div key={i} className="gg-turn-wrap" data-me={t.role === 'user'}>
            <p data-me={t.role === 'user'}>{t.content}</p>
            {t.actions && t.actions.length > 0 && (
              <div className="gg-actions-list">
                {t.actions.map((a, idx) => (
                  <div key={idx} className="gg-action-chip" data-status={a.status}>
                    {a.status === 'saved' ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
                    <span>{a.summary}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        {state === 'listening' && liveCaption && (
          <div className="gg-turn-wrap" data-me="true">
            <p data-me="true" style={{ opacity: 0.8 }}>{liveCaption}</p>
          </div>
        )}
        {state === 'busy' && (
          <p style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Loader2 size={14} className="animate-spin" />
            {lang === 'en-IN' ? 'Processing & saving…' : 'ప్రాసెస్ చేసి సేవ్ చేస్తున్నా…'}
          </p>
        )}
      </div>

      <div className="gg-voice-bar">
        {state === 'listening' ? (
          <>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => stopRecording(true)} style={{ minHeight: 38 }}>
              <X size={14} /> Cancel
            </button>
            <div className="gg-meter" aria-label="Listening level">
              {[0.55, 0.9, 1.15, 0.8, 0.6].map((m, i) => (
                <span key={i} style={{ height: `${Math.max(6, Math.round(6 + level * 26 * m))}px` }} />
              ))}
              <small>{`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`}</small>
            </div>
            <button type="button" className="gg-talk active" aria-label="Stop and send" onClick={() => stopRecording(false)}>
              <Square size={18} fill="currentColor" />
            </button>
          </>
        ) : (
          <button
            type="button"
            className="gg-talk"
            aria-label="Speak"
            disabled={state === 'busy'}
            onClick={listen}
          >
            <Mic size={24} />
          </button>
        )}
      </div>

      <div style={{ fontSize: '0.7rem', textAlign: 'center', color: 'var(--text-muted)', marginTop: '-0.2rem' }}>
        {state === 'listening'
          ? (lang === 'en-IN' ? 'Hearing you… pause or tap stop to save immediately' : 'వింటున్నాను… ఆగితే లేదా స్టాప్ నొక్కితే వెంటనే సేవ్ అవుతుంది')
          : (lang === 'en-IN' ? 'Direct save enabled · supports bulk voice commands' : 'నేరుగా సేవ్ అవుతుంది · ఒకేసారి చాలా ఎంట్రీలు చెప్పవచ్చు')}
      </div>

      <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
        <input
          className="input"
          placeholder={lang === 'en-IN' ? 'Or type single / bulk commands…' : 'లేదా ఒకటి లేదా చాలా ఎంట్రీలు టైప్ చేయండి…'}
          value={text}
          disabled={state === 'busy'}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleTextSubmit()}
          style={{ flex: 1, minHeight: 40, fontSize: '0.82rem' }}
        />
        <button
          type="button"
          className="btn btn-primary-owner btn-icon"
          aria-label="Send"
          disabled={!text.trim() || state === 'busy'}
          onClick={handleTextSubmit}
          style={{ width: 40, height: 40, padding: 0, justifyContent: 'center', flexShrink: 0 }}
        >
          <Send size={15} />
        </button>
      </div>
    </motion.section>
  );
}
