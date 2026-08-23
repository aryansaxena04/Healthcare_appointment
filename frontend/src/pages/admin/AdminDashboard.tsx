import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, Badge, Button, Alert } from '@components/ui';
import { Users, Stethoscope, Calendar, ClipboardList, TrendingUp, Shield } from 'lucide-react';
import { doctorApi, appointmentApi } from '@services/api';
import { format } from 'date-fns';

export function AdminDashboard() {
  const { data: doctorsData } = useQuery({
    queryKey: ['admin-doctors'],
    queryFn: () => doctorApi.getAll({ limit: 100 }),
    select: (data) => data.data?.data || [],
  });

  const { data: appointmentsData } = useQuery({
    queryKey: ['admin-appointments'],
    queryFn: () => appointmentApi.getMyAppointments({ limit: 100 }),
    select: (data) => data.data?.data || [],
  });

  const totalDoctors = doctorsData?.length || 0;
  const activeDoctors = doctorsData?.filter((d: any) => d.isAvailable).length || 0;
  const totalAppointments = appointmentsData?.length || 0;
  const todayAppointments = appointmentsData?.filter((a: any) => 
    new Date(a.slotStart).toDateString() === new Date().toDateString()
  ).length || 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Admin Dashboard</h1>
        <p className="text-gray-600 mt-1">System overview and management</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <div className="h-12 w-12 rounded-lg bg-primary-100 flex items-center justify-center">
                <Shield className="h-6 w-6 text-primary-600" />
              </div>
              <div className="ml-4">
                <p className="text-2xl font-bold text-gray-900">{totalDoctors}</p>
                <p className="text-sm text-gray-500">Total Doctors</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <div className="h-12 w-12 rounded-lg bg-success-100 flex items-center justify-center">
                <Stethoscope className="h-6 w-6 text-success-600" />
              </div>
              <div className="ml-4">
                <p className="text-2xl font-bold text-gray-900">{activeDoctors}</p>
                <p className="text-sm text-gray-500">Active Doctors</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <div className="h-12 w-12 rounded-lg bg-warning-100 flex items-center justify-center">
                <Calendar className="h-6 w-6 text-warning-600" />
              </div>
              <div className="ml-4">
                <p className="text-2xl font-bold text-gray-900">{todayAppointments}</p>
                <p className="text-sm text-gray-500">Today's Appointments</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <div className="h-12 w-12 rounded-lg bg-purple-100 flex items-center justify-center">
                <ClipboardList className="h-6 w-6 text-purple-600" />
              </div>
              <div className="ml-4">
                <p className="text-2xl font-bold text-gray-900">{totalAppointments}</p>
                <p className="text-sm text-gray-500">Total Appointments</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Quick Actions */}
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold">Quick Actions</h2>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Button variant="outline" className="h-24 flex flex-col items-center justify-center gap-2" asChild>
            <a href="/admin/doctors">
              <Users className="h-8 w-8" />
              <span>Manage Doctors</span>
            </a>
          </Button>
          <Button variant="outline" className="h-24 flex flex-col items-center justify-center gap-2" asChild>
            <a href="/doctor/appointments">
              <ClipboardList className="h-8 w-8" />
              <span>View All Appointments</span>
            </a>
          </Button>
          <Button variant="outline" className="h-24 flex flex-col items-center justify-center gap-2" asChild>
            <a href="/doctor/schedule">
              <Calendar className="h-8 w-8" />
              <span>Manage Schedules</span>
            </a>
          </Button>
        </CardContent>
      </Card>

      {/* Recent Doctors */}
      <Card>
        <CardHeader className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Recent Doctors</h2>
          <Button variant="outline" size="sm" asChild>
            <a href="/admin/doctors">View All</a>
          </Button>
        </CardHeader>
        <CardContent>
          {doctorsData?.slice(0, 5).map((doctor: any) => (
            <div key={doctor.id} className="flex items-center justify-between py-3 border-b border-gray-100 last:border-0">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-lg bg-primary-100 flex items-center justify-center">
                  <Stethoscope className="h-5 w-5 text-primary-600" />
                </div>
                <div>
                  <p className="font-medium text-gray-900">Dr. {doctor.user?.firstName} {doctor.user?.lastName}</p>
                  <p className="text-sm text-gray-500">{doctor.specialization}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Badge variant={doctor.isAvailable ? 'success' : 'gray'}>
                  {doctor.isAvailable ? 'Active' : 'Inactive'}
                </Badge>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}