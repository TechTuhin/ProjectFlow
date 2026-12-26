import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import TeamManagementPage from '../pages/TeamManagementPage';

let mockUser = { fullName: 'Jordan Emp', role: 'EMPLOYEE' };
let mockActiveOrg = { id: 'org-1', name: 'Apex Studio', myRole: 'EMPLOYEE' };

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser }),
}));

vi.mock('../context/OrgContext', () => ({
  useOrg: () => ({ activeOrgId: mockActiveOrg?.id || '', activeOrg: mockActiveOrg }),
}));

vi.mock('../api/services', () => ({
  orgApi: {
    members: vi.fn().mockResolvedValue([
      { userId: 'u-1', fullName: 'Pranay CEO', email: 'ceo@apex.com', role: 'CEO' },
      { userId: 'u-2', fullName: 'Jordan Emp', email: 'emp@apex.com', role: 'EMPLOYEE' },
    ]),
    teams: vi.fn().mockResolvedValue([
      { id: 't-1', name: 'Engineering', description: 'Core product', members: [{ userId: 'u-2', fullName: 'Jordan Emp' }] },
    ]),
    inviteMember: vi.fn(),
    updateMemberRole: vi.fn(),
    removeMember: vi.fn(),
    createTeam: vi.fn(),
    deleteTeam: vi.fn(),
    addTeamMember: vi.fn(),
    removeTeamMember: vi.fn(),
  },
  invitationApi: {
    list: vi.fn().mockResolvedValue([]),
    create: vi.fn(),
    revoke: vi.fn(),
  },
}));

describe('TeamManagementPage role-based member permissions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUser = { fullName: 'Jordan Emp', role: 'EMPLOYEE' };
    mockActiveOrg = { id: 'org-1', name: 'Apex Studio', myRole: 'EMPLOYEE' };
  });

  it('lets EMPLOYEE view organization members and teams read-only without changing positions', async () => {
    render(<TeamManagementPage />);

    await waitFor(() => {
      expect(screen.getByText('Pranay CEO')).toBeInTheDocument();
      expect(screen.getByText('Engineering')).toBeInTheDocument();
    });

    expect(screen.getByText('Read-only')).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Remove/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Add$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Create Team/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Generate Onboarding Invitation/i)).not.toBeInTheDocument();
  });

  it('allows ORGANIZATION_ADMIN to edit member positions and manage invitations', async () => {
    mockUser = { fullName: 'Org Admin', role: 'ORGANIZATION_ADMIN' };
    mockActiveOrg = { id: 'org-1', name: 'Apex Studio', myRole: 'ORGANIZATION_ADMIN' };

    render(<TeamManagementPage />);

    await waitFor(() => {
      expect(screen.getByLabelText('Role for Pranay CEO')).toBeInTheDocument();
      expect(screen.getByText(/Generate Onboarding Invitation/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Create Team/i })).toBeInTheDocument();
    });
  });

  it('blocks CLIENT from viewing internal organization members', () => {
    mockUser = { fullName: 'Priya Client', role: 'CLIENT' };
    mockActiveOrg = null;

    render(<TeamManagementPage />);
    expect(screen.getByText('Access Restricted')).toBeInTheDocument();
  });
});
