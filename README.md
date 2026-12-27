<p align="center"><img src="docs/images/banner.svg" alt="Green Godavari: deliveries, accounts and staff, in one place" width="100%"></p>

<p align="center">
  <code>React&nbsp;18</code> &nbsp;
  <code>TypeScript&nbsp;5</code> &nbsp;
  <code>Node.js&nbsp;22</code> &nbsp;
  <code>PostgreSQL&nbsp;/&nbsp;Prisma&nbsp;5</code> &nbsp;
  <code>Android&nbsp;/&nbsp;Capacitor&nbsp;8</code> &nbsp;
  <code>Google&nbsp;Gemini</code> &nbsp;
  <code>MIT&nbsp;License</code>
</p>

<p align="center">
  <b>Run a food delivery business from one app.</b><br>
  Staff record each delivery in a few taps or by speaking. The owner sees money, people and stock in one place.
</p>

<p align="center">
  <a href="#a-look-inside">Screens</a> &nbsp;·&nbsp;
  <a href="#voice-assistant">Voice</a> &nbsp;·&nbsp;
  <a href="#architecture">Architecture</a> &nbsp;·&nbsp;
  <a href="#quick-start">Quick start</a> &nbsp;·&nbsp;
  <a href="#deployment">Deployment</a> &nbsp;·&nbsp;
  <a href="#operations">Operations</a>
</p>

---

## Highlights

<table>
<tr>
<td width="33%" valign="top"><h3>🚚 One-screen delivery</h3>Pick the hotel or shop, reuse the last quantities and prices, enter the money collected, save.</td>
<td width="33%" valign="top"><h3>📒 Living accounts</h3>Every bill and payment updates the customer's balance, with cards, table and calendar views.</td>
<td width="33%" valign="top"><h3>🎙️ Telugu and English voice</h3>Ask for a balance or record a whole round of deliveries just by speaking.</td>
</tr>
<tr>
<td valign="top"><h3>📄 PDF statements</h3>A branded account statement for any hotel or shop, ready to send.</td>
<td valign="top"><h3>👥 Staff and payroll</h3>Accounts, attendance, working days, and full, partial or advance salary payments.</td>
<td valign="top"><h3>🔐 Owner in control</h3>Only the owner decides whether staff see hotels, shops or stock.</td>
</tr>
</table>

## A look inside

<p align="center"><img src="docs/images/mobile.png" alt="Staff delivery entry, customer list and PDF statement" width="100%"></p>
<p align="center"><sub>Staff delivery entry · Customer accounts · PDF statement</sub></p>

<p align="center"><img src="docs/images/dashboard.png" alt="Owner dashboard" width="100%"></p>
<p align="center"><sub>Owner dashboard</sub></p>

<table>
<tr>
<td width="50%"><img src="docs/images/accounts.png" alt="Customer accounts"></td>
<td width="50%"><img src="docs/images/login.png" alt="Sign-in page"></td>
</tr>
<tr>
<td align="center"><sub>Customer accounts</sub></td>
<td align="center"><sub>Sign in</sub></td>
</tr>
</table>

<p align="center"><sub>All screenshots use made-up sample data.</sub></p>

## A day with Green Godavari

```mermaid
sequenceDiagram
    autonumber
    actor S as Staff
    participant App as Phone app
    participant API as API
    participant DB as PostgreSQL
    actor O as Owner
    S->>App: Choose the hotel or shop
    App-->>S: Last items and prices
    S->>App: Pieces and money collected
    App->>API: Bill (DEBIT) and payment (CREDIT)
    API->>DB: Save entry and update balance
    API-->>App: Saved
    O->>API: Open dashboard
    API-->>O: Today's entries, collections and dues
```

> **Balance convention:** a `DEBIT` is a bill and a `CREDIT` is money received. A negative customer balance means the customer owes money.

## Voice assistant

Tap the microphone in either portal and talk naturally, in Telugu, English or a mix.

| Say something like | What happens |
|---|---|
| “How much does Sample Grand Hotel owe?” | Replies with the amount due |
| “How much was collected today?” | Replies with today's collections |
| “100 puri at ₹5 each for Sample Tiffin Centre, ₹300 paid” | Records the bill and the payment |
| “Who owes the most?” | Lists the largest dues |
| “Open the customers page” | Opens that screen |

```mermaid
flowchart LR
    V([Speak]) --> R[Record audio]
    R --> A[API: /agent]
    A --> G[Gemini: transcribe and decide]
    G <--> T[Business tools, checked against the user's role]
    T <--> DB[(Database)]
    G --> P([Reply on screen and aloud])
```

> [!WARNING]
> The assistant **saves immediately, without a confirmation step**. For the owner this includes permanent deletion of customers (with their ledger), staff (with attendance and salary records) and other records. Check what it reports after every command.

It needs `GEMINI_API_KEY` on the server. Recordings, transcripts and the business data needed to answer are sent to Google Gemini, and the browser's own speech recognition may also be used. Without a key, the rest of the app still works.

