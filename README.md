# Green Godavari — Enterprise Business Management System

A production-grade, multi-tenant business operations platform designed for Indian retail enterprises, manufacturing units, hotels, and agricultural supply chains. Green Godavari streamlines daily operations with customer ledger accounting, owner-exclusive attendance tracking, automated payroll, inventory management, and UPI-integrated invoicing.

---

## 🗂 Project Structure

```
greengodavari/
├── backend/                  # Node.js 20 + Express + TypeScript + Prisma ORM
│   ├── src/
│   │   ├── lib/              # Prisma client, Redis, JWT, Winston logger, Swagger
│   │   ├── middleware/       # JWT auth & role guards
│   │   ├── queues/           # Bull background queues & processors
│   │   ├── routes/           # REST endpoints (/api/v1/*)
│   │   ├── socket.ts         # Socket.io server setup
│   │   └── index.ts          # Express server entry point
│   ├── prisma/
│   │   └── schema.prisma     # PostgreSQL schema & indexes
│   └── package.json          # greengodavari-backend
├── frontend/                 # React 18 + Vite + TypeScript + Tailwind CSS
│   ├── src/
│   │   ├── components/       # VoiceAgent & shared UI primitives (Modal, Calendar, Loader, Choice, MobileBottomNav)
│   │   ├── features/         # Domain modules: ledger, staff, inventory, attendance
│   │   ├── layouts/          # AuthLayout, OwnerLayout, StaffLayout
│   │   ├── lib/              # API client, socket client, workingDays, shared utils/route helpers
│   │   ├── pages/            # Thin route pages: auth, owner, staff
│   │   ├── routes/           # AppRoutes & ProtectedRoute
│   │   ├── stores/           # Zustand authStore
│   │   └── types/            # Shared TypeScript interfaces
│   ├── android/              # Capacitor 8 native Android wrapper (com.greengodavari.app)
│   └── package.json          # greengodavari-frontend
├── docker-compose.yml        # Multi-container orchestration (PostgreSQL, Redis, API, Web)
├── render.yaml               # Cloud deployment blueprint
├── package.json              # Root scripts runner
└── README.md
```

---

## ✨ Features

### 👥 Dual-Portal System
| Feature | Owner Portal | Staff Portal |
|---|---|---|
| Color Palette | Leaf Green `#3E781D` | Forest Green `#2E7D32` |
| Comprehensive Ledger Access | ✅ Full Read/Write | ❌ Restricted |
| Manage Staff Accounts | ✅ Full Control | ❌ View Only |
| Manual Attendance Marking | ✅ Owner Only | ❌ View Only |
| Personal Profile & Payslips | ✅ | ✅ |
| Module-Level Permissions | Dynamic Granular Grant | Role-Restricted |

### 📍 Attendance & Staff Operations
- **Owner Manual Desk**: Dedicated attendance entry desk with date pickers, hours, and custom shift notes (marked exclusively by the business owner).
- **1-Click Staff Roster**: Fast status toggles (`Present`, `Half-Day`, `Leave`, `Absent`) and bulk mark all active staff as present.
- **Monthly Working Days Portal**: Configurable standard & custom working days per calendar month.
- **GitHub-Style Heatmap**: 365-day attendance visual calendar per staff member.
- **Auto Salary Deductions**: Absent, late, and half-day penalties calculated seamlessly during payroll runs.

### 📒 Customer Accounts & Digital Ledger
- **Digital Running-Balance Ledger**: Instant credit/debit accounting per customer, shop, hotel, or distributor.
- **City & Village Search**: Multi-attribute lookup allowing instant filtering by customer name, phone, village, or city.
- **Optimized B-Tree Indexing**: Database indexes on `[businessId, date]`, `[businessId, customerId]`, and `[businessId, village, city]` for sub-millisecond query execution.
- **WhatsApp & SMS Reminders**: Automated payment reminders with pending balances and payment links.
- **PDF Statements**: Downloadable transaction statements and account summaries.

### 🧾 Invoicing & Payments
- **Tax & Non-Tax Invoicing**: Multi-line item invoices with auto-calculated discounts, GST, and totals.
- **Integrated UPI Payments**: Dynamic UPI payment URLs and QR codes (`greengodavari@upi`) with deep links for GPay, PhonePe, and Paytm.
- **Payment Reconciliation**: One-click settlement status tracking (Paid, Partial, Overdue).

### ⚙️ Architecture & Security
- **Relational Integrity**: PostgreSQL with Prisma ORM and 12 strategic performance indexes.
- **High-Speed Caching**: Redis caching for dashboard metrics, session tokens, and Bull background queues.
- **Authentication**: JWT access & refresh token rotation with TOTP two-factor authentication (2FA).
- **Anti-Malware Scanning**: ClamAV integration for automated file upload virus inspection.
- **Interactive Documentation**: Swagger/OpenAPI 3.0 specification available at `/api/docs`.

---

## 🚀 Quick Start

### Prerequisites
- **Node.js**: v20 or higher
- **PostgreSQL**: v15 or higher (or cloud provider like Neon.tech / Supabase)
- **Redis**: v7 or higher (or Upstash Redis)
- **Docker & Docker Compose** (Optional, for containerized local development)

### 1. Clone & Install

```bash
git clone https://github.com/your-org/greengodavari.git
cd greengodavari

# Copy environment variables
cp .env.example .env

# Install dependencies for both frontend and backend
npm run install:all
```

### 2. Environment Configuration

Create or modify `.env` in the root and in `backend/.env`:

