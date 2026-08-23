import { prisma } from '../../config/prisma';
import { AppError } from '../../utils/errors';
import { generatePreVisitSummary, generatePostVisitSummary, getPreVisitPrompt, getPostVisitPrompt } from '../llm/llm.service';
import {
  sendBookingConfirmation,
  sendAppointmentReminder,
  sendCancellationNotification,
  sendDoctorLeaveNotification,
  sendPreVisitSummaryReady,
  sendPostVisitSummaryReady,
} from '../notifications/notification.service';
import {
  createCalendarEvent,
  updateCalendarEvent,
  deleteCalendarEvent,
} from '../notifications/calendar.service';
import { holdSlot, releaseSlot, isSlotHeld } from './slot-hold.service';
import { AppointmentStatus, UrgencyLevel, Prisma } from '@prisma/client';
import { addMinutes, differenceInMinutes } from 'date-fns';

interface AvailableSlot {
  start: Date;
  end: Date;
  doctorId: string;
  doctorName: string;
  specialization: string;
}

export async function getAvailableSlots(
  doctorId: string,
  date: Date
): Promise<AvailableSlot[]> {
  const dayOfWeek = date.getDay(); // 0 = Sunday

  const doctor = await prisma.doctor.findUnique({
    where: { id: doctorId },
    include: {
      user: true,
      schedules: {
        where: { dayOfWeek, isActive: true },
      },
      leaves: {
        where: {
          startDate: { lte: date },
          endDate: { gte: date },
        },
      },
    },
  });

  if (!doctor || !doctor.isAvailable) {
    throw new AppError('Doctor not available', 404, 'DOCTOR_NOT_AVAILABLE');
  }

  // Check if doctor is on leave
  if (doctor.leaves.length > 0) {
    throw new AppError('Doctor is on leave on this date', 409, 'DOCTOR_ON_LEAVE');
  }

  const slots: AvailableSlot[] = [];

  for (const schedule of doctor.schedules) {
    const [startHour, startMin] = schedule.startTime.split(':').map(Number);
    const [endHour, endMin] = schedule.endTime.split(':').map(Number);

    let currentStart = new Date(date);
    currentStart.setHours(startHour, startMin, 0, 0);

    const scheduleEnd = new Date(date);
    scheduleEnd.setHours(endHour, endMin, 0, 0);

    while (currentStart < scheduleEnd) {
      const slotEnd = addMinutes(currentStart, doctor.slotDuration);

      if (slotEnd > scheduleEnd) break;

      // Check if slot is already booked
      const existingAppointment = await prisma.appointment.findUnique({
        where: {
          doctorId_slotStart: {
            doctorId,
            slotStart: currentStart,
          },
        },
      });

      // Check if slot is held
      const isHeld = await isSlotHeld(doctorId, currentStart);

      if (!existingAppointment && !isHeld) {
        slots.push({
          start: currentStart,
          end: slotEnd,
          doctorId,
          doctorName: `${doctor.user.firstName} ${doctor.user.lastName}`,
          specialization: doctor.specialization,
        });
      }

      currentStart = slotEnd;
    }
  }

  return slots;
}

