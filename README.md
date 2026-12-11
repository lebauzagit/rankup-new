# Nuxt SaaS Template

[![Nuxt UI](https://img.shields.io/badge/Made%20with-Nuxt%20UI-00DC82?logo=nuxt&labelColor=020420)](https://ui.nuxt.com)

Fully built SaaS application to launch your next project with a landing page, a pricing page, a documentation and a blog powered by [Nuxt UI](https://ui.nuxt.com) components.

- [Live demo](https://saas-template.nuxt.dev/)
- [Documentation](https://ui.nuxt.com/docs/getting-started/installation/nuxt)

<a href="https://saas-template.nuxt.dev/" target="_blank">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://ui.nuxt.com/assets/templates/nuxt/saas-dark.png">
    <source media="(prefers-color-scheme: light)" srcset="https://ui.nuxt.com/assets/templates/nuxt/saas-light.png">
    <img alt="Nuxt SaaS Template" src="https://ui.nuxt.com/assets/templates/nuxt/saas-light.png">
  </picture>
</a>

## Quick Start

```bash [Terminal]
npm create nuxt@latest -- -t ui/saas
```

## Deploy your own

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-name=saas&repository-url=https%3A%2F%2Fgithub.com%2Fnuxt-ui-templates%2Fsaas&demo-image=https%3A%2F%2Fui.nuxt.com%2Fassets%2Ftemplates%2Fnuxt%2Fsaas-dark.png&demo-url=https%3A%2F%2Fsaas-template.nuxt.dev%2F&demo-title=Nuxt%20SaaS%20Template&demo-description=A%20SaaS%20template%20with%20landing%2C%20pricing%2C%20docs%20and%20blog%20powered%20by%20Nuxt%20Content.)

## Setup

Make sure to install the dependencies:

```bash
pnpm install
```

## Development Server

Start the development server on `http://localhost:3305`:

```bash
pnpm dev --host localhost --port 3305
```

## Production

For isolated end-to-end tests, see [local QA setup](docs/local-qa.md).

For the clean Linux VPS pilot on `dev`, follow the [RankUp VPS runbook](docs/vps-pilot.md).

Build the application for production:

```bash
pnpm build
```

Locally preview production build:

```bash
pnpm preview
```

Check out the [deployment documentation](https://nuxt.com/docs/getting-started/deployment) for more information.

## Renovate integration

Install [Renovate GitHub app](https://github.com/apps/renovate/installations/select_target) on your repository and you are good to go.

## RankUp Auth

1. Fill in `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in the ignored `.env`.
2. In Supabase Auth, keep email sign-up and confirmation enabled. Under **URL
   Configuration → Redirect URLs**, add `http://localhost:3305/auth/confirm`.
   For deployments, set `NUXT_RANKUP_APP_ORIGIN` to the HTTPS app origin and
   allow that origin's `/auth/confirm` URL.
3. Run `pnpm dev --host localhost --port 3305` and open
   `http://localhost:3305/signup`. Use a development inbox and confirm from the
   same browser. Supabase's default SMTP only sends to project team addresses;
   configure your own SMTP before opening sign-ups to other users.
4. Verify that `/account` survives a reload and redirects to login after logout.

The protected route verifies the session with Supabase Auth. The app uses
HTTP-only cookies and same-origin checks for authentication actions. This step
does not introduce application tables or require a Supabase secret key.

### Forgot password

In Supabase Auth → URL Configuration, add
http://localhost:3305/api/auth/recovery/callback to Redirect URLs (or the
corresponding HTTPS app URL for deployment). Keep the default Reset Password
template that uses ConfirmationURL; the callback is separate from Google,
signup and invitations. The provider must be able to deliver to your test
inbox. The built-in mail sender only delivers to project team addresses.

To test: open Olvidé mi contraseña on the login page, request an email for a
dedicated test account, then open the email link in the same browser and set a
new password. Confirm that the account can sign in with the new password, that
the previous password fails, and that the old link doesn't work again.
A regular RankUp session cannot authorize recovery, and the request does not
disclose whether the submitted address has an account. Recovery authorization
lasts ten minutes after the link is verified. Set the server-only environment
variable NUXT_RANKUP_RECOVERY_SIGNING_KEY to a securely generated random value
(at least 32 characters) on all deployed instances. Local dev uses a temporary
key if none is set; restarting invalidates open reset forms.

### Account invitations

**From RankUp:** set a dedicated server-only Supabase key in
NUXT_RANKUP_INVITATION_SECRET (never commit or expose it) and restart Nuxt.
As an administrator, go to Mi cuenta → Perfil → Invitar a RankUp. Choose the
invitation type, select the school for a reviewer, and click Enviar invitación.
Supabase Auth sends the email through the same configured mail service as
sign-up and password recovery. No activation link is displayed in RankUp.
A general invitation does not grant a role. A reviewer can be assigned to
an aula separately after activating the account. Confirmed accounts cannot
be invited again through this form.

**Supabase setup:** configure custom SMTP for recipients outside the project
team. Under Authentication → Email Templates → Invite user, set the subject
to 'Te invitamos a RankUp' and use
[supabase/templates/invite.html](supabase/templates/invite.html). Set Auth
Site URL to the matching app origin without a trailing slash (public HTTPS
for real recipients, http://localhost:3305 for testing on the same machine).
Allow the matching /auth/invite redirect URL and keep existing callbacks
such as /auth/confirm for Google. Use separate Supabase projects when app
origins differ.

New email links open /auth/invite, then an explicit password submission verifies
the one-time invite with Supabase on the server. The URL fragment isn't sent in
page requests, and an email scanner loading the page does not spend the invite.
No session credentials are returned in the URL. Old links cannot be reused with
this flow. If an old link already confirmed an account, use the admin password
recovery process; don't delete the account or its academic records to re-invite.

Verify with a fresh test invitation: open it in a different browser, set a
password, confirm the private dashboard, then sign out and sign back in.
Opening the email again should not create another session.

### Google sign-in (development)

1. Set the Supabase Auth Site URL to http://localhost:3305 and allow http://localhost:3305/auth/confirm.
2. Keep Google Auth Platform in testing mode in a dedicated project and add only intended test users. Create a Web application OAuth client and authorize the exact Supabase callback shown in the Google provider settings: https://<project-ref>.supabase.co/auth/v1/callback.
3. Enter the client ID and secret in Supabase under Sign In / Providers / Google. Never put the Google client secret in this repository or in .env.
4. After Supabase enables Google, set NUXT_PUBLIC_RANKUP_GOOGLE_ENABLED=true in the ignored .env and restart Nuxt. Test Google sign-in, reloading /account, cancellation, and signing out. Email and password remain available; Google uses the existing PKCE callback.

The app requires 12 characters for new passwords. Configure the same minimum in the Supabase Email provider. This does not replace leaked-password screening, and existing passwords are unchanged.

### Private dashboard

The /account route uses the Nuxt UI Dashboard layout and keeps the existing
Auth middleware. The public site, login, and signup keep their existing layouts.
Add navigation items only when their protected routes are available. In mobile,
open the navigation from the dashboard toolbar.

The private home is /dashboard. See [the role-specific dashboard](docs/dashboard-home.md). Email/password login and successful Auth
callbacks land here; /account still handles the current session. The sidebar
only links to available pages. Academic cards describe future
capabilities without demo numbers or student data. When implementing those
modules, start with enrollment approval and scope access by role. Never
publish real names or email addresses in rankings. For a published closed cycle,
include a student once its entire exam set is certified; future exams do not
exclude them. Legacy boards without cycles still require the complete period.

### Matrícula

See the [enrollment pilot setup and verification](docs/enrollment.md).

### Notas privadas

See [private grade drafts](docs/grades.md).

### Certificación de notas

Ver el [flujo de certificación](docs/certification.md).

### Ranking por escuela

Ver la [fórmula, requisitos y configuración](docs/ranking.md).

### Test-driven changes

For every operation we change in RankUp, add a regression test first and run
it against the old behavior. Confirm it fails for the expected reason, make
the smallest change that passes it, then rerun the relevant regression suite,
lint, and typecheck. For enrollment, grades, or permission changes, include
a PostgreSQL test with disposable accounts (and roll back any hosted
development fixtures). UI tests complement, but do not replace, database
permission checks.

### Operation feedback

Use Nuxt UI toasts for operation success, failure, and saved-but-not-refreshed warnings. Keep field validation, access states, retry controls, and next-step instructions next to the form or content.
