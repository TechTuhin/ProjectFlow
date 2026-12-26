import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import EmployeeDashboardPage from '../features/employee/EmployeeDashboardPage';

const mockSubmitTask = vi.fn().mockResolvedValue({ id: 'task-1', status: 'SUBMITTED' });
const mockCreateJoinRequest = vi.fn().mockResolvedValue({ id: 'jr-1', status: 'PENDING' });

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { fullName: 'Jordan Emp', role: 'EMPLOYEE' }, refreshProfile: vi.fn().mockResolvedValue({}) }),
}));

vi.mock('../context/OrgContext', () => ({
  useOrg: () => ({ activeOrgId: 'org-1', activeOrg: { id: 'org-1', myRole: 'EMPLOYEE' } }),
}));

vi.mock('../context/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light', setTheme: vi.fn() }),
}));

vi.mock('../api/services', () => ({
  profileApi: {
    get: vi.fn().mockResolvedValue({
      id: 'emp-1', email: 'emp@test.com', fullName: 'Jordan Emp', role: 'EMPLOYEE',
      authProvider: 'LOCAL', emailVerified: true, active: true, storageProvider: 'LOCAL',
      organizationDetails: { id: 'org-1', name: 'Acme', verificationStatus: 'ACTIVE', myRole: 'EMPLOYEE' },
      roleSummary: { assignedProjectsCount: 2, assignedTasksCount: 5, completedTasksCount: 1, onTimeRate: 100 },
    }),
    sessions: vi.fn().mockResolvedValue([]),
    loginHistory: vi.fn().mockResolvedValue([]),
    photoBlob: vi.fn(),
  },
  employeeApi: {
    dashboard: vi.fn().mockResolvedValue({
      totalAssignedProjects: 2,
      totalAssignedTasks: 5,
      pendingTasks: 2,
      inProgressTasks: 1,
      blockedTasks: 0,
      submittedTasks: 1,
      revisionRequiredTasks: 0,
      completedTasks: 1,
      upcomingDeadlinesCount: 2,
      overdueTasksCount: 0,
      averageProgressPercent: 52,
      tasksByStatus: [
        { name: 'TODO', value: 2 },
        { name: 'IN_PROGRESS', value: 1 },
        { name: 'COMPLETED', value: 1 },
      ],
      recentProjects: [{ id: 'proj-1', name: 'Apollo App', code: 'APL', progressPercent: 60 }],
      todaysTasks: [{ id: 'task-1', title: 'Build Employee UI', projectName: 'Apollo App', priority: 'HIGH', status: 'IN_PROGRESS', progressPercent: 40 }],
      upcomingDeadlines: [],
      recentActivities: [],
      teamNotifications: [],
      announcements: [],
    }),
    projects: vi.fn().mockResolvedValue([
      { id: 'proj-1', name: 'Apollo App', code: 'APL', description: 'Main app', priority: 'HIGH', progressPercent: 60, myTaskCount: 3, myCompletedTaskCount: 1, projectManagerName: 'Alex PM' },
    ]),
    projectDetail: vi.fn().mockResolvedValue({
      id: 'proj-1', name: 'Apollo App', code: 'APL', description: 'Main app', status: 'IN_PROGRESS', priority: 'HIGH', progressPercent: 60, totalTasks: 3, completedTasks: 1, members: [], myTasks: [], files: [],
    }),
    tasks: vi.fn().mockResolvedValue([
      { id: 'task-1', projectId: 'proj-1', projectName: 'Apollo App', title: 'Build Employee UI', priority: 'HIGH', status: 'IN_PROGRESS', progressPercent: 40, attachmentCount: 0, commentCount: 0 },
    ]),
    taskDetail: vi.fn().mockResolvedValue({
      id: 'task-1', projectId: 'proj-1', projectName: 'Apollo App', title: 'Build Employee UI', description: 'Deliver views', priority: 'HIGH', status: 'IN_PROGRESS', progressPercent: 40, comments: [], attachments: [],
    }),
    calendar: vi.fn().mockResolvedValue([]),
    files: vi.fn().mockResolvedValue([]),
    performance: vi.fn().mockResolvedValue({
      totalAssigned: 5, completed: 1, pending: 2, inProgress: 1, blocked: 0, submitted: 1, revisionRequired: 0, overdue: 0, completedOnTime: 1, completedWithDeadline: 1, onTimeCompletionRate: 100, completionRate: 20, tasksByStatus: [], projectHistory: [], recentActivity: [],
    }),
    profile: vi.fn().mockResolvedValue({
      id: 'emp-1', email: 'emp@test.com', fullName: 'Jordan Emp', role: 'EMPLOYEE', authProvider: 'LOCAL', emailVerified: true, organizations: ['Acme'],
    }),
    organizations: vi.fn().mockResolvedValue([
      { id: 'org-2', name: 'Nova Studio', organizationType: 'Agency', city: 'Kolkata', country: 'India', description: 'Digital studio' },
    ]),
    joinRequests: vi.fn().mockResolvedValue([]),
    createJoinRequest: (...args) => mockCreateJoinRequest(...args),
    cancelJoinRequest: vi.fn().mockResolvedValue({}),
    submitTask: (...args) => mockSubmitTask(...args),
  },
}));

describe('EmployeeDashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders employee overview KPIs and switches cleanly to My Tasks & submits deliverable', async () => {
    render(
      <MemoryRouter initialEntries={['/employee/dashboard']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          <Route path="/employee/:section" element={<EmployeeDashboardPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('My Workspace')).toBeInTheDocument();
      expect(screen.getByText('Assigned Projects')).toBeInTheDocument();
      expect(screen.getByText('Build Employee UI')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('tab', { name: /My Tasks/i }));
    await waitFor(() => expect(screen.getByRole('button', { name: /Open/i })).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /Open/i }));
    await waitFor(() => expect(screen.getByRole('button', { name: /Submit for Review/i })).toBeInTheDocument());

    fireEvent.change(screen.getByPlaceholderText(/Summary of completed work/i), { target: { value: 'Completed all screens' } });
    fireEvent.click(screen.getByRole('button', { name: /Submit for Review/i }));
    await waitFor(() => expect(mockSubmitTask).toHaveBeenCalledWith('task-1', 'Completed all screens'));
  });

  it('renders My Projects, Calendar, and Profile read-only role safeguard', async () => {
    render(
      <MemoryRouter initialEntries={['/employee/profile']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          <Route path="/employee/:section" element={<EmployeeDashboardPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Account Details (Read-only)')).toBeInTheDocument();
      expect(screen.getAllByText('Employee').length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole('tab', { name: /Task Calendar/i }));
    await waitFor(() => expect(screen.getByText(/Official deadlines are read-only/i)).toBeInTheDocument());
  });

  it('lists active organizations and lets employee submit a role join request', async () => {
    render(
      <MemoryRouter initialEntries={['/employee/organizations']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          <Route path="/employee/:section" element={<EmployeeDashboardPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('Nova Studio')).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText(/Role for Nova Studio/i), { target: { value: 'PROJECT_MANAGER' } });
    fireEvent.change(screen.getByPlaceholderText(/Optional note to org admin/i), { target: { value: 'Experienced PM' } });
    fireEvent.click(screen.getByRole('button', { name: /Request to Join/i }));

    await waitFor(() =>
      expect(mockCreateJoinRequest).toHaveBeenCalledWith({
        organizationId: 'org-2',
        requestedRole: 'PROJECT_MANAGER',
        message: 'Experienced PM',
      })
    );
  });
});
