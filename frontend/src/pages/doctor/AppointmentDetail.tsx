import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, Badge, Button, Textarea, Alert } from '@components/ui';
import { Calendar, Clock, Stethoscope, User, AlertCircle, CheckCircle, XCircle, FileText, ArrowLeft, Pill } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { appointmentApi, prescriptionApi } from '@services/api';
import { Appointment, AppointmentStatus, VisitSummary, Prescription } from '@types';
import { useParams, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';

const statusConfig: Record<AppointmentStatus, { label: string; variant: Badge['variant'] }> = {
  CONFIRMED: { label: 'Confirmed', variant: 'success' },
  PENDING: { label: 'Pending', variant: 'warning' },
  COMPLETED: { label: 'Completed', variant: 'primary' },
  CANCELLED: { label: 'Cancelled', variant: 'danger' },
  NO_SHOW: { label: 'No Show', variant: 'danger' },
};

export function AppointmentDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: appointmentData, isLoading } = useQuery({
    queryKey: ['doctor-appointment', id],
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

  const completeMutation = useMutation({
    mutationFn: (notes: string) => appointmentApi.complete(id!, notes),
    onSuccess: () => {
      toast.success('Visit completed successfully');
      queryClient.invalidateQueries({ queryKey: ['doctor-appointment', id] });
      queryClient.invalidateQueries({ queryKey: ['doctor-appointments'] });
      queryClient.invalidateQueries({ queryKey: ['doctor-dashboard'] });
      navigate(`/doctor/appointments/${id}`);
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error?.message || 'Failed to complete visit');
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
          {/* Patient & Status */}
          <Card>
            <CardContent className="p-6">
              <div className="flex items-start gap-4">
                <div className="h-16 w-16 rounded-lg bg-primary-100 flex items-center justify-center flex-shrink-0">
                  <User className="h-8 w-8 text-primary-600" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-3 flex-wrap">
                    <h2 className="text-xl font-semibold text-gray-900">
                      {apt.patient?.user?.firstName} {apt.patient?.user?.lastName}
                    </h2>
                    <Badge variant={config.variant}>{config.label}</Badge>
                  </div>
                  <p className="text-gray-500 mt-1">Patient</p>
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
                  Patient Symptoms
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

          {/* Complete Visit Form */}
          {apt.status === 'CONFIRMED' && (
            <Card>
              <CardHeader>
                <h3 className="text-lg font-semibold flex items-center gap-2">
                  <CheckCircle className="h-5 w-5 text-success-600" />
                  Complete Visit
                </h3>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCompleteSubmit} className="space-y-4">
                  <Textarea
                    id="notes"
                    label="Clinical Notes"
                    placeholder="Enter your clinical notes, diagnosis, and treatment plan..."
                    rows={6}
                    required
                  />
                  <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                    <Button type="submit" loading={completeMutation.isPending} variant="success">
                      <CheckCircle className="h-4 w-4 mr-2" />
                      Complete Visit
                    </Button>
                  </div>
                </form>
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
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          <Card>
            <CardContent className="p-6">
              <h3 className="font-semibold text-gray-900 mb-4">Patient Info</h3>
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
                    <p className="text-sm text-gray-500">Date</p>
                    <p className="font-medium">{format(parseISO(apt.slotStart), 'MMM d, yyyy')}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Clock className="h-5 w-5 text-gray-400" />
                  <div>
                    <p className="text-sm text-gray-500">Time</p>
                    <p className="font-medium">{format(parseISO(apt.slotStart), 'h:mm a')} - {format(parseISO(apt.slotEnd), 'h:mm a')}</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {apt.status === 'CONFIRMED' && (
            <Alert variant="info">
              <p className="text-sm">This visit is not yet completed. Add clinical notes and complete the visit to generate a post-visit summary and prescription.</p>
            </Alert>
          )}
        </div>
      </div>

      <script>
        {`window.handleCompleteSubmit = async (e) => {
          e.preventDefault();
          const notes = document.getElementById('notes').value;
          if (!notes || notes.length < 10) {
            alert('Please enter detailed clinical notes (at least 10 characters)');
            return;
          }
          try {
            await fetch('/api/appointments/' + '${id}' + '/complete', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify({ notes })
            });
            window.location.reload();
          } catch (e) {
            alert('Failed to complete visit');
          }
        }`}
      </script>
    </div>
  );
}