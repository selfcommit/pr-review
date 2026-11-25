# PR Review

This repository contains the source for **[pr-review.com](https://pr-review.com)**, a dashboard for keeping up with GitHub pull request reviews.

Sign in with GitHub to see:

- PRs where your review has been requested
- your own open PRs and their review status
- review stats and recent activity across your organizations
- a public profile page you can share

It also sends notifications when a review is requested or a PR is ready.

## How it's built

| Part | Location | Stack |
| --- | --- | --- |
| Web app | `src/` | React, React Router, Vite, TypeScript |
| Backend | `supabase/functions/github-auth` | Supabase Edge Function (Deno) for GitHub OAuth and API calls |
| Database | `supabase/migrations` | Supabase Postgres |
| Mobile apps | `android/`, `ios/` | Capacitor wrappers around the web build |

## Local development

1. Install dependencies:

   ```sh
   npm install
   ```

2. Create a `.env` file in the repo root:

   ```sh
   VITE_SUPABASE_URL=https://<your-project>.supabase.co
   VITE_SUPABASE_ANON_KEY=<your-anon-key>
   ```

3. Start the dev server:

   ```sh
   npm run dev
   ```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Vite dev server |
| `npm test` | Run unit tests with Vitest |
| `npm run build` | Type-check, test, and build to `dist/` |
| `npm run smoke` | Check the deployed `github-auth` function's sign-in and protected routes |
| `npm run cap:sync` | Build and sync the web app into the Android and iOS projects |
| `npm run cap:android` / `npm run cap:ios` | Open the native project in Android Studio or Xcode |
