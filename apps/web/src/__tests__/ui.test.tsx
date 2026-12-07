import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '@/hooks/useAuth';
import { ToastProvider } from '@/components/ui/Toast';
import { LandingPage } from '@/pages/LandingPage';
import { Button } from '@/components/ui/Button';

describe('DoodleVerse UI Components', () => {
  it('renders Button variants cleanly', () => {
    render(<Button variant="cyan">Play Now</Button>);
    expect(screen.getByRole('button', { name: 'Play Now' })).toBeTruthy();
  });

  it('renders LandingPage hero headline and primary CTAs', () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <ToastProvider>
            <LandingPage />
          </ToastProvider>
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(screen.getByText(/Your imagination\./i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Create Room/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Join Room/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Play With Random Players/i })).toBeTruthy();
  });
});
