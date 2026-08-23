import { z } from 'zod';

export const registerSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  firstName: z.string().min(1, 'First name is required').max(50),
  lastName: z.string().min(1, 'Last name is required').max(50),
  phone: z.string().optional(),
  role: z.enum(['PATIENT', 'DOCTOR', 'ADMIN']).default('PATIENT'),
});

export const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required'),
});

export const googleAuthSchema = z.object({
  code: z.string().min(1, 'Authorization code is required'),
});

export const patientProfileSchema = z.object({
  dateOfBirth: z.string().datetime().optional(),
  gender: z.string().optional(),
  address: z.string().optional(),
  emergencyContact: z.string().optional(),
  medicalHistory: z.string().optional(),
  preferences: z.record(z.unknown()).optional(),
});

export const doctorProfileSchema = z.object({
  specialization: z.string().min(1, 'Specialization is required'),
  licenseNumber: z.string().min(1, 'License number is required'),
  bio: z.string().optional(),
  consultationFee: z.number().positive('Consultation fee must be positive'),
  slotDuration: z.number().int().positive().default(30),
});

export const doctorScheduleSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Invalid time format (HH:mm)'),
  endTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Invalid time format (HH:mm)'),
  isActive: z.boolean().default(true),
});

export const doctorLeaveSchema = z.object({
  startDate: z.string().datetime(),
  endDate: z.string().datetime(),
  leaveType: z.enum(['FULL_DAY', 'HALF_DAY_MORNING', 'HALF_DAY_AFTERNOON', 'CUSTOM_HOURS']),
  reason: z.string().optional(),
});

export const bookAppointmentSchema = z.object({
  doctorId: z.string().uuid('Invalid doctor ID'),
  slotStart: z.string().datetime(),
  symptoms: z.string().min(10, 'Please describe your symptoms (at least 10 characters)'),
});

export const confirmAppointmentSchema = z.object({
  appointmentId: z.string().uuid('Invalid appointment ID'),
});

export const cancelAppointmentSchema = z.object({
  appointmentId: z.string().uuid('Invalid appointment ID'),
  reason: z.string().min(1, 'Cancellation reason is required'),
});

export const rescheduleAppointmentSchema = z.object({
  appointmentId: z.string().uuid('Invalid appointment ID'),
  newSlotStart: z.string().datetime(),
});

export const preVisitSummarySchema = z.object({
  symptoms: z.string().min(10, 'Symptoms too short'),
});

export const postVisitSummarySchema = z.object({
  notes: z.string().min(10, 'Notes too short'),
});

export const prescriptionSchema = z.object({
  appointmentId: z.string().uuid('Invalid appointment ID'),
  medications: z.array(
    z.object({
      name: z.string().min(1),
      dosage: z.string().min(1),
      frequency: z.string().min(1),
      duration: z.string().min(1),
      instructions: z.string().optional(),
    })
  ),
  followUpDate: z.string().datetime().optional(),
  followUpNotes: z.string().optional(),
});

export const paginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  sortBy: z.string().optional(),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type PatientProfileInput = z.infer<typeof patientProfileSchema>;
export type DoctorProfileInput = z.infer<typeof doctorProfileSchema>;
export type DoctorScheduleInput = z.infer<typeof doctorScheduleSchema>;
export type DoctorLeaveInput = z.infer<typeof doctorLeaveSchema>;
export type BookAppointmentInput = z.infer<typeof bookAppointmentSchema>;
export type ConfirmAppointmentInput = z.infer<typeof confirmAppointmentSchema>;
export type CancelAppointmentInput = z.infer<typeof cancelAppointmentSchema>;
export type RescheduleAppointmentInput = z.infer<typeof rescheduleAppointmentSchema>;
export type PreVisitSummaryInput = z.infer<typeof preVisitSummarySchema>;
export type PostVisitSummaryInput = z.infer<typeof postVisitSummarySchema>;
export type PrescriptionInput = z.infer<typeof prescriptionSchema>;
export type PaginationInput = z.infer<typeof paginationSchema>;