## Roles and permissions

| Capability | Owner | Staff |
|---|:---:|:---:|
| Deliveries and payments | ✅ | Permitted categories |
| PDF statements | ✅ | Permitted categories |
| View stock | ✅ | With `inventory` |
| Change stock | ✅ | ❌ |
| Mark attendance | ✅ | ❌ (views own) |
| Manage staff, payroll, permissions | ✅ | ❌ |
| Delete records | ✅ | ❌ |

Accounts are `OWNER`, `ADMIN` (treated as owner) or `STAFF`. The owner grants access under **Settings → Permission Engine**. The API enforces `hotels`, `shops` and `inventory`.

> [!NOTE]
> The `invoices`, `reports` and `attendance` switches are saved but **not yet enforced**.

## Architecture

```mermaid
flowchart TB
    subgraph Clients
        W[Web app and PWA]
        M[Android app]
    end
    subgraph Server
        API[Express API]
        S[Socket.io: presence and access revocation]
    end
    subgraph Services
        DB[(PostgreSQL)]
        R[(Redis, optional)]
        G[Google Gemini]
        E[Resend email]
    end
    W --> API
    M --> API
    W <--> S
    M <--> S
    API --> DB
    API -.-> R
    API -.-> G
    API -.-> E
```

| Layer | Technology |
|---|---|
| Web | React 18, TypeScript, Vite 5, Tailwind CSS, TanStack Query, Zustand, Framer Motion |
| Mobile | Capacitor 8, Android 7.0 (API 24) and newer |
| API | Node.js, Express 4, TypeScript, Zod, Socket.io, Winston |
| Data | PostgreSQL, Prisma 5, optional Redis with an in-memory cache |
| Security | JWT access and refresh tokens, bcrypt, Helmet, CORS allow-list, rate limiting |

### Core data model

```mermaid
erDiagram
    Business ||--o{ User : employs
    Business ||--o{ Customer : serves
    Business ||--o{ InventoryItem : stocks
    Customer ||--o{ LedgerEntry : has
    Customer ||--o{ Invoice : receives
    Invoice ||--o{ InvoiceLineItem : contains
    User ||--o{ Attendance : records
    User ||--o{ SalaryPayment : "is paid"
    InventoryItem ||--o{ StockMovement : moves
```

The full schema is in [`backend/prisma/schema.prisma`](backend/prisma/schema.prisma).

### Repository layout

```text
.
├── backend/
│   ├── prisma/schema.prisma   # Data model
│   └── src/
│       ├── routes/            # REST endpoints
│       ├── middleware/        # Authentication and role guards
│       ├── lib/               # Access rules, JWT, cache, email, logging
│       └── index.ts           # Server entry point
├── frontend/
│   ├── src/                   # pages, features, components, lib
│   └── android/               # Capacitor Android project
├── docs/images/               # README artwork
├── .github/workflows/         # Preview database and nightly backup
├── docker-compose.yml
└── render.yaml
```

## Quick start

**Prerequisites:** Node.js 22 or newer (required by the Capacitor 8 CLI), PostgreSQL, and optionally Redis.

```bash
git clone https://github.com/KotaRamcharan/Green_Godavari.git
cd Green_Godavari
npm install            # root tools
npm run install:all    # frontend and backend

cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

In `backend/.env`, set `DATABASE_URL`, `DIRECT_URL` (the same value for a local database) and two different JWT secrets of at least 32 characters. Then create the tables and start both apps:

```bash
(cd backend && npx prisma db push)
npm run dev
```

| Service | URL |
|---|---|
| Web app | http://localhost:5173 |
| API health | http://localhost:4000/health |
| Swagger UI | http://localhost:4000/api/docs |

**First sign-in:** open `/register` to create the business and its owner. Add staff from the **Staff** screen; each receives a temporary password that must be changed at first sign-in. Sign in with an email address or mobile number.

### With Docker (development)

Add these to a root `.env` (copy `.env.example` first):

```env
POSTGRES_PASSWORD=choose-a-password
DIRECT_URL=postgresql://greengodavari_user:choose-a-password@postgres:5432/greengodavari_db
VITE_API_URL=http://localhost:4000/api/v1
```

```bash
docker compose up -d
docker compose exec api npx prisma db push
docker compose restart api
```

## Configuration

### API (`backend/.env`)

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `DATABASE_URL` | Yes | | PostgreSQL connection (pooled in production) |
| `DIRECT_URL` | Yes | | Direct connection used by Prisma |
| `JWT_SECRET` | Yes | | Signs access tokens |
| `JWT_REFRESH_SECRET` | Yes | | Signs refresh tokens; must differ |
| `JWT_EXPIRES_IN` / `JWT_REFRESH_EXPIRES_IN` | | `15m` / `7d` | Token lifetimes |
| `PORT` | | `4000` | API port |
| `NODE_ENV` | | | Use `production` when deployed |
| `CORS_ORIGINS` | In production | localhost ports | Comma-separated origins. `*.vercel.app` and `*.onrender.com` are always accepted |
| `REDIS_URL` / `REDIS_PASSWORD` | | `redis://localhost:6379` | Shared cache; the API runs without it |
| `RATE_LIMIT_WINDOW_MS` / `RATE_LIMIT_MAX` | | `60000` / `100` | General API rate limit |
| `UPI_VPA` | **Set it** | `greengodavari@upi` | Account that receives UPI payment links |
| `RESEND_API_KEY` / `EMAIL_FROM` | | | Password reset codes by email |
| `GEMINI_API_KEY` | | | Voice assistant |
| `AGENT_MODEL` | | `gemini-3.5-flash-lite` | Preferred model; the server has fallbacks |
| `SENTRY_DSN` | | | Error reporting |

