import { prisma } from '../../config/prisma';
import { AppError } from '../../utils/errors';
import {
  sendDoctorLeaveNotification,
  sendAppointmentReminder,
} from '../notifications/notification.service';
import { deleteCalendarEvent } from '../notifications/calendar.service';
import { AppointmentStatus } from '@prisma/client';

export async function createDoctorProfile(userId: string, data: {
  specialization: string;
  licenseNumber: string;
  bio?: string;
  consultationFee: number;
  slotDuration?: number;
}) {
  const existing = await prisma.doctor.findUnique({ where: { userId } });
  if (existing) {
    throw new AppError('Doctor profile already exists', 409, 'PROFILE_EXISTS');
  }

  const licenseExists = await prisma.doctor.findUnique({ where: { licenseNumber: data.licenseNumber } });
  if (licenseExists) {
    throw new AppError('License number already registered', 409, 'LICENSE_EXISTS');
  }

  return prisma.doctor.create({
    data: {
      userId,
      specialization: data.specialization,
      licenseNumber: data.licenseNumber,
      bio: data.bio,
      consultationFee: data.consultationFee,
      slotDuration: data.slotDuration || 30,
    },
  });
}

export async function updateDoctorProfile(doctorId: string, data: {
  specialization?: string;
  bio?: string;
  consultationFee?: number;
  slotDuration?: number;
  isAvailable?: boolean;
}) {
  return prisma.doctor.update({
    where: { id: doctorId },
    data,
  });
}

export async function getDoctorById(doctorId: string) {
  const doctor = await prisma.doctor.findUnique({
    where: { id: doctorId },
    include: {
      user: true,
      schedules: { where: { isActive: true }, orderBy: { dayOfWeek: 'asc' } },
      leaves: { where: { endDate: { gte: new Date() } }, orderBy: { startDate: 'asc' } },
    },
  });

  if (!doctor) {
    throw new AppError('Doctor not found', 404, 'DOCTOR_NOT_FOUND');
  }

  return doctor;
}

