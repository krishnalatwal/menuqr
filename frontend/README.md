# MenuQR frontend

React 19 + Vite + Tailwind CSS v4, react-router-dom for routing,
`@supabase/supabase-js` for auth and photo uploads.

## Run locally

```bash
npm install
cp .env.example .env   # fill in VITE_API_URL + Supabase URL/anon key
npm run dev            # http://localhost:5173
npm run build          # production build in dist/
```

## Deploy

Vercel, root directory `frontend/`, framework Vite. Set `VITE_API_URL`
(the Render backend URL), `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`
in the Vercel project settings. `vercel.json` rewrites all routes to
`index.html` so `/r/:slug` loads directly. Remember to switch off Vercel's
SSO/deployment protection after the first deploy.
