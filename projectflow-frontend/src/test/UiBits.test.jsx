import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EmptyState, MetricCard, PriorityBadge, StatusBadge } from '../components/UiBits';

describe('UiBits components', () => {
  it('renders StatusBadge with formatted text', () => {
    render(<StatusBadge value="IN_PROGRESS" />);
    expect(screen.getByText('IN PROGRESS')).toBeInTheDocument();
  });

  it('renders PriorityBadge', () => {
    render(<PriorityBadge value="CRITICAL" />);
    expect(screen.getByText('CRITICAL')).toBeInTheDocument();
  });

  it('renders MetricCard value and label', () => {
    render(<MetricCard label="Pending Tasks" value={42} icon="bi-list" />);
    expect(screen.getByText('Pending Tasks')).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
  });

  it('renders EmptyState title and description', () => {
    render(<EmptyState title="No items" description="Create one to begin." />);
    expect(screen.getByText('No items')).toBeInTheDocument();
    expect(screen.getByText('Create one to begin.')).toBeInTheDocument();
  });
});
