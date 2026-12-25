import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../context/ThemeContext';
import ForgotPasswordPage from '../pages/ForgotPasswordPage';
import ResetPasswordPage from '../pages/ResetPasswordPage';

const mockForgot = vi.fn();
const mockReset = vi.fn();

vi.mock('../api/services', () => ({
  authApi: {
    forgotPassword: (...args) => mockForgot(...args),
    resetPassword: (...args) => mockReset(...args),
  },
}));

describe('Forgot & Reset Password Pages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('validates email and shows confirmation state after forgot-password request', async () => {
    mockForgot.mockResolvedValueOnce({
      data: { message: 'If an account exists for that email, a password reset link has been sent' },
    });

    render(
      <ThemeProvider>
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <ForgotPasswordPage />
        </MemoryRouter>
      </ThemeProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Send reset link/i }));
    expect(await screen.findByText(/Email is required/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Email Address/i), { target: { value: 'alice@acme.com' } });
    fireEvent.click(screen.getByRole('button', { name: /Send reset link/i }));

    await waitFor(() => {
      expect(mockForgot).toHaveBeenCalledWith('alice@acme.com');
      expect(screen.getByText(/Check your inbox/i)).toBeInTheDocument();
      expect(screen.getByText('alice@acme.com')).toBeInTheDocument();
    });
  });

  it('pre-fills token, validates 12+ chars & confirmation match, and resets password', async () => {
    mockReset.mockResolvedValueOnce({ data: { message: 'Password reset successfully' } });

    render(
      <ThemeProvider>
        <MemoryRouter
          initialEntries={['/reset-password?token=tok123']}
          future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
        >
          <ResetPasswordPage />
        </MemoryRouter>
      </ThemeProvider>
    );

    expect(screen.getByLabelText(/Reset Token/i)).toHaveValue('tok123');

    fireEvent.change(screen.getByLabelText(/^New Password/i), { target: { value: 'short' } });
    fireEvent.change(screen.getByLabelText(/^Confirm New Password/i), { target: { value: 'different' } });
    fireEvent.click(screen.getByRole('button', { name: /Reset password/i }));

    expect(await screen.findByText(/Password must be at least 12 characters/i)).toBeInTheDocument();
    expect(await screen.findByText(/Passwords do not match/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^New Password/i), { target: { value: 'NewStrongPassphrase!2026' } });
    fireEvent.change(screen.getByLabelText(/^Confirm New Password/i), { target: { value: 'NewStrongPassphrase!2026' } });
    fireEvent.click(screen.getByRole('button', { name: /Reset password/i }));

    await waitFor(() => {
      expect(mockReset).toHaveBeenCalledWith({
        token: 'tok123',
        newPassword: 'NewStrongPassphrase!2026',
      });
      expect(screen.getByText(/Password updated/i)).toBeInTheDocument();
    });
  });
});
