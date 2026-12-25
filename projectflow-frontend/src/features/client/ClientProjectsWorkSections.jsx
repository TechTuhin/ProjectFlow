import React, { useState } from 'react';
import { EmptyState, PriorityBadge, StatusBadge } from '../../components/UiBits';
import { clientApi } from '../../api/services';
import { extractErrorMessage } from '../../api/axiosClient';
import { formatDate, formatDateTime, formatFileSize } from '../../utils/formatters';

function downloadBlob(blob, fileName) {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName || 'download';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

export function ClientProjectsSection({ projects, selectedProject, onOpenProject, onCloseDetail, onDownloadFile }) {
  if (selectedProject) {
    return (
      <div>
        <button type="button" className="btn pf-btn-ghost btn-sm mb-3" onClick={onCloseDetail}>
          <i className="bi bi-arrow-left me-1" /> Back to My Projects
        </button>

        <div className="pf-card p-3 p-md-4 mb-3">
          <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
            <div>
              <span className="pf-pill-muted me-2">{selectedProject.organizationName}</span>
              <StatusBadge value={selectedProject.overdue ? 'OVERDUE' : selectedProject.status} />
              <h5 className="fw-bold mt-2 mb-1">{selectedProject.name}</h5>
              <p className="small mb-0" style={{ color: 'var(--pf-text-muted)' }}>{selectedProject.description || 'No description provided.'}</p>
            </div>
            <div className="text-end">
              <PriorityBadge value={selectedProject.priority} />
              <div style={{ fontSize: '0.72rem', color: 'var(--pf-text-muted)' }} className="mt-2">
                PM: <strong>{selectedProject.projectManagerName}</strong>
              </div>
              <div style={{ fontSize: '0.72rem', color: selectedProject.overdue ? '#991b1b' : 'var(--pf-text-muted)' }}>
                Deadline: {selectedProject.deadline ? formatDate(selectedProject.deadline) : 'TBD'}
              </div>
            </div>
          </div>
          <div className="mt-3">
            <div className="d-flex justify-content-between small mb-1">
              <span style={{ color: 'var(--pf-text-muted)' }}>Overall Project Progress</span>
              <strong className="pf-tabular">{selectedProject.progressPercent}%</strong>
            </div>
            <div className="progress" style={{ height: 7 }}><div className="progress-bar" style={{ width: `${selectedProject.progressPercent}%` }} /></div>
          </div>
        </div>

        <div className="row g-3">
          <div className="col-lg-6">
            <div className="pf-card p-3 p-md-4 h-100">
              <h6 className="fw-bold mb-3">Milestones ({selectedProject.milestones?.length || 0})</h6>
              {(selectedProject.milestones || []).length === 0 ? (
                <p className="small mb-0" style={{ color: 'var(--pf-text-muted)' }}>No milestones defined yet.</p>
              ) : (
                <div className="d-flex flex-column gap-2">
                  {selectedProject.milestones.map((m) => (
                    <div key={m.id} className="d-flex justify-content-between align-items-center py-1 border-bottom" style={{ borderColor: 'var(--pf-border)', fontSize: '0.78rem' }}>
                      <div>
                        <div className="fw-semibold">{m.title}</div>
                        <div style={{ fontSize: '0.67rem', color: 'var(--pf-text-muted)' }}>Due: {m.dueDate ? formatDate(m.dueDate) : 'TBD'}</div>
                      </div>
                      <StatusBadge value={m.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="col-lg-6">
            <div className="pf-card p-3 p-md-4 h-100">
              <h6 className="fw-bold mb-3">Shared Documents ({selectedProject.files?.length || 0})</h6>
              {(selectedProject.files || []).length === 0 ? (
                <p className="small mb-0" style={{ color: 'var(--pf-text-muted)' }}>No shared files yet.</p>
              ) : (
                <div className="d-flex flex-column gap-2">
                  {selectedProject.files.map((f) => (
                    <div key={f.id} className="d-flex justify-content-between align-items-center py-1 border-bottom" style={{ borderColor: 'var(--pf-border)', fontSize: '0.77rem' }}>
                      <div className="min-width-0">
                        <div className="fw-medium text-truncate">{f.fileName}</div>
                        <div style={{ fontSize: '0.67rem', color: 'var(--pf-text-muted)' }}>{formatFileSize(f.fileSize)}</div>
                      </div>
                      <button type="button" className="btn pf-btn-ghost btn-sm py-0 px-2" onClick={() => onDownloadFile(f)}>Download</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return projects.length === 0 ? (
    <EmptyState icon="bi-kanban" title="No linked projects yet" description="Accept a proposal or submit a project request to start collaborating with an organization." />
  ) : (
    <div className="row g-3">
      {projects.map((p) => (
        <div key={p.id} className="col-md-6 col-xl-4">
          <div className="pf-card pf-card-hover p-3 h-100 d-flex flex-column justify-content-between">
            <div>
              <div className="d-flex justify-content-between align-items-center mb-2">
                <span className="pf-pill-muted">{p.organizationName}</span>
                <StatusBadge value={p.overdue ? 'OVERDUE' : p.status} />
              </div>
              <h6 className="fw-bold mb-1">{p.name}</h6>
              <p className="small mb-3" style={{ color: 'var(--pf-text-muted)', fontSize: '0.75rem' }}>{p.description || 'No description.'}</p>
            </div>
            <div>
              <div className="d-flex justify-content-between mb-1" style={{ fontSize: '0.71rem' }}>
                <span style={{ color: 'var(--pf-text-muted)' }}>PM: {p.projectManagerName}</span>
                <strong className="pf-tabular">{p.progressPercent}%</strong>
              </div>
              <div className="progress mb-2" style={{ height: 5 }}><div className="progress-bar" style={{ width: `${p.progressPercent}%` }} /></div>
              <div className="d-flex justify-content-between align-items-center" style={{ fontSize: '0.69rem', color: 'var(--pf-text-muted)' }}>
                <span>{p.completedMilestoneCount}/{p.milestoneCount} milestones · {p.deadline ? formatDate(p.deadline) : 'TBD'}</span>
                <button type="button" className="btn pf-btn-primary btn-sm py-0 px-3" onClick={() => onOpenProject(p.id)}>View</button>
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function ClientDeliverablesSection({ deliverables, onApprove, onRequestRevision }) {
  const [noteMap, setNoteMap] = useState({});

  return deliverables.length === 0 ? (
    <EmptyState icon="bi-box-seam" title="No deliverables submitted" description="Completed deliverables submitted for your review will appear here." />
  ) : (
    <div className="d-flex flex-column gap-3">
      {deliverables.map((d) => (
        <div key={d.id} className="pf-card p-3 p-md-4">
          <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
            <div>
              <span className="pf-pill-muted me-2">{d.projectName}</span>
              <h6 className="fw-bold mt-2 mb-1">{d.title}</h6>
              <div className="small" style={{ color: 'var(--pf-text-muted)' }}>{d.submissionNote || d.description || 'Submitted for review.'}</div>
            </div>
            <StatusBadge value={d.reviewStatus} />
          </div>
          {d.reviewStatus !== 'APPROVED' && (
            <div className="d-flex flex-wrap gap-2 align-items-center mt-2 pt-2 border-top" style={{ borderColor: 'var(--pf-border)' }}>
              <input
                className="form-control form-control-sm"
                style={{ maxWidth: 300 }}
                placeholder="Review comment or revision request..."
                value={noteMap[d.id] || ''}
                onChange={(e) => setNoteMap({ ...noteMap, [d.id]: e.target.value })}
              />
              <button type="button" className="btn pf-btn-primary btn-sm" onClick={() => onApprove(d.id, noteMap[d.id] || '')}>Approve Deliverable</button>
              <button type="button" className="btn pf-btn-ghost btn-sm" onClick={() => onRequestRevision(d.id, noteMap[d.id] || '')}>Request Revision</button>
            </div>
          )}
          {(d.reviews || []).length > 0 && (
            <div className="mt-3 pt-2 border-top" style={{ borderColor: 'var(--pf-border)' }}>
              <div className="fw-semibold mb-1" style={{ fontSize: '0.7rem', color: 'var(--pf-text-muted)' }}>Review History</div>
              {d.reviews.map((r) => (
                <div key={r.id} style={{ fontSize: '0.71rem', color: 'var(--pf-text-muted)' }}>
                  <strong>{r.reviewerName}</strong> · <span className="fw-semibold">{r.decision}</span> · {r.comment || '—'} · {formatDateTime(r.createdAt)}
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export function ClientMessagesSection({ projects }) {
  const [selectedProjectId, setSelectedProjectId] = useState(projects[0]?.id || '');
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [loadedId, setLoadedId] = useState('');
  const [err, setErr] = useState('');

  const loadMsgs = async (pid) => {
    if (!pid) return;
    try {
      const data = await clientApi.messages(pid);
      setMessages(data || []);
      setLoadedId(pid);
      setErr('');
    } catch (ex) {
      setErr(extractErrorMessage(ex));
    }
  };

  if (projects.length > 0 && !loadedId) {
    const pid = selectedProjectId || projects[0].id;
    loadMsgs(pid);
  }

  const handleSend = async (e) => {
    e.preventDefault();
    const pid = selectedProjectId || projects[0]?.id;
    if (!pid || !text.trim()) return;
    try {
      await clientApi.sendMessage(pid, text.trim());
      setText('');
      await loadMsgs(pid);
    } catch (ex) {
      setErr(extractErrorMessage(ex));
    }
  };

  if (projects.length === 0) {
    return <EmptyState icon="bi-chat-dots" title="No active project chats" description="Once you have an approved project, you can message the project team here." />;
  }

  return (
    <div className="pf-card p-3 p-md-4">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <h6 className="fw-bold mb-0">Project Messages</h6>
        <select
          className="form-select form-select-sm"
          style={{ maxWidth: 260 }}
          value={selectedProjectId || projects[0].id}
          onChange={(e) => {
            setSelectedProjectId(e.target.value);
            loadMsgs(e.target.value);
          }}
        >
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.organizationName})</option>)}
        </select>
      </div>
      {err && <div className="alert alert-danger py-2 small rounded-3">{err}</div>}
      <div className="p-3 rounded-3 mb-3 d-flex flex-column gap-2" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)', minHeight: 240, maxHeight: 360, overflowY: 'auto' }}>
        {messages.length === 0 ? (
          <div className="small text-center my-auto" style={{ color: 'var(--pf-text-muted)' }}>No messages yet. Start the conversation below.</div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="p-2 px-3 rounded-3" style={{ background: 'var(--pf-surface)', border: '1px solid var(--pf-border)' }}>
              <div className="d-flex justify-content-between" style={{ fontSize: '0.69rem' }}>
                <strong>{m.senderName}</strong>
                <span style={{ color: 'var(--pf-text-muted)' }}>{formatDateTime(m.createdAt)}</span>
              </div>
              <div className="small mt-1">{m.content}</div>
            </div>
          ))
        )}
      </div>
      <form className="d-flex gap-2" onSubmit={handleSend}>
        <input className="form-control form-control-sm" placeholder="Type your message to the project team..." value={text} onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="btn pf-btn-primary btn-sm px-4">Send</button>
      </form>
    </div>
  );
}

export function ClientFilesSection({ files }) {
  const [err, setErr] = useState('');
  const handleDownload = async (f) => {
    try {
      const res = await clientApi.downloadFile(f.taskId, f.id);
      downloadBlob(res.data, f.fileName);
    } catch (ex) {
      setErr(extractErrorMessage(ex));
    }
  };
  return (
    <div>
      {err && <div className="alert alert-danger py-2 small rounded-3">{err}</div>}
      {files.length === 0 ? (
        <EmptyState icon="bi-folder-symlink" title="No shared files" description="Approved documents and deliverables shared by your project teams appear here." />
      ) : (
        <div className="pf-card p-3">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead><tr><th>File</th><th>Project</th><th>Size</th><th>Date</th><th /></tr></thead>
              <tbody>
                {files.map((f) => (
                  <tr key={f.id}>
                    <td className="fw-semibold"><i className="bi bi-file-earmark-text me-1" />{f.fileName}</td>
                    <td>{f.projectName}</td>
                    <td>{formatFileSize(f.fileSize)}</td>
                    <td style={{ color: 'var(--pf-text-muted)' }}>{formatDateTime(f.createdAt)}</td>
                    <td className="text-end">
                      <button type="button" className="btn pf-btn-ghost btn-sm py-0 px-2" onClick={() => handleDownload(f)}>Download</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export function ClientMeetingsSection({ meetings }) {
  return meetings.length === 0 ? (
    <EmptyState icon="bi-calendar-event" title="No meetings scheduled" description="Meetings shared by your project organizations will appear here." />
  ) : (
    <div className="pf-card p-3">
      <div className="table-responsive">
        <table className="table table-hover align-middle mb-0">
          <thead><tr><th>Title</th><th>Organization</th><th>Project</th><th>Scheduled</th><th>Duration</th><th>Status</th><th /></tr></thead>
          <tbody>
            {meetings.map((m) => (
              <tr key={m.id}>
                <td className="fw-semibold">{m.title}</td>
                <td>{m.organizationName}</td>
                <td>{m.projectName || '—'}</td>
                <td>{formatDateTime(m.scheduledAt)}</td>
                <td>{m.durationMinutes} min</td>
                <td><StatusBadge value={m.status} /></td>
                <td className="text-end">
                  {m.meetingUrl && (
                    <a href={m.meetingUrl} target="_blank" rel="noopener noreferrer" className="btn pf-btn-primary btn-sm py-0 px-3">
                      Join
                    </a>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ClientProfileSection({ profile, onSaved }) {
  const [form, setForm] = useState({
    fullName: profile?.fullName || '',
    phoneNumber: profile?.phoneNumber || '',
    companyName: profile?.companyName || '',
    country: profile?.country || '',
    themePreference: profile?.themePreference || 'light',
  });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  if (!profile) return null;
  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const updated = await clientApi.updateProfile(form);
      setMsg('Profile saved.');
      onSaved(updated);
    } catch (ex) {
      setErr(extractErrorMessage(ex));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="row g-3">
      <div className="col-lg-5">
        <div className="pf-card p-3 p-md-4 h-100">
          <h6 className="fw-bold mb-3">Client Account (Read-only)</h6>
          <div className="d-flex flex-column gap-2" style={{ fontSize: '0.8rem' }}>
            <div><span style={{ color: 'var(--pf-text-muted)' }}>Email:</span> <strong>{profile.email}</strong></div>
            <div><span style={{ color: 'var(--pf-text-muted)' }}>Role:</span> <span className="pf-pill-gold">{profile.role}</span></div>
            <div><span style={{ color: 'var(--pf-text-muted)' }}>Auth Provider:</span> <strong>{profile.authProvider}</strong></div>
            <div><span style={{ color: 'var(--pf-text-muted)' }}>Email Verified:</span> <strong>{profile.emailVerified ? 'Yes' : 'No'}</strong></div>
          </div>
        </div>
      </div>
      <div className="col-lg-7">
        <div className="pf-card p-3 p-md-4">
          <h6 className="fw-bold mb-3">Update Profile</h6>
          {err && <div className="alert alert-danger py-2 small rounded-3">{err}</div>}
          {msg && <div className="alert alert-success py-2 small rounded-3">{msg}</div>}
          <form onSubmit={handleSubmit}>
            <div className="row g-2">
              <div className="col-md-6"><label className="form-label small fw-medium">Full Name</label><input className="form-control form-control-sm" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required /></div>
              <div className="col-md-6"><label className="form-label small fw-medium">Company Name</label><input className="form-control form-control-sm" value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} /></div>
              <div className="col-md-6"><label className="form-label small fw-medium">Phone Number</label><input className="form-control form-control-sm" value={form.phoneNumber} onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })} /></div>
              <div className="col-md-6"><label className="form-label small fw-medium">Country</label><input className="form-control form-control-sm" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} /></div>
            </div>
            <div className="text-end mt-3">
              <button type="submit" className="btn pf-btn-primary btn-sm px-4" disabled={saving}>{saving ? 'Saving...' : 'Save Changes'}</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
