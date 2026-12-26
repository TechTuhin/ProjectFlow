import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useOrg } from '../context/OrgContext';
import { aiApi, chatApi, projectApi, taskApi } from '../api/services';
import { extractErrorMessage } from '../api/axiosClient';
import { EmptyState, StatusBadge } from '../components/UiBits';
import { formatDateTime } from '../utils/formatters';

const FEATURES = [
  { key: 'GENERAL_CHAT', label: 'Ask Anything', icon: 'bi-chat-dots', hint: 'General help, coding, writing, planning & Q&A' },
  { key: 'PROJECT_SUMMARY', label: 'Project Summary', icon: 'bi-kanban', hint: 'Executive overview, risks & next steps' },
  { key: 'WEEKLY_REPORT', label: 'Weekly Report', icon: 'bi-file-earmark-bar-graph', hint: 'Progress highlights, blockers & priorities' },
  { key: 'BREAK_INTO_SUBTASKS', label: 'Break into Subtasks', icon: 'bi-list-check', hint: 'Actionable checklist items for a task' },
  { key: 'TASK_DESCRIPTION', label: 'Task Description', icon: 'bi-file-text', hint: 'Objectives, scope & acceptance criteria' },
  { key: 'PRIORITY_SUGGESTION', label: 'Priority Check', icon: 'bi-flag', hint: 'Recommended urgency level with rationale' },
  { key: 'DISCUSSION_SUMMARY', label: 'Chat Summary', icon: 'bi-chat-square-text', hint: 'Key decisions & action items from chat' },
];

const QUICK_PROMPTS = [
  {
    featureType: 'GENERAL_CHAT',
    title: 'Ask Anything',
    prompt: 'Explain how to structure a scalable REST API with clean error handling and validation.',
    icon: 'bi-chat-dots',
  },
  {
    featureType: 'GENERAL_CHAT',
    title: 'Write a Professional Email',
    prompt: 'Draft a polite follow-up email to a client requesting feedback on our latest project milestone.',
    icon: 'bi-envelope-paper',
  },
  {
    featureType: 'GENERAL_CHAT',
    title: 'Debug or Explain Code',
    prompt: 'Help me debug a problem or explain a technical concept step by step with examples.',
    icon: 'bi-code-slash',
  },
  {
    featureType: 'GENERAL_CHAT',
    title: 'Brainstorm & Plan',
    prompt: 'Help me plan my week effectively by organizing priorities, deadlines, and focus blocks.',
    icon: 'bi-lightbulb',
  },
  {
    featureType: 'PROJECT_SUMMARY',
    title: 'Summarize Project Status',
    prompt: 'Give an executive summary of progress, overdue risks, and recommended next steps.',
    icon: 'bi-kanban',
  },
  {
    featureType: 'WEEKLY_REPORT',
    title: 'Draft Weekly Report',
    prompt: 'Prepare a structured weekly status report with highlights, blockers, and next week priorities.',
    icon: 'bi-file-earmark-bar-graph',
  },
];

function featureMeta(key) {
  return FEATURES.find((f) => f.key === key) || { key, label: String(key || '').replace(/_/g, ' '), icon: 'bi-stars' };
}

function isSameDay(isoA, isoB) {
  if (!isoA || !isoB) return false;
  return new Date(isoA).toDateString() === new Date(isoB).toDateString();
}

