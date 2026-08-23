import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, Badge, Button, Alert } from '@components/ui';
import { Calendar, Clock, Stethoscope, User, AlertCircle, CheckCircle, XCircle, FileText, Pill, ArrowLeft } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { appointmentApi, prescriptionApi } from '@services/api';
import { Appointment, AppointmentStatus, VisitSummary, Prescription } from '@types';
import { useParams, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';

const statusConfig: Record<AppointmentStatus, { label: string; variant: Badge['variant']; icon: React.ComponentType<{ className?: string }> }> = {
  CONFIRMED: { label: 'Confirmed', variant: 'success', icon: CheckCircle },
  PENDING: { label: 'Pending', variant: 'warning', icon: Clock },
  COMPLETED: { label: 'Completed', variant: 'primary', icon: CheckCircle },
  CANCELLED: { label: 'Cancelled', variant: 'danger', icon: XCircle },
  NO_SHOW: { label: 'No Show', variant: 'danger', icon: AlertCircle },
};

export function AppointmentDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { data: appointmentData, isLoading } = useQuery({
    queryKey: ['appointment', id],
    queryFn: () => appointmentApi.getById(id!),
    enabled: !!id,
    select: (data) => data.data?.appointment,
  });

  const { data: prescriptionData } = useQuery({
    queryKey: ['prescription', id],
    queryFn: () => prescriptionApi.getByAppointment(id!),
    enabled: !!id && (appointmentData?.status === 'COMPLETED'),
    select: (data) => data.data?.prescription,
  });

  const cancelMutation = useMutation({
    mutationFn: (reason: string) => appointmentApi.cancel({ appointmentId: id!, reason }),
    onSuccess: () => {
      toast.success('Appointment cancelled');
      queryClient.invalidateQueries({ queryKey: ['appointment', id] });
      queryClient.invalidateQueries({ queryKey: ['my-appointments'] });
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error?.message || 'Failed to cancel');
    },
  });

  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><div className="animate-spin rounded-full h-8 w-8 border-3 border-primary-500 border-t-transparent" /></div>;
  }

  if (!appointmentData) {
    return <Alert variant="danger">Appointment not found</Alert>;
  }

  const apt = appointmentData;
  const config = statusConfig[apt.status];
  const StatusIcon = config.icon;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="sm" onClick={() => navigate(-1)}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back
        </Button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Appointment Details</h1>
          <p className="text-gray-600">Appointment ID: {apt.id.slice(0, 8)}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main info */}
        <div className="lg:col-span-2 space-y-6">
          {/* Doctor & Status */}
          <Card>
            <CardContent className="p-6">
              <div className="flex items-start gap-4">
                <div className="h-16 w-16 rounded-lg bg-primary-100 flex items-center justify-center flex-shrink-0">
                  <Stethoscope className="h-8 w-8 text-primary-600" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-3 flex-wrap">
                    <h2 className="text-xl font-semibold text-gray-900">
                      Dr. {apt.doctor?.user?.firstName} {apt.doctor?.user?.lastName}
                    </h2>
                    <Badge variant={config.variant}>{config.label}</Badge>
                  </div>
                  <p className="text-gray-500 mt-1">{apt.doctor?.specialization}</p>
                  <div className="flex items-center gap-4 mt-3 text-sm text-gray-500">
                    <span className="flex items-center gap-1">
                      <Calendar className="h-4 w-4" />
                      {format(parseISO(apt.slotStart), 'EEEE, MMM d, yyyy')}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="h-4 w-4" />
                      {format(parseISO(apt.slotStart), 'h:mm a')} - {format(parseISO(apt.slotEnd), 'h:mm a')}
                    </span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Symptoms */}
          {apt.symptoms && (
            <Card>
              <CardHeader>
                <h3 className="text-lg font-semibold flex items-center gap-2">
                  <Stethoscope className="h-5 w-5 text-primary-600" />
                  Symptoms Shared
                </h3>
              </CardHeader>
              <CardContent>
                <p className="text-gray-700 whitespace-pre-wrap">{apt.symptoms}</p>
              </CardContent>
            </Card>
          )}

          {/* Pre-visit Summary */}
          {apt.summary?.preVisitSummary && (
            <Card>
              <CardHeader>
                <h3 className="text-lg font-semibold flex items-center gap-2">
                  <FileText className="h-5 w-5 text-primary-600" />
                  Pre-Visit Summary (AI Generated)
                </h3>
              </CardHeader>
              <CardContent>
                <pre className="bg-gray-50 p-4 rounded-lg text-sm text-gray-700 whitespace-pre-wrap overflow-x-auto">
                  {apt.summary.preVisitSummary}
                </pre>
              </CardContent>
            </Card>
          )}

          {/* Post-visit Summary */}
          {apt.summary?.postVisitSummary && (
            <Card>
              <CardHeader>
                <h3 className="text-lg font-semibold flex items-center gap-2">
                  <FileText className="h-5 w-5 text-success-600" />
                  Post-Visit Summary
                </h3>
              </CardHeader>
              <CardContent>
                <pre className="bg-gray-50 p-4 rounded-lg text-sm text-gray-700 whitespace-pre-wrap overflow-x-auto">
                  {apt.summary.postVisitSummary}
                </pre>
              </CardContent>
            </Card>
          )}

          {/* Prescription */}
          {prescriptionData && (
            <Card>
              <CardHeader>
                <h3 className="text-lg font-semibold flex items-center gap-2">
                  <Pill className="h-5 w-5 text-primary-600" />
                  Prescription
                </h3>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {(prescriptionData.medications as any[]).map((med, idx) => (
                    <div key={idx} className="p-4 bg-gray-50 rounded-lg">
                      <h4 className="font-medium text-gray-900">{med.name}</h4>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-2 text-sm text-gray-600">
                        <span><strong>Dosage:</strong> {med.dosage}</span>
                        <span><strong>Frequency:</strong> {med.frequency}</span>
                        <span><strong>Duration:</strong> {med.duration}</span>
                        {med.instructions && <span className="md:col-span-2"><strong>Instructions:</strong> {med.instructions}</span>}
                      </div>
                    </div>
                  ))}
                  {prescriptionData.followUpDate && (
                    <div className="p-4 bg-primary-50 rounded-lg border border-primary-200">
                      <p className="font-medium text-primary-900">Follow-up: {format(parseISO(prescriptionData.followUpDate), 'MMM d, yyyy')}</p>
                      {prescriptionData.followUpNotes && <p className="text-sm text-primary-700 mt-1">{prescriptionData.followUpNotes}</p>}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Cancellation */}
          {apt.status === 'CANCELLED' && (
            <Card>
              <CardHeader>
                <h3 className="text-lg font-semibold flex items-center gap-2">
                  <XCircle className="h-5 w-5 text-danger-600" />
                  Cancellation Details
                </h3>
              </CardHeader>
              <CardContent>
                <p className="text-gray-700"><strong>Reason:</strong> {apt.cancellationReason}</p>
                <p className="text-sm text-gray-500 mt-1">Cancelled on {format(parseISO(apt.cancelledAt!), 'MMM d, yyyy at h:mm a')}</p>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Sidebar actions */}
        <div className="space-y-4">
          <Card>
            <CardContent className="p-6">
              <h3 className="font-semibold text-gray-900 mb-4">Actions</h3>
              <div className="space-y-2">
                {apt.status === 'CONFIRMED' && (
                  <>
                    <Button variant="outline" className="w-full justify-start" onClick={() => navigate(`/appointments/${apt.id}/reschedule`)}>
                      <Calendar className="h-4 w-4 mr-2" />
                      Reschedule
                    </Button>
                    <Button variant="danger" className="w-full justify-start" onClick={() => handleCancel()}>
                      <XCircle className="h-4 w-4 mr-2" />
                      Cancel Appointment
                    </Button>
                  </>
                )}
                {apt.status === 'COMPLETED' && !prescriptionData && (
                  <Alert variant="info">
                    <p className="text-sm">Post-visit summary and prescription will be available after your doctor completes the visit.</p>
                  </Alert>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Patient info */}
          <Card>
            <CardContent className="p-6">
              <h3 className="font-semibold text-gray-900 mb-4">Your Info</h3>
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <User className="h-5 w-5 text-gray-400" />
                  <div>
                    <p className="text-sm text-gray-500">Name</p>
                    <p className="font-medium">{apt.patient?.user?.firstName} {apt.patient?.user?.lastName}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Calendar className="h-5 w-5 text-gray-400" />
                  <div>
                    <p className="text-sm text-gray-500">Appointment Date</p>
                    <p className="font-medium">{format(parseISO(apt.slotStart), 'MMM d, yyyy')}</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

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