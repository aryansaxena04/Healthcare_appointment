# System Design Document

## Overview

This document describes the architectural decisions and problem-solving approaches for the Healthcare Appointment & Follow-up Manager, focusing on four critical areas: double-booking prevention, doctor leave conflict handling, slot hold mechanism, and notification failure handling.

---

## 1. Double-Booking Prevention

### Problem
Multiple patients attempting to book the same doctor time slot simultaneously can result in overlapping appointments if not properly handled.

### Solution: Multi-Layer Defense

#### Layer 1: Database Constraint (Source of Truth)
```prisma
@@unique([doctorId, slotStart]) // Prevents duplicate appointments at DB level
```
PostgreSQL unique constraint ensures atomicity at the storage layer. Even if application logic fails, the database rejects duplicate inserts.

#### Layer 2: Redis Slot Hold (Optimistic Locking During Booking Flow)
```
Key: slot-hold:{doctorId}:{slotStartISO}:{userId}
TTL: 5 minutes
Operation: SET NX EX (atomic check-and-set)
```
When a patient initiates booking:
1. Attempt to acquire hold via `SET NX EX`
2. If successful → proceed with symptom form, LLM call, DB insert
3. If failed → slot already held, show "unavailable" immediately
4. On completion/cancellation → `DEL` key + remove from sorted set

#### Layer 3: Transactional Double-Check
```typescript
const appointment = await prisma.$transaction(async (tx) => {
  const existing = await tx.appointment.findUnique({
    where: { doctorId_slotStart: { doctorId, slotStart } }
  });
  if (existing) throw new AppError('Slot already booked', 409);
  return tx.appointment.create({ data: {...} });
});
```
Even with the hold, a final check inside a database transaction catches any race condition between hold release and DB insert.

### Cleanup
Background job runs every 5 minutes:
```typescript
await redis.zrangebyscore('slot-holds:active', 0, Date.now());
// Delete expired hold keys
```

### Why This Works
- **Database constraint** = absolute guarantee (ACID)
- **Redis hold** = prevents wasted LLM calls and DB contention during user think-time
- **Transaction check** = handles edge case where hold expires mid-flow
- **No distributed locks needed** — Redis single-threaded + DB constraint sufficient

---

## 2. Doctor Leave Conflict Handling

### Problem
When a doctor marks leave for dates with existing confirmed appointments, those appointments must be cancelled and patients notified automatically.

### Solution: Event-Driven on Leave Creation

```typescript
async function addDoctorLeave(doctorId, leaveData) {
  // 1. Create leave record
  const leave = await prisma.doctorLeave.create({ data: leaveData });

  // 2. Find affected appointments (single query with date range)
  const affected = await prisma.appointment.findMany({
    where: {
      doctorId,
      slotStart: { gte: leave.startDate, lte: leave.endDate },
      status: { in: [CONFIRMED, PENDING] }
    },
    include: { patient: { include: { user: true } }, doctor: { include: { user: true } } }
  });

  // 3. For each affected appointment (parallel, fire-and-forget)
  for (const apt of affected) {
    // Cancel in DB
    await prisma.appointment.update({
      where: { id: apt.id },
      data: { status: CANCELLED, cancellationReason: `Doctor on leave: ${leave.reason}`, cancelledBy: doctorId }
    });

    // Queue notifications (non-blocking)
    sendDoctorLeaveNotification(apt.patientId, doctorId, apt.slotStart, apt.slotEnd, leave.reason);
    deleteCalendarEvent(apt.patient.userId, apt.googleEventId);
    deleteCalendarEvent(apt.doctor.userId, apt.googleEventId);
  }

  return leave;
}
```

### Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| **Synchronous DB cancel, async notifications** | DB consistency is critical; notifications can retry |
| **Single query with date range** | Efficient — uses index on `(doctorId, slotStart)` |
| **Include patient/doctor in query** | Avoids N+1 queries for notification data |
| **Fire-and-forget notifications** | Leave creation returns fast; failures handled by retry queue |

### Edge Cases Handled
- **Partial overlaps**: Leave from 10am-2pm cancels 11am appointment
- **Multi-day leaves**: Date range query captures all affected slots
- **Already cancelled appointments**: Filter excludes CANCELLED/COMPLETED
- **Notification failures**: Queued to BullMQ with 3 retries

---

## 3. Slot Hold Mechanism

### Problem
Patients need time to fill symptom forms (30-60 seconds) without losing their selected slot to another user.

### Solution: Redis-Based Temporary Reservation

#### Data Structure
```
slot-hold:{doctorId}:{slotStartISO}:{userId} → "1" (TTL: 300s)
slot-holds:active (sorted set) → score: expiryTimestamp, member: holdKey
```

#### Operations
```typescript
// Acquire hold (atomic)
async function holdSlot(doctorId, slotStart, userId): Promise<boolean> {
  const key = `slot-hold:${doctorId}:${slotStart.toISOString()}:${userId}`;
  return await redis.set(key, '1', 'EX', 300, 'NX') === 'OK';
}

// Release hold
async function releaseSlot(doctorId, slotStart, userId) {
  await redis.del(`slot-hold:${doctorId}:${slotStart.toISOString()}:${userId}`);
  await redis.zrem('slot-holds:active', key);
}

// Check availability (includes holds)
async function isSlotHeld(doctorId, slotStart, userId?): boolean {
  const pattern = `slot-hold:${doctorId}:${slotStart.toISOString()}:*`;
  const keys = await redis.keys(pattern);
  return userId ? keys.includes(userKey) : keys.length > 0;
}
```