export async function getDoctorsBySpecialization(specialization: string, page = 1, limit = 20) {
  const where = {
    specialization: { contains: specialization, mode: 'insensitive' as const },
    isAvailable: true,
  };

  const [doctors, total] = await Promise.all([
    prisma.doctor.findMany({
      where,
      include: { user: true },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.doctor.count({ where }),
  ]);

  return { doctors, total, page, limit, totalPages: Math.ceil(total / limit) };
}

export async function addDoctorSchedule(doctorId: string, data: {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}) {
  // Validate time format
  const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;
  if (!timeRegex.test(data.startTime) || !timeRegex.test(data.endTime)) {
    throw new AppError('Invalid time format. Use HH:mm', 400, 'INVALID_TIME_FORMAT');
  }

  if (data.startTime >= data.endTime) {
    throw new AppError('Start time must be before end time', 400, 'INVALID_TIME_RANGE');
  }

  return prisma.doctorSchedule.create({
    data: {
      doctorId,
      dayOfWeek: data.dayOfWeek,
      startTime: data.startTime,
      endTime: data.endTime,
    },
  });
}

export async function updateDoctorSchedule(scheduleId: string, doctorId: string, data: {
  startTime?: string;
  endTime?: string;
  isActive?: boolean;
}) {
  const schedule = await prisma.doctorSchedule.findUnique({ where: { id: scheduleId } });
  if (!schedule || schedule.doctorId !== doctorId) {
    throw new AppError('Schedule not found', 404, 'SCHEDULE_NOT_FOUND');
  }

  if (data.startTime && data.endTime && data.startTime >= data.endTime) {
    throw new AppError('Start time must be before end time', 400, 'INVALID_TIME_RANGE');
  }

  return prisma.doctorSchedule.update({
    where: { id: scheduleId },
    data,
  });
}

export async function deleteDoctorSchedule(scheduleId: string, doctorId: string) {
  const schedule = await prisma.doctorSchedule.findUnique({ where: { id: scheduleId } });
  if (!schedule || schedule.doctorId !== doctorId) {
    throw new AppError('Schedule not found', 404, 'SCHEDULE_NOT_FOUND');
  }

  return prisma.doctorSchedule.delete({ where: { id: scheduleId } });
}

export async function addDoctorLeave(doctorId: string, data: {
  startDate: Date;
  endDate: Date;
  leaveType: 'FULL_DAY' | 'HALF_DAY_MORNING' | 'HALF_DAY_AFTERNOON' | 'CUSTOM_HOURS';
  reason?: string;
}) {
  if (data.startDate > data.endDate) {
    throw new AppError('Start date must be before end date', 400, 'INVALID_DATE_RANGE');
  }

  const leave = await prisma.doctorLeave.create({
    data: {
      doctorId,
      startDate: data.startDate,
      endDate: data.endDate,
      leaveType: data.leaveType,
      reason: data.reason,
    },
  });

  // Find affected appointments and notify patients
  const affectedAppointments = await prisma.appointment.findMany({
    where: {
      doctorId,
      slotStart: { gte: data.startDate, lte: data.endDate },
      status: { in: [AppointmentStatus.CONFIRMED, AppointmentStatus.PENDING] },
    },
    include: { patient: { include: { user: true } }, doctor: { include: { user: true } } },
  });

  for (const appointment of affectedAppointments) {
    // Cancel appointment
    await prisma.appointment.update({
      where: { id: appointment.id },
      data: {
        status: AppointmentStatus.CANCELLED,
        cancellationReason: `Doctor on leave: ${data.reason || 'Unavailable'}`,
        cancelledBy: doctorId,
        cancelledAt: new Date(),
      },
    });

    // Notify patient
    sendDoctorLeaveNotification(
      appointment.patientId,
      doctorId,
      appointment.slotStart,
      appointment.slotStart.toTimeString().slice(0, 5),
      data.reason || 'Doctor unavailable'
    ).catch(console.error);

    // Delete calendar event
    if (appointment.googleEventId) {
      deleteCalendarEvent(appointment.patient.userId, appointment.googleEventId).catch(console.error);
      deleteCalendarEvent(appointment.doctor.userId, appointment.googleEventId).catch(console.error);
    }
  }

  return leave;
}

export async function deleteDoctorLeave(leaveId: string, doctorId: string) {
  const leave = await prisma.doctorLeave.findUnique({ where: { id: leaveId } });
  if (!leave || leave.doctorId !== doctorId) {
    throw new AppError('Leave not found', 404, 'LEAVE_NOT_FOUND');
  }

  return prisma.doctorLeave.delete({ where: { id: leaveId } });
}

export async function getDoctorDashboard(doctorId: string) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const [todayAppointments, upcomingAppointments, pendingSummaries, totalPatients] = await Promise.all([
    prisma.appointment.findMany({
      where: {
        doctorId,
        slotStart: { gte: today, lt: tomorrow },
        status: { in: [AppointmentStatus.CONFIRMED, AppointmentStatus.PENDING] },
      },
      include: { patient: { include: { user: true } }, summary: true },
      orderBy: { slotStart: 'asc' },
    }),
    prisma.appointment.findMany({
      where: {
        doctorId,
        slotStart: { gte: tomorrow },
        status: { in: [AppointmentStatus.CONFIRMED, AppointmentStatus.PENDING] },
      },
      include: { patient: { include: { user: true } } },
      orderBy: { slotStart: 'asc' },
      take: 10,
    }),
    prisma.visitSummary.findMany({
      where: {
        doctorId,
        postVisitSummary: null,
        appointment: { status: AppointmentStatus.COMPLETED },
      },
      include: { appointment: { include: { patient: { include: { user: true } } } } },
      take: 10,
    }),
    prisma.appointment.groupBy({
      by: ['patientId'],
      where: { doctorId, status: AppointmentStatus.COMPLETED },
      _count: true,
    }),
  ]);

  return {
    todayAppointments,
    upcomingAppointments,
    pendingSummaries,
    totalPatients: totalPatients.length,
  };
}