import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProjectManagerDashboardPage from '../features/projectManager/ProjectManagerDashboardPage';

const mockCreateProject = vi.fn().mockResolvedValue({ id: 'p-2' });

vi.mock('../context/OrgContext', () => ({
  useOrg: () => ({ activeOrgId: 'org-1' }),
}));

vi.mock('../api/services', () => ({
  pmApi: {
    dashboard: vi.fn().mockResolvedValue({
      totalProjects: 3,
      activeProjects: 2,
      pendingRequests: 1,
      projectsUnderReview: 0,
      completedProjects: 1,
      overdueProjects: 0,
      pendingTaskReviews: 1,
      delayedMilestones: 0,
      projectsByStatus: [{ name: 'IN_PROGRESS', value: 2 }],
      recentProjects: [{ id: 'p-1', name: 'Apollo', code: 'APL', progressPercent: 50 }],
      pendingRequestItems: [{ id: 'r-1', title: 'Partner Portal', requestType: 'ORG_TO_ORG', priority: 'HIGH', senderOrganizationName: 'Beta Corp' }],
      pendingReviews: [{ id: 't-1', title: 'API Spec', projectName: 'Apollo', assigneeName: 'Jordan', status: 'SUBMITTED' }],
      upcomingDeadlines: [],
      teamWorkload: [],
      recentActivities: [],
    }),
    projects: vi.fn().mockResolvedValue([
      { id: 'p-1', name: 'Apollo', code: 'APL', status: 'IN_PROGRESS', priority: 'HIGH', progressPercent: 50, taskCount: 4, completedTaskCount: 2, milestoneCount: 1, completedMilestoneCount: 0 },
    ]),
    createProject: (...args) => mockCreateProject(...args),
    sentRequests: vi.fn().mockResolvedValue([]),
    receivedRequests: vi.fn().mockResolvedValue([
      { id: 'r-1', title: 'Partner Portal', requestType: 'ORG_TO_ORG', priority: 'HIGH', status: 'PENDING', senderOrganizationName: 'Beta Corp', description: 'Shared work' },
    ]),
    team: vi.fn().mockResolvedValue([
      { userId: 'u-1', fullName: 'Jordan Emp', email: 'j@test.com', orgRole: 'EMPLOYEE', assignedProjects: 1, openTasks: 2, inProgressTasks: 1, blockedTasks: 0, completedTasks: 1 },
    ]),
    tasks: vi.fn().mockResolvedValue([]),
    calendar: vi.fn().mockResolvedValue([]),
    reports: vi.fn().mockResolvedValue({
      totalProjects: 3, activeProjects: 2, completedProjects: 1, delayedProjects: 0, totalTasks: 4, completedTasks: 2, taskCompletionRate: 50, totalMilestones: 1, completedMilestones: 0, milestoneCompletionRate: 0, approvedDeliverables: 0, pendingReviews: 1, projectsByStatus: [], tasksByStatus: [],
    }),
    partnerOrgs: vi.fn().mockResolvedValue([]),
    approvedClients: vi.fn().mockResolvedValue([]),
    milestones: vi.fn().mockResolvedValue([]),
    deliverables: vi.fn().mockResolvedValue([]),
  },
}));

describe('ProjectManagerDashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders PM overview KPIs, pending reviews, and creates a project', async () => {
    render(
      <MemoryRouter initialEntries={['/project-manager/dashboard']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          <Route path="/project-manager/:section" element={<ProjectManagerDashboardPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Project Manager Dashboard')).toBeInTheDocument();
      expect(screen.getByText('Partner Portal')).toBeInTheDocument();
      expect(screen.getByText('API Spec')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('tab', { name: /Projects/i }));
    await waitFor(() => expect(screen.getByRole('button', { name: /Create Project/i })).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /Create Project/i }));
    const inputs = screen.getAllByRole('textbox');
    fireEvent.change(inputs[1], { target: { value: 'Orion Build' } });
    fireEvent.change(inputs[2], { target: { value: 'ORN-1' } });
    fireEvent.submit(inputs[1].closest('form'));
    await waitFor(() => expect(mockCreateProject).toHaveBeenCalled());
  });
});
