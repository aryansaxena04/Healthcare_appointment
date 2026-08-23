import { prisma } from '../../config/prisma';
import { sendEmail } from './email.service';
import {
  generateBookingConfirmationEmail,
  generateAppointmentReminderEmail,
  generateCancellationEmail,
  generateDoctorLeaveEmail,
  generateMedicationReminderEmail,
  generatePreVisitSummaryReadyEmail,
  generatePostVisitSummaryReadyEmail,
} from './email.service';
import { createCalendarEvent, updateCalendarEvent, deleteCalendarEvent } from './calendar.service';
import { AppError } from '../../utils/errors';
import { NotificationType, NotificationChannel, NotificationStatus } from '@prisma/client';

interface NotificationData {
  userId: string;
  type: NotificationType;
  channel: NotificationChannel;
  subject: string;
  html: string;
  metadata?: Record<string, unknown>;
}

async function createNotification(data: NotificationData) {
  return prisma.notification.create({
    data: {
      userId: data.userId,
      type: data.type,
      channel: data.channel,
      status: NotificationStatus.PENDING,
      subject: data.subject,
      content: data.html,
      metadata: data.metadata as any,
    },
  });
}

async function sendNotification(notificationId: string) {
  const notification = await prisma.notification.findUnique({
    where: { id: notificationId },
    include: { user: true },
  });

  if (!notification) {
    throw new AppError('Notification not found', 404, 'NOTIFICATION_NOT_FOUND');
  }

  if (notification.status === NotificationStatus.SENT) {
    return;
  }

  try {
    if (notification.channel === NotificationChannel.EMAIL) {
      await sendEmail({
        to: notification.user.email,
        subject: notification.subject,
        html: notification.content,
      });
    }

    await prisma.notification.update({
      where: { id: notificationId },
      data: {
        status: NotificationStatus.SENT,
        sentAt: new Date(),
      },
    });
  } catch (error) {
    const retryCount = notification.retryCount + 1;
    await prisma.notification.update({
      where: { id: notificationId },
      data: {
        status: retryCount >= notification.maxRetries ? NotificationStatus.FAILED : NotificationStatus.RETRYING,
        retryCount,
        errorMessage: error instanceof Error ? error.message : 'Unknown error',
        failedAt: retryCount >= notification.maxRetries ? new Date() : null,
      },
    });
    throw error;
  }
}

export async function queueNotification(data: NotificationData) {
  const notification = await createNotification(data);
  // In production, this would be queued to BullMQ
  // For now, send immediately with error handling
  try {
    await sendNotification(notification.id);
  } catch (error) {
    console.error('Notification send failed:', error);
  }
  return notification;
}

export async function sendBookingConfirmation(
  patientId: string,
  doctorId: string,
  appointmentDate: Date,
  appointmentTime: string,
  appointmentId: string
) {
  const [patient, doctor] = await Promise.all([
    prisma.patient.findUnique({ where: { id: patientId }, include: { user: true } }),
    prisma.doctor.findUnique({ where: { id: doctorId }, include: { user: true } }),
  ]);

  if (!patient || !doctor) return;

  // Email to patient
  const patientEmail = generateBookingConfirmationEmail(
    `${patient.user.firstName} ${patient.user.lastName}`,
    `${doctor.user.firstName} ${doctor.user.lastName}`,
    appointmentDate,
    appointmentTime,
    appointmentId
  );

  await queueNotification({
    userId: patient.userId,
    type: NotificationType.BOOKING_CONFIRMATION,
    channel: NotificationChannel.EMAIL,
    subject: patientEmail.subject,
    html: patientEmail.html,
    metadata: { appointmentId, doctorId },
  });

  // Email to doctor
  const doctorEmail = generateBookingConfirmationEmail(
    `${doctor.user.firstName} ${doctor.user.lastName}`,
    `${patient.user.firstName} ${patient.user.lastName}`,
    appointmentDate,
    appointmentTime,
    appointmentId
  );

  await queueNotification({
    userId: doctor.userId,
    type: NotificationType.BOOKING_CONFIRMATION,
    channel: NotificationChannel.EMAIL,
    subject: doctorEmail.subject,
    html: doctorEmail.html,
    metadata: { appointmentId, patientId },
  });

  // Calendar events for both
  await Promise.allSettled([
    createCalendarEvent(patient.userId, {
      summary: `Appointment with Dr. ${doctor.user.firstName} ${doctor.user.lastName}`,
      description: `Appointment ID: ${appointmentId}`,
      start: appointmentDate,
      end: new Date(appointmentDate.getTime() + 30 * 60000),
      attendees: [{ email: doctor.user.email, name: `Dr. ${doctor.user.firstName} ${doctor.user.lastName}` }],
    }),
    createCalendarEvent(doctor.userId, {
      summary: `Appointment with ${patient.user.firstName} ${patient.user.lastName}`,
      description: `Appointment ID: ${appointmentId}`,
      start: appointmentDate,
      end: new Date(appointmentDate.getTime() + 30 * 60000),
      attendees: [{ email: patient.user.email, name: `${patient.user.firstName} ${patient.user.lastName}` }],
    }),
  ]);
}

