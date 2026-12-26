import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../context/ThemeContext';
import LoginPage from '../pages/LoginPage';

const mockLogin = vi.fn();
const mockLogout = vi.fn();
const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ login: mockLogin, loginWithGoogle: vi.fn(), logout: mockLogout }),
}));

vi.mock('../api/services', () => ({
  authApi: {
    googleConfig: vi.fn().mockResolvedValue({ enabled: false, clientId: '' }),
  },
  systemApi: {
    status: vi.fn().mockResolvedValue({ maintenanceMode: false }),
  },
}));

describe('LoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('switches between User and Admin tabs and validates empty submit', async () => {
    render(
      <ThemeProvider>
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <LoginPage />
        </MemoryRouter>
      </ThemeProvider>
    );

    expect(screen.getByRole('tab', { name: /User/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Admin/i })).toBeInTheDocument();
    expect(screen.getByText(/Sign in as Employee, Organization, or Client/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Admin/i }));
    expect(screen.getByText('Admin Portal')).toBeInTheDocument();
    expect(screen.getByText(/Super Admin console access only/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sign in as Admin/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Google/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /User/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Sign in/i }));
    expect(await screen.findByText(/Email is required/i)).toBeInTheDocument();
    expect(await screen.findByText(/Password is required/i)).toBeInTheDocument();
  });

  it('allows only SUPER_ADMIN on the Admin tab and rejects ORGANIZATION_ADMIN there', async () => {
    render(
      <ThemeProvider>
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <LoginPage />
        </MemoryRouter>
      </ThemeProvider>
    );

    fireEvent.click(screen.getByRole('tab', { name: /Admin/i }));
    fireEvent.change(screen.getByPlaceholderText('you@company.com'), { target: { value: 'org@acme.com' } });
    fireEvent.change(screen.getByPlaceholderText('Enter password'), { target: { value: 'StrongPass123!' } });

    mockLogin.mockResolvedValueOnce({ user: { role: 'ORGANIZATION_ADMIN' } });
    fireEvent.click(screen.getByRole('button', { name: /Sign in as Admin/i }));
    expect(await screen.findByText(/Only Super Admin accounts can sign in here/i)).toBeInTheDocument();
    expect(mockLogout).toHaveBeenCalledTimes(1);

    mockLogin.mockResolvedValueOnce({ user: { role: 'SUPER_ADMIN' } });
    fireEvent.click(screen.getByRole('button', { name: /Sign in as Admin/i }));
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/admin/super'));
  });

  it('logs Organization Admin in via User tab to /admin/organization and blocks SUPER_ADMIN on User tab', async () => {
    render(
      <ThemeProvider>
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <LoginPage />
        </MemoryRouter>
      </ThemeProvider>
    );

    fireEvent.change(screen.getByPlaceholderText('you@company.com'), { target: { value: 'org@acme.com' } });
    fireEvent.change(screen.getByPlaceholderText('Enter password'), { target: { value: 'StrongPass123!' } });

    mockLogin.mockResolvedValueOnce({ user: { role: 'ORGANIZATION_ADMIN' } });
    fireEvent.click(screen.getByRole('button', { name: /^Sign in/i }));
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/organization/dashboard'));

    mockLogin.mockResolvedValueOnce({ user: { role: 'CEO' } });
    fireEvent.click(screen.getByRole('button', { name: /^Sign in/i }));
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/executive/dashboard'));

    mockLogin.mockResolvedValueOnce({ user: { role: 'CLIENT' } });
    fireEvent.click(screen.getByRole('button', { name: /^Sign in/i }));
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/client/dashboard'));

    mockLogin.mockResolvedValueOnce({ user: { role: 'SUPER_ADMIN' } });
    fireEvent.click(screen.getByRole('button', { name: /^Sign in/i }));
    expect(await screen.findByText(/Super Admin accounts must sign in using the Admin tab/i)).toBeInTheDocument();
    expect(mockLogout).toHaveBeenCalledTimes(1);
  });
});
