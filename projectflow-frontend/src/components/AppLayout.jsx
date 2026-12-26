import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useOrg } from '../context/OrgContext';
import { useTheme } from '../context/ThemeContext';
import { projectApi, systemApi } from '../api/services';
import MaintenancePage from '../pages/MaintenancePage';

function SidebarGroup({ label, isExpanded, isOpen, onToggle, children }) {
  return (
    <div className="pf-nav-group">
      {isExpanded ? (
        <button
          type="button"
          className="pf-group-toggle"
          onClick={onToggle}
          aria-expanded={isOpen}
        >
          <span>{label}</span>
          <i className={`bi bi-chevron-down pf-group-chevron ${isOpen ? 'open' : ''}`} />
        </button>
      ) : (
        <div className="pf-group-divider" aria-hidden="true" />
      )}
      <div className={`pf-group-body ${!isExpanded || isOpen ? 'open' : ''}`}>
        {children}
      </div>
    </div>
  );
}

export default function AppLayout() {
  const { user, logout } = useAuth();
  const { organizations, activeOrgId, selectOrg, unreadNotifications, activeOrg } = useOrg();
  const { theme, toggleTheme } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(false); // mobile drawer
  const [sidebarExpanded, setSidebarExpanded] = useState(false); // desktop hover/click expand
  const [sidebarPinned, setSidebarPinned] = useState(false); // desktop pin lock
  const [openGroups, setOpenGroups] = useState({
    dashboard: true,
    apps: true,
    projects: true,
    pages: true,
  });
  const [recentProjects, setRecentProjects] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [maintenanceState, setMaintenanceState] = useState({ maintenanceMode: false, supportEmail: '', message: '' });
  const closeTimerRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();

  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const isClientOnly = user?.role === 'CLIENT';
  const effectiveOrgRole = isClientOnly ? 'CLIENT' : (activeOrg?.myRole || user?.role);
  const isCeo = effectiveOrgRole === 'CEO';
  const isOrgAdmin = isSuperAdmin || effectiveOrgRole === 'ORGANIZATION_ADMIN';
  const isEmployeeRole = effectiveOrgRole === 'EMPLOYEE' || effectiveOrgRole === 'TEAM_MEMBER';
  const isPmRole = effectiveOrgRole === 'PROJECT_MANAGER';
  const isMarketingRole = effectiveOrgRole === 'MARKETING_MANAGER' || isClientOnly;
  const canUseCommonProfile = !isSuperAdmin && !isOrgAdmin && ['CEO', 'PROJECT_MANAGER', 'EMPLOYEE', 'CLIENT'].includes(effectiveOrgRole);
  const orgDashPath = isCeo && !isOrgAdmin ? '/executive/dashboard' : '/organization/dashboard';

  const isExpanded = sidebarPinned || sidebarExpanded || sidebarOpen;

  useEffect(() => {
    if (!activeOrgId || isClientOnly) {
      setRecentProjects([]);
      return;
    }
    projectApi
      .list(activeOrgId, { size: 6, archived: false })
      .then((page) => setRecentProjects(page?.content || []))
      .catch(() => setRecentProjects([]));
  }, [activeOrgId, isClientOnly, location.pathname]);

  useEffect(() => {
    let active = true;
    const checkStatus = () => {
      if (!systemApi?.status) return;
      systemApi
        .status()
        .then((res) => {
          if (active && res) {
            setMaintenanceState({
              maintenanceMode: Boolean(res.maintenanceMode),
              supportEmail: res.platformSupportEmail || '',
              message: '',
            });
          }
        })
        .catch(() => {});
    };
    checkStatus();

    const onMaintenance = (e) => {
      if (!active) return;
      setMaintenanceState({
        maintenanceMode: Boolean(e?.detail?.maintenanceMode),
        supportEmail: e?.detail?.supportEmail || '',
        message: e?.detail?.message || '',
      });
    };
    const onUpdated = (e) => {
      if (!active) return;
      if (e?.detail && typeof e.detail.maintenanceMode === 'boolean') {
        setMaintenanceState((prev) => ({
          ...prev,
          maintenanceMode: e.detail.maintenanceMode,
          supportEmail: e.detail.platformSupportEmail || prev.supportEmail,
        }));
      } else {
        checkStatus();
      }
    };
    window.addEventListener('pf:maintenance', onMaintenance);
    window.addEventListener('pf:maintenance-updated', onUpdated);
    return () => {
      active = false;
      window.removeEventListener('pf:maintenance', onMaintenance);
      window.removeEventListener('pf:maintenance-updated', onUpdated);
    };
  }, [location.pathname]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !sidebarPinned) {
        setSidebarExpanded(false);
        setSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, [sidebarPinned]);

  const cancelScheduledClose = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const handleSidebarEnter = () => {
    cancelScheduledClose();
  };

  const handleSidebarLeave = () => {
    if (sidebarPinned || sidebarOpen) return;
    cancelScheduledClose();
    closeTimerRef.current = setTimeout(() => {
      setSidebarExpanded(false);
    }, 180);
  };

  const handleDesktopToggle = () => {
    cancelScheduledClose();
    if (sidebarPinned) {
      setSidebarPinned(false);
      setSidebarExpanded(false);
    } else {
      setSidebarExpanded((prev) => !prev);
    }
  };

  const handlePinToggle = () => {
    cancelScheduledClose();
    setSidebarPinned((prev) => {
      const next = !prev;
      setSidebarExpanded(next);
      return next;
    });
  };

  const handleNavClick = () => {
    setSidebarOpen(false);
    if (!sidebarPinned) {
      cancelScheduledClose();
      setSidebarExpanded(true);
    }
  };

  const toggleGroup = (key) => {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleSearch = (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (isSuperAdmin) {
      navigate('/admin/super/organizations');
      return;
    }
    if (isClientOnly) {
      navigate('/client/projects');
      return;
    }
    navigate(q ? `/projects?search=${encodeURIComponent(q)}` : '/projects');
  };

  const closeMobileSidebar = () => setSidebarOpen(false);
  const treeClass = ({ isActive }) => `pf-tree-link ${isActive ? 'active' : ''}`;
  const initials = (user?.fullName || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
  const isAiRoute = location.pathname.startsWith('/ai');
  const profileLinkPath = canUseCommonProfile ? '/profile' : '/settings';
  const sidebarRoleText = isSuperAdmin
    ? 'SUPER ADMIN'
    : effectiveOrgRole === 'MARKETING_MANAGER'
    ? 'CLIENT / MARKETING'
    : String(effectiveOrgRole || 'Member').replace(/_/g, ' ');
  const sidebarMetaLine = !isSuperAdmin && !isClientOnly && activeOrg?.name
    ? `${sidebarRoleText} · ${activeOrg.name}`
    : sidebarRoleText;

  if (maintenanceState.maintenanceMode && !isSuperAdmin) {
    return (
      <MaintenancePage
        supportEmail={maintenanceState.supportEmail}
        message={maintenanceState.message}
        showSignOut
        onLogout={handleLogout}
        onResolved={(status) =>
          setMaintenanceState({
            maintenanceMode: Boolean(status?.maintenanceMode),
            supportEmail: status?.platformSupportEmail || '',
            message: '',
          })
        }
      />
    );
  }

  return (
    <div className="pf-shell">
      {sidebarOpen && <div className="pf-sidebar-backdrop d-lg-none" onClick={closeMobileSidebar} />}

      {/* Responsive spacer pushes content smoothly in sync with sidebar width on desktop */}
      <div className={`pf-sidebar-spacer d-none d-lg-block ${isExpanded ? 'expanded' : ''} ${sidebarPinned ? 'pinned' : ''}`} aria-hidden="true" />

      {/* Classy Click-to-Open, Auto-Close-on-Mouse-Leave Obsidian Sidebar */}
      <aside
        className={`pf-sidebar-group ${isExpanded ? 'expanded' : 'collapsed'} ${sidebarPinned ? 'pinned' : ''} ${sidebarOpen ? 'open' : ''}`}
        onMouseEnter={handleSidebarEnter}
        onMouseLeave={handleSidebarLeave}
        aria-label="Sidebar Navigation"
      >
        {/* Brand Header */}
        <div className="pf-sidebar-brand">
          <Link
            to={isSuperAdmin ? '/admin/super' : '/dashboard'}
            className="text-decoration-none d-flex align-items-center gap-2 min-width-0"
            onClick={(e) => {
              if (!isExpanded) {
                e.preventDefault();
                cancelScheduledClose();
                setSidebarExpanded(true);
                return;
              }
              handleNavClick();
            }}
            title={isExpanded ? 'ProjectFlow' : 'Open sidebar'}
          >
            <span className="pf-brand-emblem" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <rect x="3" y="3" width="7.2" height="7.2" rx="2" stroke="#E2B84E" strokeWidth="2.1" />
                <rect x="13.8" y="13.8" width="7.2" height="7.2" rx="2" stroke="#E2B84E" strokeWidth="2.1" />
                <path
                  d="M10.2 6.6H14.6C16.15 6.6 17.4 7.85 17.4 9.4V13.8"
                  stroke="#E2B84E"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
                <path
                  d="M6.6 10.2V14.6C6.6 16.15 7.85 17.4 9.4 17.4H13.8"
                  stroke="#F7F5F0"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  opacity="0.58"
                />
                <circle cx="17.4" cy="6.6" r="1.4" fill="#E2B84E" />
              </svg>
            </span>
            <span className="pf-brand-stack pf-nav-label">
              <span className="pf-brand-wordmark">
                Project<span className="pf-brand-gold">Flow</span>
              </span>
              <span className="pf-brand-sub">Workspace</span>
            </span>
          </Link>

          {isExpanded && (
            <button
              type="button"
              className={`pf-pin-btn d-none d-lg-inline-flex ${sidebarPinned ? 'active' : ''}`}
              onClick={handlePinToggle}
              title={sidebarPinned ? 'Unpin sidebar (auto-close on mouse leave)' : 'Pin sidebar open'}
              aria-label={sidebarPinned ? 'Unpin sidebar' : 'Pin sidebar'}
            >
              <i className={`bi ${sidebarPinned ? 'bi-pin-angle-fill' : 'bi-pin-angle'}`} />
            </button>
          )}
        </div>

        <div className="pf-sidebar-scroll">
          {isExpanded && !isSuperAdmin && !isClientOnly && (
            <div className="mb-2 px-1 pf-nav-label-block">
              <select
                aria-label="Active Organization"
                className="form-select form-select-sm pf-sidebar-select"
                value={activeOrgId}
                onChange={(e) => selectOrg(e.target.value)}
              >
                {organizations.length === 0 && <option value="">No organizations</option>}
                {organizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          {isExpanded && isSuperAdmin && (
            <div className="mb-2 px-1 pf-nav-label-block">
              <div
                className="px-2 py-1 rounded-2 text-center fw-semibold"
                style={{
                  fontSize: '0.62rem',
                  letterSpacing: '0.09em',
                  textTransform: 'uppercase',
                  color: 'var(--pf-gold)',
                  background: 'rgba(201, 154, 46, 0.1)',
                  border: '1px solid rgba(201, 154, 46, 0.25)',
                }}
              >
                <i className="bi bi-shield-lock me-1" /> Platform Admin
              </div>
            </div>
          )}

          <SidebarGroup
            label="Dashboard"
            isExpanded={isExpanded}
            isOpen={openGroups.dashboard}
            onToggle={() => toggleGroup('dashboard')}
          >
            {isSuperAdmin ? (
              <>
                <NavLink to="/admin/super" end className={treeClass} onClick={handleNavClick} title="Overview">
                  <i className="bi bi-speedometer2" />
                  <span className="pf-nav-label">Overview</span>
                </NavLink>
                <NavLink to="/admin/super/organizations" className={treeClass} onClick={handleNavClick} title="Organizations">
                  <i className="bi bi-buildings" />
                  <span className="pf-nav-label">Organizations</span>
                </NavLink>
                <NavLink to="/admin/super/users" className={treeClass} onClick={handleNavClick} title="Users">
                  <i className="bi bi-people" />
                  <span className="pf-nav-label">Users</span>
                </NavLink>
                <NavLink to="/admin/super/requests" className={treeClass} onClick={handleNavClick} title="Organization Requests">
                  <i className="bi bi-envelope-exclamation" />
                  <span className="pf-nav-label">Org Requests</span>
                </NavLink>
                <NavLink to="/admin/super/client-approvals" className={treeClass} onClick={handleNavClick} title="Client Approvals">
                  <i className="bi bi-person-check" />
                  <span className="pf-nav-label">Client Approvals</span>
                </NavLink>
                <NavLink to="/admin/super/projects" className={treeClass} onClick={handleNavClick} title="Projects">
                  <i className="bi bi-kanban" />
                  <span className="pf-nav-label">Projects</span>
                </NavLink>
                <NavLink to="/admin/super/analytics" className={treeClass} onClick={handleNavClick} title="Platform Analytics">
                  <i className="bi bi-graph-up-arrow" />
                  <span className="pf-nav-label">Analytics</span>
                </NavLink>
                <NavLink to="/admin/super/reports" className={treeClass} onClick={handleNavClick} title="Reports">
                  <i className="bi bi-file-earmark-spreadsheet" />
                  <span className="pf-nav-label">Reports</span>
                </NavLink>
                <NavLink to="/admin/super/audit" className={treeClass} onClick={handleNavClick} title="Audit Logs">
                  <i className="bi bi-shield-check" />
                  <span className="pf-nav-label">Audit Logs</span>
                </NavLink>
                <NavLink to="/admin/super/settings" className={treeClass} onClick={handleNavClick} title="System Settings">
                  <i className="bi bi-gear" />
                  <span className="pf-nav-label">System Settings</span>
                </NavLink>
              </>
            ) : isMarketingRole ? (
              <>
                <NavLink to="/client/dashboard" className={treeClass} onClick={handleNavClick} title="Overview">
                  <i className="bi bi-speedometer2" />
                  <span className="pf-nav-label">Overview</span>
                </NavLink>
                <NavLink to="/client/connections" className={treeClass} onClick={handleNavClick} title="Org Connections">
                  <i className="bi bi-diagram-3" />
                  <span className="pf-nav-label">Org Connections</span>
                </NavLink>
                <NavLink to="/client/requests" className={treeClass} onClick={handleNavClick} title="Client Requests">
                  <i className="bi bi-send" />
                  <span className="pf-nav-label">Requests</span>
                </NavLink>
                <NavLink to="/client/proposals" className={treeClass} onClick={handleNavClick} title="Proposals">
                  <i className="bi bi-envelope-open" />
                  <span className="pf-nav-label">Proposals</span>
                </NavLink>
                <NavLink to="/client/projects" className={treeClass} onClick={handleNavClick} title="Projects">
                  <i className="bi bi-kanban" />
                  <span className="pf-nav-label">Projects</span>
                </NavLink>
                <NavLink to="/client/reports" className={treeClass} onClick={handleNavClick} title="Monthly Reports">
                  <i className="bi bi-file-earmark-bar-graph" />
                  <span className="pf-nav-label">Monthly Reports</span>
                </NavLink>
                <NavLink to="/client/deliverables" className={treeClass} onClick={handleNavClick} title="Deliverables">
                  <i className="bi bi-box-seam" />
                  <span className="pf-nav-label">Deliverables</span>
                </NavLink>
                <NavLink to="/client/meetings" className={treeClass} onClick={handleNavClick} title="Meetings">
                  <i className="bi bi-calendar-event" />
                  <span className="pf-nav-label">Meetings</span>
                </NavLink>
              </>
            ) : isEmployeeRole ? (
              <>
                <NavLink to="/employee/dashboard" className={treeClass} onClick={handleNavClick} title="Overview">
                  <i className="bi bi-speedometer2" />
                  <span className="pf-nav-label">Overview</span>
                </NavLink>
                <NavLink to="/employee/organizations" className={treeClass} onClick={handleNavClick} title="Organizations">
                  <i className="bi bi-buildings" />
                  <span className="pf-nav-label">Organizations</span>
                </NavLink>
                <NavLink to="/employee/projects" className={treeClass} onClick={handleNavClick} title="My Projects">
                  <i className="bi bi-folder2-open" />
                  <span className="pf-nav-label">My Projects</span>
                </NavLink>
                <NavLink to="/employee/tasks" className={treeClass} onClick={handleNavClick} title="My Tasks">
                  <i className="bi bi-list-task" />
                  <span className="pf-nav-label">My Tasks</span>
                </NavLink>
                <NavLink to="/employee/calendar" className={treeClass} onClick={handleNavClick} title="Task Calendar">
                  <i className="bi bi-calendar3" />
                  <span className="pf-nav-label">Task Calendar</span>
                </NavLink>
                <NavLink to="/employee/deadlines" className={treeClass} onClick={handleNavClick} title="My Deadlines">
                  <i className="bi bi-clock-history" />
                  <span className="pf-nav-label">My Deadlines</span>
                </NavLink>
                <NavLink to="/employee/performance" className={treeClass} onClick={handleNavClick} title="My Performance">
                  <i className="bi bi-graph-up-arrow" />
                  <span className="pf-nav-label">My Performance</span>
                </NavLink>
              </>
            ) : (
              <>
                <NavLink to="/dashboard" className={treeClass} onClick={handleNavClick} title="Overview">
                  <i className="bi bi-speedometer2" />
                  <span className="pf-nav-label">Overview</span>
                </NavLink>
                {(isPmRole || isOrgAdmin || isCeo) && (
                  <NavLink to="/project-manager/dashboard" className={treeClass} onClick={handleNavClick} title="Project Manager">
                    <i className="bi bi-kanban-fill" />
                    <span className="pf-nav-label">Project Manager</span>
                  </NavLink>
                )}
                {!isPmRole && (
                  <NavLink to="/employee/dashboard" className={treeClass} onClick={handleNavClick} title="Employee Workspace">
                    <i className="bi bi-person-workspace" />
                    <span className="pf-nav-label">Employee Workspace</span>
                  </NavLink>
                )}
                {isPmRole && (
                  <>
                    <NavLink to="/project-manager/requests" className={treeClass} onClick={handleNavClick} title="Project Requests">
                      <i className="bi bi-envelope-paper" />
                      <span className="pf-nav-label">Project Requests</span>
                    </NavLink>
                    <NavLink to="/project-manager/tasks" className={treeClass} onClick={handleNavClick} title="Tasks & Reviews">
                      <i className="bi bi-list-check" />
                      <span className="pf-nav-label">Tasks &amp; Reviews</span>
                    </NavLink>
                    <NavLink to="/project-manager/milestones" className={treeClass} onClick={handleNavClick} title="Milestones">
                      <i className="bi bi-flag" />
                      <span className="pf-nav-label">Milestones</span>
                    </NavLink>
                    <NavLink to="/project-manager/deliverables" className={treeClass} onClick={handleNavClick} title="Deliverables">
                      <i className="bi bi-box-seam" />
                      <span className="pf-nav-label">Deliverables</span>
                    </NavLink>
                    <NavLink to="/project-manager/reports" className={treeClass} onClick={handleNavClick} title="Reports & Analytics">
                      <i className="bi bi-graph-up" />
                      <span className="pf-nav-label">Reports &amp; Analytics</span>
                    </NavLink>
                  </>
                )}
                {(isOrgAdmin || isCeo) && (
                  <NavLink
                    to={orgDashPath}
                    className={treeClass}
                    onClick={handleNavClick}
                    title={isCeo && !isOrgAdmin ? 'Executive Dashboard' : 'Organization Dashboard'}
                  >
                    <i className={`bi ${isCeo && !isOrgAdmin ? 'bi-briefcase' : 'bi-building-gear'}`} />
                    <span className="pf-nav-label">
                      {isCeo && !isOrgAdmin ? 'Executive Dashboard' : 'Organization Dashboard'}
                    </span>
                  </NavLink>
                )}
                {isSuperAdmin && (
                  <NavLink to="/admin/super" className={treeClass} onClick={handleNavClick} title="Super Admin">
                    <i className="bi bi-shield-lock" />
                    <span className="pf-nav-label">Super Admin</span>
                  </NavLink>
                )}
              </>
            )}
          </SidebarGroup>

          {!isSuperAdmin && (
            <SidebarGroup
              label="Collaboration"
              isExpanded={isExpanded}
              isOpen={openGroups.apps}
              onToggle={() => toggleGroup('apps')}
            >
              {isClientOnly ? (
                <>
                  <NavLink to="/client/messages" className={treeClass} onClick={handleNavClick} title="Messages">
                    <i className="bi bi-chat-dots" />
                    <span className="pf-nav-label">Messages</span>
                  </NavLink>
                  <NavLink to="/client/files" className={treeClass} onClick={handleNavClick} title="Files & Documents">
                    <i className="bi bi-paperclip" />
                    <span className="pf-nav-label">Files &amp; Documents</span>
                  </NavLink>
                </>
              ) : (
                <>
                  {!isEmployeeRole && (
                    <NavLink to="/projects" className={treeClass} onClick={handleNavClick} title="All Projects">
                      <i className="bi bi-kanban" />
                      <span className="pf-nav-label">All Projects</span>
                    </NavLink>
                  )}
                  <NavLink to="/teams" className={treeClass} onClick={handleNavClick} title="Team Collaboration">
                    <i className="bi bi-people" />
                    <span className="pf-nav-label">{isEmployeeRole ? 'Team Collaboration' : 'Teams & Members'}</span>
                  </NavLink>
                  <NavLink to="/chat" className={treeClass} onClick={handleNavClick} title="Messages">
                    <i className="bi bi-chat-dots" />
                    <span className="pf-nav-label">Messages</span>
                  </NavLink>
                  <NavLink to="/employee/files" className={treeClass} onClick={handleNavClick} title="Files & Documents">
                    <i className="bi bi-paperclip" />
                    <span className="pf-nav-label">Files &amp; Documents</span>
                  </NavLink>
                  <NavLink to="/ai" className={treeClass} onClick={handleNavClick} title="AI Assistant">
                    <i className="bi bi-stars" />
                    <span className="pf-nav-label">AI Assistant</span>
                  </NavLink>
                </>
              )}
              <NavLink to="/notifications" className={treeClass} onClick={handleNavClick} title="Notifications">
                <i className="bi bi-bell" />
                <span className="pf-nav-label">Notifications</span>
                {unreadNotifications > 0 && isExpanded && (
                  <span
                    className="ms-auto badge rounded-pill"
                    style={{ background: '#c99a2e', color: '#0c0d0e', fontSize: '0.62rem', fontWeight: 700 }}
                  >
                    {unreadNotifications}
                  </span>
                )}
                {unreadNotifications > 0 && !isExpanded && <span className="pf-collapsed-dot" />}
              </NavLink>
            </SidebarGroup>
          )}

          {!isSuperAdmin && !isClientOnly && recentProjects.length > 0 && (
            <SidebarGroup
              label="Recent Projects"
              isExpanded={isExpanded}
              isOpen={openGroups.projects}
              onToggle={() => toggleGroup('projects')}
            >
              {recentProjects.map((p) => (
                <NavLink
                  key={p.id}
                  to={`/projects/${p.id}`}
                  className={treeClass}
                  onClick={handleNavClick}
                  title={p.name}
                >
                  <i className="bi bi-folder2" />
                  <span className="pf-nav-label text-truncate">{p.name}</span>
                </NavLink>
              ))}
            </SidebarGroup>
          )}

          <SidebarGroup
            label="Pages"
            isExpanded={isExpanded}
            isOpen={openGroups.pages}
            onToggle={() => toggleGroup('pages')}
          >
            {isSuperAdmin ? (
              <NavLink to="/notifications" className={treeClass} onClick={handleNavClick} title="Notifications">
                <i className="bi bi-bell" />
                <span className="pf-nav-label">Notifications</span>
              </NavLink>
            ) : canUseCommonProfile ? (
              <NavLink to="/profile" className={treeClass} onClick={handleNavClick} title="Profile & Account Settings">
                <i className="bi bi-person-badge" />
                <span className="pf-nav-label">Profile &amp; Settings</span>
              </NavLink>
            ) : null}
            {!canUseCommonProfile && (
              <NavLink to="/settings" className={treeClass} onClick={handleNavClick} title="Settings">
                <i className="bi bi-gear" />
                <span className="pf-nav-label">Settings</span>
              </NavLink>
            )}
          </SidebarGroup>
        </div>

        {/* Bottom User Profile Bar */}
        <div className="pf-sidebar-user">
          <Link
            to={profileLinkPath}
            className="text-decoration-none d-flex align-items-center gap-2 min-width-0 flex-grow-1"
            onClick={(e) => {
              if (!isExpanded) {
                e.preventDefault();
                cancelScheduledClose();
                setSidebarExpanded(true);
                return;
              }
              handleNavClick();
            }}
            title={user?.fullName || 'Workspace User'}
          >
            <span
              className="pf-avatar pf-avatar-dark flex-shrink-0"
              style={{ width: 32, height: 32, marginLeft: 0, fontSize: '0.7rem' }}
            >
              {initials || 'U'}
            </span>
            {isExpanded && (
              <div className="min-width-0 flex-grow-1 pf-nav-label-block">
                <div className="fw-semibold text-truncate" style={{ fontSize: '0.78rem', lineHeight: 1.25, color: '#f7f5f0' }}>
                  {user?.fullName || 'Workspace User'}
                </div>
                <div className="text-truncate" style={{ fontSize: '0.62rem', letterSpacing: '0.03em', color: 'var(--pf-gold)' }}>
                  {sidebarMetaLine}
                </div>
              </div>
            )}
          </Link>
          {isExpanded && (
            <button
              type="button"
              className="pf-icon-action"
              style={{ width: 28, height: 28 }}
              onClick={handleLogout}
              title="Sign out"
              aria-label="Sign out"
            >
              <i className="bi bi-box-arrow-right" style={{ fontSize: '0.88rem' }} />
            </button>
          )}
        </div>
      </aside>

      {/* Main Area */}
      <div className="pf-main">
        <header className="pf-topbar">
          <div className="d-flex align-items-center gap-2 min-width-0">
            {/* Desktop classy click-to-open toggle */}
            <button
              type="button"
              className="pf-icon-action d-none d-lg-inline-flex"
              onClick={handleDesktopToggle}
              aria-label={isExpanded ? 'Collapse sidebar' : 'Open sidebar'}
              aria-expanded={isExpanded}
              title={isExpanded ? 'Collapse sidebar' : 'Open sidebar'}
            >
              <i className={`bi ${isExpanded ? 'bi-layout-sidebar-inset' : 'bi-layout-sidebar'}`} />
            </button>
            {/* Mobile drawer toggle */}
            <button
              type="button"
              className="pf-icon-action d-lg-none"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <i className="bi bi-list fs-5" />
            </button>
            <form onSubmit={handleSearch} className="pf-search-box d-none d-sm-flex">
              <input
                type="search"
                placeholder="Search projects..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <i className="bi bi-search small" style={{ color: 'var(--pf-text-muted)' }} />
            </form>
          </div>

          <div className="d-flex align-items-center gap-1">
            <button
              type="button"
              className="pf-icon-action"
              onClick={toggleTheme}
              title="Toggle light/dark mode"
              aria-label="Toggle theme"
            >
              <i className={`bi ${theme === 'dark' ? 'bi-sun' : 'bi-moon-stars'}`} />
            </button>
            <Link to={canUseCommonProfile ? '/profile' : '/settings'} className="pf-icon-action" title={canUseCommonProfile ? 'Profile & Settings' : 'Settings'} aria-label="Settings">
              <i className="bi bi-gear" />
            </Link>
            <Link to="/notifications" className="pf-icon-action" title="Notifications" aria-label="Notifications">
              <i className="bi bi-bell" />
              {unreadNotifications > 0 && <span className="pf-topbar-badge">{unreadNotifications}</span>}
            </Link>
            <Link
              to={canUseCommonProfile ? '/profile' : '/settings'}
              className="d-inline-flex align-items-center text-decoration-none ms-2"
              title={user?.fullName || 'Account'}
            >
              <span
                className="pf-avatar pf-avatar-dark"
                style={{ width: 30, height: 30, marginLeft: 0, fontSize: '0.68rem' }}
              >
                {initials || 'U'}
              </span>
            </Link>
          </div>
        </header>

        <main className={`pf-content ${isAiRoute ? 'pf-content-flush' : ''}`}>
          {isSuperAdmin && maintenanceState.maintenanceMode && (
            <div
              className="d-flex flex-wrap justify-content-between align-items-center gap-2 px-3 py-2 small"
              style={{
                background: 'rgba(201, 154, 46, 0.14)',
                borderBottom: '1px solid rgba(201, 154, 46, 0.4)',
                color: 'var(--pf-text)',
              }}
              role="status"
            >
              <span>
                <i className="bi bi-tools me-2" style={{ color: 'var(--pf-gold-text)' }} />
                <strong>Maintenance Mode is ACTIVE.</strong> Non-admin users currently see the scheduled maintenance screen.
              </span>
              <Link to="/admin/super/settings" className="btn pf-btn-primary btn-sm py-0 px-3">
                Manage Settings
              </Link>
            </div>
          )}
          <Outlet />
        </main>
      </div>
    </div>
  );
}