export async function sendAppointmentReminder(
  patientId: string,
  doctorId: string,
  appointmentDate: Date,
  appointmentTime: string,
  appointmentId: string
) {
  const [patient, doctor] = await Promise.all([
    prisma.patient.findUnique({ where: { id: patientId }, include: { user: true } }),
    prisma.doctor.findUnique({ where: { id: doctorId }, include: { user: true } }),
  ]);

  if (!patient || !doctor) return;

  const patientEmail = generateAppointmentReminderEmail(
    `${patient.user.firstName} ${patient.user.lastName}`,
    `${doctor.user.firstName} ${doctor.user.lastName}`,
    appointmentDate,
    appointmentTime,
    appointmentId
  );

  await queueNotification({
    userId: patient.userId,
    type: NotificationType.BOOKING_REMINDER,
    channel: NotificationChannel.EMAIL,
    subject: patientEmail.subject,
    html: patientEmail.html,
    metadata: { appointmentId, doctorId },
  });

  const doctorEmail = generateAppointmentReminderEmail(
    `${doctor.user.firstName} ${doctor.user.lastName}`,
    `${patient.user.firstName} ${patient.user.lastName}`,
    appointmentDate,
    appointmentTime,
    appointmentId
  );

  await queueNotification({
    userId: doctor.userId,
    type: NotificationType.BOOKING_REMINDER,
    channel: NotificationChannel.EMAIL,
    subject: doctorEmail.subject,
    html: doctorEmail.html,
    metadata: { appointmentId, patientId },
  });
}

export async function sendCancellationNotification(
  patientId: string,
  doctorId: string,
  appointmentDate: Date,
  appointmentTime: string,
  reason: string,
  cancelledBy: 'patient' | 'doctor'
) {
  const [patient, doctor] = await Promise.all([
    prisma.patient.findUnique({ where: { id: patientId }, include: { user: true } }),
    prisma.doctor.findUnique({ where: { id: doctorId }, include: { user: true } }),
  ]);

  if (!patient || !doctor) return;

  const patientEmail = generateCancellationEmail(
    `${patient.user.firstName} ${patient.user.lastName}`,
    `${doctor.user.firstName} ${doctor.user.lastName}`,
    appointmentDate,
    appointmentTime,
    reason,
    cancelledBy
  );

  await queueNotification({
    userId: patient.userId,
    type: NotificationType.BOOKING_CANCELLATION,
    channel: NotificationChannel.EMAIL,
    subject: patientEmail.subject,
    html: patientEmail.html,
    metadata: { doctorId, cancelledBy },
  });

  const doctorEmail = generateCancellationEmail(
    `${doctor.user.firstName} ${doctor.user.lastName}`,
    `${patient.user.firstName} ${patient.user.lastName}`,
    appointmentDate,
    appointmentTime,
    reason,
    cancelledBy
  );

  await queueNotification({
    userId: doctor.userId,
    type: NotificationType.BOOKING_CANCELLATION,
    channel: NotificationChannel.EMAIL,
    subject: doctorEmail.subject,
    html: doctorEmail.html,
    metadata: { patientId, cancelledBy },
  });
}

