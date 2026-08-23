import { prisma } from '../../config/prisma';
import { AppError } from '../../utils/errors';
import { sendMedicationReminder } from '../notifications/notification.service';
import { AppointmentStatus } from '@prisma/client';

interface Medication {
  name: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions?: string;
}

export async function createPrescription(data: {
  appointmentId: string;
  medications: Medication[];
  followUpDate?: Date;
  followUpNotes?: string;
}) {
  const appointment = await prisma.appointment.findUnique({
    where: { id: data.appointmentId },
    include: { patient: true, doctor: true },
  });

  if (!appointment) {
    throw new AppError('Appointment not found', 404, 'APPOINTMENT_NOT_FOUND');
  }

  if (appointment.status !== AppointmentStatus.COMPLETED) {
    throw new AppError('Can only create prescription for completed appointments', 400, 'INVALID_STATUS');
  }

  const existing = await prisma.prescription.findUnique({ where: { appointmentId: data.appointmentId } });
  if (existing) {
    throw new AppError('Prescription already exists for this appointment', 409, 'PRESCRIPTION_EXISTS');
  }

  const prescription = await prisma.prescription.create({
    data: {
      appointmentId: data.appointmentId,
      patientId: appointment.patientId,
      doctorId: appointment.doctorId,
      medications: data.medications as any,
      followUpDate: data.followUpDate,
      followUpNotes: data.followUpNotes,
    },
  });

  // Schedule medication reminders
  scheduleMedicationReminders(prescription.id, appointment.patientId, data.medications).catch(console.error);

  return prescription;
}

export async function getPrescriptionByAppointment(appointmentId: string) {
  return prisma.prescription.findUnique({
    where: { appointmentId },
    include: { patient: { include: { user: true } }, doctor: { include: { user: true } } },
  });
}

export async function getPatientPrescriptions(patientId: string, page = 1, limit = 20) {
  const [prescriptions, total] = await Promise.all([
    prisma.prescription.findMany({
      where: { patientId },
      include: { doctor: { include: { user: true } }, appointment: true },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.prescription.count({ where: { patientId } }),
  ]);

  return { prescriptions, total, page, limit, totalPages: Math.ceil(total / limit) };
}

async function scheduleMedicationReminders(
  prescriptionId: string,
  patientId: string,
  medications: Medication[]
) {
  for (const med of medications) {
    // Parse frequency to determine reminder times
    const times = parseFrequency(med.frequency);
    if (times.length === 0) continue;

    // For each dose time, schedule reminders for the duration
    const durationDays = parseDuration(med.duration);
    const startDate = new Date();

    for (let day = 0; day < durationDays; day++) {
      for (const time of times) {
        const reminderDate = new Date(startDate);
        reminderDate.setDate(reminderDate.getDate() + day);
        const [hours, minutes] = time.split(':').map(Number);
        reminderDate.setHours(hours, minutes, 0, 0);

        // Only schedule future reminders
        if (reminderDate > new Date()) {
          await prisma.notification.create({
            data: {
              userId: (await prisma.patient.findUnique({ where: { id: patientId }, select: { userId: true } }))!.userId,
              type: 'MEDICATION_REMINDER',
              channel: 'EMAIL',
              status: 'PENDING',
              subject: `Medication Reminder: ${med.name}`,
              content: `Time to take ${med.name} (${med.dosage})`,
              metadata: {
                prescriptionId,
                medicationName: med.name,
                dosage: med.dosage,
                frequency: med.frequency,
                scheduledFor: reminderDate.toISOString(),
              },
            },
          });
        }
      }
    }
  }
}

function parseFrequency(frequency: string): string[] {
  // Parse common frequency formats: "twice daily", "every 8 hours", "morning and evening", "3 times a day"
  const freq = frequency.toLowerCase();

  if (freq.includes('once') || freq.includes('1 time') || freq.includes('daily') && !freq.includes('twice')) {
    return ['09:00'];
  }
  if (freq.includes('twice') || freq.includes('2 time') || freq.includes('morning and evening') || freq.includes('bid')) {
    return ['09:00', '21:00'];
  }
  if (freq.includes('3 time') || freq.includes('three') || freq.includes('tid')) {
    return ['09:00', '14:00', '21:00'];
  }
  if (freq.includes('4 time') || freq.includes('four') || freq.includes('qid')) {
    return ['08:00', '12:00', '16:00', '20:00'];
  }
  if (freq.includes('every')) {
    const match = freq.match(/every\s+(\d+)\s*hours?/);
    if (match) {
      const interval = parseInt(match[1], 10);
      const times: string[] = [];
      for (let h = 0; h < 24; h += interval) {
        times.push(`${h.toString().padStart(2, '0')}:00`);
      }
      return times;
    }
  }

  // Default to twice daily
  return ['09:00', '21:00'];
}

function parseDuration(duration: string): number {
  const dur = duration.toLowerCase();
  if (dur.includes('day')) {
    const match = dur.match(/(\d+)\s*days?/);
    return match ? parseInt(match[1], 10) : 7;
  }
  if (dur.includes('week')) {
    const match = dur.match(/(\d+)\s*weeks?/);
    return match ? parseInt(match[1], 10) * 7 : 7;
  }
  if (dur.includes('month')) {
    const match = dur.match(/(\d+)\s*months?/);
    return match ? parseInt(match[1], 10) * 30 : 30;
  }
  return 7; // Default 7 days
}

export async function sendPendingMedicationReminders() {
  const now = new Date();
  const notifications = await prisma.notification.findMany({
    where: {
      type: 'MEDICATION_REMINDER',
      status: 'PENDING',
      metadata: {
        path: ['scheduledFor'],
        lte: now.toISOString(),
      },
    },
    take: 100,
  });

  for (const notification of notifications) {
    try {
      await prisma.notification.update({
        where: { id: notification.id },
        data: { status: 'RETRYING' },
      });

      const meta = notification.metadata as Record<string, unknown>;
      await sendMedicationReminder(
        (await prisma.patient.findFirst({ where: { userId: notification.userId }, select: { id: true } }))!.id,
        meta.medicationName as string,
        meta.dosage as string,
        meta.frequency as string,
      );

      await prisma.notification.update({
        where: { id: notification.id },
        data: { status: 'SENT', sentAt: new Date() },
      });
    } catch (error) {
      console.error(`Failed to send medication reminder ${notification.id}:`, error);
      await prisma.notification.update({
        where: { id: notification.id },
        data: { status: 'FAILED', errorMessage: String(error) },
      });
    }
  }
}