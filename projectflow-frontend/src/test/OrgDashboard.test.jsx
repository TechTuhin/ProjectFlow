import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OrganizationDashboardPage from '../features/organization/OrganizationDashboardPage';

const mockMyPermissions = vi.fn();
const mockOverview = vi.fn();
const mockApproveJoinRequest = vi.fn().mockResolvedValue({ status: 'APPROVED' });
const mockListJoinRequests = vi.fn().mockResolvedValue([]);

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { fullName: 'Test Leader', role: 'ORGANIZATION_ADMIN' } }),
}));

vi.mock('../context/OrgContext', () => ({
  useOrg: () => ({ activeOrgId: 'org-1', reloadOrganizations: vi.fn() }),
}));

vi.mock('../api/services', () => ({
  orgGovernanceApi: {
    myPermissions: (...args) => mockMyPermissions(...args),
    overview: (...args) => mockOverview(...args),
    departments: vi.fn().mockResolvedValue([]),
    announcements: vi.fn().mockResolvedValue([]),
  },
  orgApi: {
    get: vi.fn().mockResolvedValue({ id: 'org-1', name: 'Acme Org', verificationStatus: 'ACTIVE' }),
    members: vi.fn().mockResolvedValue([]),
    teams: vi.fn().mockResolvedValue([]),
  },
  projectApi: {
    list: vi.fn().mockResolvedValue({ content: [] }),
  },
  invitationApi: {
    list: vi.fn().mockResolvedValue([]),
    listClients: vi.fn().mockResolvedValue([]),
    listJoinRequests: (...args) => mockListJoinRequests(...args),
    approveJoinRequest: (...args) => mockApproveJoinRequest(...args),
    rejectJoinRequest: vi.fn().mockResolvedValue({ status: 'REJECTED' }),
  },
  dashboardApi: {
    orgAuditLogs: vi.fn().mockResolvedValue({ content: [] }),
  },
}));

const sampleOverview = {
  activeProjects: 4,
  overdueProjects: 1,
  totalUsers: 12,
  activeClients: 3,
  tasksAwaitingReview: 2,
  completedProjects: 2,
  overdueTasks: 1,
  pendingInvitations: 2,
  pendingClientRequests: 1,
  totalDepartments: 2,
  projectsByStatus: [{ name: 'IN_PROGRESS', value: 4 }],
  tasksByStatus: [{ name: 'TODO', value: 5 }],
  projectPerformance: [],
  upcomingDeadlines: [],
  setupChecklist: [{ label: 'Create at least one department', completed: false, targetTab: 'departments' }],
};

describe('OrganizationDashboardPage (Shared Org Admin & CEO Shell)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockOverview.mockResolvedValue(sampleOverview);
  });

  it('lets CEO review pending employee requests and assign CEO, Project Manager, or Employee role', async () => {
    mockListJoinRequests.mockResolvedValueOnce([
      {
        id: 'jr-1',
        userFullName: 'Rohan Das',
        userEmail: 'rohan.das@email.com',
        requestedRole: 'PROJECT_MANAGER',
        status: 'PENDING',
      },
    ]);
    mockMyPermissions.mockResolvedValue({
      role: 'CEO',
      permissions: [
        'organization.view',
        'project.view',
        'employee.view',
        'join_request.review',
        'department.view',
        'team.view',
        'client.view',
        'report.organization.view',
        'announcement.view',
        'audit.view',
      ],
    });

    render(
      <MemoryRouter initialEntries={['/executive/dashboard']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          <Route path="/executive/:section" element={<OrganizationDashboardPage defaultMode="executive" />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Pending Employee Requests')).toBeInTheDocument();
      expect(screen.getByText('Rohan Das')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /^Approve$/i }));
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('radio', { name: /CEO/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Approval/i }));

    await waitFor(() => {
      expect(mockApproveJoinRequest).toHaveBeenCalledWith('org-1', 'jr-1', { approvedRole: 'CEO', note: undefined });
      expect(screen.getByText('Employee Approved!')).toBeInTheDocument();
    });
  });

  it('shows executive read-only overview for CEO without Settings tab or admin setup checklist', async () => {
    mockMyPermissions.mockResolvedValue({
      role: 'CEO',
      permissions: [
        'organization.view',
        'project.view',
        'employee.view',
        'department.view',
        'team.view',
        'client.view',
        'report.organization.view',
        'announcement.view',
        'audit.view',
      ],
    });

    render(
      <MemoryRouter initialEntries={['/executive/dashboard']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          <Route path="/executive/:section" element={<OrganizationDashboardPage defaultMode="executive" />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Executive Oversight · CEO/i)).toBeInTheDocument();
      expect(screen.getByText(/Executive Organization Overview/i)).toBeInTheDocument();
    });
    expect(screen.queryByRole('tab', { name: /Settings/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Workspace Setup Status/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Invite Employee/i })).not.toBeInTheDocument();
  });

  it('shows setup checklist and Settings tab for ORGANIZATION_ADMIN', async () => {
    mockMyPermissions.mockResolvedValue({
      role: 'ORGANIZATION_ADMIN',
      permissions: [
        'organization.view',
        'organization.settings.manage',
        'project.view',
        'employee.view',
        'employee.invite',
        'department.view',
        'department.manage',
        'team.view',
        'client.view',
        'client.manage',
        'report.organization.view',
        'announcement.view',
        'audit.view',
      ],
    });

    render(
      <MemoryRouter initialEntries={['/organization/dashboard']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          <Route path="/organization/:section" element={<OrganizationDashboardPage defaultMode="admin" />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Workspace Setup Status/i)).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: /Settings/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Invite Employee/i })).toBeInTheDocument();
    });
  });
});
