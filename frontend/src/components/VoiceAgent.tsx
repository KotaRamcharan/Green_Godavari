import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle, ArrowUp, Check, CheckCircle2, Mic, Trash2, Volume2, VolumeX, X,
} from 'lucide-react';
import api from '@/lib/api';
import { RecordedAudio, RecorderHandle, startVoiceRecording } from '@/lib/recorder';

type SavedAction = { kind: string; status: 'saved' | 'skipped' | 'error'; summary: string };
type Turn = { role: 'user' | 'assistant'; content: string; actions?: SavedAction[] };

export default function VoiceAgent() {
  const qc = useQueryClient();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState('');
  const [voiceOut, setVoiceOut] = useState(true);
  const [state, setState] = useState<'idle' | 'listening' | 'busy'>('idle');
  const [speaking, setSpeaking] = useState(false);
  const [level, setLevel] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [busyStage, setBusyStage] = useState('Understanding…');

  const stageRef = useRef<HTMLDivElement>(null);
  const recorderRef = useRef<RecorderHandle | null>(null);
  const speechFallbackRef = useRef<any>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      recorderRef.current?.stop(true);
      try { speechFallbackRef.current?.stop(); } catch { /* ignore */ }
      if ('speechSynthesis' in window) speechSynthesis.cancel();
    };
  }, []);

  useEffect(() => {
    if (stageRef.current) stageRef.current.scrollTop = stageRef.current.scrollHeight;
  }, [turns, state]);

  const speak = (content: string, replyLang?: string) => {
    if (!voiceOut || !('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const detectedLang = replyLang || (/[\u0C00-\u0C7F]/.test(content) ? 'te-IN' : 'en-IN');
    const u = new SpeechSynthesisUtterance(content);
    u.lang = detectedLang;
    const voices = speechSynthesis.getVoices();
    const match =
      voices.find((v) => v.lang.toLowerCase() === detectedLang.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(detectedLang.slice(0, 2).toLowerCase()));
    if (match) u.voice = match;
    u.rate = 1.02;
    speechSynthesis.speak(u);
  };

  const pushAssistant = (reply: string, replyLang?: string, actions?: SavedAction[]) => {
    if (!mountedRef.current) return;
    setTurns((t) => [...t, { role: 'assistant', content: reply, actions }]);
    speak(reply, replyLang);
  };

  const sendToAgent = async (
    payload: { text?: string; audio?: { data: string; mimeType: string } },
    pendingLabel?: string,
  ) => {
    setText('');
    setState('busy');
    setBusyStage(payload.audio ? 'Listening carefully…' : 'Working on it…');

    const history = turns.slice(-8).map((t) => ({ role: t.role, content: t.content.slice(0, 1500) }));
    const placeholderIndex = pendingLabel ? turns.length : -1;
    if (pendingLabel) {
      setTurns((t) => [...t, { role: 'user', content: pendingLabel }]);
    }

    try {
      const { data } = await api.post(
        '/agent',
        { ...payload, lang: 'auto', history },
        { timeout: 60_000 },
      );

      // Replace temporary label with the exact words the agent heard
      if (data.heard && placeholderIndex >= 0) {
        setTurns((prev) =>
          prev.map((turn, idx) =>
            idx === placeholderIndex ? { ...turn, content: data.heard } : turn,
          ),
        );
      } else if (data.heard && placeholderIndex < 0) {
        setTurns((prev) => [...prev, { role: 'user', content: data.heard }]);
      }

      pushAssistant(
        data.reply,
        data.replyLang,
        Array.isArray(data.actions) ? data.actions : undefined,
      );

      if (Array.isArray(data.mutatedQueries)) {
        data.mutatedQueries.forEach((key: string) => {
          qc.invalidateQueries({ queryKey: [key] });
        });
      }
      if (data.navigateTo) navigate(data.navigateTo);
    } catch (e: any) {
      if (placeholderIndex >= 0 && payload.audio) {
        setTurns((prev) => prev.filter((_, idx) => idx !== placeholderIndex));
      }
      pushAssistant(
        e?.response?.data?.error ?? 'Connection issue. Please try again.',
        'en-IN',
      );
    } finally {
      if (mountedRef.current) setState('idle');
    }
  };

  const startFallbackSpeech = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      pushAssistant('Microphone is not supported here. Please type your request below.', 'en-IN');
      return;
    }

    let finalStr = '';
    const rec = new SR();
    rec.lang = navigator.language?.startsWith('te') ? 'te-IN' : 'en-IN';
    rec.continuous = false;
    rec.interimResults = true;
    speechFallbackRef.current = rec;
    setState('listening');
    setSpeaking(false);

    rec.onresult = (e: any) => {
      let out = '';
      for (let i = 0; i < e.results.length; i++) out += `${e.results[i][0].transcript} `;
      finalStr = out.trim();
      setSpeaking(Boolean(finalStr));
    };
    rec.onerror = () => {
      setState('idle');
      setSpeaking(false);
    };
    rec.onend = () => {
      speechFallbackRef.current = null;
      setSpeaking(false);
      setState('idle');
      if (finalStr) void sendToAgent({ text: finalStr.slice(0, 4000) }, finalStr);
    };
    try { rec.start(); } catch { setState('idle'); }
  };

  const beginListening = async () => {
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      startFallbackSpeech();
      return;
    }

    setState('listening');
    setSpeaking(false);
    setLevel(0);
    setSeconds(0);

    try {
      recorderRef.current = await startVoiceRecording({
        onLevel: (lvl, isSpeaking) => {
          if (!mountedRef.current) return;
          setLevel(lvl);
          setSpeaking(isSpeaking);
        },
        onElapsed: (sec) => {
          if (mountedRef.current) setSeconds(sec);
        },
        onFinish: (audio: RecordedAudio | null, reason) => {
          recorderRef.current = null;
          if (!mountedRef.current) return;
          setSpeaking(false);
          setLevel(0);
          setSeconds(0);

          if (reason === 'cancel') {
            setState('idle');
            return;
          }
          if (!audio) {
            setState('idle');
            if (reason === 'silence') {
              pushAssistant('Did not catch your voice. Tap the mic and speak clearly.', 'en-IN');
            } else {
              pushAssistant('Could not read microphone audio. Please try again.', 'en-IN');
            }
            return;
          }
          void sendToAgent({ audio: { data: audio.data, mimeType: audio.mimeType } }, '…');
        },
      });
    } catch {
      recorderRef.current = null;
      setState('idle');
      pushAssistant('Microphone blocked — allow mic permission in browser settings, or type below.', 'en-IN');
    }
  };

  const stopListening = (discard = false) => {
    if (recorderRef.current) {
      recorderRef.current.stop(discard);
      return;
    }
    if (speechFallbackRef.current) {
      try { speechFallbackRef.current.stop(); } catch { /* ignore */ }
      speechFallbackRef.current = null;
      setState('idle');
      setSpeaking(false);
    }
  };

  const handleOrbPress = () => {
    if (state === 'busy') return;
    if (state === 'listening') {
      stopListening(false);
      return;
    }
    void beginListening();
  };

  const handleOpen = () => {
    setOpen(true);
    void beginListening();
  };

  const handleClose = () => {
    if (state === 'listening') stopListening(true);
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    setOpen(false);
  };

  const handleSendText = () => {
    const q = text.trim();
    if (!q || state === 'busy') return;
    if (state === 'listening') stopListening(true);
    void sendToAgent({ text: q.slice(0, 4000) }, q);
  };

  const statusLabel =
    state === 'listening'
      ? speaking
        ? 'Hearing you…'
        : 'Listening…'
      : state === 'busy'
      ? busyStage
      : 'Tap mic to speak';

  const ringScale1 = state === 'listening' ? 1.12 + level * 0.42 : 1;
  const ringScale2 = state === 'listening' ? 1.24 + level * 0.72 : 1;

  if (!open) {
    return (
      <motion.button
        className="gg-mic"
        aria-label="Open voice assistant"
        title="Tap to speak"
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.92 }}
        onClick={handleOpen}
      >
        <Mic size={24} strokeWidth={2.2} />
      </motion.button>
    );
  }

  return (
    <AnimatePresence>
      <motion.div
        key="shade"
        className="gg-shade"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={handleClose}
        aria-hidden="true"
      />

      <motion.section
        key="sheet"
        className="gg-va-sheet"
        role="dialog"
        aria-label="Voice assistant"
        initial={{ y: 64, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 40, opacity: 0 }}
        transition={{ type: 'spring', damping: 28, stiffness: 320 }}
      >
        {/* Drag Handle */}
        <div className="gg-va-grab" aria-hidden="true" />

        {/* Minimal Header */}
        <header className="gg-va-head">
          <div className="gg-va-brand">
            <span className={`gg-status-dot ${state} ${speaking ? 'speaking' : ''}`} />
            <div>
              <strong>Assistant</strong>
              <small>{statusLabel}</small>
            </div>
          </div>

          <div className="gg-head-actions">
            <button
              type="button"
              className="gg-icon-btn"
              aria-label={voiceOut ? 'Mute voice replies' : 'Unmute voice replies'}
              onClick={() => {
                if (voiceOut && 'speechSynthesis' in window) speechSynthesis.cancel();
                setVoiceOut((v) => !v);
              }}
            >
              {voiceOut ? <Volume2 size={16} /> : <VolumeX size={16} />}
            </button>
            {turns.length > 0 && (
              <button
                type="button"
                className="gg-icon-btn"
                aria-label="Clear chat"
                onClick={() => setTurns([])}
              >
                <Trash2 size={15} />
              </button>
            )}
            <button type="button" className="gg-icon-btn" aria-label="Close" onClick={handleClose}>
              <X size={16} />
            </button>
          </div>
        </header>

        {/* Transcript & Replies Stage */}
        <div className="gg-va-stage" ref={stageRef} aria-live="polite">
          {!turns.length && state !== 'busy' && (
            <div className="gg-va-empty">
              <p>Speak naturally in any mix of Telugu or English — I show what I heard and save entries right away.</p>
            </div>
          )}

          {turns.map((t, i) => (
            <div key={i} className="gg-turn-wrap" data-me={t.role === 'user'}>
              <p className="gg-va-bubble" data-me={t.role === 'user'}>
                {t.content}
              </p>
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

          {state === 'busy' && (
            <div className="gg-va-busy">
              <span className="gg-dots"><i /><i /><i /></span>
            </div>
          )}
        </div>

        {/* Centerpiece Interactive Mic Orb */}
        <div className="gg-va-orb-area">
          {state === 'listening' && (
            <button type="button" className="gg-pill-cancel" onClick={() => stopListening(true)}>
              Cancel
            </button>
          )}

          <div className="gg-va-orb-wrap">
            {state === 'listening' && (
              <>
                <span
                  className="gg-va-ring outer"
                  style={{ transform: `scale(${ringScale2})`, opacity: 0.16 + level * 0.2 }}
                />
                <span
                  className="gg-va-ring inner"
                  style={{ transform: `scale(${ringScale1})`, opacity: 0.28 + level * 0.3 }}
                />
              </>
            )}
            <motion.button
              type="button"
              className={`gg-va-orb ${state} ${speaking ? 'speaking' : ''}`}
              aria-label={state === 'listening' ? 'Done speaking and send' : 'Tap to speak'}
              disabled={state === 'busy'}
              whileTap={{ scale: 0.92 }}
              onClick={handleOrbPress}
            >
              {state === 'listening' ? (
                <div className="gg-va-eq" aria-hidden="true">
                  {[0.55, 0.95, 1.25, 0.9, 0.5].map((m, i) => (
                    <span
                      key={i}
                      style={{ height: `${Math.max(8, Math.round(8 + (speaking ? Math.max(0.2, level) : 0.08) * 24 * m))}px` }}
                    />
                  ))}
                </div>
              ) : (
                <Mic size={28} strokeWidth={2.2} />
              )}
            </motion.button>
          </div>

          {state === 'listening' && (
            <button type="button" className="gg-va-done-btn" onClick={() => stopListening(false)}>
              <Check size={15} /> {`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`}
            </button>
          )}
        </div>

        {/* Slim Pill Text Input */}
        <div className="gg-composer">
          <input
            className="input"
            placeholder="Or type a message…"
            value={text}
            disabled={state === 'busy'}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSendText()}
          />
          <button
            type="button"
            className="gg-send-btn"
            aria-label="Send"
            disabled={!text.trim() || state === 'busy'}
            onClick={handleSendText}
          >
            <ArrowUp size={18} strokeWidth={2.4} />
          </button>
        </div>
      </motion.section>
    </AnimatePresence>
  );
}
