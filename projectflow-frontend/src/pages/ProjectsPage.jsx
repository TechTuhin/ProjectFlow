import React, { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router-dom';
import { useOrg } from '../context/OrgContext';
import { orgApi, projectApi } from '../api/services';
import { extractErrorMessage } from '../api/axiosClient';
import { EmptyState, LoadingSpinner, PriorityBadge, StatusBadge } from '../components/UiBits';
import { formatDate } from '../utils/formatters';

export default function ProjectsPage() {
  const { activeOrgId } = useOrg();
  const [searchParams] = useSearchParams();
  const [projects, setProjects] = useState([]);
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [showArchived, setShowArchived] = useState(false);
  const [showModal, setShowModal] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { priority: 'MEDIUM', status: 'PLANNING' } });

  const loadData = useCallback(async () => {
    if (!activeOrgId) return;
    setLoading(true);
    setError('');
    try {
      const [projPage, teamList] = await Promise.all([
        projectApi.list(activeOrgId, { search: search || undefined, archived: showArchived, size: 50 }),
        orgApi.teams(activeOrgId),
      ]);
      setProjects(projPage?.content || []);
      setTeams(teamList || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [activeOrgId, search, showArchived]);

  useEffect(() => {
    setSearch(searchParams.get('search') || '');
  }, [searchParams]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onCreate = async (values) => {
    setError('');
    try {
      await projectApi.create(activeOrgId, {
        ...values,
        teamId: values.teamId || null,
        startDate: values.startDate || null,
        deadline: values.deadline || null,
      });
      reset({ priority: 'MEDIUM', status: 'PLANNING' });
      setShowModal(false);
      loadData();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-4">
        <div>
          <h3 className="fw-bold mb-0">Projects</h3>
          <p className="text-muted small mb-0">Manage active initiatives, deadlines, and Kanban boards.</p>
        </div>
        <button type="button" className="btn pf-btn-primary btn-sm px-3" onClick={() => setShowModal(true)}>
          <i className="bi bi-plus-lg me-1" /> New Project
        </button>
      </div>

      <div className="pf-card p-3 mb-4 d-flex gap-2 flex-wrap align-items-center">
        <input
          type="search"
          className="form-control form-control-sm"
          style={{ maxWidth: 280 }}
          placeholder="Search projects..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="form-check form-switch ms-auto mb-0">
          <input
            className="form-check-input"
            type="checkbox"
            id="showArchived"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
          />
          <label className="form-check-label small" htmlFor="showArchived">
            Show archived
          </label>
        </div>
      </div>

      {error && <div className="alert alert-danger small">{error}</div>}

      {loading ? (
        <LoadingSpinner label="Loading projects..." />
      ) : projects.length === 0 ? (
        <EmptyState
          icon="bi-folder2-open"
          title="No projects found"
          description="Create your first project to organize tasks and collaborate with your team."
        />
      ) : (
        <div className="row g-3">
          {projects.map((p) => (
            <div key={p.id} className="col-md-6 col-xl-4">
              <div className="pf-card p-4 h-100 d-flex flex-column">
                <div className="d-flex justify-content-between align-items-start mb-2">
                  <span className="badge bg-primary bg-opacity-10 text-primary fw-semibold">{p.code}</span>
                  <div className="d-flex gap-1">
                    <PriorityBadge value={p.priority} />
                    <StatusBadge value={p.status} />
                  </div>
                </div>
                <h5 className="fw-semibold mb-1">
                  <Link to={`/projects/${p.id}`} className="text-decoration-none" style={{ color: 'var(--pf-text)' }}>
                    {p.name}
                  </Link>
                </h5>
                <p className="text-muted small flex-grow-1">{p.description || 'No description provided.'}</p>

                <div className="mb-3">
                  <div className="d-flex justify-content-between small mb-1">
                    <span className="text-muted">Progress</span>
                    <span className="fw-semibold">{p.progressPercent}%</span>
                  </div>
                  <div className="progress" style={{ height: 6 }}>
                    <div className="progress-bar bg-primary" style={{ width: `${p.progressPercent}%` }} />
                  </div>
                </div>

                <div className="d-flex justify-content-between align-items-center small text-muted pt-2 border-top" style={{ borderColor: 'var(--pf-border)' }}>
                  <span>
                    <i className="bi bi-calendar3 me-1" />
                    {formatDate(p.deadline)}
                  </span>
                  <div className="d-flex gap-2">
                    <Link to={`/projects/${p.id}/board`} className="btn btn-sm btn-outline-primary py-0 px-2">
                      Board
                    </Link>
                    <Link to={`/projects/${p.id}`} className="btn btn-sm btn-outline-secondary py-0 px-2">
                      Details
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showModal && (
        <div className="modal d-block" style={{ background: 'rgba(15,23,42,0.5)' }} tabIndex="-1">
          <div className="modal-dialog modal-dialog-centered">
            <form className="modal-content" onSubmit={handleSubmit(onCreate)}>
              <div className="modal-header">
                <h5 className="modal-title fw-bold">Create Project</h5>
                <button type="button" className="btn-close" onClick={() => setShowModal(false)} />
              </div>
              <div className="modal-body">
                <div className="row g-3">
                  <div className="col-md-8">
                    <label className="form-label small fw-medium">Project Name</label>
                    <input
                      className={`form-control ${errors.name ? 'is-invalid' : ''}`}
                      {...register('name', { required: 'Name is required' })}
                    />
                  </div>
                  <div className="col-md-4">
                    <label className="form-label small fw-medium">Code</label>
                    <input
                      className={`form-control text-uppercase ${errors.code ? 'is-invalid' : ''}`}
                      placeholder="PF-1"
                      {...register('code', { required: 'Code required' })}
                    />
                  </div>
                  <div className="col-12">
                    <label className="form-label small fw-medium">Description</label>
                    <textarea className="form-control" rows={3} {...register('description')} />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-medium">Priority</label>
                    <select className="form-select" {...register('priority')}>
                      <option value="LOW">LOW</option>
                      <option value="MEDIUM">MEDIUM</option>
                      <option value="HIGH">HIGH</option>
                      <option value="CRITICAL">CRITICAL</option>
                    </select>
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-medium">Team</label>
                    <select className="form-select" {...register('teamId')}>
                      <option value="">Unassigned</option>
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>{t.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-medium">Start Date</label>
                    <input type="date" className="form-control" {...register('startDate')} />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-medium">Deadline</label>
                    <input type="date" className="form-control" {...register('deadline')} />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn pf-btn-primary btn-sm" disabled={isSubmitting}>
                  {isSubmitting ? 'Creating...' : 'Create Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
