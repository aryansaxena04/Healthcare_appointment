export type Role = 'PATIENT' | 'DOCTOR' | 'ADMIN';

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  avatarUrl?: string;
  role: Role;
  isActive: boolean;
  emailVerified: boolean;
  patient?: Patient;
  doctor?: Doctor;
  createdAt: string;
  updatedAt: string;
}

export interface Patient {
  id: string;
  userId: string;
  dateOfBirth?: string;
  gender?: string;
  address?: string;
  emergencyContact?: string;
  medicalHistory?: string;
  preferences?: Record<string, unknown>;
}

export interface Doctor {
  id: string;
  userId: string;
  specialization: string;
  licenseNumber: string;
  bio?: string;
  consultationFee: number;
  slotDuration: number;
  isAvailable: boolean;
  schedules?: DoctorSchedule[];
  leaves?: DoctorLeave[];
}

export interface DoctorSchedule {
  id: string;
  doctorId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  isActive: boolean;
}

export interface DoctorLeave {
  id: string;
  doctorId: string;
  startDate: string;
  endDate: string;
  leaveType: 'FULL_DAY' | 'HALF_DAY_MORNING' | 'HALF_DAY_AFTERNOON' | 'CUSTOM_HOURS';
  reason?: string;
}

export interface Appointment {
  id: string;
  patientId: string;
  doctorId: string;
  slotStart: string;
  slotEnd: string;
  status: 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';
  symptoms?: string;
  chiefComplaint?: string;
  urgencyLevel?: 'LOW' | 'MEDIUM' | 'HIGH';
  cancellationReason?: string;
  googleEventId?: string;
  patient?: Patient & { user: User };
  doctor?: Doctor & { user: User };
  summary?: VisitSummary;
  prescription?: Prescription;
  createdAt: string;
  updatedAt: string;
}

export interface VisitSummary {
  id: string;
  appointmentId: string;
  preVisitSummary?: string;
  postVisitSummary?: string;
}

export interface Prescription {
  id: string;
  appointmentId: string;
  medications: Medication[];
  followUpDate?: string;
  followUpNotes?: string;
}

export interface Medication {
  name: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions?: string;
}

export interface AvailableSlot {
  start: string;
  end: string;
  doctorId: string;
  doctorName: string;
  specialization: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterData {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone?: string;
  role?: Role;
}