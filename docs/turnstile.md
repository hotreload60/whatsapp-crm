# Bot protection (Cloudflare Turnstile)

| Form | Action | Who checks the token |
| --- | --- | --- |
| Login | `login` | Supabase Auth |
| Sign-up | `signup` | Supabase Auth |
| Forgot password | `forgot-password` | Supabase Auth |
| Change password (Settings) | `change-password` | Supabase Auth |
| Sign-up through an invite link | `signup` | Our server (`src/lib/auth/turnstile.ts`) |

The first four go from the browser straight to Supabase, so a check on our own
server could be skipped. Supabase only looks at `success`; the action and the
hostname are checked on our server.

## Turning it on (the order matters)

1. Set on the host, then deploy:
   - `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (public)
   - `TURNSTILE_SECRET` (secret)
   - `TURNSTILE_HOSTNAMES`, e.g. `crm.example.com`. Never `localhost` in production.
2. Open `/login` and check that the box shows and login works.
3. Only then: Supabase → Authentication → Bot and Abuse Protection → Enable
   CAPTCHA protection → Turnstile → the same secret.

Every site using the same Supabase project needs step 1 before step 3,
otherwise nobody can log in there. People already logged in stay logged in.

## Turning it off

Switch it off in Supabase **first**, then remove the site key and deploy.
