import React, { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { EmptyState, MetricCard, PriorityBadge, StatusBadge } from '../../components/UiBits';
import { employeeApi } from '../../api/services';
import { extractErrorMessage } from '../../api/axiosClient';
import { formatDate, formatDateTime, formatFileSize } from '../../utils/formatters';

const BAR_COLORS = ['#0f1012', '#c99a2e', '#4d4a44', '#e0b84f', '#8e897f', '#26272b', '#b88c22'];

function prettyLabel(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function TaskCalendarSection({ calendarItems, onOpenTask }) {
  const [view, setView] = useState('month');
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const today = new Date();
  const todayKey = today.toISOString().slice(0, 10);

  const monthDays = useMemo(() => {
    const year = today.getFullYear();
    const month = today.getMonth();
    const first = new Date(year, month, 1);
    const startOffset = first.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < startOffset; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, key: dateStr });
    }
    return cells;
  }, [today.getFullYear(), today.getMonth()]);

  const weekDays = useMemo(() => {
    const start = new Date(today);
    start.setDate(today.getDate() - today.getDay());
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return {
        key: d.toISOString().slice(0, 10),
        label: d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }),
      };
    });
  }, [todayKey]);

  const itemsForDay = (dateKey) =>
    calendarItems.filter((item) => item.dueDate === dateKey || item.startDate === dateKey);

  const monthLabel = today.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const dayItems = itemsForDay(selectedDate);

  return (
    <div>
      <div className="pf-card p-3 p-md-4">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div>
            <h6 className="fw-bold mb-0">{monthLabel} · Task Schedule</h6>
            <div style={{ fontSize: '0.7rem', color: 'var(--pf-text-muted)' }}>
              Official deadlines are read-only for employees.
            </div>
          </div>
          <div className="d-flex gap-1 p-1 rounded-pill" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
            {['month', 'week', 'day'].map((mode) => (
              <button
                key={mode}
                type="button"
                className={`btn btn-sm rounded-pill px-3 py-0 ${view === mode ? 'pf-btn-primary' : 'border-0'}`}
                onClick={() => setView(mode)}
              >
                {prettyLabel(mode)}
              </button>
            ))}
          </div>
        </div>

        {view === 'month' && (
          <div>
            <div className="d-grid gap-1 mb-1 text-center fw-semibold" style={{ gridTemplateColumns: 'repeat(7, 1fr)', fontSize: '0.67rem', color: 'var(--pf-text-muted)' }}>
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d} className="py-1">{d}</div>
              ))}
            </div>
            <div className="d-grid gap-1" style={{ gridTemplateColumns: 'repeat(7, 1fr)' }}>
              {monthDays.map((cell, idx) => {
                if (!cell) return <div key={`empty-${idx}`} style={{ minHeight: 74 }} />;
                const items = itemsForDay(cell.key);
                const isToday = cell.key === todayKey;
                const isSelected = cell.key === selectedDate;
                return (
                  <button
                    key={cell.key}
                    type="button"
                    className="btn text-start p-2 rounded-3 d-flex flex-column justify-content-between"
                    style={{
                      minHeight: 74,
                      background: isSelected ? 'var(--pf-gold-soft)' : 'var(--pf-surface-muted)',
                      border: `1px solid ${isToday || isSelected ? 'var(--pf-gold)' : 'var(--pf-border)'}`,
                      color: 'var(--pf-text)',
                    }}
                    onClick={() => {
                      setSelectedDate(cell.key);
                    }}
                  >
                    <div className="d-flex justify-content-between align-items-center w-100" style={{ fontSize: '0.72rem' }}>
                      <strong className={isToday ? 'text-warning' : ''}>{cell.day}</strong>
                      {items.some((i) => i.overdue) && (
                        <span className="rounded-circle" style={{ width: 6, height: 6, background: '#991b1b' }} title="Overdue task" />
                      )}
                    </div>
                    <div className="d-flex flex-column gap-1 w-100 overflow-hidden mt-1">
                      {items.slice(0, 2).map((item) => (
                        <div
                          key={item.taskId}
                          className="text-truncate rounded px-1"
                          style={{
                            fontSize: '0.62rem',
                            background: item.overdue ? '#0f1012' : 'var(--pf-gold)',
                            color: item.overdue ? '#e2b84e' : '#0f1012',
                          }}
                        >
                          {item.title}
                        </div>
                      ))}
                      {items.length > 2 && (
                        <div style={{ fontSize: '0.6rem', color: 'var(--pf-text-muted)' }}>+{items.length - 2} more</div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {view === 'week' && (
          <div className="row g-2">
            {weekDays.map((day) => {
              const items = itemsForDay(day.key);
              return (
                <div key={day.key} className="col-md-6 col-xl">
                  <div className="p-2 rounded-3 h-100" style={{ background: 'var(--pf-surface-muted)', border: `1px solid ${day.key === todayKey ? 'var(--pf-gold)' : 'var(--pf-border)'}` }}>
                    <div className="fw-bold mb-2" style={{ fontSize: '0.74rem' }}>{day.label}</div>
                    {items.length === 0 ? (
                      <div style={{ fontSize: '0.68rem', color: 'var(--pf-text-muted)' }}>No tasks</div>
                    ) : (
                      <div className="d-flex flex-column gap-1">
                        {items.map((item) => (
                          <button
                            key={item.taskId}
                            type="button"
                            className="btn w-100 text-start p-2 rounded-2"
                            style={{ background: 'var(--pf-surface)', border: '1px solid var(--pf-border)', color: 'var(--pf-text)', fontSize: '0.72rem' }}
                            onClick={() => onOpenTask(item.taskId)}
                          >
                            <div className="fw-semibold text-truncate">{item.title}</div>
                            <div style={{ fontSize: '0.64rem', color: item.overdue ? '#991b1b' : 'var(--pf-text-muted)' }}>
                              {item.projectName} {item.overdue ? '· Overdue' : ''}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {view === 'day' && (
          <div>
            <div className="d-flex align-items-center gap-2 mb-3">
              <label className="small fw-semibold mb-0" htmlFor="emp-day-picker">Select date:</label>
              <input
                id="emp-day-picker"
                type="date"
                className="form-control form-control-sm"
                style={{ maxWidth: 180 }}
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
              />
            </div>
            {dayItems.length === 0 ? (
              <EmptyState icon="bi-calendar" title="No tasks scheduled" description={`No tasks due or starting on ${selectedDate}.`} />
            ) : (
              <div className="d-flex flex-column gap-2">
                {dayItems.map((item) => (
                  <button
                    key={item.taskId}
                    type="button"
                    className="btn w-100 text-start p-3 rounded-3 d-flex justify-content-between align-items-center gap-2"
                    style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)', color: 'var(--pf-text)' }}
                    onClick={() => onOpenTask(item.taskId)}
                  >
                    <div>
                      <div className="fw-semibold" style={{ fontSize: '0.82rem' }}>{item.title}</div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--pf-text-muted)' }}>{item.projectName} · {item.progressPercent}% complete</div>
                    </div>
                    <div className="d-flex gap-1">
                      <PriorityBadge value={item.priority} />
                      <StatusBadge value={item.overdue ? 'OVERDUE' : item.status} />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {view === 'month' && dayItems.length > 0 && (
          <div className="mt-3 pt-3 border-top" style={{ borderColor: 'var(--pf-border)' }}>
            <h6 className="fw-bold mb-2">Tasks on {formatDate(selectedDate)}</h6>
            <div className="d-flex flex-column gap-2">
              {dayItems.map((item) => (
                <button
                  key={item.taskId}
                  type="button"
                  className="btn w-100 text-start p-2 px-3 rounded-3 d-flex justify-content-between align-items-center"
                  style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)', color: 'var(--pf-text)' }}
                  onClick={() => onOpenTask(item.taskId)}
                >
                  <div>
                    <div className="fw-semibold" style={{ fontSize: '0.79rem' }}>{item.title}</div>
                    <div style={{ fontSize: '0.68rem', color: 'var(--pf-text-muted)' }}>{item.projectName}</div>
                  </div>
                  <StatusBadge value={item.overdue ? 'OVERDUE' : item.status} />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function MyDeadlinesSection({ tasks, onOpenTask }) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const in7 = new Date();
  in7.setDate(in7.getDate() + 7);
  const in7Str = in7.toISOString().slice(0, 10);

  const openTasks = tasks.filter((t) => t.status !== 'DONE' && t.status !== 'COMPLETED' && t.dueDate);
  const groups = [
    { key: 'overdue', title: 'Overdue', items: openTasks.filter((t) => t.dueDate < todayStr), accent: 'pf-pill-danger' },
    { key: 'today', title: 'Due Today', items: openTasks.filter((t) => t.dueDate === todayStr), accent: 'pf-pill-gold' },
    { key: 'week', title: 'Next 7 Days', items: openTasks.filter((t) => t.dueDate > todayStr && t.dueDate <= in7Str), accent: 'pf-pill-muted' },
    { key: 'later', title: 'Upcoming Later', items: openTasks.filter((t) => t.dueDate > in7Str), accent: 'pf-pill-muted' },
  ];

  return (
    <div className="row g-3">
      {groups.map((g) => (
        <div key={g.key} className="col-md-6">
          <div className="pf-card p-3 p-md-4 h-100">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="fw-bold mb-0">{g.title}</h6>
              <span className={g.accent}>{g.items.length}</span>
            </div>
            {g.items.length === 0 ? (
              <p className="small mb-0" style={{ color: 'var(--pf-text-muted)' }}>No tasks in this deadline window.</p>
            ) : (
              <div className="d-flex flex-column gap-2">
                {g.items.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className="btn w-100 text-start p-2 px-3 rounded-3 d-flex justify-content-between align-items-center gap-2"
                    style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)', color: 'var(--pf-text)' }}
                    onClick={() => onOpenTask(t.id)}
                  >
                    <div className="min-width-0">
                      <div className="fw-semibold text-truncate" style={{ fontSize: '0.78rem' }}>{t.title}</div>
                      <div style={{ fontSize: '0.68rem', color: 'var(--pf-text-muted)' }}>{t.projectName} · {formatDate(t.dueDate)}</div>
                    </div>
                    <PriorityBadge value={t.priority} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

export function FilesDocumentsSection({ files, tasks, onRefresh }) {
  const [selectedTaskId, setSelectedTaskId] = useState(tasks[0]?.id || '');
  const [fileObj, setFileObj] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const handleUpload = async (e) => {
    e.preventDefault();
    const targetTaskId = selectedTaskId || tasks[0]?.id;
    if (!targetTaskId || !fileObj) return;
    setUploading(true);
    setMsg('');
    setErr('');
    try {
      await employeeApi.uploadFile(targetTaskId, fileObj);
      setFileObj(null);
      setMsg('File uploaded securely.');
      await onRefresh();
    } catch (ex) {
      setErr(extractErrorMessage(ex));
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (f) => {
    try {
      const res = await employeeApi.downloadFile(f.taskId, f.id);
      const url = window.URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = f.fileName || 'download';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (ex) {
      setErr(extractErrorMessage(ex));
    }
  };

  return (
    <div>
      {err && <div className="alert alert-danger py-2 small rounded-3">{err}</div>}
      {msg && <div className="alert alert-success py-2 small rounded-3">{msg}</div>}

      <div className="pf-card p-3 p-md-4 mb-3">
        <h6 className="fw-bold mb-2">Upload Work File</h6>
        <p className="small mb-3" style={{ color: 'var(--pf-text-muted)' }}>
          Max 10 MB. Allowed types: pdf, doc(x), xls(x), ppt(x), txt, csv, md, png, jpg, webp, gif, zip.
        </p>
        <form className="row g-2 align-items-center" onSubmit={handleUpload}>
          <div className="col-md-4">
            <select
              className="form-select form-select-sm"
              value={selectedTaskId || tasks[0]?.id || ''}
              onChange={(e) => setSelectedTaskId(e.target.value)}
              disabled={tasks.length === 0}
            >
              {tasks.length === 0 && <option value="">No assigned tasks available</option>}
              {tasks.map((t) => (
                <option key={t.id} value={t.id}>{t.title} ({t.projectName})</option>
              ))}
            </select>
          </div>
          <div className="col-md-5">
            <input type="file" className="form-control form-control-sm" onChange={(e) => setFileObj(e.target.files?.[0] || null)} />
          </div>
          <div className="col-md-3 d-grid">
            <button type="submit" className="btn pf-btn-primary btn-sm" disabled={uploading || !fileObj || tasks.length === 0}>
              <i className="bi bi-cloud-upload me-1" /> {uploading ? 'Uploading...' : 'Upload Document'}
            </button>
          </div>
        </form>
      </div>

      {files.length === 0 ? (
        <EmptyState icon="bi-folder-symlink" title="No authorized files yet" description="Files uploaded to your assigned project tasks will appear here." />
      ) : (
        <div className="pf-card p-3">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead>
                <tr><th>File</th><th>Project</th><th>Task</th><th>Uploaded By</th><th>Size</th><th>Date</th><th /></tr>
              </thead>
              <tbody>
                {files.map((f) => (
                  <tr key={f.id}>
                    <td className="fw-semibold"><i className="bi bi-file-earmark-text me-1" />{f.fileName}</td>
                    <td>{f.projectName}</td>
                    <td>{f.taskTitle}</td>
                    <td>{f.uploadedByName}</td>
                    <td>{formatFileSize(f.fileSize)}</td>
                    <td style={{ color: 'var(--pf-text-muted)' }}>{formatDateTime(f.createdAt)}</td>
                    <td className="text-end">
                      <button type="button" className="btn pf-btn-ghost btn-sm py-0 px-2" onClick={() => handleDownload(f)}>
                        <i className="bi bi-download me-1" /> Download
                      </button>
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

export function MyPerformanceSection({ performance }) {
  if (!performance) return null;
  const chartData = performance.tasksByStatus || [];

  return (
    <div>
      <div className="row g-3 mb-3">
        <div className="col-6 col-xl-3"><MetricCard label="Assigned Tasks" value={performance.totalAssigned} icon="bi-list-task" accent="dark" /></div>
        <div className="col-6 col-xl-3"><MetricCard label="Completed Tasks" value={performance.completed} icon="bi-check2-circle" accent="gold" hint={`${performance.completionRate}% completion rate`} /></div>
        <div className="col-6 col-xl-3"><MetricCard label="Pending / Active" value={performance.pending + performance.inProgress} icon="bi-hourglass-split" accent="info" /></div>
        <div className="col-6 col-xl-3"><MetricCard label="On-Time Rate" value={`${performance.onTimeCompletionRate}%`} icon="bi-award" accent="gold" hint={`${performance.completedOnTime}/${performance.completedWithDeadline} on time`} /></div>
      </div>

      <div className="row g-3 mb-3">
        <div className="col-lg-6">
          <div className="pf-card p-3 p-md-4 h-100">
            <h6 className="fw-bold mb-3">Task Distribution (Recorded)</h6>
            <div style={{ width: '100%', height: 230 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }} barSize={26}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--pf-border)" />
                  <XAxis dataKey="name" tickFormatter={prettyLabel} tick={{ fontSize: 10, fill: 'var(--pf-text-muted)' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: 'var(--pf-text-muted)' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid var(--pf-border)', background: 'var(--pf-surface)', fontSize: 12 }} />
                  <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                    {chartData.map((_, idx) => <Cell key={idx} fill={BAR_COLORS[idx % BAR_COLORS.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
        <div className="col-lg-6">
          <div className="pf-card p-3 p-md-4 h-100">
            <h6 className="fw-bold mb-3">Recent Activity</h6>
            {(performance.recentActivity || []).length === 0 ? (
              <p className="small mb-0" style={{ color: 'var(--pf-text-muted)' }}>No recorded task activity yet.</p>
            ) : (
              <div className="d-flex flex-column gap-2" style={{ maxHeight: 230, overflowY: 'auto' }}>
                {performance.recentActivity.map((a) => (
                  <div key={a.id} className="pb-2 border-bottom" style={{ borderColor: 'var(--pf-border)', fontSize: '0.75rem' }}>
                    <div className="d-flex justify-content-between">
                      <strong>{prettyLabel(a.action)}</strong>
                      <span style={{ color: 'var(--pf-text-muted)', fontSize: '0.66rem' }}>{formatDateTime(a.createdAt)}</span>
                    </div>
                    <div style={{ color: 'var(--pf-text-muted)' }}>{a.details}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="pf-card p-3 p-md-4">
        <h6 className="fw-bold mb-3">Project Participation History</h6>
        {(performance.projectHistory || []).length === 0 ? (
          <p className="small mb-0" style={{ color: 'var(--pf-text-muted)' }}>No assigned project history yet.</p>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead><tr><th>Project</th><th>Status</th><th>My Tasks</th><th>Completed</th><th>Progress</th><th>Deadline</th></tr></thead>
              <tbody>
                {performance.projectHistory.map((p) => (
                  <tr key={p.id}>
                    <td className="fw-semibold">{p.name} <span style={{ color: 'var(--pf-text-muted)', fontWeight: 400 }}>({p.code})</span></td>
                    <td><StatusBadge value={p.status} /></td>
                    <td className="pf-tabular">{p.myTaskCount}</td>
                    <td className="pf-tabular">{p.myCompletedTaskCount}</td>
                    <td className="pf-tabular">{p.progressPercent}%</td>
                    <td>{p.deadline ? formatDate(p.deadline) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function MyProfileSection({ profile, onSaved }) {
  const [form, setForm] = useState({
    fullName: profile?.fullName || '',
    jobTitle: profile?.jobTitle || '',
    phoneNumber: profile?.phoneNumber || '',
    country: profile?.country || '',
    department: profile?.department || '',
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
      const updated = await employeeApi.updateProfile(form);
      setMsg('Profile updated successfully.');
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
          <h6 className="fw-bold mb-3">Account Details (Read-only)</h6>
          <div className="d-flex flex-column gap-2" style={{ fontSize: '0.8rem' }}>
            <div><span style={{ color: 'var(--pf-text-muted)' }}>Email:</span> <strong>{profile.email}</strong></div>
            <div><span style={{ color: 'var(--pf-text-muted)' }}>Role:</span> <span className="pf-pill-gold">{String(profile.role || '').replace(/_/g, ' ')}</span></div>
            <div><span style={{ color: 'var(--pf-text-muted)' }}>Auth Provider:</span> <strong>{profile.authProvider}</strong></div>
            <div><span style={{ color: 'var(--pf-text-muted)' }}>Email Verified:</span> <strong>{profile.emailVerified ? 'Yes' : 'No'}</strong></div>
            <div><span style={{ color: 'var(--pf-text-muted)' }}>Organizations:</span> <strong>{(profile.organizations || []).join(', ') || 'None'}</strong></div>
            <div><span style={{ color: 'var(--pf-text-muted)' }}>Last Login:</span> <strong>{profile.lastLoginAt ? formatDateTime(profile.lastLoginAt) : '—'}</strong></div>
          </div>
          <p className="mt-3 mb-0" style={{ fontSize: '0.7rem', color: 'var(--pf-text-muted)' }}>
            Role, organization membership, and email are strictly managed by your Organization Admin.
          </p>
        </div>
      </div>

      <div className="col-lg-7">
        <div className="pf-card p-3 p-md-4">
          <h6 className="fw-bold mb-3">Update Profile</h6>
          {err && <div className="alert alert-danger py-2 small rounded-3">{err}</div>}
          {msg && <div className="alert alert-success py-2 small rounded-3">{msg}</div>}
          <form onSubmit={handleSubmit}>
            <div className="row g-3">
              <div className="col-md-6">
                <label className="form-label small fw-medium">Full Name</label>
                <input className="form-control form-control-sm" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-medium">Job Title</label>
                <input className="form-control form-control-sm" value={form.jobTitle} onChange={(e) => setForm({ ...form, jobTitle: e.target.value })} />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-medium">Department</label>
                <input className="form-control form-control-sm" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-medium">Phone Number</label>
                <input className="form-control form-control-sm" value={form.phoneNumber} onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })} />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-medium">Country</label>
                <input className="form-control form-control-sm" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-medium">Theme Preference</label>
                <select className="form-select form-select-sm" value={form.themePreference} onChange={(e) => setForm({ ...form, themePreference: e.target.value })}>
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                </select>
              </div>
            </div>
            <div className="mt-3 text-end">
              <button type="submit" className="btn pf-btn-primary btn-sm px-4" disabled={saving}>
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