export async function sendDoctorLeaveNotification(
  patientId: string,
  doctorId: string,
  appointmentDate: Date,
  appointmentTime: string,
  leaveReason: string
) {
  const [patient, doctor] = await Promise.all([
    prisma.patient.findUnique({ where: { id: patientId }, include: { user: true } }),
    prisma.doctor.findUnique({ where: { id: doctorId }, include: { user: true } }),
  ]);

  if (!patient || !doctor) return;

  const email = generateDoctorLeaveEmail(
    `${patient.user.firstName} ${patient.user.lastName}`,
    `${doctor.user.firstName} ${doctor.user.lastName}`,
    appointmentDate,
    appointmentTime,
    leaveReason
  );

  await queueNotification({
    userId: patient.userId,
    type: NotificationType.DOCTOR_LEAVE_NOTICE,
    channel: NotificationChannel.EMAIL,
    subject: email.subject,
    html: email.html,
    metadata: { doctorId, leaveReason },
  });
}

export async function sendMedicationReminder(
  patientId: string,
  medicationName: string,
  dosage: string,
  frequency: string,
  instructions?: string
) {
  const patient = await prisma.patient.findUnique({
    where: { id: patientId },
    include: { user: true },
  });

  if (!patient) return;

  const email = generateMedicationReminderEmail(
    `${patient.user.firstName} ${patient.user.lastName}`,
    medicationName,
    dosage,
    frequency,
    instructions
  );

  await queueNotification({
    userId: patient.userId,
    type: NotificationType.MEDICATION_REMINDER,
    channel: NotificationChannel.EMAIL,
    subject: email.subject,
    html: email.html,
    metadata: { medicationName, dosage, frequency },
  });
}

export async function sendPreVisitSummaryReady(
  doctorId: string,
  patientName: string,
  appointmentDate: Date
) {
  const doctor = await prisma.doctor.findUnique({
    where: { id: doctorId },
    include: { user: true },
  });

  if (!doctor) return;

  const email = generatePreVisitSummaryReadyEmail(patientName, `${doctor.user.firstName} ${doctor.user.lastName}`, appointmentDate);

  await queueNotification({
    userId: doctor.userId,
    type: NotificationType.PRE_VISIT_SUMMARY_READY,
    channel: NotificationChannel.EMAIL,
    subject: email.subject,
    html: email.html,
    metadata: { patientName },
  });
}

export async function sendPostVisitSummaryReady(
  patientId: string,
  doctorName: string,
  appointmentDate: Date
) {
  const patient = await prisma.patient.findUnique({
    where: { id: patientId },
    include: { user: true },
  });

  if (!patient) return;

  const email = generatePostVisitSummaryReadyEmail(
    `${patient.user.firstName} ${patient.user.lastName}`,
    doctorName,
    appointmentDate
  );

  await queueNotification({
    userId: patient.userId,
    type: NotificationType.POST_VISIT_SUMMARY_READY,
    channel: NotificationChannel.EMAIL,
    subject: email.subject,
    html: email.html,
    metadata: { doctorName },
  });
}

export async function processPendingNotifications() {
  const notifications = await prisma.notification.findMany({
    where: {
      status: { in: [NotificationStatus.PENDING, NotificationStatus.RETRYING] },
      retryCount: { lt: 3 },
    },
    take: 50,
    orderBy: { createdAt: 'asc' },
  });

  for (const notification of notifications) {
    try {
      await sendNotification(notification.id);
    } catch (error) {
      console.error(`Failed to send notification ${notification.id}:`, error);
    }
  }
}