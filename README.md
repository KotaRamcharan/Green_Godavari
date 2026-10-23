# Green Godavari — Business Management System

Comprehensive business operations system for Green Godavari, featuring customer ledger accounting, inventory control, and owner-managed attendance and payroll.

---

## 🗂 Project Structure

```
buzcore/
├── apps/
│   ├── web/                  # React 18 + Vite (Owner & Staff portals)
│   └── mobile/               # React Native / Expo (PWA)
├── packages/
│   ├── api/                  # Express.js backend (Node.js 20)
│   ├── prisma/               # Prisma schema + migrations
│   └── shared/               # Shared types & utilities
├── docker-compose.yml        # All services orchestrated
├── .env.example              # Environment template
└── README.md
```

---

## ✨ Features

### 👥 Dual-Portal System
| Feature | Owner Portal | Staff Portal |
|---|---|---|
| Color Theme | Leaf Green `#3E781D` | Forest Green `#2E7D32` |
| Full data access | ✅ | ❌ |
| Manage staff accounts | ✅ | ❌ |
| Manual attendance marking | ✅ (Owner Only) | ❌ (View Only) |
| View own profile/payslips | ✅ | ✅ |
| Module access | Controlled | Owner-granted |

### 📍 Attendance System
- **Owner Manual Desk**: Dedicated attendance desk with date picker, hours & custom notes (marked exclusively by the Owner)
- **1-Click Staff Roster**: Instant 1-click status toggling (Present, Half-Day, Leave, Absent) and bulk mark all-present
- **Monthly Working Days Portal**: Configurable standard & custom working days per month
- **GitHub-style heatmap**: 365-day attendance calendar
- **Auto salary deductions**: absent/late/half-day calculated per payroll run
- Stores: `staffId`, `timestamp`, `method`, `confidence`, `deviceId`

### 📒 Customer Accounts & Ledger
- Digital ledger with running balance (credit/debit per customer/hotel/shop)
- PDF invoice generation and payment tracking
- Inventory management with cost-price & low-stock alerts
- WhatsApp & SMS payment reminders
- Multi-business / multi-branch ledger isolation
- Offline-first via IndexedDB

### 💬 Real-Time
- Socket.io: 1-to-1 messaging, broadcast announcements, typing indicators
- Online presence indicators per business room
- FCM push notifications (attendance, file shares, tasks, messages)
- Unread badge counts

### ⚙️ Infrastructure
- **PostgreSQL + Prisma ORM** — full relational schema
- **Redis** caching (queries) + Bull queues (background jobs)
- **JWT + 2FA (TOTP)** authentication with refresh token rotation
- Rate limiting: 100 req/min per IP
- **Sentry.io** error monitoring (frontend + backend)
- Docker Compose: postgres, redis, clamav, api, web
- **Swagger/OpenAPI** docs at `/api/docs`
- Health check at `/health`
- Role-based access control enforced at API middleware layer

---

## 🚀 Quick Start

### Prerequisites
- Node.js 20+
- Docker & Docker Compose
- Git

### 1. Clone & Install

```bash
git clone https://github.com/your-org/buzcore.git
cd buzcore
cp .env.example .env
# Fill in your API keys in .env
npm install
```

### 2. Start with Docker (Recommended)

```bash
# Starts postgres, redis, clamav, api, web
docker-compose up -d

# Run migrations
npm run db:migrate

# Seed demo data (optional)
npm run db:seed
```

Visit:
- **Web App**: http://localhost:5173
- **API Docs**: http://localhost:4000/api/docs
- **Health**: http://localhost:4000/health

### 3. Local Development (No Docker)

```bash
# Start Redis and Postgres manually, set .env DATABASE_URL and REDIS_URL

# Run API
npm run dev:api

# Run Web (separate terminal)
npm run dev:web
```

---

## 🔑 Environment Variables

See [`.env.example`](./.env.example) for all required variables. Key ones:

| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `REDIS_URL` | Redis connection string |
| `JWT_SECRET` | Min 32-char JWT secret |
| `AWS_S3_BUCKET` | S3 bucket for file storage |
| `SENTRY_DSN` | Error monitoring |
| `FIREBASE_PROJECT_ID` | For FCM push notifications |

---

## 🗄 Database

### Prisma Commands

```bash
# Generate Prisma client
npm run db:generate

# Run migrations (dev)
npm run db:migrate

# Deploy migrations (production)
npx prisma migrate deploy

# Open Prisma Studio
npm run db:studio
```

### Schema Overview

| Model | Description |
|---|---|
| `Business` | Multi-branch business entity |
| `User` | Owner + Staff with role/permissions & assigned vehicle |
| `Attendance` | Owner manual entry, status, times, notes |
| `PayrollRecord` | Auto-calculated from attendance & daily wage |
| `LedgerEntry` | Customer accounts credit/debit with running balance |
| `Invoice` + `InvoiceLineItem` | Invoicing and payments |
| `Customer` / `Supplier` | Entity ledger |
| `InventoryItem` + `StockMovement` | Inventory tracking |
| `Message` / `Announcement` | Real-time messaging |
| `Notification` | FCM + in-app |

