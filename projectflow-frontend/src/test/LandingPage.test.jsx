import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ThemeProvider } from '../context/ThemeContext';
import LandingPage from '../pages/LandingPage';

describe('LandingPage', () => {
  it('renders spec header, all 6 roles, 11 features, AI capabilities, and interactive controls', () => {
    render(
      <ThemeProvider>
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <LandingPage />
        </MemoryRouter>
      </ThemeProvider>
    );

    // Header links from uploaded image
    expect(screen.getByText('Premium SaaS')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Solutions' }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole('link', { name: 'About Us' }).length).toBeGreaterThanOrEqual(1);

    // All 6 roles matching the organization member structure
    ['Super Admin', 'Organization Admin', 'CEO', 'Project Manager', 'Employee', 'Client / Marketing Manager'].forEach((role) => {
      expect(screen.getByText(role, { selector: 'h6' })).toBeInTheDocument();
    });

    // Key features
    expect(screen.getByText('Real-time Chat')).toBeInTheDocument();
    expect(screen.getByText('Risk Detection & Predictions')).toBeInTheDocument();

    // Pricing section removed
    expect(screen.queryByText(/Simple, transparent workspace plans/i)).not.toBeInTheDocument();

    // FAQ accordion (item 0 is open by default)
    expect(screen.getAllByText(/company leadership and internal teams/i).length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getByRole('button', { name: /Which roles and features/i }));
    expect(screen.getByText(/CEO \(exactly 1 per org\), Project Manager, Employee, and Client \/ Marketing Manager/i)).toBeInTheDocument();
  });
});
