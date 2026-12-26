import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ClientDashboardPage from '../features/client/ClientDashboardPage';

const mockApprove = vi.fn().mockResolvedValue({ id: 'd-1', reviewStatus: 'APPROVED' });

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { fullName: 'Taylor Client', role: 'CLIENT' }, refreshProfile: vi.fn().mockResolvedValue({}) }),
}));

vi.mock('../context/OrgContext', () => ({
  useOrg: () => ({ activeOrgId: '', activeOrg: null }),
}));

vi.mock('../context/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light', setTheme: vi.fn() }),
}));

vi.mock('../api/services', () => ({
  profileApi: {
    get: vi.fn().mockResolvedValue({
      id: 'c-1', email: 'client@test.com', fullName: 'Taylor Client', role: 'CLIENT',
      authProvider: 'LOCAL', emailVerified: true, active: true, storageProvider: 'LOCAL',
      organizationDetails: null,
      roleSummary: { approvalStatus: 'APPROVED', connectedOrganizationsCount: 1, activeProjectsCount: 1, monthlyReportsCount: 0 },
    }),
    sessions: vi.fn().mockResolvedValue([]),
    loginHistory: vi.fn().mockResolvedValue([]),
    photoBlob: vi.fn(),
  },
  clientApi: {
    dashboard: vi.fn().mockResolvedValue({
      totalProjects: 1,
      activeProjects: 1,
      pendingRequests: 1,
      receivedProposals: 1,
      projectsUnderReview: 0,
      completedProjects: 0,
      recentProjects: [{ id: 'p-1', name: 'Brand Redesign', organizationName: 'Horizon Studio', progressPercent: 65 }],
      pendingProposalItems: [{ id: 'pr-1', title: 'Mobile App', organizationName: 'Horizon Studio', priority: 'HIGH' }],
      recentDeliverables: [{ id: 'd-1', projectName: 'Brand Redesign', title: 'Homepage Mockup', reviewStatus: 'IN_REVIEW' }],
      upcomingMeetings: [],
      notifications: [],
    }),
    organizations: vi.fn().mockResolvedValue([
      { id: 'org-1', name: 'Horizon Studio', organizationType: 'Agency', description: 'Digital studio', city: 'Kolkata', country: 'India' },
    ]),
    requests: vi.fn().mockResolvedValue([]),
    proposals: vi.fn().mockResolvedValue([
      { id: 'pr-1', title: 'Mobile App', organizationName: 'Horizon Studio', priority: 'HIGH', status: 'PENDING', description: 'Cross-platform app' },
    ]),
    projects: vi.fn().mockResolvedValue([
      { id: 'p-1', name: 'Brand Redesign', organizationName: 'Horizon Studio', status: 'IN_PROGRESS', progressPercent: 65, projectManagerName: 'Morgan PM', milestoneCount: 2, completedMilestoneCount: 1 },
    ]),
    deliverables: vi.fn().mockResolvedValue([
      { id: 'd-1', projectId: 'p-1', projectName: 'Brand Redesign', title: 'Homepage Mockup', reviewStatus: 'IN_REVIEW', submissionNote: 'Ready to review', reviews: [] },
    ]),
    approveDeliverable: (...args) => mockApprove(...args),
    files: vi.fn().mockResolvedValue([]),
    meetings: vi.fn().mockResolvedValue([]),
    profile: vi.fn().mockResolvedValue({ id: 'c-1', email: 'client@test.com', fullName: 'Taylor Client', role: 'CLIENT', authProvider: 'LOCAL', emailVerified: true }),
  },
}));

describe('ClientDashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders client overview and approves deliverable', async () => {
    render(
      <MemoryRouter initialEntries={['/client/dashboard']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          <Route path="/client/:section" element={<ClientDashboardPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Client Dashboard')).toBeInTheDocument();
      expect(screen.getAllByText('Brand Redesign').length).toBeGreaterThan(0);
      expect(screen.getByText('Homepage Mockup')).toBeInTheDocument();
      expect(screen.queryByRole('tab', { name: /Discover Organizations/i })).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('tab', { name: /Deliverables/i }));
    await waitFor(() => expect(screen.getByRole('button', { name: /Approve Deliverable/i })).toBeInTheDocument());

    fireEvent.change(screen.getByPlaceholderText(/Review comment/i), { target: { value: 'Looks great!' } });
    fireEvent.click(screen.getByRole('button', { name: /Approve Deliverable/i }));
    await waitFor(() => expect(mockApprove).toHaveBeenCalledWith('d-1', 'Looks great!'));
  });
});
