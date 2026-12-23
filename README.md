# Banking Application Server | REST API

A scalable REST API banking backend built with **Node.js**, **Express 5**, **PostgreSQL**, and **Prisma ORM** (JavaScript / CommonJS).

## Core Features

1. **JWT Authentication** — Register, login, and profile retrieval (`/api/auth/*`)
2. **Account Creation** — Create `CHECKING` or `SAVINGS` accounts with auto-generated 10-digit account numbers and optional initial deposit
3. **Account Retrieval** — List all user accounts or fetch a single account by ID
4. **Account Update** — Update account type or status (`ACTIVE`, `FROZEN`, `CLOSED`)
5. **Deposits** — Atomic deposits using PostgreSQL row-level locking (`FOR UPDATE`)
6. **Withdrawals** — Atomic withdrawals with sufficient-balance and status checks
7. **Balance Inquiries** — Fast balance lookup endpoint
8. **Transfers & Transaction History** — Account-to-account transfers and paginated transaction history
9. **Real-Time Updates** — Server-Sent Events (SSE) stream at `GET /api/accounts/:id/events`

## Prerequisites

- Node.js 20+
- PostgreSQL 15+ (or Docker to run the included `docker-compose.yml`)

## Quick Start

1. **Start PostgreSQL (via Docker):**
   ```bash
   docker compose up -d
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` (already created for local dev) and adjust `DATABASE_URL` / `JWT_SECRET` if needed.

3. **Initialize database tables:**
   ```bash
   npm run db:init
   ```

4. **Start the server:**
   ```bash
   npm run dev
   ```
   The server runs at `http://localhost:3000`.

5. **Run tests:**
   ```bash
   npm test
   ```

## API Endpoints

### Auth
- `POST /api/auth/register` — `{ name, email, password }`
- `POST /api/auth/login` — `{ email, password }`
- `GET /api/auth/me` — Bearer token required

### Accounts & Transactions (Bearer token required)
- `POST /api/accounts` — `{ accountType?: "CHECKING" | "SAVINGS", initialDeposit?: number }`
- `GET /api/accounts` — List your accounts
- `GET /api/accounts/:id` — Get account details
- `PATCH /api/accounts/:id` — `{ accountType?, status? }`
- `GET /api/accounts/:id/balance` — Fast balance inquiry
- `GET /api/accounts/:id/events` — Real-time SSE updates
- `POST /api/accounts/:id/deposit` — `{ amount, description? }`
- `POST /api/accounts/:id/withdraw` — `{ amount, description? }`
- `POST /api/accounts/:id/transfer` — `{ toAccountNumber, amount, description? }`
- `GET /api/accounts/:id/transactions?limit=20&offset=0` — Transaction history
