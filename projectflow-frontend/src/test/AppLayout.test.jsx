import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AppLayout from '../components/AppLayout';

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { fullName: 'Alex Mercer', role: 'ORGANIZATION_ADMIN' },
    logout: vi.fn(),
  }),
}));

vi.mock('../context/OrgContext', () => ({
  useOrg: () => ({
    organizations: [{ id: 'org-1', name: 'Apex Studio', myRole: 'ORGANIZATION_ADMIN' }],
    activeOrgId: 'org-1',
    activeOrg: { id: 'org-1', name: 'Apex Studio', myRole: 'ORGANIZATION_ADMIN' },
    selectOrg: vi.fn(),
    unreadNotifications: 2,
  }),
}));

vi.mock('../context/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }),
}));

vi.mock('../api/services', () => ({
  projectApi: {
    list: vi.fn().mockResolvedValue({ content: [] }),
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
});
