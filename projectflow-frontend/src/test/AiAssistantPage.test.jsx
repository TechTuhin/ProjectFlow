import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AiAssistantPage from '../pages/AiAssistantPage';

const mockGenerate = vi.fn();
const mockApprove = vi.fn();

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { fullName: 'Jordan Emp', role: 'EMPLOYEE' } }),
}));

vi.mock('../context/OrgContext', () => ({
  useOrg: () => ({ activeOrgId: 'org-1', activeOrg: { id: 'org-1', name: 'Apex Studio', myRole: 'EMPLOYEE' } }),
}));

vi.mock('../api/services', () => ({
  projectApi: {
    list: vi.fn().mockResolvedValue({ content: [{ id: 'p-1', name: 'Apollo App' }] }),
  },
  taskApi: {
    listByProject: vi.fn().mockResolvedValue([]),
  },
  chatApi: {
    rooms: vi.fn().mockResolvedValue([]),
  },
  aiApi: {
    list: vi.fn().mockResolvedValue({
      content: [
        {
          id: 'g-1',
          featureType: 'PROJECT_SUMMARY',
          projectId: 'p-1',
          responseText: 'Existing summary draft.',
          status: 'PENDING_APPROVAL',
          modelUsed: 'gpt-4o-mini',
          createdAt: new Date().toISOString(),
        },
      ],
    }),
    generate: (...args) => mockGenerate(...args),
    approve: (...args) => mockApprove(...args),
    reject: vi.fn().mockResolvedValue({}),
  },
}));

describe('AiAssistantPage (ChatGPT-style Dashboard)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
    mockGenerate.mockResolvedValue({
      id: 'g-2',
      featureType: 'WEEKLY_REPORT',
      projectId: 'p-1',
      responseText: 'Generated weekly status report.',
      status: 'PENDING_APPROVAL',
      modelUsed: 'gpt-4o-mini',
      createdAt: new Date().toISOString(),
    });
    mockApprove.mockResolvedValue({
      id: 'g-2',
      featureType: 'WEEKLY_REPORT',
      responseText: 'Generated weekly status report.',
      status: 'APPROVED',
      modelUsed: 'gpt-4o-mini',
      createdAt: new Date().toISOString(),
    });
  });

  it('renders ChatGPT-style Ask Anything welcome screen, sends prompt, and approves draft', async () => {
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <AiAssistantPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Ask me anything. How can I help today?')).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: /New Chat/i }).length).toBeGreaterThan(0);
      expect(screen.getByLabelText(/AI Feature Mode/i)).toHaveValue('GENERAL_CHAT');
      expect(screen.getByText('Jordan Emp')).toBeInTheDocument();
      expect(screen.getByText('EMPLOYEE · Apex Studio')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /Jordan Emp/i })).toHaveAttribute('href', '/profile');
    });

    fireEvent.click(screen.getByRole('button', { name: /Draft Weekly Report/i }));
    fireEvent.change(screen.getByLabelText(/Project Context/i), { target: { value: 'p-1' } });
    fireEvent.click(screen.getByRole('button', { name: /Send prompt/i }));

    await waitFor(() => {
      expect(mockGenerate).toHaveBeenCalledWith('org-1', expect.objectContaining({
        featureType: 'WEEKLY_REPORT',
        projectId: 'p-1',
      }));
      expect(screen.getByText('Generated weekly status report.')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Approve & Apply/i }));
    await waitFor(() => expect(mockApprove).toHaveBeenCalledWith('g-2', true));
  });
});