export async function bookAppointment(
  patientId: string,
  doctorId: string,
  slotStart: Date,
  symptoms: string
) {
  // Verify patient exists
  const patient = await prisma.patient.findUnique({
    where: { id: patientId },
    include: { user: true },
  });

  if (!patient) {
    throw new AppError('Patient not found', 404, 'PATIENT_NOT_FOUND');
  }

  // Verify doctor exists and is available
  const doctor = await prisma.doctor.findUnique({
    where: { id: doctorId },
    include: { user: true },
  });

  if (!doctor || !doctor.isAvailable) {
    throw new AppError('Doctor not available', 404, 'DOCTOR_NOT_AVAILABLE');
  }

  const slotEnd = addMinutes(slotStart, doctor.slotDuration);

  // Check for doctor leave
  const leave = await prisma.doctorLeave.findFirst({
    where: {
      doctorId,
      startDate: { lte: slotStart },
      endDate: { gte: slotStart },
    },
  });

  if (leave) {
    throw new AppError('Doctor is on leave during this slot', 409, 'DOCTOR_ON_LEAVE');
  }

  // Check if slot is within doctor's schedule
  const dayOfWeek = slotStart.getDay();
  const schedule = await prisma.doctorSchedule.findFirst({
    where: {
      doctorId,
      dayOfWeek,
      isActive: true,
      startTime: { lte: slotStart.toTimeString().slice(0, 5) },
      endTime: { gt: slotStart.toTimeString().slice(0, 5) },
    },
  });

  if (!schedule) {
    throw new AppError('Slot not within doctor working hours', 400, 'INVALID_SLOT');
  }

  // Try to hold the slot
  const held = await holdSlot(doctorId, slotStart, patient.userId);
  if (!held) {
    throw new AppError('Slot is no longer available', 409, 'SLOT_UNAVAILABLE');
  }

  try {
    // Generate pre-visit summary using LLM
    let preVisitSummary: { urgencyLevel: UrgencyLevel; chiefComplaint: string; suggestedQuestions: string[] } | null = null;
    let llmError: Error | null = null;

    try {
      preVisitSummary = await generatePreVisitSummary(symptoms);
    } catch (error) {
      llmError = error as Error;
      console.error('Pre-visit summary generation failed:', error);
    }

    // Create appointment with database transaction to prevent double-booking
    const appointment = await prisma.$transaction(async (tx) => {
      // Double-check with row-level lock
      const existing = await tx.appointment.findUnique({
        where: { doctorId_slotStart: { doctorId, slotStart } },
      });

      if (existing) {
        throw new AppError('Slot already booked', 409, 'SLOT_BOOKED');
      }

      const appointment = await tx.appointment.create({
        data: {
          patientId,
          doctorId,
          slotStart,
          slotEnd,
          status: AppointmentStatus.CONFIRMED,
          symptoms,
          chiefComplaint: preVisitSummary?.chiefComplaint,
          urgencyLevel: preVisitSummary?.urgencyLevel,
        },
      });

      // Create visit summary record
      await tx.visitSummary.create({
        data: {
          appointmentId: appointment.id,
          patientId,
          doctorId,
          preVisitSummary: preVisitSummary
            ? JSON.stringify({
                urgencyLevel: preVisitSummary.urgencyLevel,
                chiefComplaint: preVisitSummary.chiefComplaint,
                suggestedQuestions: preVisitSummary.suggestedQuestions,
              })
            : null,
          preVisitPrompt: getPreVisitPrompt(symptoms),
          llmModel: preVisitSummary ? 'llama-3.1-8b-instant' : null,
        },
      });

      return appointment;
    });

    // Release the hold
    await releaseSlot(doctorId, slotStart, patient.userId);

    // Send notifications (async, don't await)
    sendBookingConfirmation(
      patientId,
      doctorId,
      slotStart,
      slotStart.toTimeString().slice(0, 5),
      appointment.id
    ).catch(console.error);

    // Notify doctor about pre-visit summary
    if (preVisitSummary) {
      sendPreVisitSummaryReady(
        doctorId,
        `${patient.user.firstName} ${patient.user.lastName}`,
        slotStart
      ).catch(console.error);
    }

    // Create calendar events
    Promise.allSettled([
      createCalendarEvent(patient.userId, {
        summary: `Appointment with Dr. ${doctor.user.firstName} ${doctor.user.lastName}`,
        description: `Appointment ID: ${appointment.id}\nSymptoms: ${symptoms}`,
        start: slotStart,
        end: slotEnd,
        attendees: [{ email: doctor.user.email, name: `Dr. ${doctor.user.firstName} ${doctor.user.lastName}` }],
      }),
      createCalendarEvent(doctor.userId, {
        summary: `Appointment with ${patient.user.firstName} ${patient.user.lastName}`,
        description: `Appointment ID: ${appointment.id}\nSymptoms: ${symptoms}`,
        start: slotStart,
        end: slotEnd,
        attendees: [{ email: patient.user.email, name: `${patient.user.firstName} ${patient.user.lastName}` }],
      }),
    ]).catch(console.error);

    return appointment;
  } catch (error) {
    // Release hold on error
    await releaseSlot(doctorId, slotStart, patient.userId);
    throw error;
  }
}

