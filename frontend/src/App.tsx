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

export function App() {
  return (
    <Routes>
      {/* Public routes */}
      <Route path="/login" element={<PublicRoute><LoginPage /></PublicRoute>} />
      <Route path="/register" element={<PublicRoute><RegisterPage /></PublicRoute>} />

      {/* Protected routes */}
      <Route
        path="/*"
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        {/* Patient routes */}
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<PatientDashboard />} />
        <Route path="/appointments" element={<PatientAppointments />} />
        <Route path="/appointments/book" element={<BookAppointment />} />
        <Route path="/appointments/:id" element={<AppointmentDetail />} />

        {/* Doctor routes */}
        <Route
          path="/doctor/*"
          element={<ProtectedRoute allowedRoles={['DOCTOR', 'ADMIN']><Layout /></ProtectedRoute>}
        >
          <Route path="dashboard" element={<DoctorDashboard />} />
          <Route path="appointments" element={<DoctorAppointments />} />
          <Route path="appointments/:id" element={<DoctorAppointmentDetail />} />
          <Route path="profile" element={<DoctorProfile />} />
          <Route path="schedule" element={<DoctorSchedule />} />
          <Route path="leave" element={<DoctorLeave />} />
        </Route>

        {/* Admin routes */}
        <Route
          path="/admin/*"
          element={<ProtectedRoute allowedRoles={['ADMIN']><Layout /></ProtectedRoute>}
        >
          <Route path="dashboard" element={<AdminDashboard />} />
          <Route path="doctors" element={<AdminDoctors />} />
        </Route>
      </Route>
    </Routes>
  );
}