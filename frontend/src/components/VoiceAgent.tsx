import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle, ArrowUp, Check, CheckCircle2, Mic, Pencil, RotateCcw, Trash2, Volume2, VolumeX, X,
} from 'lucide-react';
import api from '@/lib/api';
import { useScrollLock } from '@/lib';
import { RecordedAudio, RecorderHandle, startVoiceRecording } from '@/lib/recorder';

type SavedAction = { kind: string; status: 'saved' | 'skipped' | 'error'; summary: string };
type PendingConfirm = { tool: string; args: Record<string, unknown> };
type Turn = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  actions?: SavedAction[];
  retryAudio?: RecordedAudio;
  editable?: boolean;
};

let turnSeq = 0;
const nextTurnId = () => `t_${Date.now()}_${++turnSeq}`;

const stripForSpeech = (s: string) =>
  s
    .replace(/[*_`#>]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export default function VoiceAgent() {
  const qc = useQueryClient();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  useScrollLock(open);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState('');
  const [voiceOut, setVoiceOut] = useState(true);
  const [state, setState] = useState<'idle' | 'listening' | 'busy'>('idle');
  const [speaking, setSpeaking] = useState(false);
  const [heardSpeech, setHeardSpeech] = useState(false);
  const [level, setLevel] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [busyStage, setBusyStage] = useState('Understanding…');
  const [confirm, setConfirm] = useState<PendingConfirm | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<RecorderHandle | null>(null);
  const speechFallbackRef = useRef<any>(null);
  const fallbackCancelRef = useRef(false);
  const mountedRef = useRef(true);
  const turnsRef = useRef<Turn[]>([]);

  useEffect(() => {
    turnsRef.current = turns;
  }, [turns]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      recorderRef.current?.stop(true);
      fallbackCancelRef.current = true;
      try { speechFallbackRef.current?.stop(); } catch { /* ignore */ }
      if ('speechSynthesis' in window) speechSynthesis.cancel();
    };
  }, []);

  useEffect(() => {
    if (stageRef.current) stageRef.current.scrollTop = stageRef.current.scrollHeight;
  }, [turns, state]);

  const speak = (content: string, replyLang?: string) => {
    if (!voiceOut || !('speechSynthesis' in window)) return;
    const clean = stripForSpeech(content);
    if (!clean) return;
    speechSynthesis.cancel();
    const detectedLang = replyLang || (/[\u0C00-\u0C7F]/.test(clean) ? 'te-IN' : 'en-IN');
    const u = new SpeechSynthesisUtterance(clean);
    u.lang = detectedLang;
    const voices = speechSynthesis.getVoices();
    const match =
      voices.find((v) => v.lang.toLowerCase() === detectedLang.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(detectedLang.slice(0, 2).toLowerCase()));
    if (match) u.voice = match;
    u.rate = 1.02;
    speechSynthesis.speak(u);
  };

  const pushAssistant = (
    reply: string,
    replyLang?: string,
    actions?: SavedAction[],
    retryAudio?: RecordedAudio,
  ) => {
    if (!mountedRef.current) return;
    setTurns((t) => [...t, { id: nextTurnId(), role: 'assistant', content: reply, actions, retryAudio }]);
    speak(reply, replyLang);
  };

  const sendToAgent = async (
    payload: { text?: string; audio?: RecordedAudio; confirm?: PendingConfirm },
    pendingLabel?: string,
  ) => {
    setText('');
    setConfirm(null);
    setState('busy');
    setBusyStage(payload.audio ? 'Listening carefully…' : 'Working on it…');

    const history = turnsRef.current.slice(-8).map((t) => ({ role: t.role, content: t.content.slice(0, 1500) }));
    const placeholderId = pendingLabel ? nextTurnId() : null;
    if (placeholderId && pendingLabel) {
      setTurns((t) => [...t, { id: placeholderId, role: 'user', content: pendingLabel, editable: !payload.audio && !payload.confirm }]);
    }

    try {
      const reqBody = payload.audio
        ? {
            audio: {
              data: payload.audio.data,
              mimeType: payload.audio.mimeType,
              durationMs: payload.audio.durationMs,
            },
            lang: 'auto',
            history,
          }
        : { text: payload.text, ...(payload.confirm ? { confirm: payload.confirm } : {}), lang: 'auto', history };

      const { data } = await api.post('/agent', reqBody, {
        timeout: payload.audio ? 90_000 : 45_000,
      });

      // Replace placeholder with the exact words the agent heard (and allow 1-tap editing)
      if (data.heard && placeholderId) {
        setTurns((prev) =>
          prev.map((turn) =>
            turn.id === placeholderId ? { ...turn, content: data.heard, editable: true } : turn,
          ),
        );
      } else if (data.heard) {
        setTurns((prev) => [...prev, { id: nextTurnId(), role: 'user', content: data.heard, editable: true }]);
      } else if (payload.audio && placeholderId) {
        setTurns((prev) => prev.filter((turn) => turn.id !== placeholderId));
      }

      pushAssistant(
        data.reply,
        data.replyLang,
        Array.isArray(data.actions) ? data.actions : undefined,
      );

      setConfirm(data.confirm ?? null);
      if (Array.isArray(data.mutatedQueries)) {
        data.mutatedQueries.forEach((key: string) => {
          qc.invalidateQueries({ queryKey: [key] });
        });
      }
      if (data.navigateTo) navigate(data.navigateTo);
    } catch (e: any) {
      if (placeholderId && payload.audio) {
        setTurns((prev) => prev.filter((turn) => turn.id !== placeholderId));
      }
      pushAssistant(
        e?.response?.data?.error ?? 'Connection issue. Tap Retry to send your recording again.',
        'en-IN',
        undefined,
        payload.audio,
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
    let latestInterim = '';
    fallbackCancelRef.current = false;
    const rec = new SR();
    rec.lang = navigator.language?.startsWith('te') ? 'te-IN' : 'en-IN';
    rec.continuous = true;
    rec.interimResults = true;
    speechFallbackRef.current = rec;
    setState('listening');
    setSpeaking(false);
    setHeardSpeech(false);

    rec.onresult = (e: any) => {
      let finals = '';
      let interim = '';
      for (let i = 0; i < e.results.length; i++) {
        const piece = e.results[i][0]?.transcript ?? '';
        if (e.results[i].isFinal) finals += `${piece} `;
        else interim += `${piece} `;
      }
      finalStr = finals.trim();
      latestInterim = interim.trim();
      const hasAny = Boolean(finalStr || latestInterim);
      setSpeaking(hasAny);
      if (hasAny) setHeardSpeech(true);
    };
    rec.onerror = () => {
      setState('idle');
      setSpeaking(false);
      setHeardSpeech(false);
    };
    rec.onend = () => {
      speechFallbackRef.current = null;
      setSpeaking(false);
      setHeardSpeech(false);
      setState('idle');
      const combined = `${finalStr} ${latestInterim}`.trim();
      if (!fallbackCancelRef.current && combined) {
        void sendToAgent({ text: combined.slice(0, 4000) }, combined);
      }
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
    setHeardSpeech(false);
    setLevel(0);
    setSeconds(0);

    try {
      recorderRef.current = await startVoiceRecording({
        onLevel: (lvl, isSpeaking, didHearSpeech) => {
          if (!mountedRef.current) return;
          setLevel(lvl);
          setSpeaking(isSpeaking);
          if (didHearSpeech !== undefined) setHeardSpeech(didHearSpeech);
        },
        onElapsed: (sec) => {
          if (mountedRef.current) setSeconds(sec);
        },
        onFinish: (audio: RecordedAudio | null, reason) => {
          recorderRef.current = null;
          if (!mountedRef.current) return;
          setSpeaking(false);
          setHeardSpeech(false);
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
          void sendToAgent({ audio }, '…');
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
      fallbackCancelRef.current = discard;
      try { speechFallbackRef.current.stop(); } catch { /* ignore */ }
      speechFallbackRef.current = null;
      setState('idle');
      setSpeaking(false);
      setHeardSpeech(false);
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
    setConfirm(null);
    setOpen(false);
  };

  const handleSendText = () => {
    const q = text.trim();
    if (!q || state === 'busy') return;
    if (state === 'listening') stopListening(true);
    void sendToAgent({ text: q.slice(0, 4000) }, q);
  };

  const handleEditTurn = (content: string) => {
    if (state === 'busy') return;
    if (state === 'listening') stopListening(true);
    setText(content);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  };

  const handleRetryAudio = (turnId: string, audio: RecordedAudio) => {
    if (state === 'busy') return;
    setTurns((prev) => prev.filter((t) => t.id !== turnId));
    void sendToAgent({ audio }, '…');
  };

  const statusLabel =
    state === 'listening'
      ? speaking
        ? 'Hearing you…'
        : heardSpeech
        ? 'Pause — keep speaking or tap Done'
        : 'Listening…'
      : state === 'busy'
      ? busyStage
      : 'Tap mic to speak';

  const ringScale1 = state === 'listening' ? 1.12 + level * 0.42 : 1;
  const ringScale2 = state === 'listening' ? 1.24 + level * 0.72 : 1;

  return (
    <>
      {!open && (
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
      )}

      <AnimatePresence>
        {open && (
          <motion.div
            key="shade"
            className="gg-shade"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            aria-hidden="true"
          />
        )}

        {open && (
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
                onClick={() => { setTurns([]); setConfirm(null); }}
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
              <p>Speak naturally in Telugu or English — I filter noise, show what I heard, and let you edit or retry.</p>
            </div>
          )}

          {turns.map((t) => (
            <div key={t.id} className="gg-turn-wrap" data-me={t.role === 'user'}>
              <div className="gg-turn-row" data-me={t.role === 'user'}>
                {t.role === 'user' && t.editable && t.content !== '…' && state !== 'busy' && (
                  <button
                    type="button"
                    className="gg-mini-btn"
                    title="Edit and resend"
                    aria-label="Edit message"
                    onClick={() => handleEditTurn(t.content)}
                  >
                    <Pencil size={12} />
                  </button>
                )}
                <p className="gg-va-bubble" data-me={t.role === 'user'}>
                  {t.content}
                </p>
              </div>
              {t.retryAudio && state !== 'busy' && (
                <button
                  type="button"
                  className="gg-retry-btn"
                  onClick={() => handleRetryAudio(t.id, t.retryAudio!)}
                >
                  <RotateCcw size={12} /> Retry recording
                </button>
              )}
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
            ref={inputRef}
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
        {confirm && (
          <div className="gg-confirm" role="alertdialog" aria-label="Confirm delete">
            <b>
              {confirm.tool.replace(/_/g, ' ')}
              {Object.values(confirm.args).some((v) => v != null && v !== '')
                ? `: ${Object.values(confirm.args).filter((v) => v != null && v !== '').map(String).join(' · ')}`
                : ''}
              ?
            </b>
            <small>This cannot be undone.</small>
            <button type="button" onClick={() => setConfirm(null)}>Cancel</button>
            <button
              type="button"
              className="gg-danger"
              disabled={state !== 'idle'}
              onClick={() => void sendToAgent({ text: 'Confirm delete', confirm }, 'Confirm delete')}
            >
              Delete
            </button>
          </div>
        )}
      </motion.section>
        )}
      </AnimatePresence>
    </>
  );
}
