import { useState, useEffect, useRef, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, Search } from 'lucide-react';
import { messagesApi, usersApi } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import { getSocket, sendMessage as socketSend, onNewMessage, sendTypingStart, sendTypingStop } from '@/lib/socket';

function Avatar({ user }: { user: any }) {
  return (
    <div style={{
      width: 38, height: 38, borderRadius: '50%', flexShrink: 0,
      background: 'linear-gradient(135deg, #5C6BC0, #1A237E)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontWeight: 700, fontSize: '0.75rem',
    }}>
      {user?.firstName?.[0]}{user?.lastName?.[0]}
    </div>
  );
}

export default function MessagesPage() {
  const { user: me } = useAuthStore();
  const qc = useQueryClient();
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [liveMessages, setLiveMessages] = useState<any[]>([]);
  const [typing, setTyping] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const typingTimer = useRef<any>(null);

  const { data: staffData } = useQuery({
    queryKey: ['users', 'list-all'],
    queryFn: () => usersApi.list({ limit: 100 }).then((r) => r.data),
  });

  const { data: thread, isLoading: threadLoading } = useQuery({
    queryKey: ['messages', 'thread', selectedUser?.id],
    queryFn: () => messagesApi.thread(selectedUser.id).then((r) => r.data),
    enabled: !!selectedUser?.id,
  });

  // Real-time: incoming messages
  useEffect(() => {
    const unsub = onNewMessage((msg: any) => {
      if (msg.senderId === selectedUser?.id || msg.receiverId === selectedUser?.id) {
        setLiveMessages((prev) => [...prev, msg]);
        qc.invalidateQueries({ queryKey: ['messages'] });
      }
    });
    return () => {};
  }, [selectedUser?.id, qc]);

  // Reset live messages when switching conversations
  useEffect(() => { setLiveMessages([]); }, [selectedUser?.id]);

  // Auto scroll to bottom
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [thread, liveMessages]);

  const handleSend = () => {
    if (!draft.trim() || !selectedUser) return;
    socketSend(selectedUser.id, draft.trim());
    // Optimistic update
    setLiveMessages((prev) => [...prev, { id: Date.now().toString(), senderId: me?.id, receiverId: selectedUser.id, content: draft.trim(), createdAt: new Date().toISOString() }]);
    setDraft('');
    sendTypingStop(selectedUser.id);
  };

  const handleTyping = (val: string) => {
    setDraft(val);
    if (!selectedUser) return;
    if (!typing) { sendTypingStart(selectedUser.id); setTyping(true); }
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => { sendTypingStop(selectedUser.id); setTyping(false); }, 1500);
  };

  const allMessages = [...(thread || []), ...liveMessages];
  const staff = (staffData?.data || []).filter((u: any) =>
    u.id !== me?.id && (!search || `${u.firstName} ${u.lastName}`.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div>
      <div className="page-header">
        <h1>💬 Messages</h1>
        <p style={{ opacity: 0.5, fontSize: '0.875rem', marginTop: '0.25rem' }}>Real-time messaging · Typing indicators · Presence</p>
      </div>

      <div className="page-body" style={{ paddingTop: '0.75rem' }}>
        <div style={{ display: 'flex', gap: '1rem', height: 580, borderRadius: 16, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.08)' }}>

          {/* ─ Left: Staff list ─────────────────────────── */}
          <div style={{ width: 280, flexShrink: 0, borderRight: '1px solid rgba(255,255,255,0.06)', display: 'flex', flexDirection: 'column', background: 'rgba(0,0,0,0.15)' }}>
            <div style={{ padding: '0.875rem' }}>
              <div style={{ position: 'relative' }}>
                <Search size={13} style={{ position: 'absolute', left: '0.625rem', top: '50%', transform: 'translateY(-50%)', opacity: 0.4 }} />
                <input className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search staff..." style={{ paddingLeft: '2rem', fontSize: '0.82rem' }} />
              </div>
            </div>

            <div style={{ flex: 1, overflowY: 'auto' }}>
              {staff.map((u: any) => (
                <button key={u.id} onClick={() => setSelectedUser(u)}
                  style={{
                    width: '100%', padding: '0.75rem 0.875rem', display: 'flex', alignItems: 'center', gap: '0.625rem',
                    cursor: 'pointer', border: 'none', textAlign: 'left', transition: 'background 0.15s',
                    background: selectedUser?.id === u.id ? 'rgba(92,107,192,0.15)' : 'transparent',
                    borderLeft: selectedUser?.id === u.id ? '3px solid #5C6BC0' : '3px solid transparent',
                  }}>
                  <div style={{ position: 'relative', flexShrink: 0 }}>
                    <Avatar user={u} />
                    <span className="presence-dot online" style={{ position: 'absolute', bottom: 1, right: 1, width: 8, height: 8, border: '2px solid rgba(10,20,48,0.9)' }} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: selectedUser?.id === u.id ? 600 : 500, fontSize: '0.875rem', color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {u.firstName} {u.lastName}
                    </div>
                    <div style={{ fontSize: '0.72rem', opacity: 0.45, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {u.designation || 'Staff'}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* ─ Right: Chat ──────────────────────────────── */}
          {selectedUser ? (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
              {/* Chat header */}
              <div style={{ padding: '0.875rem 1.25rem', borderBottom: '1px solid rgba(255,255,255,0.06)', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <Avatar user={selectedUser} />
                <div>
                  <div style={{ fontWeight: 600 }}>{selectedUser.firstName} {selectedUser.lastName}</div>
                  <div style={{ fontSize: '0.75rem', color: '#4ADE80', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                    <span className="presence-dot online" /> Online
                  </div>
                </div>
              </div>

              {/* Messages */}
              <div style={{ flex: 1, overflowY: 'auto', padding: '1rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {threadLoading ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div key={i} className="skeleton" style={{ height: 36, borderRadius: 12, width: `${40 + (i % 3) * 20}%`, alignSelf: i % 2 ? 'flex-end' : 'flex-start' }} />
                    ))}
                  </div>
                ) : (
                  <AnimatePresence initial={false}>
                    {allMessages.map((msg: any, i: number) => {
                      const isMe = msg.senderId === me?.id;
                      return (
                        <motion.div key={msg.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                          style={{ display: 'flex', justifyContent: isMe ? 'flex-end' : 'flex-start' }}>
                          <div style={{
                            maxWidth: '68%', padding: '0.5rem 0.875rem', borderRadius: isMe ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                            background: isMe ? 'linear-gradient(135deg, #3949AB, #1A237E)' : 'rgba(255,255,255,0.07)',
                            border: isMe ? 'none' : '1px solid rgba(255,255,255,0.08)',
                            fontSize: '0.875rem', lineHeight: 1.4,
                          }}>
                            {msg.content}
                            <div style={{ fontSize: '0.65rem', opacity: 0.4, marginTop: '0.2rem', textAlign: isMe ? 'right' : 'left' }}>
                              {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </div>
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                )}
                <div ref={bottomRef} />
              </div>

              {/* Input */}
              <div style={{ padding: '0.875rem 1.25rem', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                <form onSubmit={(e) => { e.preventDefault(); handleSend(); }} style={{ display: 'flex', gap: '0.625rem' }}>
                  <input
                    className="input"
                    value={draft}
                    onChange={(e) => handleTyping(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSend()}
                    placeholder={`Message ${selectedUser.firstName}...`}
                    style={{ flex: 1 }}
                  />
                  <button type="submit" disabled={!draft.trim()} className="btn btn-primary-owner btn-icon"
                    style={{ width: 42, height: 42, borderRadius: 10, justifyContent: 'center', flexShrink: 0 }}>
                    <Send size={16} />
                  </button>
                </form>
              </div>
            </div>
          ) : (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 0.3, flexDirection: 'column', gap: '0.75rem' }}>
              <div style={{ fontSize: '3rem' }}>💬</div>
              <p style={{ fontSize: '0.9rem' }}>Select a staff member to start messaging</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
