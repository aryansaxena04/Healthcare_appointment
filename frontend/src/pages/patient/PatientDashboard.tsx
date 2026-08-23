import { useAuthStore } from '@store/authStore';
import { Card, CardContent } from '@components/ui';
import { Calendar, Stethoscope, AlertCircle, CheckCircle, Clock, Users } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { appointmentApi } from '@services/api';
import { useQuery } from '@tanstack/react-query';

export function PatientDashboard() {
  const { user } = useAuthStore();

  const { data: appointmentsData } = useQuery({
    queryKey: ['my-appointments', { limit: 5 }],
    queryFn: () => appointmentApi.getMyAppointments({ limit: 5, status: 'CONFIRMED' }),
    select: (data) => data.data?.data || [],
  });

  const upcomingAppointments = appointmentsData?.filter((a: any) => new Date(a.slotStart) > new Date()) || [];
  const pastAppointments = appointmentsData?.filter((a: any) => new Date(a.slotStart) <= new Date()) || [];

  return (
    <div className="space-y-6">
      {/* Welcome header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Welcome back, {user?.firstName}!</h1>
        <p className="text-gray-600 mt-1">Here's an overview of your appointments.</p>
      </div>

      {/* Stats cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <div className="h-12 w-12 rounded-lg bg-primary-100 flex items-center justify-center">
                <Calendar className="h-6 w-6 text-primary-600" />
              </div>
              <div className="ml-4">
                <p className="text-2xl font-bold text-gray-900">{upcomingAppointments.length}</p>
                <p className="text-sm text-gray-500">Upcoming Appointments</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <div className="h-12 w-12 rounded-lg bg-success-100 flex items-center justify-center">
                <CheckCircle className="h-6 w-6 text-success-600" />
              </div>
              <div className="ml-4">
                <p className="text-2xl font-bold text-gray-900">{pastAppointments.length}</p>
                <p className="text-sm text-gray-500">Completed Visits</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <div className="h-12 w-12 rounded-lg bg-warning-100 flex items-center justify-center">
                <Stethoscope className="h-6 w-6 text-warning-600" />
              </div>
              <div className="ml-4">
                <p className="text-2xl font-bold text-gray-900">0</p>
                <p className="text-sm text-gray-500">Pending Prescriptions</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Upcoming appointments */}
      <Card>
        <CardContent className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900">Upcoming Appointments</h2>
            <a href="/appointments" className="text-sm text-primary-600 hover:text-primary-700">
              View all
            </a>
          </div>

          {upcomingAppointments.length === 0 ? (
            <div className="text-center py-8">
              <Calendar className="h-12 w-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500">No upcoming appointments</p>
              <a href="/appointments/book" className="mt-3 inline-block text-primary-600 hover:text-primary-700">
                Book an appointment
              </a>
            </div>
          ) : (
            <div className="space-y-3">
              {upcomingAppointments.slice(0, 3).map((apt: any) => (
                <div key={apt.id} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                  <div className="flex items-center gap-4">
                    <div className="h-12 w-12 rounded-lg bg-primary-100 flex items-center justify-center">
                      <Calendar className="h-6 w-6 text-primary-600" />
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">
                        Dr. {apt.doctor?.user?.firstName} {apt.doctor?.user?.lastName}
                      </p>
                      <p className="text-sm text-gray-500">{apt.doctor?.specialization}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-medium text-gray-900">
                      {format(parseISO(apt.slotStart), 'MMM d, yyyy')}
                    </p>
                    <p className="text-sm text-gray-500">
                      {format(parseISO(apt.slotStart), 'h:mm a')}
                    </p>
                    <span className="badge-success mt-1">{apt.status}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}