```env
# Database & Cache
DATABASE_URL="postgresql://[USER]:[YOUR-PASSWORD]@localhost:5432/greengodavari_db?schema=public"
DIRECT_URL="postgresql://[USER]:[YOUR-PASSWORD]@localhost:5432/greengodavari_db?schema=public"
REDIS_URL="redis://localhost:6379"
ENABLE_QUEUES="false"

# Security (min 32 chars each, must be different)
JWT_SECRET="your-jwt-secret-min-32-chars"
JWT_REFRESH_SECRET="your-refresh-secret-min-32-chars"

# Server Configuration
PORT=4000
NODE_ENV=development
CORS_ORIGINS="http://localhost:5173,http://localhost:5174"

# Optional Free-Tier Services
SENTRY_DSN=""
RESEND_API_KEY=""
EMAIL_FROM="Green Godavari <onboarding@resend.dev>"
GEMINI_API_KEY=""
AGENT_MODEL="gemini-3.5-flash-lite"
```

### 3. Initialize Database

```bash
# Generate Prisma Client
npm run db:generate

# Run Database Migrations
npm run db:migrate
```

### 4. Run Development Servers

```bash
# Concurrently start both Backend API (port 4000) and Frontend (port 5173)
npm run dev

# Or run them in separate terminals:
npm run dev:backend
npm run dev:frontend
```

Visit:
- **Green Godavari Web App**: `http://localhost:5173`
- **Interactive Swagger API Docs**: `http://localhost:4000/api/docs`
- **System Health Endpoint**: `http://localhost:4000/health`

---

## 🐳 Docker Deployment

Run the complete container stack (PostgreSQL, Redis, ClamAV, API, Web):

```bash
# Launch containers in detached mode
npm run docker:up

# Run migrations inside the API container
docker exec -it greengodavari_api npx prisma migrate deploy

# Stop all containers
npm run docker:down
```

Container names:
- Database: `greengodavari_postgres`
- Cache/Queue: `greengodavari_redis`
- Antivirus: `greengodavari_clamav`
- API Backend: `greengodavari_api`
- Frontend Web: `greengodavari_web`

---

## 🔌 Core API Endpoints

The API is fully documented via OpenAPI / Swagger at `http://localhost:4000/api/docs`.

### Authentication & Security
| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/v1/auth/register` | Register a new business owner |
| `POST` | `/api/v1/auth/login` | Authenticate user (supports 2FA challenge) |
| `POST` | `/api/v1/auth/refresh` | Refresh expired access token |
| `POST` | `/api/v1/auth/2fa/setup` | Generate TOTP QR secret for 2FA |
| `POST` | `/api/v1/auth/2fa/verify` | Verify OTP and activate 2FA |

### Attendance Management (Owner Only)
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/v1/attendance` | List attendance records with date filtering |
| `POST` | `/api/v1/attendance/mark` | Record single staff member attendance |
| `POST` | `/api/v1/attendance/override` | Manual override of existing attendance records |
| `POST` | `/api/v1/attendance/bulk-mark` | Bulk mark all active staff as Present |
| `GET` | `/api/v1/attendance/heatmap/:id` | 365-day GitHub-style attendance calendar |
| `DELETE` | `/api/v1/attendance/:id` | Remove attendance record |

### Customer Accounts & Ledger
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/v1/ledger` | Search and filter ledger entries with running balance |
| `POST` | `/api/v1/ledger` | Create new credit or debit entry |
| `GET` | `/api/v1/ledger/statement/:id` | Generate account statement for customer |
| `POST` | `/api/v1/ledger/send-reminder/:id` | Dispatch payment reminder via SMS & WhatsApp |

### Invoices & Billing
| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/v1/invoices` | Generate invoice with tax and line items |
| `GET` | `/api/v1/invoices/:id/upi-link` | Generate UPI intent URI and QR payload |
| `POST` | `/api/v1/invoices/:id/payment` | Record payment settlement against invoice |

### Dashboard & Analytics
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/v1/dashboard/overview` | Real-time business revenue, receivables, and staff metrics |
| `GET` | `/api/v1/dashboard/revenue-trend` | 6-month historical revenue vs expense analytics |

### Payroll Operations
| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/v1/payroll/calculate/:id` | Compute salary for a single staff member |
| `POST` | `/api/v1/payroll/bulk-calculate` | Execute organization-wide monthly payroll run |
| `POST` | `/api/v1/payroll/:id/generate-payslip` | Queue automated PDF payslip generation |

---

## 📱 Mobile App (Capacitor / Android PWA)

Green Godavari includes a native Android wrapper powered by Capacitor:
- **Application ID**: `com.greengodavari.app`
- **Native Project**: Located in `frontend/android/`
- **PWA Capabilities**: Service Worker with offline caching for offline-resilient operations in remote areas.

To build the native Android application:
```bash
cd frontend
npm run build
npx cap sync android
npx cap open android
```

---

## 🌐 Production Reverse Proxy (Nginx)

```nginx
server {
    listen 80;
    server_name greengodavari.yourdomain.com;
    
    # API Endpoints
    location /api {
        proxy_pass http://localhost:4000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # WebSocket for Real-Time Updates
    location /socket.io {
        proxy_pass http://localhost:4000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }

    # Frontend Single Page App
    location / {
        proxy_pass http://localhost:5173;
        proxy_set_header Host $host;
    }
}
```

---

## 📄 License

MIT © 2025 Green Godavari. All rights reserved. Built with ❤️ for Indian businesses.
