import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, Badge, Button, Alert } from '@components/ui';
import { Calendar, Clock, Stethoscope, Users, ClipboardList, AlertCircle, CheckCircle, XCircle, Plus, FileText, TrendingUp } from 'lucide-react';
import { format, parseISO, startOfDay, endOfDay } from 'date-fns';
import { doctorApi } from '@services/api';
import { useNavigate } from 'react-router-dom';
import { Appointment, AppointmentStatus } from '@types';

const statusConfig: Record<AppointmentStatus, { label: string; variant: Badge['variant'] }> = {
  CONFIRMED: { label: 'Confirmed', variant: 'success' },
  PENDING: { label: 'Pending', variant: 'warning' },
  COMPLETED: { label: 'Completed', variant: 'primary' },
  CANCELLED: { label: 'Cancelled', variant: 'danger' },
  NO_SHOW: { label: 'No Show', variant: 'danger' },
};

export function DoctorDashboard() {
  const navigate = useNavigate();
  const { data: dashboardData } = useQuery({
    queryKey: ['doctor-dashboard'],
    queryFn: () => doctorApi.getDashboard(),
    select: (data) => data.data,
  });

  const today = dashboardData?.todayAppointments || [];
  const upcoming = dashboardData?.upcomingAppointments || [];
  const pendingSummaries = dashboardData?.pendingSummaries || [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Doctor Dashboard</h1>
          <p className="text-gray-600 mt-1">Overview of your appointments and tasks</p>
        </div>
        <Button asChild>
          <a href="/doctor/profile">
            <Plus className="h-4 w-4 mr-2" />
            Complete Profile
          </a>
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <div className="h-12 w-12 rounded-lg bg-primary-100 flex items-center justify-center">
                <Calendar className="h-6 w-6 text-primary-600" />
              </div>
              <div className="ml-4">
                <p className="text-2xl font-bold text-gray-900">{today.length}</p>
                <p className="text-sm text-gray-500">Today's Appointments</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <div className="h-12 w-12 rounded-lg bg-success-100 flex items-center justify-center">
                <ClipboardList className="h-6 w-6 text-success-600" />
              </div>
              <div className="ml-4">
                <p className="text-2xl font-bold text-gray-900">{upcoming.length}</p>
                <p className="text-sm text-gray-500">Upcoming Appointments</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <div className="h-12 w-12 rounded-lg bg-warning-100 flex items-center justify-center">
                <FileText className="h-6 w-6 text-warning-600" />
              </div>
              <div className="ml-4">
                <p className="text-2xl font-bold text-gray-900">{pendingSummaries.length}</p>
                <p className="text-sm text-gray-500">Pending Summaries</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <div className="h-12 w-12 rounded-lg bg-purple-100 flex items-center justify-center">
                <Users className="h-6 w-6 text-purple-600" />
              </div>
              <div className="ml-4">
                <p className="text-2xl font-bold text-gray-900">{dashboardData?.totalPatients || 0}</p>
                <p className="text-sm text-gray-500">Total Patients</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Today's appointments */}
      <Card>
        <CardHeader className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Today's Appointments</h2>
          <Button variant="outline" size="sm" asChild>
            <a href="/doctor/appointments">View All</a>
          </Button>
        </CardHeader>
        <CardContent>
          {today.length === 0 ? (
            <Alert variant="info">No appointments scheduled for today.</Alert>
          ) : (
            <div className="space-y-3">
              {today.map((apt: Appointment) => (
                <div key={apt.id} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                  <div className="flex items-center gap-4">
                    <div className="h-12 w-12 rounded-lg bg-primary-100 flex items-center justify-center">
                      <Stethoscope className="h-6 w-6 text-primary-600" />
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">
                        {apt.patient?.user?.firstName} {apt.patient?.user?.lastName}
                      </p>
                      <p className="text-sm text-gray-500">
                        {format(parseISO(apt.slotStart), 'h:mm a')} - {format(parseISO(apt.slotEnd), 'h:mm a')}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={statusConfig[apt.status].variant}>{statusConfig[apt.status].label}</Badge>
                    <Button size="sm" variant="outline" asChild>
                      <a href={`/doctor/appointments/${apt.id}`}>View</a>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Pending summaries */}
      {pendingSummaries.length > 0 && (
        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <FileText className="h-5 w-5 text-warning-600" />
              Pending Post-Visit Summaries
            </h2>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {pendingSummaries.slice(0, 5).map((item: any) => (
                <div key={item.appointment.id} className="flex items-center justify-between p-4 bg-warning-50 rounded-lg border border-warning-200">
                  <div className="flex items-center gap-4">
                    <div className="h-10 w-10 rounded-lg bg-warning-100 flex items-center justify-center">
                      <FileText className="h-5 w-5 text-warning-600" />
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">
                        {item.appointment.patient?.user?.firstName} {item.appointment.patient?.user?.lastName}
                      </p>
                      <p className="text-sm text-gray-500">
                        {format(parseISO(item.appointment.slotStart), 'MMM d, yyyy')}
                      </p>
                    </div>
                  </div>
                  <Button size="sm" asChild>
                    <a href={`/doctor/appointments/${item.appointment.id}`}>Complete Summary</a>
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}