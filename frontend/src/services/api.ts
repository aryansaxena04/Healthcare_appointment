import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { ApiResponse, AuthTokens } from '@types';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
});

let accessToken: string | null = null;
let refreshPromise: Promise<string> | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      if (!refreshPromise) {
        refreshPromise = refreshAccessToken().finally(() => {
          refreshPromise = null;
        });
      }

      try {
        const newToken = await refreshPromise;
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return api(originalRequest);
      } catch {
        // Refresh failed, redirect to login
        if (window.location.pathname !== '/login') {
          window.location.href = '/login';
        }
        return Promise.reject(error);
      }
    }

    return Promise.reject(error);
  }
);

async function refreshAccessToken(): Promise<string> {
  const response = await axios.post<ApiResponse<{ accessToken: string }>>(
    `${API_BASE_URL}/auth/refresh`,
    {},
    { withCredentials: true }
  );
  const newToken = response.data.data?.accessToken;
  if (!newToken) throw new Error('No access token in response');
  setAccessToken(newToken);
  return newToken;
}

export const authApi = {
  register: (data: RegisterData) =>
    api.post<ApiResponse<{ user: User; accessToken: string }>>('/auth/register', data),
  login: (data: LoginCredentials) =>
    api.post<ApiResponse<{ user: User; accessToken: string }>>('/auth/login', data),
  logout: () => api.post<ApiResponse>('/auth/logout'),
  refresh: () => api.post<ApiResponse<{ accessToken: string }>>('/auth/refresh'),
  getMe: () => api.get<ApiResponse<{ user: User }>>('/auth/me'),
  updateProfile: (data: Partial<User>) => api.patch<ApiResponse<{ user: User }>>('/auth/profile', data),
  updatePatientProfile: (data: Partial<Patient>) => api.patch<ApiResponse<{ profile: Patient }>>('/auth/patient/profile', data),
  changePassword: (data: { currentPassword: string; newPassword: string }) =>
    api.post<ApiResponse>('/auth/password', data),
  getGoogleAuthUrl: (state?: string) => api.get<ApiResponse<{ url: string }>>('/auth/google/url', { params: { state } }),
  googleCallback: (code: string) => api.post<ApiResponse>('/auth/google/callback', { code }),
};

export const appointmentApi = {
  getAvailableSlots: (doctorId: string, date: string) =>
    api.get<ApiResponse<{ slots: AvailableSlot[] }>>('/appointments/slots', { params: { doctorId, date } }),
  book: (data: { doctorId: string; slotStart: string; symptoms: string }) =>
    api.post<ApiResponse<{ appointment: Appointment }>>('/appointments', data),
  getMyAppointments: (params?: { page?: number; limit?: number; status?: string }) =>
    api.get<ApiResponse<PaginatedResponse<Appointment>>>('/appointments', { params }),
  getById: (id: string) => api.get<ApiResponse<{ appointment: Appointment }>>(`/appointments/${id}`),
  cancel: (data: { appointmentId: string; reason: string }) =>
    api.post<ApiResponse>('/appointments/cancel', data),
  reschedule: (data: { appointmentId: string; newSlotStart: string }) =>
    api.post<ApiResponse<{ appointment: Appointment }>>('/appointments/reschedule', data),
  getDoctorAppointments: (params?: { page?: number; limit?: number; status?: string }) =>
    api.get<ApiResponse<PaginatedResponse<Appointment>>>('/appointments/doctor/list', { params }),
  complete: (id: string, notes: string) => api.post<ApiResponse<{ appointment: Appointment }>>(`/appointments/${id}/complete`, { notes }),
};

export const doctorApi = {
  createProfile: (data: { specialization: string; licenseNumber: string; bio?: string; consultationFee: number; slotDuration?: number }) =>
    api.post<ApiResponse<{ profile: Doctor }>>('/doctors/profile', data),
  getMyProfile: () => api.get<ApiResponse<{ doctor: Doctor }>>('/doctors/profile/me'),
  updateProfile: (data: Partial<Doctor>) => api.patch<ApiResponse<{ profile: Doctor }>>('/doctors/profile/me', data),
  search: (specialization: string, params?: { page?: number; limit?: number }) =>
    api.get<ApiResponse<PaginatedResponse<Doctor>>>('/doctors/search', { params: { specialization, ...params } }),
  getById: (id: string) => api.get<ApiResponse<{ doctor: Doctor }>>(`/doctors/${id}`),
  // Schedules
  addSchedule: (data: { dayOfWeek: number; startTime: string; endTime: string }) =>
    api.post<ApiResponse<{ schedule: DoctorSchedule }>>('/doctors/schedule', data),
  getSchedules: () => api.get<ApiResponse<{ schedules: DoctorSchedule[] }>>('/doctors/schedule'),
  updateSchedule: (id: string, data: { startTime?: string; endTime?: string; isActive?: boolean }) =>
    api.patch<ApiResponse<{ schedule: DoctorSchedule }>>(`/doctors/schedule/${id}`, data),
  deleteSchedule: (id: string) => api.delete<ApiResponse>(`/doctors/schedule/${id}`),
  // Leaves
  addLeave: (data: { startDate: string; endDate: string; leaveType: string; reason?: string }) =>
    api.post<ApiResponse<{ leave: DoctorLeave }>>('/doctors/leave', data),
  getLeaves: () => api.get<ApiResponse<{ leaves: DoctorLeave[] }>>('/doctors/leave'),
  deleteLeave: (id: string) => api.delete<ApiResponse>(`/doctors/leave/${id}`),
  // Dashboard
  getDashboard: () => api.get<ApiResponse<any>>('/doctors/dashboard'),
  // Admin
  getAll: (params?: { page?: number; limit?: number; specialization?: string }) =>
    api.get<ApiResponse<PaginatedResponse<Doctor>>>('/doctors', { params }),
  updateAvailability: (doctorId: string, isAvailable: boolean) =>
    api.patch<ApiResponse<{ profile: Doctor }>>(`/doctors/${doctorId}/availability`, { isAvailable }),
};

export const prescriptionApi = {
  create: (data: { appointmentId: string; medications: Medication[]; followUpDate?: string; followUpNotes?: string }) =>
    api.post<ApiResponse<{ prescription: Prescription }>>('/prescriptions', data),
  getByAppointment: (appointmentId: string) => api.get<ApiResponse<{ prescription: Prescription }>>(`/prescriptions/appointment/${appointmentId}`),
  getMyPrescriptions: (params?: { page?: number; limit?: number }) =>
    api.get<ApiResponse<PaginatedResponse<Prescription>>>('/prescriptions', { params }),
};

export default api;