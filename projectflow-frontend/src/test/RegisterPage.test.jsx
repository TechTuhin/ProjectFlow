import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../context/ThemeContext';
import RegisterPage from '../pages/RegisterPage';

const mockPreviewInvitation = vi.fn();

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ loginWithGoogle: vi.fn() }),
}));

vi.mock('../api/services', () => ({
  authApi: {
    registerOrganization: vi.fn(),
    registerUser: vi.fn(),
    registerClient: vi.fn(),
    googleConfig: vi.fn().mockResolvedValue({ enabled: false, clientId: '' }),
    previewInvitation: (...args) => mockPreviewInvitation(...args),
    resendVerification: vi.fn(),
  },
}));

describe('RegisterPage (Three Registration Systems)', () => {
  it('renders selection cards and opens each form with back navigation', async () => {
    render(
      <ThemeProvider>
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <RegisterPage />
        </MemoryRouter>
      </ThemeProvider>
    );

    expect(screen.getByText(/Create your ProjectFlow account/i)).toBeInTheDocument();
    expect(screen.getByText(/Choose how you want to use ProjectFlow/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Register Organization/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Register as Employee/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Register as Client/i })).not.toBeInTheDocument();
    expect(screen.getByText('Organization Admin')).toBeInTheDocument();
    expect(screen.getByText('Employee / Invited Role')).toBeInTheDocument();
    // Google sign-in must NOT appear on the selection screen
    expect(screen.queryByRole('button', { name: /Google/i })).not.toBeInTheDocument();

    // Organization form (no Google sign-in)
    fireEvent.click(screen.getByRole('button', { name: /Register Organization/i }));
    expect(screen.getByRole('heading', { name: /Register an Organization/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Organization Name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Official Business Email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Confirm Password/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Google/i })).not.toBeInTheDocument();

    // Back to selection
    fireEvent.click(screen.getByRole('button', { name: /Back to registration selection/i }));
    expect(screen.getByText(/Create your ProjectFlow account/i)).toBeInTheDocument();

    // Employee form (with Google sign-in)
    fireEvent.click(screen.getByRole('button', { name: /Register as Employee/i }));
    expect(screen.getByRole('heading', { name: /Register as an Employee/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Organization Invitation Code/i)).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /Continue with Google/i })).toBeInTheDocument();
  });

  it('shows password strength meter and validates minimum 12 characters', async () => {
    render(
      <ThemeProvider>
        <MemoryRouter initialEntries={['/register?type=user']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <RegisterPage />
        </MemoryRouter>
      </ThemeProvider>
    );

    const passwordInput = screen.getByLabelText(/^Password/i);
    fireEvent.change(passwordInput, { target: { value: 'short' } });
    expect(screen.getByText(/Weak/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Register as Employee/i }));
    await waitFor(() => {
      expect(screen.getByText(/Password must be at least 12 characters/i)).toBeInTheDocument();
    });

    fireEvent.change(passwordInput, { target: { value: 'VeryStrongPassphrase!2026' } });
    expect(screen.getByText(/Strong/i)).toBeInTheDocument();
  });

  it('auto-previews invitation code from URL query params', async () => {
    mockPreviewInvitation.mockResolvedValueOnce({
      organizationName: 'Acme Corp',
      email: 'alice@acme.test',
      invitedRole: 'PROJECT_MANAGER',
      department: 'Product',
    });

    render(
      <ThemeProvider>
        <MemoryRouter
          initialEntries={['/register?type=user&invite=abc123']}
          future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
        >
          <RegisterPage />
        </MemoryRouter>
      </ThemeProvider>
    );

    await waitFor(() => {
      expect(mockPreviewInvitation).toHaveBeenCalledWith('abc123');
      expect(screen.getByText(/Valid Invitation for Acme Corp/i)).toBeInTheDocument();
      expect(screen.getByText('PROJECT_MANAGER')).toBeInTheDocument();
    });
  });
});
