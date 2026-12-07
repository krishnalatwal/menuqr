# MenuQR backend

FastAPI + SQLAlchemy. Verifies Supabase owner JWTs via JWKS (PyJWKClient);
the service-role key is never used.

## Run locally

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # fill in SUPABASE_URL + DATABASE_URL
uvicorn main:app --reload   # http://localhost:8000
```

Without `.env`, the API runs on a local SQLite file (`menuqr.db`). Owner
routes answer 503 until `SUPABASE_URL` is set.

## Tests

```bash
python test_smoke.py   # throwaway SQLite DB, mocked auth; no Supabase needed
```

## Deploy

See `render.yaml` (Render free tier) and the root README. `DATABASE_URL`
must be the Supabase Transaction pooler (port 6543) — Render free cannot
reach the IPv6-only direct host.
