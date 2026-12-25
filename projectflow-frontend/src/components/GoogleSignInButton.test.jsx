import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { ThemeProvider } from '../context/ThemeContext';
import GoogleSignInButton from './GoogleSignInButton';

const mockGoogleConfig = vi.fn();

vi.mock('../api/services', () => ({
  authApi: {
    googleConfig: (...args) => mockGoogleConfig(...args),
  },
}));

describe('GoogleSignInButton', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete window.google;
  });

  it('shows honest disabled state when Google OAuth is not configured', async () => {
    mockGoogleConfig.mockResolvedValueOnce({ enabled: false, clientId: '' });

    render(
      <ThemeProvider>
        <GoogleSignInButton onCredential={vi.fn()} />
      </ThemeProvider>
    );

    const btn = await screen.findByRole('button', { name: /Continue with Google \(not configured\)/i });
    expect(btn).toBeDisabled();
  });

  it('initializes Google Identity Services and forwards ID token', async () => {
    mockGoogleConfig.mockResolvedValueOnce({
      enabled: true,
      clientId: 'test-client-id.apps.googleusercontent.com',
    });

    let capturedCallback = null;
    const renderButton = vi.fn();
    window.google = {
      accounts: {
        id: {
          initialize: vi.fn((opts) => {
            capturedCallback = opts.callback;
          }),
          renderButton,
        },
      },
    };

    const onCredential = vi.fn();
    render(
      <ThemeProvider>
        <GoogleSignInButton onCredential={onCredential} />
      </ThemeProvider>
    );

    await waitFor(() => {
      expect(window.google.accounts.id.initialize).toHaveBeenCalledWith(
        expect.objectContaining({ client_id: 'test-client-id.apps.googleusercontent.com' })
      );
      expect(renderButton).toHaveBeenCalled();
    });

    capturedCallback({ credential: 'mock-google-id-token' });
    expect(onCredential).toHaveBeenCalledWith('mock-google-id-token');
  });
});
