import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from '@store/authStore';
import { Layout } from '@components/Layout';
import { LoginPage } from '@pages/auth/LoginPage';
import { RegisterPage } from '@pages/auth/RegisterPage';
import { PatientDashboard } from '@pages/patient/PatientDashboard';
import { PatientAppointments } from '@pages/patient/PatientAppointments';
import { BookAppointment } from '@pages/patient/BookAppointment';
import { AppointmentDetail } from '@pages/patient/AppointmentDetail';
import { DoctorDashboard } from '@pages/doctor/DoctorDashboard';
import { DoctorAppointments } from '@pages/doctor/DoctorAppointments';
import { DoctorProfile } from '@pages/doctor/DoctorProfile';
import { DoctorSchedule } from '@pages/doctor/DoctorSchedule';
import { DoctorLeave } from '@pages/doctor/DoctorLeave';
import { AppointmentDetail as DoctorAppointmentDetail } from '@pages/doctor/AppointmentDetail';
import { AdminDashboard } from '@pages/admin/AdminDashboard';
import { AdminDoctors } from '@pages/admin/AdminDoctors';
import { LoadingSpinner } from '@components/ui/LoadingSpinner';
import { Role } from '@types';

function ProtectedRoute({ children, allowedRoles }: { children: React.ReactNode; allowedRoles?: Role[] }) {
  const { isAuthenticated, user, isLoading } = useAuthStore();

  if (isLoading) {
    return <LoadingSpinner fullScreen />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && user && !allowedRoles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuthStore();

  if (isLoading) {
    return <LoadingSpinner fullScreen />;
  }

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}

function PatientLayout() {
  return (
    <ProtectedRoute>
      <Layout />
    </ProtectedRoute>
  );
}

function DoctorLayout() {
  return (
    <ProtectedRoute allowedRoles={['DOCTOR', 'ADMIN']}>
      <Layout />
    </ProtectedRoute>
  );
}

function AdminLayout() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN']}>
      <Layout />
    </ProtectedRoute>
  );
}

export function App() {
  return (
    <Routes>
      {/* Public routes */}
      <Route path="/login" element={<PublicRoute><LoginPage /></PublicRoute>} />
      <Route path="/register" element={<PublicRoute><RegisterPage /></PublicRoute>} />

      {/* Patient routes */}
      <Route element={<PatientLayout />}>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<PatientDashboard />} />
        <Route path="/appointments" element={<PatientAppointments />} />
        <Route path="/appointments/book" element={<BookAppointment />} />
        <Route path="/appointments/:id" element={<AppointmentDetail />} />
      </Route>

      {/* Doctor routes */}
      <Route element={<DoctorLayout />}>
        <Route path="/doctor/dashboard" element={<DoctorDashboard />} />
        <Route path="/doctor/appointments" element={<DoctorAppointments />} />
        <Route path="/doctor/appointments/:id" element={<DoctorAppointmentDetail />} />
        <Route path="/doctor/profile" element={<DoctorProfile />} />
        <Route path="/doctor/schedule" element={<DoctorSchedule />} />
        <Route path="/doctor/leave" element={<DoctorLeave />} />
      </Route>

      {/* Admin routes */}
      <Route element={<AdminLayout />}>
        <Route path="/admin/dashboard" element={<AdminDashboard />} />
        <Route path="/admin/doctors" element={<AdminDoctors />} />
      </Route>
    </Routes>
  );
}