---

## 🔌 API Documentation

Interactive Swagger UI: **http://localhost:4000/api/docs**

### Key Endpoints

```
POST   /api/v1/auth/register              Register new business owner
POST   /api/v1/auth/login                 Login (supports 2FA)
POST   /api/v1/auth/refresh               Refresh JWT token
POST   /api/v1/auth/2fa/setup             Initialize 2FA
POST   /api/v1/auth/2fa/verify            Enable 2FA

GET    /api/v1/attendance                 List attendance
POST   /api/v1/attendance/override        Owner manual attendance override
POST   /api/v1/attendance/bulk-mark       Bulk mark all active staff as present
POST   /api/v1/attendance/mark            Mark attendance (Owner only)
GET    /api/v1/attendance/heatmap/:id     GitHub-style calendar data
DELETE /api/v1/attendance/:id             Delete attendance record (Owner only)

GET    /api/v1/ledger                     List entries with running balance
POST   /api/v1/ledger                     Create credit/debit entry
GET    /api/v1/ledger/statement/:id       Statement API
POST   /api/v1/ledger/send-reminder/:id   SMS + WhatsApp reminder

POST   /api/v1/invoices                   Create invoice
GET    /api/v1/invoices/:id/upi-link      Generate UPI payment link
POST   /api/v1/invoices/:id/payment       Record payment

GET    /api/v1/dashboard/overview         Business overview stats
GET    /api/v1/dashboard/revenue-trend    6-month revenue vs expenses

POST   /api/v1/payroll/calculate/:id      Calculate salary from attendance
POST   /api/v1/payroll/bulk-calculate     Process all staff payroll
POST   /api/v1/payroll/:id/generate-payslip  Queue PDF payslip
```

---

## 🧩 Background Queue Jobs

Built with **Bull + Redis**:

| Queue | Trigger | Job |
|---|---|---|
| `payslip-generation` | POST /payroll/:id/generate-payslip | PDF → email |
| `invoice-pdf` | POST /invoices | PDF generation |
| `push-notification` | Notifications | In-app screen alert |
| `report-email` | Report schedule | PDF/Excel → email |

---

## 📱 Mobile (PWA)

The web app is PWA-ready via **Vite PWA Plugin**:
- Offline-first caching (Workbox NetworkFirst for API, CacheFirst for assets)
- App manifest for install prompt
- Service worker auto-updated

For **React Native** (Expo), see `apps/mobile/` — scaffold with:
```bash
cd apps/mobile
npx create-expo-app . --template blank-typescript
```

---

## 🌐 Multi-Language Support

Translations go in `apps/web/src/locales/{lang}.json`:
```
en.json  — English
hi.json  — Hindi (हिंदी)
te.json  — Telugu (తెలుగు)
ta.json  — Tamil (தமிழ்)
mr.json  — Marathi (मराठी)
bn.json  — Bengali (বাংলা)
```

Use `react-i18next` with the `useTranslation()` hook.

---

## 🐳 Production Deployment

```bash
# Build and start all services
docker-compose -f docker-compose.yml up -d --build

# Run DB migrations
docker-compose exec api npx prisma migrate deploy

# Environment — set in .env or cloud secrets manager:
NODE_ENV=production
DATABASE_URL=postgresql://...
REDIS_URL=redis://...
JWT_SECRET=...  # min 32 chars, max entropy
```

### Reverse Proxy (Nginx)

```nginx
server {
    listen 80;
    server_name buzcore.yourdomain.com;
    
    location /api { proxy_pass http://localhost:4000; }
    location /socket.io { proxy_pass http://localhost:4000; proxy_http_version 1.1; proxy_set_header Upgrade $http_upgrade; proxy_set_header Connection "upgrade"; }
    location / { proxy_pass http://localhost:5173; }
}
```

---

## 📊 Monitoring

- **Sentry**: Set `SENTRY_DSN` and `VITE_SENTRY_DSN` — automatic error capturing on frontend and backend
- **Health Check**: `GET /health` → returns database status, uptime, version
- **Logs**: Winston logs to `packages/api/logs/combined.log` and `error.log`
- **Bull Dashboard**: Add `bull-board` package for queue monitoring at `/admin/queues`

---

## 🤝 Contributing

1. Fork → feature branch → PR
2. Follow TypeScript strict mode
3. Add Swagger JSDoc to all new endpoints
4. Add Zod validation to all inputs
5. Run `npm run lint` before pushing

---

## 📄 License

MIT © 2024 Buzcore. Built with ❤️ for Indian businesses.
