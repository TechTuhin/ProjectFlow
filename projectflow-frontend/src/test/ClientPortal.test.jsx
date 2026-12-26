import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../context/ThemeContext';
import ClientPortalPage from '../pages/ClientPortalPage';

const mockRegisterClient = vi.fn();
const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: null, loginWithGoogle: vi.fn(), logout: vi.fn() }),
}));

vi.mock('../api/services', () => ({
  authApi: {
    registerClient: (...args) => mockRegisterClient(...args),
    googleConfig: vi.fn().mockResolvedValue({ enabled: false, clientId: '' }),
    resendVerification: vi.fn().mockResolvedValue({}),
  },
}));

describe('ClientPortalPage (Dedicated Client Registration Only)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows only client registration form (no login tab) and links to /login', () => {
    render(
      <ThemeProvider>
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <ClientPortalPage />
        </MemoryRouter>
      </ThemeProvider>
    );

    expect(screen.getByRole('heading', { name: /Create Client Account/i })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Client Login/i })).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /^Sign in$/i }).every((el) => el.getAttribute('href') === '/login')).toBe(true);
  });

  it('registers a client and shows email verification state pointing to /login', async () => {
    mockRegisterClient.mockResolvedValueOnce({ message: 'Client account created. Please verify your email.' });
    render(
      <ThemeProvider>
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <ClientPortalPage />
        </MemoryRouter>
      </ThemeProvider>
    );

    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Priya Sharma' } });
    fireEvent.change(screen.getByLabelText(/Email Address/i), { target: { value: 'priya@client.com' } });
    fireEvent.change(screen.getByLabelText(/Country/i), { target: { value: 'India' } });
    fireEvent.change(screen.getByLabelText(/^Password \*/i), { target: { value: 'StrongClientPass!2026' } });
    fireEvent.change(screen.getByLabelText(/Confirm Password/i), { target: { value: 'StrongClientPass!2026' } });
    fireEvent.click(screen.getByRole('button', { name: /Register Client Account/i }));

    await waitFor(() => {
      expect(mockRegisterClient).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/Confirm Your Email/i)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /Go to Sign in/i })).toHaveAttribute('href', '/login');
    });
  });
});