export async function cancelAppointment(
  appointmentId: string,
  userId: string,
  reason: string,
  isDoctor: boolean
) {
  const appointment = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    include: {
      patient: { include: { user: true } },
      doctor: { include: { user: true } },
    },
  });

  if (!appointment) {
    throw new AppError('Appointment not found', 404, 'APPOINTMENT_NOT_FOUND');
  }

  // Check authorization
  if (isDoctor) {
    if (appointment.doctor.userId !== userId) {
      throw new AppError('Not authorized to cancel this appointment', 403, 'FORBIDDEN');
    }
  } else {
    if (appointment.patient.userId !== userId) {
      throw new AppError('Not authorized to cancel this appointment', 403, 'FORBIDDEN');
    }
  }

  if (appointment.status === AppointmentStatus.CANCELLED) {
    throw new AppError('Appointment already cancelled', 400, 'ALREADY_CANCELLED');
  }

  if (appointment.status === AppointmentStatus.COMPLETED) {
    throw new AppError('Cannot cancel completed appointment', 400, 'APPOINTMENT_COMPLETED');
  }

  const cancelledAppointment = await prisma.appointment.update({
    where: { id: appointmentId },
    data: {
      status: AppointmentStatus.CANCELLED,
      cancellationReason: reason,
      cancelledBy: userId,
      cancelledAt: new Date(),
    },
  });

  // Send notifications
  sendCancellationNotification(
    appointment.patientId,
    appointment.doctorId,
    appointment.slotStart,
    appointment.slotStart.toTimeString().slice(0, 5),
    reason,
    isDoctor ? 'doctor' : 'patient'
  ).catch(console.error);

  // Delete calendar events
  if (appointment.googleEventId) {
    Promise.allSettled([
      deleteCalendarEvent(appointment.patient.userId, appointment.googleEventId),
      deleteCalendarEvent(appointment.doctor.userId, appointment.googleEventId),
    ]).catch(console.error);
  }

  return cancelledAppointment;
}

export async function rescheduleAppointment(
  appointmentId: string,
  userId: string,
  newSlotStart: Date,
  isDoctor: boolean
) {
  const appointment = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    include: {
      patient: { include: { user: true } },
      doctor: { include: { user: true } },
    },
  });

  if (!appointment) {
    throw new AppError('Appointment not found', 404, 'APPOINTMENT_NOT_FOUND');
  }

  // Check authorization
  if (isDoctor) {
    if (appointment.doctor.userId !== userId) {
      throw new AppError('Not authorized', 403, 'FORBIDDEN');
    }
  } else {
    if (appointment.patient.userId !== userId) {
      throw new AppError('Not authorized', 403, 'FORBIDDEN');
    }
  }

  if (appointment.status !== AppointmentStatus.CONFIRMED && appointment.status !== AppointmentStatus.PENDING) {
    throw new AppError('Cannot reschedule this appointment', 400, 'INVALID_STATUS');
  }

  const doctor = appointment.doctor;
  const newSlotEnd = addMinutes(newSlotStart, doctor.slotDuration);

  // Check new slot availability
  const leave = await prisma.doctorLeave.findFirst({
    where: {
      doctorId: doctor.id,
      startDate: { lte: newSlotStart },
      endDate: { gte: newSlotStart },
    },
  });

  if (leave) {
    throw new AppError('Doctor is on leave during new slot', 409, 'DOCTOR_ON_LEAVE');
  }

  // Hold new slot
  const patientUserId = appointment.patient.userId;
  const held = await holdSlot(doctor.id, newSlotStart, patientUserId);
  if (!held) {
    throw new AppError('New slot is no longer available', 409, 'SLOT_UNAVAILABLE');
  }

  try {
    const oldSlotStart = appointment.slotStart;
    const oldSlotEnd = appointment.slotEnd;

    // Update appointment
    const updated = await prisma.appointment.update({
      where: { id: appointmentId },
      data: {
        slotStart: newSlotStart,
        slotEnd: newSlotEnd,
      },
    });

    // Release old slot hold (if any)
    await releaseSlot(doctor.id, oldSlotStart, patientUserId);

    // Update calendar events
    if (appointment.googleEventId) {
      Promise.allSettled([
        updateCalendarEvent(appointment.patient.userId, appointment.googleEventId, {
          start: newSlotStart,
          end: newSlotEnd,
        }),
        updateCalendarEvent(appointment.doctor.userId, appointment.googleEventId, {
          start: newSlotStart,
          end: newSlotEnd,
        }),
      ]).catch(console.error);
    }

    // Send notifications for new time
    sendAppointmentReminder(
      appointment.patientId,
      doctor.id,
      newSlotStart,
      newSlotStart.toTimeString().slice(0, 5),
      appointmentId
    ).catch(console.error);

    return updated;
  } catch (error) {
    await releaseSlot(doctor.id, newSlotStart, patientUserId);
    throw error;
  }
}

