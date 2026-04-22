# Buzcore — Unified Business Management Platform

> **KhataBook + FleetTrack + HR + Biometric Attendance + File Management** in one monorepo.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-20.x-green.svg)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-18-blue.svg)](https://react.dev/)
[![Prisma](https://img.shields.io/badge/Prisma-5.x-2D3748.svg)](https://www.prisma.io/)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED.svg)](https://docs.docker.com/compose/)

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
| Color Theme | Deep Blue `#1A237E` | Teal `#00695C` |
| Full data access | ✅ | ❌ |
| Manage staff accounts | ✅ | ❌ |
| Mark biometric/face attendance | ✅ | ❌ |
| View own profile/payslips | ✅ | ✅ |
| Module access | Controlled | Owner-granted |

### 📍 Attendance System
- **Facial Recognition**: face-api.js webcam + DeepFace server-side (liveness check)
- **Biometric**: ZKTeco/Suprema/Mantra SDK via TCP-IP (webhook endpoint at `/api/v1/attendance/biometric-sync`)
- **WebAuthn / Manual**: fallbacks
- **GitHub-style heatmap**: 365-day attendance calendar
- **Auto salary deductions**: absent/late/half-day calculated per payroll run
- Stores: `staffId`, `timestamp`, `method`, `confidence`, `deviceId`, `livenessPassed`

### 📒 KhataBook Module
- Digital ledger with auto-running balance (credit/debit per customer/supplier)
- GST-compliant PDF invoice generation (queued via Bull)
- Inventory management with low-stock alerts
- UPI payment link generation (Razorpay/UPI deep link)
- SMS + WhatsApp payment reminders (Twilio, queued)
- Multi-business / multi-branch ledger isolation
- Bank reconciliation with statement API
- POS billing support
- **Offline-first** via IndexedDB (Workbox service worker)
- 5 Indian languages (via i18n JSON)

### 🚗 FleetTrack Module
- **Live GPS**: Socket.io updates every 10s + REST fallback
- Speed color-coding (green < 40, yellow < 80, red > 80 km/h)
- Geofence zones with entry/exit alerts
- Trip history with playback coordinates
- **Driver scorecard**: braking/acceleration/speeding events → score deductions
- Fuel logs (OBD or manual entry)
- Vehicle maintenance scheduler with due-date alerts
- AI dashcam alert feed (COLLISION, DROWSINESS, DISTRACTION)
- Fleet PDF/Excel reports

### 📁 File Management
- **S3 storage** with pre-signed download URLs (default 1hr expiry)
- Max 50MB per file (PDF, DOCX, XLSX, images, video, ZIP)
- **ClamAV** virus scanning on every upload (Bull queue)
- Visibility control: `ONLY_ME | ALL_STAFF | SELECTED_STAFF | DEPARTMENT`
- Google Drive-style folder structure
- **Version history**: re-upload = new version, old versions preserved
- Soft delete with **30-day restore** window
- **Download audit log**: every download logged with userId, IP, timestamp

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
- Docker Compose: postgres, redis, clamav, deepface, api, web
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
# Starts postgres, redis, clamav, deepface, api, web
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
| `GOOGLE_MAPS_API_KEY` | For live fleet map |
| `DEEPFACE_API_URL` | DeepFace server URL |
| `TWILIO_ACCOUNT_SID` | For SMS/WhatsApp reminders |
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
npx prisma migrate deploy --prefix packages/prisma

# Open Prisma Studio
npm run db:studio -- --workspace=packages/prisma
```

### Schema Overview

| Model | Description |
|---|---|
| `Business` | Multi-branch business entity |
| `User` | Owner + Staff with role/permissions |
| `Attendance` | method, confidence, deviceId, liveness |
| `PayrollRecord` | Auto-calculated from attendance |
| `LedgerEntry` | Credit/debit with running balance |
| `Invoice` + `InvoiceLineItem` | GST-compliant invoicing |
| `Customer` / `Supplier` | Entity ledger |
| `InventoryItem` + `StockMovement` | Inventory tracking |
| `Vehicle` + `LocationHistory` | GPS fleet |
| `Trip` | Trip logging with playback waypoints |
| `Geofence` + `GeofenceEvent` | Zone alerts |
| `DriverScorecard` | Behavior scoring |
| `DashcamAlert` | AI dashcam events |
| `File` + `FileVersion` | S3-backed versioned files |
| `Message` / `Announcement` | Real-time messaging |
| `Notification` | FCM + in-app |
| `Task` + `TaskAssignment` | Task management |
| `PayrollRecord` | Payslip generation |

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
POST   /api/v1/attendance/mark            Mark attendance (Owner only)
POST   /api/v1/attendance/face-verify     DeepFace facial verification
POST   /api/v1/attendance/biometric-sync  ZKTeco webhook receiver
GET    /api/v1/attendance/heatmap/:id     GitHub-style calendar data

GET    /api/v1/ledger                     List entries with running balance
POST   /api/v1/ledger                     Create credit/debit entry
GET    /api/v1/ledger/statement/:id       Bank reconciliation statement
POST   /api/v1/ledger/send-reminder/:id   SMS + WhatsApp reminder

POST   /api/v1/invoices                   Create GST invoice
GET    /api/v1/invoices/:id/upi-link      Generate UPI payment link
POST   /api/v1/invoices/:id/payment       Record payment

GET    /api/v1/vehicles                   List vehicles with live location
PUT    /api/v1/vehicles/:id/location      Update GPS location
GET    /api/v1/vehicles/:id/location-history  Trip playback data
POST   /api/v1/vehicles/:id/driver-event  Record behavior event
POST   /api/v1/vehicles/:id/dashcam-alert AI dashcam alert

POST   /api/v1/files/upload               Upload to S3 (50MB max)
GET    /api/v1/files/:id/download-url     Pre-signed download URL
DELETE /api/v1/files/:id                  Soft delete
POST   /api/v1/files/:id/restore          Restore (within 30 days)

GET    /api/v1/dashboard/overview         Business overview stats
GET    /api/v1/dashboard/attendance-trend 30-day attendance chart
GET    /api/v1/dashboard/revenue-trend    6-month revenue vs expenses
GET    /api/v1/dashboard/fleet-summary    Fleet utilization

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
| `sms-reminder` | Ledger debit / Send reminder | Twilio SMS |
| `whatsapp-reminder` | Ledger debit / Invoice SENT | Twilio WhatsApp |
| `virus-scan` | File upload | ClamAV scan → update DB |
| `push-notification` | Attendance, files, tasks | FCM to device |
| `report-email` | Report schedule | PDF/Excel → email |

---

## 🔐 Biometric Integration

### ZKTeco / Suprema (TCP-IP Push)

Configure your ZKTeco device to push attendance events to:
```
POST http://your-server:4000/api/v1/attendance/biometric-sync
Content-Type: application/json

{
  "empCode": "EMP001",     // matches User.biometricId
  "attTime": "2024-01-15T09:02:00",
  "verifyType": 1,
  "deviceSN": "ZKTECO-001"
}
```

### Facial Recognition (DeepFace)

1. Start the DeepFace container: `docker-compose up deepface`
2. Register staff face: set `User.faceEmbedding` via admin
3. Use the webcam capture on **Owner Portal → Attendance**
4. Frame is sent to `POST /api/v1/attendance/face-verify` → DeepFace → confidence score

---

## 🚗 Fleet GPS Integration

### Real-time Socket Events

```javascript
// From GPS device / mobile app
socket.emit('vehicle:location', {
  vehicleId: 'clx...',
  lat: 17.3850,
  lng: 78.4867,
  speed: 45,          // km/h
  heading: 180        // degrees
});

// Listen for updates on frontend
socket.on('vehicle:updated', (data) => {
  // Update map marker position
});
```

### Google Maps Integration

In `apps/web/src/pages/owner/Fleet.tsx`, the `LiveMap` component has a `mapRef` ready:
```typescript
// Replace the demo visualization with:
const map = new window.google.maps.Map(mapRef.current, {
  center: { lat: 20.5937, lng: 78.9629 },
  zoom: 12,
  styles: darkMapStyle,  // custom dark theme
});
```

Add `VITE_GOOGLE_MAPS_API_KEY` to `.env` and load the Maps JS API in `index.html`.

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
