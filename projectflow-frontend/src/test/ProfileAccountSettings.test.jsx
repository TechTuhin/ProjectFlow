import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProfileAccountSettings from '../components/profile/ProfileAccountSettings';

let mockAuthUser = { fullName: 'Jordan Emp', role: 'EMPLOYEE' };
let mockActiveOrg = { id: 'org-1', myRole: 'EMPLOYEE' };

const mockUpdate = vi.fn().mockResolvedValue({
  id: 'u-1',
  fullName: 'Jordan Updated',
  username: 'jordan.dev',
  email: 'emp@test.com',
  phoneNumber: '+91 90000 11111',
  designation: 'Senior Developer',
  department: 'Engineering',
  country: 'India',
  address: 'Kolkata',
  bio: 'Frontend lead',
  themePreference: 'light',
  role: 'EMPLOYEE',
  authProvider: 'LOCAL',
  emailVerified: true,
  active: true,
  storageProvider: 'S3',
  organizationDetails: {
    id: 'org-1',
    name: 'Horizon Corp',
    organizationType: 'Software',
    verificationStatus: 'ACTIVE',
    myRole: 'EMPLOYEE',
  },
  roleSummary: { assignedProjectsCount: 2, assignedTasksCount: 5, completedTasksCount: 3, onTimeRate: 90 },
});

const mockRevokeSession = vi.fn().mockResolvedValue({});
const mockGet = vi.fn();

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: mockAuthUser, refreshProfile: vi.fn().mockResolvedValue({}) }),
}));

vi.mock('../context/OrgContext', () => ({
  useOrg: () => ({ activeOrgId: 'org-1', activeOrg: mockActiveOrg }),
}));

vi.mock('../context/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light', setTheme: vi.fn() }),
}));

vi.mock('../api/services', () => ({
  profileApi: {
    get: (...args) => mockGet(...args),
    update: (...args) => mockUpdate(...args),
    photoBlob: vi.fn(),
    uploadPhoto: vi.fn().mockResolvedValue({ hasStoredPhoto: true, storageProvider: 'S3' }),
    deletePhoto: vi.fn().mockResolvedValue({}),
    changePassword: vi.fn().mockResolvedValue({}),
    resendVerification: vi.fn().mockResolvedValue({}),
    sessions: vi.fn().mockResolvedValue([
      { sessionId: 'sess-1', deviceLabel: 'Google Chrome · Windows', ipAddress: '10.0.0.1', current: true },
      { sessionId: 'sess-2', deviceLabel: 'Safari · iOS', ipAddress: '10.0.0.2', current: false },
    ]),
    revokeSession: (...args) => mockRevokeSession(...args),
    revokeOtherSessions: vi.fn().mockResolvedValue({ revokedTokens: 1 }),
    loginHistory: vi.fn().mockResolvedValue([
      { id: 'h-1', action: 'USER_LOGIN', status: 'SUCCESS', details: 'User signed in', ipAddress: '10.0.0.1', timestamp: '2026-12-25T10:00:00Z' },
    ]),
  },
}));

describe('ProfileAccountSettings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthUser = { fullName: 'Jordan Emp', role: 'EMPLOYEE' };
    mockActiveOrg = { id: 'org-1', myRole: 'EMPLOYEE' };
    mockGet.mockResolvedValue({
      id: 'u-1',
      fullName: 'Jordan Emp',
      username: 'jordan',
      email: 'emp@test.com',
      phoneNumber: '+91 90000 00000',
      designation: 'Developer',
      department: 'Engineering',
      country: 'India',
      address: 'Kolkata',
      bio: 'Bio text',
      themePreference: 'light',
      role: 'EMPLOYEE',
      authProvider: 'LOCAL',
      emailVerified: false,
      active: true,
      storageProvider: 'S3',
      organizationDetails: {
        id: 'org-1',
        name: 'Horizon Corp',
        organizationType: 'Software',
        verificationStatus: 'ACTIVE',
        myRole: 'EMPLOYEE',
      },
      roleSummary: { assignedProjectsCount: 2, assignedTasksCount: 5, completedTasksCount: 3, onTimeRate: 90 },
    });
  });

  it('renders Employee profile with org details, edits profile, and manages sessions & history', async () => {
    render(<ProfileAccountSettings />);

    await waitFor(() => {
      expect(screen.getByText('Horizon Corp')).toBeInTheDocument();
      expect(screen.getByText('AWS S3')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Jordan Updated' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));
    await waitFor(() => expect(mockUpdate).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('tab', { name: /Active Sessions/i }));
    await waitFor(() => {
      expect(screen.getByText('Google Chrome · Windows')).toBeInTheDocument();
      expect(screen.getByText('Safari · iOS')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /^Revoke$/i }));
    await waitFor(() => expect(mockRevokeSession).toHaveBeenCalledWith('sess-2'));

    fireEvent.click(screen.getByRole('tab', { name: /Login History/i }));
    await waitFor(() => expect(screen.getByText('USER LOGIN')).toBeInTheDocument());
  });

  it('renders Client profile without Organization Details card', async () => {
    mockAuthUser = { fullName: 'Priya Client', role: 'CLIENT' };
    mockActiveOrg = null;
    mockGet.mockResolvedValueOnce({
      id: 'c-1',
      fullName: 'Priya Client',
      email: 'client@test.com',
      role: 'CLIENT',
      authProvider: 'LOCAL',
      emailVerified: true,
      active: true,
      storageProvider: 'S3',
      organizationDetails: null,
      roleSummary: { approvalStatus: 'APPROVED', connectedOrganizationsCount: 2, activeProjectsCount: 1, monthlyReportsCount: 3 },
    });

    render(<ProfileAccountSettings />);
    await waitFor(() => {
      expect(screen.getByText('Client Account Status')).toBeInTheDocument();
      expect(screen.queryByText('Organization Details')).not.toBeInTheDocument();
    });
  });

  it('excludes Super Admin and Organization Admin without calling profile API', async () => {
    mockAuthUser = { fullName: 'Super Admin', role: 'SUPER_ADMIN' };
    mockActiveOrg = null;
    render(<ProfileAccountSettings />);
    expect(screen.getByText('Module Not Applicable for This Role')).toBeInTheDocument();
    expect(mockGet).not.toHaveBeenCalled();

    mockAuthUser = { fullName: 'Org Admin', role: 'ORGANIZATION_ADMIN' };
    mockActiveOrg = { id: 'org-1', myRole: 'ORGANIZATION_ADMIN' };
    render(<ProfileAccountSettings />);
    expect(mockGet).not.toHaveBeenCalled();
  });
});
