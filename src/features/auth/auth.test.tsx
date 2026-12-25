import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';
import { worker } from '@/mocks/browser';
import { addUser, db, demoUser } from '@/mocks/db';
import { logInAsDemo, renderApp } from '../../../test/render';
import { sessionQueryOptions } from './api';

async function logIn(email: string, password: string) {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Email'), email);
  await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Log in' }));
}

describe('logging in', () => {
  it('sends a logged-out visitor to log in, then back to the page they asked for', async () => {
    const app = renderApp('/notes/new');

    await screen.findByRole('heading', { name: 'Log in' });
    expect(app.router.state.location.search).toEqual({ redirect: '/notes/new' });

    await logIn(demoUser.email, demoUser.password);

    expect(await screen.findByRole('heading', { name: 'New note' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Log out' })).toBeVisible();
  });

  it('ignores a redirect to another site', async () => {
    const app = renderApp('/login?redirect=%2F%2Fevil.example%2Fnotes');

    await logIn(demoUser.email, demoUser.password);

    await screen.findByRole('heading', { name: 'Your notes' });
    expect(app.router.state.location.pathname).toBe('/notes');
  });

  it('explains wrong credentials', async () => {
    renderApp('/login');

    await logIn(demoUser.email, 'not-the-password');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'That email and password don’t match. Check both, then try again.',
    );
  });

  it('checks the fields before calling the API', async () => {
    renderApp('/login');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Log in' }));

    expect(await screen.findByText('Enter an email address, like name@example.com.')).toBeVisible();
    expect(screen.getByText('Enter your password.')).toBeVisible();
    expect(screen.getByLabelText('Email')).toHaveFocus();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
  });

  it('says when to retry after too many attempts', async () => {
    worker.use(
      http.post('/api/v1/sessions', () =>
        HttpResponse.json(
          { type: 'urn:problem:rate-limited', title: 'Too many requests', status: 429 },
          { status: 429, headers: { 'Retry-After': '30' } },
        ),
      ),
    );
    renderApp('/login');

    await logIn(demoUser.email, demoUser.password);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many requests. Try again in 30 seconds.',
    );
  });

  it('skips the form when already logged in', async () => {
    logInAsDemo();
    renderApp('/login?redirect=%2Fnotes%2Fnew');

    expect(await screen.findByRole('heading', { name: 'New note' })).toBeVisible();
  });

  it('opens the notes when already logged in and no page was asked for', async () => {
    logInAsDemo();
    renderApp('/login');

    expect(await screen.findByRole('heading', { name: 'Your notes' })).toBeVisible();
  });

  it('puts the API’s field errors on the fields', async () => {
    worker.use(
      http.post('/api/v1/sessions', () =>
        HttpResponse.json(
          {
            type: 'urn:problem:validation-failed',
            title: 'Request validation failed',
            status: 400,
            errors: [{ field: 'email', detail: 'Use your work email address.' }],
          },
          { status: 400 },
        ),
      ),
    );
    renderApp('/login');

    await logIn('ada@example.com', 'correct-horse-battery');

    expect(await screen.findByText('Use your work email address.')).toBeVisible();
    expect(screen.getByLabelText('Email')).toHaveFocus();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('registering', () => {
  async function register(email: string, password: string) {
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Email'), email);
    await user.type(screen.getByLabelText(/^Password/), password);
    await user.click(screen.getByRole('button', { name: 'Create account' }));
  }

  it('skips the form when already logged in', async () => {
    logInAsDemo();
    renderApp('/register');

    expect(await screen.findByRole('heading', { name: 'Your notes' })).toBeVisible();
  });

  it('creates the account and logs in', async () => {
    renderApp('/register');

    await register('ada@example.com', 'correct-horse-battery');

    expect(await screen.findByRole('heading', { name: 'Your notes' })).toBeVisible();
    expect(screen.getByText('You have no notes yet.', { exact: false })).toBeVisible();
    expect(db.users.has('ada@example.com')).toBe(true);
  });

  it('puts a taken email on the email field', async () => {
    renderApp('/register');

    await register(demoUser.email, 'correct-horse-battery');

    expect(
      await screen.findByText('An account with this email already exists. Log in instead.'),
    ).toBeVisible();
    expect(screen.getByLabelText('Email')).toHaveFocus();
  });

  it('puts the API’s field errors on the fields', async () => {
    worker.use(
      http.post('/api/v1/users', () =>
        HttpResponse.json(
          {
            type: 'urn:problem:validation-failed',
            title: 'Request validation failed',
            status: 400,
            errors: [{ field: 'password', detail: 'Too common. Pick another password.' }],
          },
          { status: 400 },
        ),
      ),
    );
    renderApp('/register');

    await register('ada@example.com', 'password1234');

    expect(await screen.findByText('Too common. Pick another password.')).toBeVisible();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows the request ID when the server fails', async () => {
    worker.use(
      http.post('/api/v1/users', () =>
        HttpResponse.json(
          { type: 'urn:problem:internal-error', title: 'Internal error', status: 500 },
          { status: 500, headers: { 'X-Request-Id': 'req_abc' } },
        ),
      ),
    );
    renderApp('/register');

    await register('ada@example.com', 'correct-horse-battery');

    expect(await screen.findByRole('alert')).toMatchTextContent(/quote request ID req_abc\./);
  });
});

describe('logging out', () => {
  it('ends the session and clears cached data', async () => {
    logInAsDemo();
    const app = renderApp('/notes');
    const user = userEvent.setup();

    await screen.findByText('Launch checklist');
    await user.click(screen.getByRole('button', { name: 'Log out' }));

    await screen.findByRole('heading', { name: 'Log in' });
    expect(db.currentUserId).toBeNull();
    expect(app.queryClient.getQueryData(['notes', 'list'])).toBeUndefined();
    expect(screen.getByRole('link', { name: 'Create account' })).toBeVisible();
  });

  it('keeps the session when logging out fails', async () => {
    logInAsDemo();
    worker.use(http.delete('/api/v1/sessions/current', () => HttpResponse.error()));
    renderApp('/notes');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Log out' }));

    expect(await screen.findByRole('alert', {}, { timeout: 5000 })).toMatchTextContent(
      /^Can’t reach the server\./,
    );
    expect(screen.getByRole('heading', { name: 'Your notes' })).toBeVisible();
  });

  it('treats a session that already ended as logged out', async () => {
    logInAsDemo();
    renderApp('/notes');
    await screen.findByText('Launch checklist');
    db.currentUserId = null;
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Log out' }));

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeVisible();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('sends the user to log in when the session expires', async () => {
    logInAsDemo();
    const app = renderApp('/notes');
    await screen.findByText('Launch checklist');
    db.currentUserId = null;
    const user = userEvent.setup();

    await user.click(screen.getByRole('link', { name: 'Launch checklist' }));

    await screen.findByRole('heading', { name: 'Log in' });
    await waitFor(() =>
      expect(app.router.state.location.search).toEqual({
        redirect: expect.stringMatching(/^\/notes\/note_/),
      }),
    );
  });

  it('hides one user’s notes from the next user after the session expires', async () => {
    logInAsDemo();
    addUser('ada@example.com', 'correct-horse-battery');
    const app = renderApp('/notes');
    await screen.findByText('Launch checklist');
    const user = userEvent.setup();
    await user.click(screen.getByRole('link', { name: 'New note' }));
    await user.type(await screen.findByLabelText('Title'), 'Groceries');
    db.currentUserId = null;

    await user.click(screen.getByRole('button', { name: 'Save note' }));
    await screen.findByRole('heading', { name: 'Log in' });
    expect(app.queryClient.getQueryData(['notes', 'list'])).toBeUndefined();
    await logIn('ada@example.com', 'correct-horse-battery');
    await screen.findByRole('heading', { name: 'New note' });
    await user.click(screen.getByRole('link', { name: 'Notes' }));

    expect(await screen.findByText(/You have no notes yet/)).toBeVisible();
    expect(screen.queryByText('Launch checklist')).toBeNull();
  });

  it('hides one user’s notes from the next user after the session check finds it ended', async () => {
    logInAsDemo();
    addUser('ada@example.com', 'correct-horse-battery');
    const app = renderApp('/notes');
    await screen.findByText('Launch checklist');
    db.currentUserId = null;
    await app.queryClient.invalidateQueries({ queryKey: sessionQueryOptions.queryKey });
    const user = userEvent.setup();

    await user.click(screen.getByRole('link', { name: 'New note' }));
    await logIn('ada@example.com', 'correct-horse-battery');
    await screen.findByRole('heading', { name: 'New note' });
    await user.click(screen.getByRole('link', { name: 'Notes' }));

    expect(await screen.findByText(/You have no notes yet/)).toBeVisible();
    expect(screen.queryByText('Launch checklist')).toBeNull();
  });
});

describe('deleting the account', () => {
  async function deleteAccount(password: string) {
    const user = userEvent.setup();
    const field = await screen.findByLabelText('Password to confirm');
    await user.clear(field);
    if (password) await user.type(field, password);
    await user.click(screen.getByRole('button', { name: 'Delete account' }));
  }

  it('deletes it, clears cached data, and shows the login page', async () => {
    logInAsDemo();
    const app = renderApp('/notes');
    await screen.findByText('Launch checklist');
    await userEvent.setup().click(screen.getByRole('link', { name: 'Settings' }));
    expect(await screen.findByText(`Logged in as ${demoUser.email}`)).toBeVisible();

    await deleteAccount(demoUser.password);

    await screen.findByRole('heading', { name: 'Log in' });
    expect(app.router.state.location.href).toBe('/login');
    expect(db.users.has(demoUser.email)).toBe(false);
    expect(app.queryClient.getQueryData(['notes', 'list'])).toBeUndefined();
    expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull();
  });

  it('keeps the account and the session when the password is wrong or missing', async () => {
    logInAsDemo();
    renderApp('/settings');

    await deleteAccount('');
    expect(await screen.findByText('Enter your password.')).toBeVisible();
    await deleteAccount('not-the-password');

    expect(
      await screen.findByText('That password is wrong. Check it, then try again.'),
    ).toBeVisible();
    expect(screen.getByLabelText('Password to confirm')).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Log out' })).toBeVisible();
    expect(db.users.has(demoUser.email)).toBe(true);
  });

  it('says when to retry after too many wrong passwords', async () => {
    logInAsDemo();
    worker.use(
      http.delete('/api/v1/users/me', () =>
        HttpResponse.json(
          { type: 'urn:problem:rate-limited', title: 'Too many requests', status: 429 },
          { status: 429, headers: { 'Retry-After': '30' } },
        ),
      ),
    );
    renderApp('/settings');

    await deleteAccount(demoUser.password);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many requests. Try again in 30 seconds.',
    );
  });

  it('sends a logged-out visitor to log in, then back to the settings', async () => {
    renderApp('/settings');

    await logIn(demoUser.email, demoUser.password);

    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeVisible();
  });
});