#### Integration in Booking Flow
```typescript
// 1. Patient selects slot → acquire hold
const held = await holdSlot(doctorId, slotStart, userId);
if (!held) throw new AppError('Slot just taken', 409);

// 2. Patient fills symptom form (30-60s)
// Hold auto-extends via heartbeat if needed (optional)

// 3. On confirm → create appointment in transaction
// 4. On success/cancel → release hold
```

#### Cleanup Job
```typescript
// Every 5 minutes
const expired = await redis.zrangebyscore('slot-holds:active', 0, Date.now());
await Promise.all(expired.map(key => redis.del(key)));
await redis.zrem('slot-holds:active', ...expired);
```

### Why Redis?
- **Sub-millisecond latency** for hold checks
- **Built-in TTL** — no manual cleanup needed for normal expiry
- **Sorted set** — efficient bulk cleanup of expired holds
- **No coordination needed** — Redis is single-threaded, operations are atomic

---

## 4. Notification Failure Handling

### Problem
Email delivery and Google Calendar API calls can fail transiently (network, rate limits, provider outages). Failed notifications must be retried without blocking user flows.

### Solution: BullMQ Queue with Exponential Backoff

#### Queue Structure
```
Queue: notifications
Jobs: process-notifications, medication-reminders, cleanup-holds
Concurrency: 5
```

#### Job Processor
```typescript
const worker = new Worker('notifications', async (job) => {
  switch (job.name) {
    case 'process-notifications':
      await processPendingNotifications(); // Retry failed emails
      break;
    case 'medication-reminders':
      await sendPendingMedicationReminders(); // Time-based med reminders
      break;
    case 'cleanup-holds':
      await cleanupExpiredHolds(); // Slot hold cleanup
      break;
  }
}, { connection: redis, concurrency: 5 });
```

#### Notification Persistence
```prisma
model Notification {
  id          String @id @default(uuid())
  userId      String
  type        NotificationType
  channel     NotificationChannel // EMAIL | CALENDAR
  status      NotificationStatus @default(PENDING) // PENDING | SENT | FAILED | RETRYING
  subject     String
  content     String
  metadata    Json? // { appointmentId, retryCount, etc. }
  retryCount  Int @default(0)
  maxRetries  Int @default(3)
  sentAt      DateTime?
  failedAt    DateTime?
  errorMessage String?
}
```

#### Send Logic with Retry
```typescript
async function sendNotification(notificationId) {
  const notification = await prisma.notification.findUnique({ where: { id: notificationId } });
  
  try {
    if (notification.channel === EMAIL) {
      await sendEmail({ to: user.email, subject: notification.subject, html: notification.content });
    }
    // Calendar sends happen inline during booking (not queued)
    
    await prisma.notification.update({
      where: { id: notificationId },
      data: { status: SENT, sentAt: new Date() }
    });
  } catch (error) {
    const retryCount = notification.retryCount + 1;
    await prisma.notification.update({
      where: { id: notificationId },
      data: {
        status: retryCount >= notification.maxRetries ? FAILED : RETRYING,
        retryCount,
        errorMessage: error.message,
        failedAt: retryCount >= notification.maxRetries ? new Date() : null
      }
    });
    throw error; // Let BullMQ handle retry scheduling
  }
}
```

#### Retry Schedule (BullMQ default exponential backoff)
| Attempt | Delay |
|---------|-------|
| 1 | Immediate |
| 2 | ~3 seconds |
| 3 | ~10 seconds |
| 4 (fail) | Move to FAILED |

#### Medication Reminders
Separate scheduled job runs every minute:
```typescript
// Find notifications where scheduledFor <= now AND status = PENDING
const due = await prisma.notification.findMany({
  where: {
    type: MEDICATION_REMINDER,
    status: PENDING,
    metadata: { path: ['scheduledFor'], lte: new Date().toISOString() }
  }
});
```

### Monitoring & Observability
- **Job events**: `completed`, `failed` logged
- **Failed notifications**: Query `status = FAILED` for manual review
- **Metrics**: Track queue depth, processing latency, failure rates

### Why This Works
- **Persistence first** — notification stored before send attempt
- **Idempotent sends** — safe to retry (email/Calendar API idempotent)
- **Bounded retries** — max 3 attempts prevents infinite loops
- **Dead letter** — failed notifications visible for manual intervention
- **Separation of concerns** — booking flow doesn't wait for email/Calendar

---

## Summary of Key Patterns

| Challenge | Pattern Used | Technology |
|-----------|--------------|------------|
| Double-booking | Unique constraint + Redis hold + Transaction | PostgreSQL, Redis |
| Leave conflicts | Event-driven cancellation + async notifications | Prisma, BullMQ |
| Slot holds | TTL-based keys + sorted set cleanup | Redis |
| Notification reliability | Persistent queue + exponential backoff | BullMQ, Redis |

All solutions prioritize **data consistency** (database as source of truth) while using **Redis for performance** and **queues for resilience**.