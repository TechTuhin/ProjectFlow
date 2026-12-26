import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AppLayout from '../components/AppLayout';

let mockUser = { fullName: 'Alex Mercer', role: 'ORGANIZATION_ADMIN' };
let mockActiveOrg = { id: 'org-1', name: 'Apex Studio', myRole: 'ORGANIZATION_ADMIN' };

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: mockUser,
    logout: vi.fn(),
  }),
}));

vi.mock('../context/OrgContext', () => ({
  useOrg: () => ({
    organizations: mockActiveOrg ? [mockActiveOrg] : [],
    activeOrgId: mockActiveOrg?.id || '',
    activeOrg: mockActiveOrg,
    selectOrg: vi.fn(),
    unreadNotifications: 2,
  }),
}));

vi.mock('../context/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }),
}));

const mockSystemStatus = vi.fn().mockResolvedValue({
  maintenanceMode: false,
  platformSupportEmail: 'support@projectflow.local',
});

vi.mock('../api/services', () => ({
  projectApi: {
    list: vi.fn().mockResolvedValue({ content: [] }),
  },
  systemApi: {
    status: (...args) => mockSystemStatus(...args),
  },
}));

function renderLayout() {
  return render(
    <MemoryRouter initialEntries={['/dashboard']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<div>Dashboard Content</div>} />
          <Route path="/projects" element={<div>Projects Page</div>} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe('AppLayout classy sidebar', () => {
  afterEach(() => {
    vi.useRealTimers();
    mockUser = { fullName: 'Alex Mercer', role: 'ORGANIZATION_ADMIN' };
    mockActiveOrg = { id: 'org-1', name: 'Apex Studio', myRole: 'ORGANIZATION_ADMIN' };
    mockSystemStatus.mockResolvedValue({
      maintenanceMode: false,
      platformSupportEmail: 'support@projectflow.local',
    });
  });

  it('starts collapsed, opens on click, and auto-closes after mouse leaves', () => {
    vi.useFakeTimers();
    renderLayout();

    const sidebar = screen.getByLabelText('Sidebar Navigation');
    expect(sidebar.className).toContain('collapsed');

    const toggleBtn = screen.getByRole('button', { name: /Open sidebar/i });
    fireEvent.click(toggleBtn);
    expect(sidebar.className).toContain('expanded');

    // Move mouse away -> auto-close after 180ms grace timer
    fireEvent.mouseLeave(sidebar);
    expect(sidebar.className).toContain('expanded');

    act(() => {
      vi.advanceTimersByTime(220);
    });
    expect(sidebar.className).toContain('collapsed');
  });

  it('stays open when pinned and toggles section accordions', () => {
    vi.useFakeTimers();
    renderLayout();

    const sidebar = screen.getByLabelText('Sidebar Navigation');
    fireEvent.click(screen.getByRole('button', { name: /Open sidebar/i }));

    fireEvent.click(screen.getByRole('button', { name: /Pin sidebar/i }));
    expect(sidebar.className).toContain('pinned');

    fireEvent.mouseLeave(sidebar);
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(sidebar.className).toContain('expanded');

    const appsToggle = screen.getByRole('button', { name: /Collaboration/i });
    expect(appsToggle).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(appsToggle);
    expect(appsToggle).toHaveAttribute('aria-expanded', 'false');
  });

  it('hides Teams & Members, internal org links, and org switcher for CLIENT users', () => {
    mockUser = { fullName: 'Priya Client', role: 'CLIENT' };
    mockActiveOrg = null;
    renderLayout();

    expect(screen.queryByTitle(/Teams & Members/i)).not.toBeInTheDocument();
    expect(screen.queryByTitle(/Team Collaboration/i)).not.toBeInTheDocument();
    expect(screen.queryByTitle(/All Projects/i)).not.toBeInTheDocument();
    expect(screen.queryByTitle(/AI Assistant/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Active Organization/i)).not.toBeInTheDocument();
    expect(screen.getByTitle('Messages')).toHaveAttribute('href', '/client/messages');
    expect(screen.getByTitle('Files & Documents')).toHaveAttribute('href', '/client/files');
    expect(screen.getByTitle('Profile & Account Settings')).toHaveAttribute('href', '/profile');
  });

  it('shows scheduled maintenance screen to non-admin users and banner to SUPER_ADMIN', async () => {
    mockSystemStatus.mockResolvedValue({
      maintenanceMode: true,
      platformSupportEmail: 'help@projectflow.test',
    });

    const { unmount } = renderLayout();
    expect(await screen.findByText('Scheduled Maintenance')).toBeInTheDocument();
    expect(screen.getByText('help@projectflow.test')).toBeInTheDocument();
    unmount();

    mockUser = { fullName: 'Super Admin', role: 'SUPER_ADMIN' };
    mockActiveOrg = null;
    renderLayout();
    expect(await screen.findByText(/Maintenance Mode is ACTIVE/i)).toBeInTheDocument();
    expect(screen.getByText('Dashboard Content')).toBeInTheDocument();
  });
});
