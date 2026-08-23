# Healthcare Appointment & Follow-up Manager

A comprehensive healthcare appointment platform with separate portals for patients, doctors, and admins. Features AI-powered pre-visit and post-visit summaries, email notifications, Google Calendar integration, and medication reminders.

## Features

### Patient Portal
- Register, login, and manage profile
- Search doctors by specialization
- Book appointments with symptom submission
- View upcoming and past appointments
- Receive email confirmations and reminders
- Google Calendar integration
- View AI-generated pre-visit summaries
- View post-visit summaries with medication schedules
- Medication reminders via email

### Doctor Portal
- Complete professional profile (specialization, license, fees, availability)
- Manage weekly schedules and leave days
- Dashboard with today's appointments and pending tasks
- View patient symptoms and AI-generated pre-visit summaries
- Complete visits with clinical notes
- AI-generated patient-friendly post-visit summaries
- Create prescriptions with medication schedules
- Google Calendar integration

### Admin Portal
- View system dashboard with key metrics
- Manage doctor profiles and availability
- View all appointments across the system

### Technical Features
- **Double-booking prevention**: Database unique constraints + Redis slot holds
- **Doctor leave conflict handling**: Automatic appointment cancellation + patient notification
- **LLM integration**: Groq (Llama 3.1) for pre/post-visit summaries with graceful failure handling
- **Background jobs**: BullMQ + Redis for medication reminders, notification retries, slot hold cleanup
- **Email**: Nodemailer with Gmail SMTP
- **Calendar**: Google Calendar API with OAuth 2.0
- **Authentication**: JWT with refresh tokens, role-based access control
- **Real-time**: Slot hold mechanism with 5-minute TTL

## Tech Stack

| Layer | Technology |
|-------|------------|
| Backend | Node.js, Express, TypeScript |
| Database | PostgreSQL (Prisma ORM) |
| Cache/Queue | Redis (BullMQ) |
| Frontend | React 18, Vite, TypeScript, Tailwind CSS |
| Auth | JWT (access + refresh tokens) |
| LLM | Groq (Llama 3.1 8B) |
| Email | Nodemailer (Gmail SMTP) |
| Calendar | Google Calendar API (OAuth 2.0) |
| Deployment | Render (backend), Vercel (frontend) |

## Project Structure

```
healthcare-appointment/
├── backend/
│   ├── prisma/schema.prisma          # Database schema
│   ├── src/
│   │   ├── config/                   # Configuration (env, prisma, redis)
│   │   ├── middleware/               # Auth, validation middleware
│   │   ├── modules/
│   │   │   ├── auth/                 # Authentication (JWT, Google OAuth)
│   │   │   ├── doctors/              # Doctor profiles, schedules, leaves
│   │   │   ├── appointments/         # Booking, slots, summaries
│   │   │   ├── prescriptions/        # Prescriptions, medication reminders
│   │   │   ├── notifications/        # Email, Calendar, notifications
│   │   │   └── llm/                  # LLM service (Groq)
│   │   ├── jobs/                     # Background workers (BullMQ)
│   │   ├── utils/                    # Errors, validation, JWT
│   │   ├── app.ts                    # Express app setup
│   │   └── main.ts                   # Entry point
│   ├── Dockerfile
│   ├── package.json
│   └── tsconfig.json
├── frontend/
│   ├── src/
│   │   ├── components/               # Reusable UI components
│   │   ├── pages/                    # Page components (patient, doctor, admin, auth)
│   │   ├── hooks/                    # Custom React hooks
│   │   ├── services/                 # API client (axios)
│   │   ├── store/                    # Zustand auth store
│   │   ├── types/                    # TypeScript types
│   │   ├── utils/                    # Utility functions
│   │   ├── App.tsx                   # Main app with routing
│   │   └── main.tsx                  # Entry point
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── vercel.json
│   ├── package.json
│   ├── tsconfig.json
│   └── tailwind.config.js
├── docker-compose.yml                # Local development
├── render.yaml                       # Render deployment config
└── README.md
```

## Getting Started

### Prerequisites

- Node.js 20+
- PostgreSQL 16+
- Redis 7+
- Groq API key (free at console.groq.com)
- Google Cloud project with Calendar API enabled
- Gmail account with App Password

### Environment Variables

Copy `.env.example` to `.env` and fill in:

```bash
cp .env.example .env
```

Required variables:
- `DATABASE_URL` - PostgreSQL connection string
- `REDIS_URL` - Redis connection string
- `JWT_SECRET` - Generate with `openssl rand -base64 32`
- `GROQ_API_KEY` - From Groq console
- `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` - Google OAuth credentials
- `SMTP_USER` & `SMTP_PASSWORD` - Gmail + App Password

### Local Development

1. **Start infrastructure:**
```bash
docker-compose up -d postgres redis
```

2. **Setup database:**
```bash
cd backend
npm install
npx prisma migrate dev
```

3. **Start backend:**
```bash
npm run dev
```

4. **Start frontend (new terminal):**
```bash
cd frontend
npm install
npm run dev
```

5. **Access:**
- Frontend: http://localhost:5173
- Backend API: http://localhost:3000
- Health check: http://localhost:3000/health

### Google OAuth Setup

