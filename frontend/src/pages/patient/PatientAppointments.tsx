import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, Badge, Button } from '@components/ui';
import { Calendar, ChevronRight, Clock, AlertCircle, CheckCircle, XCircle, Stethoscope } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { appointmentApi } from '@services/api';
import { Appointment, AppointmentStatus } from '@types';

const statusConfig: Record<AppointmentStatus, { label: string; variant: Badge['variant']; icon: React.ComponentType<{ className?: string }> }> = {
  CONFIRMED: { label: 'Confirmed', variant: 'success', icon: CheckCircle },
  PENDING: { label: 'Pending', variant: 'warning', icon: Clock },
  COMPLETED: { label: 'Completed', variant: 'primary', icon: CheckCircle },
  CANCELLED: { label: 'Cancelled', variant: 'danger', icon: XCircle },
  NO_SHOW: { label: 'No Show', variant: 'danger', icon: AlertCircle },
};

export function PatientAppointments() {
  const { data: appointmentsData } = useQuery({
    queryKey: ['my-appointments'],
    queryFn: () => appointmentApi.getMyAppointments({ limit: 50 }),
    select: (data) => data.data,
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">My Appointments</h1>
          <p className="text-gray-600 mt-1">View and manage your appointments</p>
        </div>
        <Button asChild>
          <a href="/appointments/book">
            <Stethoscope className="h-4 w-4 mr-2" />
            Book Appointment
          </a>
        </Button>
      </div>

      {appointmentsData?.data.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center">
            <Calendar className="h-16 w-16 text-gray-300 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">No appointments yet</h3>
            <p className="text-gray-500 mb-6">Book your first appointment to get started</p>
            <Button asChild>
              <a href="/appointments/book">Book Appointment</a>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {appointmentsData?.data.map((apt: Appointment) => {
            const config = statusConfig[apt.status];
            const StatusIcon = config.icon;

            return (
              <Card key={apt.id}>
                <CardContent className="p-6">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-4 flex-1">
                      <div className="h-14 w-14 rounded-lg bg-primary-100 flex items-center justify-center flex-shrink-0">
                        <Stethoscope className="h-7 w-7 text-primary-600" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3 flex-wrap">
                          <h3 className="font-semibold text-gray-900">
                            Dr. {apt.doctor?.user?.firstName} {apt.doctor?.user?.lastName}
                          </h3>
                          <Badge variant={config.variant}>{config.label}</Badge>
                        </div>
                        <p className="text-sm text-gray-500 mt-1">{apt.doctor?.specialization}</p>
                        <div className="flex items-center gap-4 mt-2 text-sm text-gray-500">
                          <span className="flex items-center gap-1">
                            <Calendar className="h-4 w-4" />
                            {format(parseISO(apt.slotStart), 'EEEE, MMM d, yyyy')}
                          </span>
                          <span className="flex items-center gap-1">
                            <Clock className="h-4 w-4" />
                            {format(parseISO(apt.slotStart), 'h:mm a')} - {format(parseISO(apt.slotEnd), 'h:mm a')}
                          </span>
                        </div>
                        {apt.symptoms && (
                          <p className="mt-2 text-sm text-gray-600 line-clamp-2">
                            <strong>Symptoms:</strong> {apt.symptoms}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                      <Button variant="outline" size="sm" asChild>
                        <a href={`/appointments/${apt.id}`}>
                          <ChevronRight className="h-4 w-4" />
                          <span className="hidden sm:inline">Details</span>
                        </a>
                      </Button>

                      {apt.status === 'CONFIRMED' && (
                        <Button variant="danger" size="sm" onClick={() => cancelAppointment(apt.id)}>
                          Cancel
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <script>
        {`window.cancelAppointment = async (id) => {
          if (!confirm('Are you sure you want to cancel this appointment?')) return;
          try {
            await fetch('/api/appointments/cancel', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify({ appointmentId: id, reason: 'Cancelled by patient' })
            });
            window.location.reload();
          } catch (e) {
            alert('Failed to cancel appointment');
          }
        }`}
      </script>
    </div>
  );
}