### Web (`frontend/.env`)

| Variable | Purpose |
|---|---|
| `VITE_API_URL` | API base URL, ending in `/api/v1` |
| `VITE_SOCKET_URL` | API origin for Socket.io |
| `VITE_SENTRY_DSN` | Error reporting (optional) |

Everything prefixed `VITE_` is visible in the browser. Never put a secret there.

## API

All paths start with `/api/v1`. Send `Authorization: Bearer <token>` except on sign-up, sign-in, refresh and password reset.

| Group | Main routes | Access |
|---|---|---|
| `/auth` | `register`, `login`, `refresh`, `logout`, `me`, `change-password`, `forgot-password`, `reset-password` | Public or signed in |
| `/users` | List, create, update, deactivate, reset password, delete | Mostly owner |
| `/ledger` | Entries, `customers`, `balance/:id`, `statement/:id`, `send-reminder/:id` | Signed in; deletes and reminders are owner only |
| `/attendance` | List, `summary/:staffId`, `mark`, `bulk-mark`, `override` | Changes are owner only |
| `/inventory` | List, `low-stock`, `history`, create, `:id/stock` | Read with permission; changes owner only |
| `/payroll` | `summary`, `payments`, `my-payments`, `calculate/:staffId` | Owner, plus own records |
| `/invoices` | Create, status, payments, `:id/upi-link` | Changes are owner only |
| `/dashboard` | `overview`, `revenue-trend` | Owner |
| `/business`, `/permissions` | Settings, branches, working days, permissions | Owner |
| `/agent` | Voice assistant | Signed in, rate limited |

Sign-in, registration and password reset are limited to 10 attempts per 15 minutes.

## Deployment

The included setup is **API on Render, web on Vercel, PostgreSQL on Neon or Supabase**.

```mermaid
flowchart LR
    U([Browser or Android app]) --> V[Vercel: web app]
    U --> R[Render: API]
    R --> P[(Neon or Supabase)]
```

1. Create the database and apply the schema from your machine, with the production URLs: `cd backend && npx prisma db push`.
2. Deploy the API with the `render.yaml` blueprint and fill in the variables marked `sync: false`.
3. Deploy `frontend/` to Vercel and set `VITE_API_URL` and `VITE_SOCKET_URL`.
4. Set `CORS_ORIGINS` on the API to your web address, plus `https://localhost` if you use the Android app.

Both Dockerfiles end with a development stage, so build production images with `--target production`.

## Android app

Set `VITE_API_URL` and `VITE_SOCKET_URL` in `frontend/.env` to your **deployed HTTPS API** before building, and include `https://localhost` in the API's `CORS_ORIGINS`.

```bash
cd frontend
npm run build
npx cap sync android
npx cap open android   # build the APK in Android Studio
```

## Operations

| Workflow | What it does |
|---|---|
| `db-backup.yml` | Nightly `pg_dump`, stored as a workflow artifact for 30 days. Runs when a `DATABASE_URL` or `DIRECT_URL` secret is set |
| `neon-preview.yml` | Creates a Neon database branch per pull request (currently failing, see below) |

> [!CAUTION]
> A backup is a **complete copy of the database**. Only enable this workflow in a **private** repository, or encrypt the dump before uploading it.

To restore, test on an empty database first. This **drops and recreates** objects:

```bash
gunzip -c greengodavari-backup-*.sql.gz | psql "$TARGET_DATABASE_URL"
```

## Known limitations

- No Prisma migrations are committed; schema changes use `prisma db push`.
- No automated tests. The `lint` scripts have no ESLint configuration.
- `neon-preview.yml` needs a root lock file for `npm ci`, and runs `prisma migrate dev`, which is not suited to CI.
- Invoices have an API but no screens.
- Payment reminders open a prepared WhatsApp message; they are not sent automatically.
- Offline support is limited to recently cached reads; changes need a connection.

## Contributing

Work on a feature branch, open a pull request into `improvements`, test it with non-production data, then merge `improvements` into `main`. Never commit `.env` files or keys.

## License

MIT © 2025 Green Godavari.

<p align="center"><sub>Named for the Godavari and the arch bridge in the logo.</sub></p>
