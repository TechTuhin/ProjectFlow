import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import SuperAdminDashboardPage from '../pages/SuperAdminDashboardPage';

const mockClearSuperAuditLogs = vi.fn().mockResolvedValue({ deletedCount: 5 });
const mockSuperOrgDetail = vi.fn().mockResolvedValue({
  id: 'org-1',
  name: 'TechNova Ltd.',
  slug: 'technova',
  organizationType: 'Software / SaaS',
  officialEmail: 'hello@technova.com',
  phoneNumber: '+91 9800000000',
  city: 'Kolkata',
  state: 'West Bengal',
  country: 'India',
  verificationStatus: 'ACTIVE',
  active: true,
  ceoName: 'Pranay Kanti Mandal',
  ceoEmail: 'ceo@technova.com',
  ceoActive: true,
  memberCount: 120,
  employeesCount: 100,
  projectManagersCount: 15,
  orgAdminsCount: 4,
  ceosCount: 1,
  projectCount: 25,
  activeProjectCount: 18,
  completedProjectCount: 7,
  totalTasks: 80,
  completedTasks: 50,
  departmentCount: 6,
  teamCount: 10,
  pendingJoinRequests: 3,
  pendingClientRequests: 1,
  members: [
    { userId: 'u-1', fullName: 'Pranay Kanti Mandal', email: 'ceo@technova.com', role: 'CEO', department: 'Executive', active: true },
  ],
  projects: [
    { id: 'p-1', name: 'Apollo Cloud', code: 'APL', status: 'IN_PROGRESS', priority: 'HIGH', progressPercent: 72, projectManagerName: 'Rohan PM', taskCount: 14 },
  ],
  clients: [
    { accessId: 'c-1', fullName: 'Priya Client', email: 'priya@client.com', companyName: 'Northstar', status: 'APPROVED' },
  ],
  activityLogs: [],
});

vi.mock('../api/services', () => ({
  dashboardApi: {
    superAdmin: vi.fn().mockResolvedValue({
      totalUsers: 140,
      activeOrganizations: 2,
      totalProjects: 30,
      pendingTasks: 12,
    }),
    superAnalytics: vi.fn().mockResolvedValue({
      totalOrganizations: 2,
      activeOrganizations: 2,
      suspendedOrganizations: 0,
      pendingOrganizations: 0,
      totalUsers: 140,
      totalProjects: 30,
      activeProjects: 20,
      monthlyGrowth: [{ month: 'Dec 2026', organizations: 2, users: 140, projects: 30 }],
      orgStatusDistribution: [{ name: 'ACTIVE', value: 2 }],
      projectStatusDistribution: [{ name: 'IN_PROGRESS', value: 20 }],
    }),
    superUsers: vi.fn().mockResolvedValue({ content: [] }),
    superOrgs: vi.fn().mockResolvedValue([
      { id: 'org-1', name: 'TechNova Ltd.', city: 'Kolkata', country: 'India', ceoName: 'Pranay Kanti Mandal', verificationStatus: 'ACTIVE', active: true, memberCount: 120, projectCount: 25 },
      { id: 'org-2', name: 'DreamSoft Inc.', city: 'Pune', country: 'India', verificationStatus: 'ACTIVE', active: true, memberCount: 40, projectCount: 8 },
    ]),
    superOrgDetail: (...args) => mockSuperOrgDetail(...args),
    superOrgRequests: vi.fn().mockResolvedValue([]),
    superProjects: vi.fn().mockResolvedValue([]),
    superAuditLogs: vi.fn().mockResolvedValue({ content: [] }),
    clearSuperAuditLogs: (...args) => mockClearSuperAuditLogs(...args),
    superSettings: vi.fn().mockResolvedValue({
      maintenanceMode: false,
      allowPublicRegistration: true,
      requireEmailVerification: true,
      platformSupportEmail: 'support@projectflow.local',
      emailProvider: 'brevo',
      emailConfigured: true,
      googleOAuthEnabled: true,
      storageProvider: 'local',
      aiConfigured: false,
      rateLimitEnabled: true,
    }),
    updateSuperSettings: vi.fn().mockResolvedValue({}),
    toggleOrg: vi.fn().mockResolvedValue({}),
    updateUser: vi.fn().mockResolvedValue({}),
  },
}));

describe('SuperAdminDashboardPage', () => {
  it('renders platform overview KPIs and opens 8-tab organization details', async () => {
    render(
      <MemoryRouter initialEntries={['/admin/super/organizations']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          <Route path="/admin/super" element={<SuperAdminDashboardPage />} />
          <Route path="/admin/super/:section" element={<SuperAdminDashboardPage />} />
          <Route path="/admin/super/organizations/:orgId" element={<SuperAdminDashboardPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('TechNova Ltd.')).toBeInTheDocument());
    fireEvent.click(screen.getAllByRole('button', { name: /View Details/i })[0]);

    await waitFor(() => expect(screen.getByRole('tablist', { name: /Organization detail tabs/i })).toBeInTheDocument());
    const detailTabs = within(screen.getByRole('tablist', { name: /Organization detail tabs/i }));
    fireEvent.click(detailTabs.getByRole('tab', { name: /^CEO$/i }));
    await waitFor(() => expect(screen.getByText('Pranay Kanti Mandal')).toBeInTheDocument());

    fireEvent.click(detailTabs.getByRole('tab', { name: /Members/i }));
    await waitFor(() => expect(screen.getByText('ceo@technova.com')).toBeInTheDocument());

    fireEvent.click(detailTabs.getByRole('tab', { name: /Projects/i }));
    await waitFor(() => expect(screen.getByText('Apollo Cloud')).toBeInTheDocument());
    expect(detailTabs.queryByRole('tab', { name: /Clients/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /System Settings/i }));
    await waitFor(() => expect(screen.getByText(/Email Provider \(brevo\)/i)).toBeInTheDocument());
    expect(screen.getByText(/API keys and secrets are never exposed/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Audit Logs/i }));
    await waitFor(() => expect(screen.getByRole('button', { name: /Clear Logs/i })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /Clear Logs/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Clear/i }));
    await waitFor(() => expect(mockClearSuperAuditLogs).toHaveBeenCalledTimes(1));
  });
});
