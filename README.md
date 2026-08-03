# tagIdentity.io

Production-oriented identity verification for African markets.

## Architecture

- `frontend/` — Next.js application deployed on Vercel.
- `backend/` — FastAPI application deployed as a Vercel Python service.
- `supabase/migrations/` — PostgreSQL schema managed through Supabase.
- Supabase Auth — registration, confirmation email, login, and access tokens.
- MetaMap — browser-based document capture and identity verification flows.

The backend uses Supabase's transaction pooler with SQLAlchemy `NullPool`, which is appropriate for horizontally scaling serverless functions. Identity evidence is captured by MetaMap. The application database stores job identifiers and outcomes, not raw identity numbers, selfies, or document images.

## Required configuration

Copy each `.env.example` to `.env` or `.env.local` and supply every value. Configuration has no application defaults.

Apply [the initial migration](./supabase/migrations/202608030001_initial_schema.sql) through the Supabase SQL editor or CLI before starting the API.

## Local development

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

```bash
cd frontend
npm install
npm run dev
```

## Docker Compose

Create `backend/.env` from `backend/.env.example` and create a root `.env` from `.env.example`. The database URL must be the Supabase transaction-pooler connection string.

```bash
docker compose up --build
```

The frontend is available at `http://localhost:3000` and the API at `http://localhost:8000`.

## Production controls

- Supabase Auth email confirmation must remain enabled.
- `DATABASE_URL` must use Supabase's transaction pooler on port 6543.
- MetaMap client and flow identifiers must come from the production environment.
- `PUBLIC_API_URL` must be the public HTTPS backend URL so signed callbacks can be delivered.
- Configure the Vercel frontend URL as both the Supabase Site URL and an allowed redirect URL.