1. Go to [Google Cloud Console](https://console.cloud.google.com)
2. Create project → Enable Google Calendar API
3. Configure OAuth consent screen (External)
4. Create OAuth 2.0 Client ID (Web application)
5. Authorized redirect URIs:
   - `http://localhost:3000/api/auth/google/callback`
   - `http://localhost:5173/api/auth/google/callback`
   - `https://your-backend.onrender.com/api/auth/google/callback` (production)

### Gmail App Password

1. Enable 2FA on Google account
2. Go to [App Passwords](https://myaccount.google.com/apppasswords)
3. Select "Mail" → "Other" → Name: "Healthcare App"
4. Use generated 16-char password as `SMTP_PASSWORD`

## API Documentation

### Authentication
```
POST   /api/auth/register          # Register new user
POST   /api/auth/login             # Login
POST   /api/auth/logout            # Logout
POST   /api/auth/refresh           # Refresh access token
GET    /api/auth/me                # Get current user
PATCH  /api/auth/profile           # Update profile
PATCH  /api/auth/patient/profile   # Update patient profile
POST   /api/auth/password          # Change password
GET    /api/auth/google/url        # Get Google OAuth URL
POST   /api/auth/google/callback   # Handle Google callback
```

### Appointments (Patient)
```
GET    /api/appointments/slots     # Get available slots (query: doctorId, date)
POST   /api/appointments           # Book appointment
GET    /api/appointments           # List my appointments
GET    /api/appointments/:id       # Get appointment details
POST   /api/appointments/cancel    # Cancel appointment
POST   /api/appointments/reschedule # Reschedule appointment
```

### Appointments (Doctor)
```
GET    /api/appointments/doctor/list  # List doctor appointments
POST   /api/appointments/:id/complete # Complete visit with notes
```

### Doctors
```
POST   /api/doctors/profile        # Create doctor profile (DOCTOR)
GET    /api/doctors/profile/me     # Get my profile (DOCTOR)
PATCH  /api/doctors/profile/me     # Update my profile (DOCTOR)
GET    /api/doctors/search         # Search by specialization
GET    /api/doctors/:id            # Get doctor by ID
GET    /api/doctors                # List all (ADMIN)
PATCH  /api/doctors/:id/availability # Toggle availability (ADMIN)

# Schedules
POST   /api/doctors/schedule       # Add schedule
GET    /api/doctors/schedule       # List schedules
PATCH  /api/doctors/schedule/:id   # Update schedule
DELETE /api/doctors/schedule/:id   # Delete schedule

# Leaves
POST   /api/doctors/leave          # Add leave
GET    /api/doctors/leave          # List leaves
DELETE /api/doctors/leave/:id      # Delete leave
```

### Prescriptions
```
POST   /api/prescriptions          # Create prescription (DOCTOR)
GET    /api/prescriptions/appointment/:id  # Get by appointment
GET    /api/prescriptions          # List my prescriptions (PATIENT)
```

## Database Schema

Key models:
- **User**: Base user with role (PATIENT/DOCTOR/ADMIN)
- **Patient/Doctor/Admin**: Role-specific profiles
- **DoctorSchedule**: Weekly recurring availability
- **DoctorLeave**: Leave periods with conflict handling
- **Appointment**: Booking with status, symptoms, Google Calendar event ID
- **VisitSummary**: Pre/post-visit AI summaries
- **Prescription**: Medications, follow-up dates
- **Notification**: Email/Calendar notifications with retry logic
- **SlotHold**: Redis-backed temporary slot reservations

## LLM Prompts

### Pre-Visit Summary
```
Analyze these symptoms and return JSON with:
- urgencyLevel: "LOW" | "MEDIUM" | "HIGH"
- chiefComplaint: string
- suggestedQuestions: string[3]

Symptoms: {symptoms}
```

### Post-Visit Summary
```
Convert clinical notes to patient-friendly JSON with:
- patientFriendlySummary: string
- medicationSchedule: [{name, dosage, frequency, duration, instructions?}]
- followUpSteps: string[]

Clinical Notes: {notes}
```

## Deployment

### Render (Backend)
1. Connect GitHub repo to Render
2. Use `render.yaml` for infrastructure as code
3. Add environment variables in Render dashboard
4. Deploy PostgreSQL, Redis, and Web Service

### Vercel (Frontend)
1. Connect GitHub repo to Vercel
2. Set framework to Vite
3. Add environment variable: `VITE_API_URL=https://your-backend.onrender.com`
4. Deploy

### Environment Variables for Production

Backend (Render):
```
NODE_ENV=production
PORT=10000
DATABASE_URL=<from Render PostgreSQL>
REDIS_URL=<from Render Redis>
JWT_SECRET=<auto-generated>
GROQ_API_KEY=<from Groq>
GOOGLE_CLIENT_ID=<from Google Cloud>
GOOGLE_CLIENT_SECRET=<from Google Cloud>
GOOGLE_REDIRECT_URI=https://your-backend.onrender.com/api/auth/google/callback
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=<your-gmail>
SMTP_PASSWORD=<app-password>
FRONTEND_URL=https://your-frontend.vercel.app
```

Frontend (Vercel):
```
VITE_API_URL=https://your-backend.onrender.com
```

## System Design Highlights

### Double-Booking Prevention
1. **Database constraint**: Unique index on `(doctorId, slotStart)`
2. **Redis slot hold**: 5-minute hold during booking flow (`SET NX EX`)
3. **Transaction**: Prisma transaction with row-level check

### Doctor Leave Conflict Handling
1. On leave creation, query overlapping confirmed/pending appointments
2. Cancel each appointment with reason
3. Send email notifications to affected patients
4. Delete Google Calendar events

### Notification Reliability
- BullMQ queue with exponential backoff
- Max 3 retries, dead-letter after failures
- Separate queues for email, calendar, medication reminders

### LLM Failure Handling
- Try-catch around Groq calls
- Store raw symptoms/notes in DB
- Mark summary as "pending" for retry
- Show user-friendly message, don't block booking

## License

MIT