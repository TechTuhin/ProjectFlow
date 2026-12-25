import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { useSearchParams } from 'react-router-dom';
import { useOrg } from '../context/OrgContext';
import { useAuth } from '../context/AuthContext';
import { chatApi, orgApi } from '../api/services';
import { TOKEN_KEYS, extractErrorMessage } from '../api/axiosClient';
import { formatDateTime } from '../utils/formatters';

export default function ChatPage() {
  const { activeOrgId } = useOrg();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [rooms, setRooms] = useState([]);
  const [members, setMembers] = useState([]);
  const [onlineIds, setOnlineIds] = useState([]);
  const [activeRoomId, setActiveRoomId] = useState(params.get('room') || '');
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [typingUser, setTypingUser] = useState('');
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState('');
  const stompRef = useRef(null);
  const bottomRef = useRef(null);

  const loadSidebar = useCallback(async () => {
    if (!activeOrgId) return;
    try {
      const [roomList, memberList, online] = await Promise.all([
        chatApi.rooms(activeOrgId),
        orgApi.members(activeOrgId),
        chatApi.online(activeOrgId),
      ]);
      setRooms(roomList || []);
      setMembers((memberList || []).filter((m) => m.userId !== user?.id));
      setOnlineIds(Array.from(online || []));
      if (!activeRoomId && roomList?.length) {
        setActiveRoomId(roomList[0].id);
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }, [activeOrgId, activeRoomId, user?.id]);

  useEffect(() => {
    loadSidebar();
  }, [loadSidebar]);

  useEffect(() => {
    if (!activeRoomId) return;
    chatApi
      .messages(activeRoomId)
      .then((page) => {
        const list = [...(page?.content || [])].reverse();
        setMessages(list);
        chatApi.markRead(activeRoomId).catch(() => {});
      })
      .catch((err) => setError(extractErrorMessage(err)));
  }, [activeRoomId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // STOMP WebSocket connection
  useEffect(() => {
    if (!activeRoomId) return;
    const token = localStorage.getItem(TOKEN_KEYS.access);
    const wsUrl = import.meta.env.VITE_WS_URL || '/api/v1/ws';

    const client = new Client({
      webSocketFactory: () => new SockJS(wsUrl),
      connectHeaders: token ? { Authorization: `Bearer ${token}` } : {},
      reconnectDelay: 5000,
      onConnect: () => {
        setConnected(true);
        client.subscribe(`/topic/rooms/${activeRoomId}`, (frame) => {
          const msg = JSON.parse(frame.body);
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        });
        client.subscribe(`/topic/rooms/${activeRoomId}/typing`, (frame) => {
          const evt = JSON.parse(frame.body);
          if (evt.userId !== user?.id) {
            setTypingUser(evt.typing ? `${evt.fullName} is typing...` : '');
          }
        });
      },
      onDisconnect: () => setConnected(false),
      onStompError: () => setConnected(false),
    });

    client.activate();
    stompRef.current = client;

    return () => {
      client.deactivate();
      stompRef.current = null;
      setConnected(false);
    };
  }, [activeRoomId, user?.id]);

  const handleStartDirect = async (otherUserId) => {
    if (!otherUserId) return;
    try {
      const room = await chatApi.directRoom(activeOrgId, otherUserId);
      await loadSidebar();
      setActiveRoomId(room.id);
      setParams({ room: room.id });
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!draft.trim() || !activeRoomId) return;
    const text = draft.trim();
    setDraft('');

    if (stompRef.current?.connected) {
      stompRef.current.publish({
        destination: `/app/rooms/${activeRoomId}/send`,
        body: JSON.stringify({ content: text }),
      });
      stompRef.current.publish({
        destination: `/app/rooms/${activeRoomId}/typing`,
        body: JSON.stringify({ typing: false }),
      });
    } else {
      try {
        const msg = await chatApi.send(activeRoomId, text);
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      } catch (err) {
        setError(extractErrorMessage(err));
      }
    }
  };

  const handleTyping = (value) => {
    setDraft(value);
    if (stompRef.current?.connected && activeRoomId) {
      stompRef.current.publish({
        destination: `/app/rooms/${activeRoomId}/typing`,
        body: JSON.stringify({ typing: value.length > 0 }),
      });
    }
  };

  const activeRoom = rooms.find((r) => r.id === activeRoomId);

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-3">
        <div>
          <h3 className="fw-bold mb-0">Real-Time Messaging</h3>
          <p className="text-muted small mb-0">
            WebSocket STOMP status:{' '}
            <span className={connected ? 'text-success fw-medium' : 'text-warning fw-medium'}>
              {connected ? 'Live' : 'REST fallback / Connecting'}
            </span>
          </p>
        </div>
      </div>

      {error && <div className="alert alert-danger small">{error}</div>}

      <div className="pf-chat-layout">
        <div className="pf-card p-3 d-flex flex-column overflow-auto">
          <div className="small fw-semibold text-uppercase text-muted mb-2">Start Direct Message</div>
          <select
            className="form-select form-select-sm mb-3"
            defaultValue=""
            onChange={(e) => {
              handleStartDirect(e.target.value);
              e.target.value = '';
            }}
          >
            <option value="">Select teammate...</option>
            {members.map((m) => (
              <option key={m.userId} value={m.userId}>
                {onlineIds.includes(m.userId) ? '● ' : '○ '}
                {m.fullName}
              </option>
            ))}
          </select>

          <div className="small fw-semibold text-uppercase text-muted mb-2">Rooms</div>
          <div className="list-group list-group-flush">
            {rooms.length === 0 && <div className="small text-muted">No conversations yet.</div>}
            {rooms.map((r) => (
              <button
                key={r.id}
                type="button"
                className={`list-group-item list-group-item-action border-0 rounded-3 mb-1 px-3 py-2 text-start ${
                  r.id === activeRoomId ? 'active' : 'bg-transparent'
                }`}
                onClick={() => {
                  setActiveRoomId(r.id);
                  setParams({ room: r.id });
                }}
              >
                <div className="d-flex justify-content-between align-items-center">
                  <span className="fw-medium small text-truncate">
                    {r.online && <span className="text-success me-1">●</span>}
                    {r.name}
                  </span>
                  {r.unreadCount > 0 && <span className="badge bg-danger rounded-pill">{r.unreadCount}</span>}
                </div>
                <div style={{ fontSize: '0.7rem', opacity: 0.75 }}>{r.type}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="pf-card d-flex flex-column overflow-hidden">
          <div className="p-3 border-bottom d-flex justify-content-between align-items-center" style={{ borderColor: 'var(--pf-border)' }}>
            <div>
              <h6 className="fw-semibold mb-0">{activeRoom ? activeRoom.name : 'Select a room'}</h6>
              {typingUser && <div className="text-primary small">{typingUser}</div>}
            </div>
          </div>

          <div className="pf-chat-messages">
            {messages.map((m) => {
              const mine = m.senderId === user?.id;
              return (
                <div key={m.id} className={`pf-msg-bubble ${mine ? 'pf-msg-mine' : 'pf-msg-other'}`}>
                  {!mine && <div className="fw-semibold mb-1" style={{ fontSize: '0.72rem' }}>{m.senderName}</div>}
                  <div>{m.content}</div>
                  <div className="text-end mt-1" style={{ fontSize: '0.68rem', opacity: 0.75 }}>
                    {formatDateTime(m.createdAt)}
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>

          <form onSubmit={handleSend} className="p-3 border-top d-flex gap-2" style={{ borderColor: 'var(--pf-border)' }}>
            <input
              type="text"
              className="form-control"
              placeholder={activeRoom ? 'Type a message...' : 'Select a conversation first'}
              disabled={!activeRoom}
              value={draft}
              onChange={(e) => handleTyping(e.target.value)}
            />
            <button type="submit" className="btn pf-btn-primary px-4" disabled={!activeRoom || !draft.trim()}>
              Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