export async function getAppointmentById(appointmentId: string) {
  const appointment = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    include: {
      patient: { include: { user: true } },
      doctor: { include: { user: true } },
      summary: true,
      prescription: true,
    },
  });

  if (!appointment) {
    throw new AppError('Appointment not found', 404, 'APPOINTMENT_NOT_FOUND');
  }

  return appointment;
}

export async function getPatientAppointments(
  patientId: string,
  status?: AppointmentStatus,
  page = 1,
  limit = 20
) {
  const where: Prisma.AppointmentWhereInput = { patientId };
  if (status) where.status = status;

  const [appointments, total] = await Promise.all([
    prisma.appointment.findMany({
      where,
      include: {
        doctor: { include: { user: true } },
        summary: true,
      },
      orderBy: { slotStart: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.appointment.count({ where }),
  ]);

  return { appointments, total, page, limit, totalPages: Math.ceil(total / limit) };
}

export async function getDoctorAppointments(
  doctorId: string,
  status?: AppointmentStatus,
  page = 1,
  limit = 20
) {
  const where: Prisma.AppointmentWhereInput = { doctorId };
  if (status) where.status = status;

  const [appointments, total] = await Promise.all([
    prisma.appointment.findMany({
      where,
      include: {
        patient: { include: { user: true } },
        summary: true,
      },
      orderBy: { slotStart: 'asc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.appointment.count({ where }),
  ]);

  return { appointments, total, page, limit, totalPages: Math.ceil(total / limit) };
}

export async function completeAppointment(
  appointmentId: string,
  doctorId: string,
  notes: string
) {
  const appointment = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    include: {
      patient: { include: { user: true } },
      doctor: { include: { user: true } },
    },
  });

  if (!appointment) {
    throw new AppError('Appointment not found', 404, 'APPOINTMENT_NOT_FOUND');
  }

  if (appointment.doctorId !== doctorId) {
    throw new AppError('Not authorized', 403, 'FORBIDDEN');
  }

  if (appointment.status === AppointmentStatus.COMPLETED) {
    throw new AppError('Appointment already completed', 400, 'ALREADY_COMPLETED');
  }

  // Generate post-visit summary
  let postVisitSummary: { patientFriendlySummary: string; medicationSchedule: any[]; followUpSteps: string[] } | null = null;
  try {
    postVisitSummary = await generatePostVisitSummary(notes);
  } catch (error) {
    console.error('Post-visit summary generation failed:', error);
  }

  const updated = await prisma.appointment.update({
    where: { id: appointmentId },
    data: {
      status: AppointmentStatus.COMPLETED,
    },
  });

  // Update visit summary
  await prisma.visitSummary.update({
    where: { appointmentId },
    data: {
      postVisitSummary: postVisitSummary
        ? JSON.stringify({
            patientFriendlySummary: postVisitSummary.patientFriendlySummary,
            medicationSchedule: postVisitSummary.medicationSchedule,
            followUpSteps: postVisitSummary.followUpSteps,
          })
        : null,
    },
  });

  // Send post-visit summary notification to patient
  sendPostVisitSummaryReady(
    appointment.patientId,
    `${appointment.doctor.user.firstName} ${appointment.doctor.user.lastName}`,
    appointment.slotStart
  ).catch(console.error);

  return updated;
}