export default function AiAssistantPage() {
  const { user } = useAuth() || {};
  const { activeOrgId, activeOrg } = useOrg();
  const effectiveRole = user?.role === 'CLIENT' ? 'CLIENT' : (activeOrg?.myRole || user?.role);
  const canOpenProfile = !['SUPER_ADMIN', 'ORGANIZATION_ADMIN'].includes(user?.role)
    && ['CEO', 'PROJECT_MANAGER', 'EMPLOYEE', 'CLIENT'].includes(effectiveRole);
  const profilePath = canOpenProfile ? '/profile' : '/settings';
  const userInitials = (user?.fullName || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
  const userRoleLabel = String(effectiveRole || 'Member').replace(/_/g, ' ');
  const userSubline = effectiveRole !== 'CLIENT' && effectiveRole !== 'SUPER_ADMIN' && activeOrg?.name
    ? `${userRoleLabel} · ${activeOrg.name}`
    : userRoleLabel;
  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [history, setHistory] = useState([]);
  const [promptMap, setPromptMap] = useState({}); // preserves user text sent in current session
  const [activeMessages, setActiveMessages] = useState([]); // current visible thread
  const [selectedHistoryId, setSelectedHistoryId] = useState(null);

  const [featureType, setFeatureType] = useState('GENERAL_CHAT');
  const [projectId, setProjectId] = useState('');
  const [taskId, setTaskId] = useState('');
  const [chatRoomId, setChatRoomId] = useState('');
  const [input, setInput] = useState('');

  const [generating, setGenerating] = useState(false);
  const [reviewingId, setReviewingId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [error, setError] = useState('');

  const threadEndRef = useRef(null);
  const textareaRef = useRef(null);

  const loadContext = useCallback(async () => {
    if (!activeOrgId) return;
    try {
      const [projPage, genPage, roomList] = await Promise.all([
        projectApi.list(activeOrgId, { size: 50 }),
        aiApi.list(activeOrgId),
        chatApi.rooms(activeOrgId),
      ]);
      setProjects(projPage?.content || []);
      setHistory(genPage?.content || []);
      setRooms(roomList || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }, [activeOrgId]);

  useEffect(() => {
    loadContext();
  }, [loadContext]);

  useEffect(() => {
    if (!projectId) {
      setTasks([]);
      setTaskId('');
      return;
    }
    taskApi.listByProject(projectId).then((list) => setTasks(list || [])).catch(() => setTasks([]));
  }, [projectId]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeMessages, generating]);

  const projectNameMap = useMemo(
    () => new Map((projects || []).map((p) => [p.id, p.name])),
    [projects]
  );

  const groupedHistory = useMemo(() => {
    const todayIso = new Date().toISOString();
    const today = [];
    const earlier = [];
    for (const item of history || []) {
      if (isSameDay(item.createdAt, todayIso)) today.push(item);
      else earlier.push(item);
    }
    return { today, earlier };
  }, [history]);

  const startNewChat = () => {
    setSelectedHistoryId(null);
    setActiveMessages([]);
    setError('');
    setMobileHistoryOpen(false);
    textareaRef.current?.focus();
  };

  const openHistoryItem = (item) => {
    setSelectedHistoryId(item.id);
    setFeatureType(item.featureType || 'GENERAL_CHAT');
    if (item.projectId) setProjectId(item.projectId);
    setActiveMessages([item.prompt ? { ...item, userPrompt: item.prompt } : item]);
    setError('');
    setMobileHistoryOpen(false);
  };

  const sendPrompt = async (customFeature, customPrompt) => {
    const effectiveFeature = customFeature || featureType;
    const effectiveText = (customPrompt !== undefined ? customPrompt : input).trim();
    if (!activeOrgId) return;
    if (!effectiveText && !projectId && !taskId && !chatRoomId) {
      setError('Enter a message or select a project, task, or chat room context.');
      return;
    }

    setGenerating(true);
    setError('');
    const pendingTempId = `pending-${Date.now()}`;
    const displayPrompt =
      effectiveText ||
      `Generate ${featureMeta(effectiveFeature).label}${projectId && projectNameMap.get(projectId) ? ` for ${projectNameMap.get(projectId)}` : ''}.`;

    setActiveMessages((prev) => [
      ...prev,
      {
        id: pendingTempId,
        pending: true,
        featureType: effectiveFeature,
        projectId: projectId || null,
        userPrompt: displayPrompt,
        createdAt: new Date().toISOString(),
      },
    ]);
    if (customPrompt === undefined) setInput('');

    try {
      const conversationHistory =
        effectiveFeature === 'GENERAL_CHAT'
          ? activeMessages
              .filter((m) => !m.pending && m.responseText)
              .slice(-8)
              .flatMap((m) => [
                { role: 'user', content: m.userPrompt || m.prompt || '' },
                { role: 'assistant', content: m.responseText },
              ])
              .filter((t) => t.content)
          : undefined;

      const created = await aiApi.generate(activeOrgId, {
        featureType: effectiveFeature,
        projectId: projectId || null,
        taskId: taskId || null,
        chatRoomId: effectiveFeature === 'DISCUSSION_SUMMARY' ? (chatRoomId || null) : null,
        additionalInstructions: effectiveText || null,
        conversationHistory,
      });
      if (created?.id) {
        setPromptMap((prev) => ({ ...prev, [created.id]: displayPrompt }));
        setSelectedHistoryId(created.id);
        setActiveMessages((prev) => [
          ...prev.filter((m) => m.id !== pendingTempId),
          { ...created, userPrompt: displayPrompt },
        ]);
      }
      await loadContext();
    } catch (err) {
      setActiveMessages((prev) => prev.filter((m) => m.id !== pendingTempId));
      setError(extractErrorMessage(err, 'Failed to generate AI response.'));
    } finally {
      setGenerating(false);
    }
  };

  const handleReview = async (id, approve) => {
    setReviewingId(id);
    setError('');
    try {
      const updated = approve ? await aiApi.approve(id, true) : await aiApi.reject(id);
      setActiveMessages((prev) =>
        prev.map((m) => (m.id === id ? { ...m, ...updated } : m))
      );
      await loadContext();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setReviewingId(null);
    }
  };

  const handleCopy = async (id, text) => {
    try {
      await navigator.clipboard?.writeText(text || '');
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Clipboard optional in non-HTTPS environments
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!generating) sendPrompt();
    }
  };

  if (!activeOrgId) {
    return (
      <EmptyState
        icon="bi-stars"
        title="Select an Organization"
        description="Choose an organization workspace to launch the ProjectFlow AI Assistant."
      />
    );
  }

  const renderHistoryGroup = (title, items) => {
    if (items.length === 0) return null;
    return (
      <div className="mb-3">
        <div
          className="px-2 mb-1 fw-semibold text-uppercase"
          style={{ fontSize: '0.62rem', letterSpacing: '0.08em', color: 'var(--pf-sidebar-muted)' }}
        >
          {title}
        </div>
        <div className="d-flex flex-column gap-1">
          {items.map((item) => {
            const meta = featureMeta(item.featureType);
            const active = selectedHistoryId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`pf-ai-hist-item ${active ? 'active' : ''}`}
                onClick={() => openHistoryItem(item)}
              >
                <div className="d-flex align-items-center justify-content-between gap-2 w-100">
                  <span className="text-truncate fw-medium" style={{ fontSize: '0.76rem' }}>
                    <i className={`bi ${meta.icon} me-2`} style={{ color: active ? '#e2b84e' : 'var(--pf-sidebar-muted)' }} />
                    {promptMap[item.id] || item.prompt || meta.label}
                  </span>
                </div>
                <div className="d-flex align-items-center justify-content-between gap-2 w-100" style={{ fontSize: '0.64rem', color: 'var(--pf-sidebar-muted)' }}>
                  <span className="text-truncate">
                    {item.projectId ? (projectNameMap.get(item.projectId) || 'Project') : meta.label}
                  </span>
                  <span>{String(item.status || '').replace(/_/g, ' ')}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const activeFeatureMeta = featureMeta(featureType);

  return (
    <div className={`pf-ai-shell ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      {/* Left ChatGPT-style History Sidebar */}
      <aside
        className={`pf-ai-history ${mobileHistoryOpen ? 'mobile-open' : ''}`}
        aria-label="AI conversation history"
      >
        <div className="p-3 border-bottom" style={{ borderColor: 'var(--pf-sidebar-border)' }}>
          <button type="button" className="pf-ai-new-btn" onClick={startNewChat}>
            <span>
              <i className="bi bi-plus-lg me-2" />
              New Chat
            </span>
            <i className="bi bi-pencil-square" style={{ opacity: 0.75 }} />
          </button>
        </div>

        <div className="flex-grow-1 overflow-y-auto p-2">
          {history.length === 0 ? (
            <div className="px-2 py-4 text-center" style={{ fontSize: '0.74rem', color: 'var(--pf-sidebar-muted)' }}>
              No AI conversations yet.
              <div className="mt-1 opacity-75">Your generated drafts will appear here.</div>
            </div>
          ) : (
            <>
              {renderHistoryGroup('Today', groupedHistory.today)}
              {renderHistoryGroup('Previous', groupedHistory.earlier)}
            </>
          )}
        </div>

        <div className="p-2 border-top" style={{ borderColor: 'var(--pf-sidebar-border)' }}>
          <Link to={profilePath} className="pf-ai-profile-link" title="Open profile & settings">
            <span
              className="pf-avatar pf-avatar-dark flex-shrink-0"
              style={{
                width: 32,
                height: 32,
                marginLeft: 0,
                fontSize: '0.7rem',
                border: '1px solid rgba(201, 154, 46, 0.5)',
              }}
            >
              {userInitials || 'U'}
            </span>
            <div className="min-width-0 flex-grow-1">
              <div className="fw-semibold text-truncate" style={{ fontSize: '0.78rem', lineHeight: 1.25 }}>
                {user?.fullName || 'Workspace User'}
              </div>
              <div className="text-truncate" style={{ fontSize: '0.64rem', color: '#e2b84e' }}>
                {userSubline}
              </div>
            </div>
            <i className="bi bi-chevron-right small" style={{ color: 'var(--pf-sidebar-muted)' }} />
          </Link>
        </div>
      </aside>

      {/* Main ChatGPT Canvas */}
      <section className="pf-ai-main">
        {/* Top Bar */}
        <div className="pf-ai-topbar">
          <div className="d-flex align-items-center gap-2 min-width-0">
            <button
              type="button"
              className="pf-icon-action d-none d-lg-inline-flex"
              onClick={() => setSidebarCollapsed((v) => !v)}
              title={sidebarCollapsed ? 'Show history sidebar' : 'Hide history sidebar'}
              aria-label={sidebarCollapsed ? 'Show history sidebar' : 'Hide history sidebar'}
            >
              <i className={`bi ${sidebarCollapsed ? 'bi-layout-sidebar' : 'bi-layout-sidebar-inset'}`} />
            </button>
            <button
              type="button"
              className="pf-icon-action d-lg-none"
              onClick={() => setMobileHistoryOpen((v) => !v)}
              aria-label="Toggle history"
            >
              <i className="bi bi-clock-history" />
            </button>
            <span className="pf-ai-assistant-avatar" style={{ width: 28, height: 28, fontSize: '0.82rem' }}>
              <i className="bi bi-stars" />
            </span>
            <div className="min-width-0">
              <div className="fw-bold text-truncate" style={{ fontSize: '0.88rem', lineHeight: 1.2 }}>
                ProjectFlow AI
              </div>
              <div className="text-truncate" style={{ fontSize: '0.66rem', color: 'var(--pf-text-muted)' }}>
                {activeFeatureMeta.label} · {activeFeatureMeta.hint}
              </div>
            </div>
          </div>

          <div className="d-flex align-items-center gap-2">
            <button
              type="button"
              className="btn pf-btn-ghost btn-sm d-none d-sm-inline-flex align-items-center gap-1"
              onClick={startNewChat}
            >
              <i className="bi bi-plus-circle" /> New Chat
            </button>
          </div>
        </div>

        {/* Scrollable Message Thread or Welcome Screen */}
        <div className="pf-ai-thread">
          <div className="pf-ai-thread-inner">
            {error && (
              <div className="alert alert-danger py-2 small rounded-3 mb-3 d-flex justify-content-between align-items-center">
                <span>{error}</span>
                <button type="button" className="btn-close btn-sm" onClick={() => setError('')} aria-label="Dismiss error" />
              </div>
            )}

            {activeMessages.length === 0 ? (
              <div className="py-4 py-md-5 text-center">
                <div
                  className="mx-auto mb-3 d-inline-flex align-items-center justify-content-center rounded-circle"
                  style={{
                    width: 58,
                    height: 58,
                    background: '#0f1012',
                    color: '#e2b84e',
                    border: '2px solid rgba(201,154,46,0.45)',
                    boxShadow: '0 8px 24px rgba(15,16,18,0.14)',
                  }}
                >
                  <i className="bi bi-stars fs-4" />
                </div>
                <h4 className="fw-bold mb-2" style={{ letterSpacing: '-0.025em' }}>
                  Ask me anything. How can I help today?
                </h4>
                <p className="small mx-auto mb-4" style={{ color: 'var(--pf-text-muted)', maxWidth: 500 }}>
                  Ask for any kind of help — coding, writing, emails, math, brainstorming, planning, or ProjectFlow summaries. Draft changes to tasks always require your approval.
                </p>

                <div className="row g-2 text-start">
                  {QUICK_PROMPTS.map((qp) => (
                    <div key={qp.title} className="col-sm-6 col-md-4">
                      <button
                        type="button"
                        className="pf-ai-prompt-card h-100 d-flex flex-column gap-1"
                        onClick={() => {
                          setFeatureType(qp.featureType);
                          setInput(qp.prompt);
                          textareaRef.current?.focus();
                        }}
                      >
                        <i className={`bi ${qp.icon}`} style={{ color: 'var(--pf-gold-text)', fontSize: '0.95rem' }} />
                        <span className="fw-semibold" style={{ fontSize: '0.79rem' }}>{qp.title}</span>
                        <span style={{ fontSize: '0.69rem', color: 'var(--pf-text-muted)', lineHeight: 1.4 }}>
                          {qp.prompt}
                        </span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="d-flex flex-column gap-4 pb-2">
                {activeMessages.map((msg) => {
                  const meta = featureMeta(msg.featureType);
                  const userText =
                    msg.userPrompt ||
                    promptMap[msg.id] ||
                    `${meta.label}${msg.projectId && projectNameMap.get(msg.projectId) ? ` · ${projectNameMap.get(msg.projectId)}` : ''}`;

                  return (
                    <div key={msg.id} className="d-flex flex-column gap-3">
                      {/* User Message */}
                      <div className="d-flex justify-content-end">
                        <div className="pf-ai-user-bubble">
                          <div className="d-flex flex-wrap align-items-center gap-2 mb-1" style={{ fontSize: '0.66rem', opacity: 0.78 }}>
                            <span>
                              <i className={`bi ${meta.icon} me-1`} />
                              {meta.label}
                            </span>
                            {msg.projectId && projectNameMap.get(msg.projectId) && (
                              <span>· {projectNameMap.get(msg.projectId)}</span>
                            )}
                          </div>
                          <div>{userText}</div>
                        </div>
                      </div>

                      {/* Assistant Response */}
                      <div className="d-flex align-items-start gap-2 gap-sm-3">
                        <span className="pf-ai-assistant-avatar mt-1">
                          <i className="bi bi-stars" style={{ fontSize: '0.85rem' }} />
                        </span>
                        <div className="flex-grow-1 min-width-0">
                          {msg.pending ? (
                            <div className="pf-ai-response-card">
                              <div className="pf-ai-dots py-1" aria-label="Generating response">
                                <span />
                                <span />
                                <span />
                              </div>
                            </div>
                          ) : (
                            <div className="pf-ai-response-card">
                              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                                <div className="d-flex align-items-center gap-2">
                                  <span className="fw-semibold" style={{ fontSize: '0.78rem' }}>ProjectFlow AI</span>
                                  <StatusBadge value={msg.status} />
                                </div>
                                <div className="d-flex align-items-center gap-2" style={{ fontSize: '0.68rem', color: 'var(--pf-text-muted)' }}>
                                  <span>{msg.modelUsed}</span>
                                  <span>·</span>
                                  <span>{formatDateTime(msg.createdAt)}</span>
                                  <button
                                    type="button"
                                    className="btn btn-link btn-sm p-0 text-decoration-none"
                                    style={{ color: 'var(--pf-text-muted)' }}
                                    onClick={() => handleCopy(msg.id, msg.responseText)}
                                    title="Copy response"
                                    aria-label="Copy response"
                                  >
                                    <i className={`bi ${copiedId === msg.id ? 'bi-check2 text-success' : 'bi-clipboard'}`} />
                                  </button>
                                </div>
                              </div>

                              <pre
                                className="mb-0"
                                style={{
                                  whiteSpace: 'pre-wrap',
                                  fontFamily: 'inherit',
                                  fontSize: '0.84rem',
                                  lineHeight: 1.62,
                                  color: 'var(--pf-text)',
                                }}
                              >
                                {msg.responseText}
                              </pre>

                              {msg.status === 'PENDING_APPROVAL' && (
                                <div className="d-flex flex-wrap gap-2 mt-3 pt-2 border-top" style={{ borderColor: 'var(--pf-border)' }}>
                                  <button
                                    type="button"
                                    className="btn pf-btn-primary btn-sm px-3"
                                    disabled={reviewingId === msg.id}
                                    onClick={() => handleReview(msg.id, true)}
                                  >
                                    <i className="bi bi-check2-circle me-1" />
                                    {reviewingId === msg.id ? 'Applying...' : 'Approve & Apply'}
                                  </button>
                                  <button
                                    type="button"
                                    className="btn pf-btn-ghost btn-sm px-3"
                                    disabled={reviewingId === msg.id}
                                    onClick={() => handleReview(msg.id, false)}
                                  >
                                    Reject Draft
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            <div ref={threadEndRef} />
          </div>
        </div>

        {/* Bottom Floating ChatGPT Composer */}
        <div className="pf-ai-composer-wrap">
          <form
            className="pf-ai-composer"
            onSubmit={(e) => {
              e.preventDefault();
              if (!generating) sendPrompt();
            }}
          >
            {/* Context Chips */}
            <div className="d-flex flex-wrap gap-2 mb-1 pb-2 border-bottom" style={{ borderColor: 'var(--pf-border)' }}>
              <select
                aria-label="AI Feature Mode"
                className="form-select form-select-sm pf-ai-chip-select"
                value={featureType}
                onChange={(e) => setFeatureType(e.target.value)}
              >
                {FEATURES.map((f) => (
                  <option key={f.key} value={f.key}>{f.label}</option>
                ))}
              </select>

              <select
                aria-label="Project Context"
                className="form-select form-select-sm pf-ai-chip-select"
                value={projectId}
                onChange={(e) => {
                  setProjectId(e.target.value);
                  setTaskId('');
                }}
              >
                <option value="">All / No project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>

              {tasks.length > 0 && (
                <select
                  aria-label="Task Context"
                  className="form-select form-select-sm pf-ai-chip-select"
                  value={taskId}
                  onChange={(e) => setTaskId(e.target.value)}
                >
                  <option value="">No specific task</option>
                  {tasks.map((t) => (
                    <option key={t.id} value={t.id}>{t.title}</option>
                  ))}
                </select>
              )}

              {featureType === 'DISCUSSION_SUMMARY' && (
                <select
                  aria-label="Chat Room Context"
                  className="form-select form-select-sm pf-ai-chip-select"
                  value={chatRoomId}
                  onChange={(e) => setChatRoomId(e.target.value)}
                >
                  <option value="">Select chat room...</option>
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </select>
              )}
            </div>

            {/* Prompt Input + Send Button */}
            <div className="d-flex align-items-end gap-2 pt-1">
              <textarea
                ref={textareaRef}
                className="pf-ai-textarea"
                rows={2}
                placeholder={
                  featureType === 'GENERAL_CHAT'
                    ? 'Ask anything — coding, writing, emails, planning, or project help...'
                    : `Message ProjectFlow AI (${activeFeatureMeta.label})...`
                }
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
              />
              <button
                type="submit"
                className="pf-ai-send-btn"
                disabled={generating || (!input.trim() && !projectId && !taskId && !chatRoomId)}
                aria-label="Send prompt"
                title="Send prompt (Enter)"
              >
                <i className={`bi ${generating ? 'bi-hourglass-split' : 'bi-arrow-up'}`} />
              </button>
            </div>
          </form>
          <div className="text-center mt-2" style={{ fontSize: '0.65rem', color: 'var(--pf-text-muted)' }}>
            Ask any question freely. Task or project modifications always require your explicit approval.
          </div>
        </div>
      </section>
    </div>
  );
}
