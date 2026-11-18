# Life OS

Web app / PWA. Vite + React + TypeScript, PowerSync (local SQLite) + Supabase.

## Run
    npm install
    npm run dev       # local dev
    npm run build && npm run preview   # test the installable, offline build

## Status (Foundations)
- Installable PWA, opens offline from the service worker.
- On-device database (PowerSync) with a local-only test list.
- Status dot: offline / on this device.

## Next: accounts (done by Jay)
1. Supabase project (dev), Google sign-in provider.
2. PowerSync instance connected to that Supabase project.
3. Copy `.env.example` to `.env` and fill the three values.
