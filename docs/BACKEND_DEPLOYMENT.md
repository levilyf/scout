# Scout backend deployment

## Architecture

- Supabase Auth is the identity provider. The mobile app obtains the user's access token through the Supabase SDK.
- Cloudflare Worker `scout-api` validates each bearer token against Supabase Auth's `/auth/v1/user` endpoint before accessing data.
- Cloudflare D1 database `scout-app` stores profiles, user sharing preferences, accounts, transactions, budgets, mutual friendships, purchase posts, reactions, comments, blocks, and reports.
- Raw SMS/notification text is never accepted by the API or stored remotely. Only parsed fields are synchronized.
- Social posts are created server-side only for confirmed detected expenses when the user has enabled automatic purchase sharing. The feed is limited to mutual friends and excludes blocked relationships.
- Opening balances and transactions are stored as integer minor units. Budget remaining may be negative; account balances are separate calculations.

## Cloudflare resources

- Worker: `scout-api`
- D1: `scout-app`
- D1 schema: `cloudflare/migrations/0001_initial.sql`
- Worker source: `cloudflare/src/index.js`
- Wrangler config: `cloudflare/wrangler.toml`

## Local setup

Copy `.env.example` to `.env` and keep it out of git. Configure the public Supabase URL/key and Worker API URL. The Supabase publishable key is public by design; never put a Supabase secret/service-role key in the app.

## Email verification

Supabase Auth remains responsible for signup, verification tokens, recovery, and session state. Resend is the transactional email provider. Configure Supabase Auth custom SMTP with Resend after adding and verifying a domain in Resend and creating a restricted sending API key. Do not disable email confirmation. Supabase's built-in SMTP is suitable only for team-address testing and is not production delivery.

## Current limitations

- The `scout-api` Worker is deployed on the account's `workers.dev` subdomain with authenticated routes for profile, sharing preferences, accounts, transaction sync, friend requests, feed reads, and blocks.
- The mobile API adapter is available, but screens and local SQLite repositories still need sync wiring. A deployed API route is not evidence that the end-to-end mobile flow has been tested.
- Email delivery is blocked until a sender domain is supplied and verified in Resend, and its SMTP credentials are configured in Supabase Auth.
- Google OAuth provider credentials and redirect URLs still need owner-side setup.
