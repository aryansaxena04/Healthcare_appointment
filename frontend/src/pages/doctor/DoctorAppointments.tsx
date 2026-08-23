import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, Badge, Button, Alert, Select } from '@components/ui';
import { Calendar, Clock, Stethoscope, ChevronRight, CheckCircle, XCircle, Clock as ClockIcon, FileText } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { doctorApi, appointmentApi } from '@services/api';
import { Appointment, AppointmentStatus } from '@types';
import { useState } from 'react';

const statusConfig: Record<AppointmentStatus, { label: string; variant: Badge['variant'] }> = {
  CONFIRMED: { label: 'Confirmed', variant: 'success' },
  PENDING: { label: 'Pending', variant: 'warning' },
  COMPLETED: { label: 'Completed', variant: 'primary' },
  CANCELLED: { label: 'Cancelled', variant: 'danger' },
  NO_SHOW: { label: 'No Show', variant: 'danger' },
};

export function DoctorAppointments() {
  const [statusFilter, setStatusFilter] = useState<AppointmentStatus | 'ALL'>('ALL');

  const { data: appointmentsData } = useQuery({
    queryKey: ['doctor-appointments', statusFilter],
    queryFn: () => doctorApi.getDoctorAppointments({ limit: 50, status: statusFilter === 'ALL' ? undefined : statusFilter }),
    select: (data) => data.data,
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Appointments</h1>
          <p className="text-gray-600 mt-1">Manage your appointments</p>
        </div>
        <Select
          value={statusFilter}
          onValueChange={setStatusFilter}
          options={[
            { value: 'ALL', label: 'All' },
            { value: 'CONFIRMED', label: 'Confirmed' },
            { value: 'PENDING', label: 'Pending' },
            { value: 'COMPLETED', label: 'Completed' },
            { value: 'CANCELLED', label: 'Cancelled' },
          ]}
          className="w-48"
        />
      </div>

      {appointmentsData?.data.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center">
            <Calendar className="h-16 w-16 text-gray-300 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">No appointments found</h3>
            <p className="text-gray-500">No appointments match the current filter</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {appointmentsData?.data.map((apt: Appointment) => {
            const config = statusConfig[apt.status];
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
                            {apt.patient?.user?.firstName} {apt.patient?.user?.lastName}
                          </h3>
                          <Badge variant={config.variant}>{config.label}</Badge>
                        </div>
                        <p className="text-sm text-gray-500 mt-1">Patient</p>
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
                        {apt.summary?.preVisitSummary && (
                          <div className="mt-2 p-3 bg-primary-50 rounded-lg border border-primary-200">
                            <p className="text-xs font-medium text-primary-800">Pre-Visit Summary Available</p>
                            <p className="text-xs text-primary-700 mt-1 line-clamp-2">{apt.summary.preVisitSummary}</p>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                      <Button variant="outline" size="sm" asChild>
                        <a href={`/doctor/appointments/${apt.id}`}>
                          <ChevronRight className="h-4 w-4" />
                          <span className="hidden sm:inline">Details</span>
                        </a>
                      </Button>

                      {apt.status === 'CONFIRMED' && (
                        <Button variant="primary" size="sm" asChild>
                          <a href={`/doctor/appointments/${apt.id}/complete`}>
                            <CheckCircle className="h-4 w-4 mr-1" />
                            Complete
                          </a>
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
    </div>
  );
}