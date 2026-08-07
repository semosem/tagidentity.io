# tagIdentity.io

Production-oriented identity verification for African markets.

## Architecture

- `frontend/` — Next.js application deployed on Vercel.
- `backend/` — FastAPI application deployed as a Vercel Python service.
- `supabase/migrations/` — PostgreSQL schema managed through Supabase.
- Supabase Auth — registration, confirmation email, login, and access tokens.
- MetaMap — browser-based document capture and identity verification flows.
- Stripe Checkout — test-mode prepaid verification-credit purchases.

The backend uses Supabase's transaction pooler with SQLAlchemy `NullPool`, which is appropriate for horizontally scaling serverless functions. Identity evidence is captured by MetaMap. The application database stores job identifiers and outcomes, not raw identity numbers, selfies, or document images.

## Required configuration

Copy each `.env.example` to `.env` or `.env.local`. Supply every core identity-service value. All four Stripe values are required together to enable test-mode credit purchases; leaving them empty keeps checkout disabled without preventing the identity API from starting.

Apply every SQL file in `supabase/migrations/` in filename order through the Supabase SQL editor or CLI before starting the API. The billing migration grants three free credits to existing and newly registered users.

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
- Keep Stripe in test mode until the business is registered. Create two one-time Stripe Prices and set their IDs as `STRIPE_PRICE_STARTER_20` and `STRIPE_PRICE_BUSINESS_100`.
- Configure the Stripe webhook endpoint as `PUBLIC_API_URL/api/billing/webhook` and subscribe to `checkout.session.completed` and `checkout.session.async_payment_succeeded`.
- `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` are backend-only secrets and must never be exposed through `NEXT_PUBLIC_` variables.
