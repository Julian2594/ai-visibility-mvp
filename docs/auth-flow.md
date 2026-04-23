# Auth Flow

This app uses Supabase magic-link authentication.

## What a visitor sees

1. Unauthenticated visitors land on `/`.
2. The landing page explains the product and links to `/auth/login`.
3. The login form asks only for an email address.

## How sign-in works

1. The user enters an email address.
2. The app asks Supabase to send a magic link.
3. The email link returns to `/auth/confirm`.
4. Supabase sends an auth code back to `/auth/confirm`.
5. `/auth/confirm` exchanges that code for a server-side session cookie.
6. If the email template uses a token hash instead, `/auth/confirm` can still verify that token on the server.
7. After verification, the user is redirected to `/dashboard`.

## Local development

- Set `NEXT_PUBLIC_SITE_URL=http://localhost:3000` in `.env.local`.
- In Supabase, set the Site URL to `http://localhost:3000`.
- In Supabase, allow `http://localhost:3000/auth/confirm` as a redirect URL.

## Protected routes

- `/dashboard`
- `/projects`
- `/runs`
- `/settings`

These routes sit inside the authenticated app layout.

The Supabase proxy helper refreshes the session cookie and redirects
unauthenticated users to `/auth/login`.

The app layout also checks the current user on the server before rendering the
workspace shell.

## Internal admin routes

- `/admin/prompt-library`
- `/admin/prompt-sets`
- `/admin/prompt-candidates`
- `/admin/prompt-performance`
- `/admin/prompt-optimizer`
- `/admin/runs/[id]`

These routes are not linked from the normal customer navigation.

Access is deny-by-default and uses the server-side `ADMIN_EMAILS` allowlist.
Set `ADMIN_EMAILS` in local or deployed environment variables as a comma-,
semicolon-, or newline-separated list of admin email addresses.

Signed-in non-admin users should not be able to open these routes or the
related admin action APIs.

## Sign-out

1. The user clicks `Sign out` in the app navigation.
2. The browser client ends the Supabase session.
3. The app returns the user to `/`.

## Important product rule

The normal UI does not display stored prompt text.

Prompt generation and prompt storage stay server-side even though analysis runs
keep exact prompts for traceability.
