import { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, Search } from 'lucide-react';
import { messagesApi, usersApi } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import { onNewMessage, sendMessage as socketSend, sendTypingStart, sendTypingStop } from '@/lib/socket';

function Avatar({ name }: { name: string }) {
  const parts = name?.split(' ') || ['?'];
  return (
    <div style={{
      width: 38, height: 38, borderRadius: '50%', flexShrink: 0,
      background: 'linear-gradient(135deg, #00897B, #004D40)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontWeight: 700, fontSize: '0.75rem',
    }}>
      {parts[0]?.[0]}{parts[1]?.[0]}
    </div>
  );
}

export default function StaffMessages() {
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
    queryKey: ['users', 'list-for-chat'],
    queryFn: () => usersApi.list({ limit: 100 }).then((r) => r.data),
  });

  const { data: thread, isLoading: threadLoading } = useQuery({
    queryKey: ['messages', 'thread', selectedUser?.id],
    queryFn: () => messagesApi.thread(selectedUser.id).then((r) => r.data),
    enabled: !!selectedUser?.id,
  });

  useEffect(() => {
    const unsub = onNewMessage((msg: any) => {
      if (msg.senderId === selectedUser?.id || msg.receiverId === selectedUser?.id) {
        setLiveMessages((prev) => [...prev, msg]);
      }
    });
    return () => {};
  }, [selectedUser?.id]);

  useEffect(() => { setLiveMessages([]); }, [selectedUser?.id]);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [thread, liveMessages]);

  const handleSend = () => {
    if (!draft.trim() || !selectedUser) return;
    socketSend(selectedUser.id, draft.trim());
    setLiveMessages((prev) => [...prev, { id: Date.now().toString(), senderId: me?.id, receiverId: selectedUser.id, content: draft.trim(), createdAt: new Date().toISOString() }]);
    setDraft('');
    sendTypingStop(selectedUser.id);
    setTyping(false);
  };

  const handleTyping = (val: string) => {
    setDraft(val);
    if (!selectedUser) return;
    if (!typing) { sendTypingStart(selectedUser.id); setTyping(true); }
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => { sendTypingStop(selectedUser.id); setTyping(false); }, 1500);
  };

  const allMessages = [...(thread || []), ...liveMessages];
  const peers = (staffData?.data || []).filter((u: any) =>
    u.id !== me?.id && (!search || `${u.firstName} ${u.lastName}`.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div>
      <div className="page-header">
        <h1>💬 Messages</h1>
        <p style={{ opacity: 0.5, fontSize: '0.875rem', marginTop: '0.25rem' }}>Real-time chat · Presence indicators</p>
      </div>

      <div className="page-body" style={{ paddingTop: '0.75rem' }}>
        <div style={{ display: 'flex', gap: '1rem', height: 580, borderRadius: 16, overflow: 'hidden', border: '1px solid rgba(0,137,123,0.2)' }}>

          {/* Staff list */}
          <div style={{ width: 260, flexShrink: 0, borderRight: '1px solid rgba(0,137,123,0.1)', display: 'flex', flexDirection: 'column', background: 'rgba(0,77,64,0.12)' }}>
            <div style={{ padding: '0.875rem' }}>
              <div style={{ position: 'relative' }}>
                <Search size={13} style={{ position: 'absolute', left: '0.625rem', top: '50%', transform: 'translateY(-50%)', opacity: 0.4 }} />
                <input className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search..." style={{ paddingLeft: '2rem', fontSize: '0.82rem' }} />
              </div>
            </div>
            <div style={{ flex: 1, overflowY: 'auto' }}>
              {peers.map((u: any) => (
                <button key={u.id} onClick={() => setSelectedUser(u)}
                  style={{
                    width: '100%', padding: '0.75rem 0.875rem', display: 'flex', alignItems: 'center', gap: '0.625rem',
                    cursor: 'pointer', border: 'none', textAlign: 'left',
                    background: selectedUser?.id === u.id ? 'rgba(0,137,123,0.2)' : 'transparent',
                    borderLeft: selectedUser?.id === u.id ? '3px solid #00897B' : '3px solid transparent',
                    transition: 'background 0.15s', color: '#fff',
                  }}>
                  <Avatar name={`${u.firstName} ${u.lastName}`} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: selectedUser?.id === u.id ? 600 : 500, fontSize: '0.875rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {u.firstName} {u.lastName}
                    </div>
                    <div style={{ fontSize: '0.7rem', opacity: 0.4 }}>{u.designation || (u.role === 'OWNER' ? 'Owner' : 'Staff')}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Chat area */}
          {selectedUser ? (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
              <div style={{ padding: '0.875rem 1.25rem', borderBottom: '1px solid rgba(0,137,123,0.1)', display: 'flex', alignItems: 'center', gap: '0.75rem', background: 'rgba(0,77,64,0.08)' }}>
                <Avatar name={`${selectedUser.firstName} ${selectedUser.lastName}`} />
                <div>
                  <div style={{ fontWeight: 600 }}>{selectedUser.firstName} {selectedUser.lastName}</div>
                  <div style={{ fontSize: '0.73rem', color: '#4ADE80', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                    <span className="presence-dot online" style={{ background: '#4ADE80' }} /> Online
                  </div>
                </div>
              </div>

              <div style={{ flex: 1, overflowY: 'auto', padding: '1rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <AnimatePresence initial={false}>
                  {threadLoading
                    ? Array.from({ length: 4 }).map((_, i) => (
                        <div key={i} className="skeleton" style={{ height: 36, borderRadius: 12, width: `${40 + i * 18}%`, alignSelf: i % 2 ? 'flex-end' : 'flex-start' }} />
                      ))
                    : allMessages.map((msg: any) => {
                        const isMe = msg.senderId === me?.id;
                        return (
                          <motion.div key={msg.id} initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }}
                            style={{ display: 'flex', justifyContent: isMe ? 'flex-end' : 'flex-start' }}>
                            <div style={{
                              maxWidth: '68%', padding: '0.5rem 0.875rem',
                              borderRadius: isMe ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                              background: isMe ? 'linear-gradient(135deg, #00796B, #004D40)' : 'rgba(0,137,123,0.12)',
                              border: isMe ? 'none' : '1px solid rgba(0,137,123,0.2)',
                              fontSize: '0.875rem', lineHeight: 1.4,
                            }}>
                              {msg.content}
                              <div style={{ fontSize: '0.65rem', opacity: 0.35, marginTop: '0.2rem', textAlign: isMe ? 'right' : 'left' }}>
                                {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </div>
                            </div>
                          </motion.div>
                        );
                      })
                  }
                </AnimatePresence>
                <div ref={bottomRef} />
              </div>

              <div style={{ padding: '0.875rem 1.25rem', borderTop: '1px solid rgba(0,137,123,0.1)' }}>
                <div style={{ display: 'flex', gap: '0.625rem' }}>
                  <input className="input" value={draft} onChange={(e) => handleTyping(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSend()}
                    placeholder={`Message ${selectedUser.firstName}...`} style={{ flex: 1 }} />
                  <button className="btn btn-sm" disabled={!draft.trim()} onClick={handleSend}
                    style={{ background: 'linear-gradient(135deg, #00897B, #00695C)', border: 'none', color: '#fff', width: 42, height: 42, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Send size={16} />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 0.25, flexDirection: 'column', gap: '0.75rem' }}>
              <div style={{ fontSize: '3rem' }}>💬</div>
              <p style={{ fontSize: '0.9rem' }}>Select someone to chat with</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
