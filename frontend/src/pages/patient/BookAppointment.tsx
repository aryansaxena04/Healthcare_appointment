import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, Input, Textarea, Select, Button, Alert } from '@components/ui';
import { Calendar, Clock, Stethoscope, Search, ArrowLeft } from 'lucide-react';
import { format, parseISO, startOfDay, endOfDay } from 'date-fns';
import { doctorApi, appointmentApi } from '@services/api';
import { Doctor, AvailableSlot } from '@types';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';

const doctorSearchSchema = z.object({
  specialization: z.string().min(1, 'Please select a specialization'),
  date: z.string().min(1, 'Please select a date'),
});

const bookingSchema = z.object({
  doctorId: z.string().min(1, 'Please select a doctor'),
  slotStart: z.string().min(1, 'Please select a time slot'),
  symptoms: z.string().min(10, 'Please describe your symptoms (at least 10 characters)'),
});

type DoctorSearchForm = z.infer<typeof doctorSearchSchema>;
type BookingForm = z.infer<typeof bookingSchema>;

const SPECIALIZATIONS = [
  'General Medicine',
  'Cardiology',
  'Dermatology',
  'Endocrinology',
  'Gastroenterology',
  'Neurology',
  'Orthopedics',
  'Pediatrics',
  'Psychiatry',
  'Pulmonology',
  'Urology',
  'Gynecology',
  'Ophthalmology',
  'ENT',
  'Oncology',
];

export function BookAppointment() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [step, setStep] = useState<'search' | 'select' | 'confirm'>('search');
  const [selectedDoctor, setSelectedDoctor] = useState<Doctor | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<AvailableSlot | null>(null);
  const [availableSlots, setAvailableSlots] = useState<AvailableSlot[]>([]);

  const searchForm = useForm<DoctorSearchForm>({
    resolver: zodResolver(doctorSearchSchema),
    defaultValues: { specialization: '', date: format(new Date(), 'yyyy-MM-dd') },
  });

  const bookingForm = useForm<BookingForm>({
    resolver: zodResolver(bookingSchema),
    defaultValues: { doctorId: '', slotStart: '', symptoms: '' },
  });

  const { data: doctors } = useQuery({
    queryKey: ['doctors', searchForm.watch('specialization')],
    queryFn: () => doctorApi.search(searchForm.watch('specialization')!, { limit: 20 }),
    enabled: !!searchForm.watch('specialization'),
    select: (data) => data.data?.data || [],
  });

  const { data: slots } = useQuery({
    queryKey: ['slots', selectedDoctor?.id, searchForm.watch('date')],
    queryFn: () => appointmentApi.getAvailableSlots(selectedDoctor!.id, new Date(searchForm.watch('date'))),
    enabled: !!selectedDoctor && !!searchForm.watch('date'),
    select: (data) => data.data?.slots || [],
  });

  const bookMutation = useMutation({
    mutationFn: (data: BookingForm) => appointmentApi.book(data),
    onSuccess: () => {
      toast.success('Appointment booked successfully!');
      queryClient.invalidateQueries({ queryKey: ['my-appointments'] });
      navigate('/appointments');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error?.message || 'Failed to book appointment');
    },
  });

  const handleSearchSubmit = (data: DoctorSearchForm) => {
    if (doctors?.length) {
      setStep('select');
    } else {
      toast.error('No doctors found for this specialization');
    }
  };

  const handleDoctorSelect = (doctor: Doctor) => {
    setSelectedDoctor(doctor);
    setAvailableSlots(slots || []);
    setStep('confirm');
    bookingForm.setValue('doctorId', doctor.id);
  };

  const handleSlotSelect = (slot: AvailableSlot) => {
    setSelectedSlot(slot);
    bookingForm.setValue('slotStart', slot.start);
  };

  const handleBookingSubmit = (data: BookingForm) => {
    bookMutation.mutate(data);
  };

  if (step === 'search') {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="outline" size="sm" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Book Appointment</h1>
            <p className="text-gray-600">Step 1 of 3: Find a Doctor</p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold">Search Doctors</h2>
          </CardHeader>
          <CardContent>
            <form onSubmit={searchForm.handleSubmit(handleSearchSubmit)} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Select
                  id="specialization"
                  label="Specialization"
                  placeholder="Select specialization"
                  options={SPECIALIZATIONS.map((s) => ({ value: s, label: s }))}
                  error={searchForm.formState.errors.specialization?.message}
                  {...searchForm.register('specialization')}
                />
                <Input
                  id="date"
                  label="Preferred Date"
                  type="date"
                  min={format(new Date(), 'yyyy-MM-dd')}
                  error={searchForm.formState.errors.date?.message}
                  {...searchForm.register('date')}
                />
              </div>
              <Button type="submit" className="w-full md:w-auto">
                <Search className="h-4 w-4 mr-2" />
                Search Doctors
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (step === 'select') {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="outline" size="sm" onClick={() => setStep('search')}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Book Appointment</h1>
            <p className="text-gray-600">Step 2 of 3: Select Doctor</p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold">Available Doctors</h2>
          </CardHeader>
          <CardContent>
            {doctors?.length === 0 ? (
              <Alert variant="info">No doctors available for this specialization on the selected date.</Alert>
            ) : (
              <div className="space-y-3">
                {doctors!.map((doctor) => (
                  <button
                    key={doctor.id}
                    onClick={() => handleDoctorSelect(doctor)}
                    className="w-full text-left p-4 border border-gray-200 rounded-lg hover:border-primary-300 hover:bg-primary-50 transition-colors"
                  >
                    <div className="flex items-center gap-4">
                      <div className="h-12 w-12 rounded-lg bg-primary-100 flex items-center justify-center">
                        <Stethoscope className="h-6 w-6 text-primary-600" />
                      </div>
                      <div>
                        <h3 className="font-medium text-gray-900">Dr. {doctor.user.firstName} {doctor.user.lastName}</h3>
                        <p className="text-sm text-gray-500">{doctor.specialization}</p>
                        <p className="text-sm text-gray-500">Consultation Fee: ₹{doctor.consultationFee}</p>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="sm" onClick={() => setStep('select')}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back
        </Button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Book Appointment</h1>
          <p className="text-gray-600">Step 3 of 3: Confirm Details</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold">Confirm Appointment</h2>
        </CardHeader>
        <CardContent>
          <div className="mb-6 p-4 bg-gray-50 rounded-lg">
            <p className="font-medium text-gray-900">Dr. {selectedDoctor?.user?.firstName} {selectedDoctor?.user?.lastName}</p>
            <p className="text-sm text-gray-500">{selectedDoctor?.specialization}</p>
          </div>

          <div className="mb-6">
            <label className="label">Select Time Slot</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
              {availableSlots.map((slot) => (
                <button
                  key={slot.start}
                  onClick={() => handleSlotSelect(slot)}
                  className={`p-3 rounded-lg border-2 text-sm font-medium transition-colors ${
                    selectedSlot?.start === slot.start
                      ? 'border-primary-500 bg-primary-50 text-primary-700'
                      : 'border-gray-200 text-gray-700 hover:border-primary-300'
                  }`}
                >
                  <div className="font-medium">{format(parseISO(slot.start), 'h:mm a')}</div>
                  <div className="text-xs text-gray-500">{format(parseISO(slot.start), 'MMM d')}</div>
                </button>
              ))}
            </div>
            {bookingForm.formState.errors.slotStart && (
              <p className="mt-1 text-sm text-danger-600">{bookingForm.formState.errors.slotStart.message}</p>
            )}
          </div>

          <form onSubmit={bookingForm.handleSubmit(handleBookingSubmit)} className="space-y-4">
            <Textarea
              id="symptoms"
              label="Describe Your Symptoms"
              placeholder="Please describe your symptoms in detail (at least 10 characters)..."
              rows={4}
              error={bookingForm.formState.errors.symptoms?.message}
              {...bookingForm.register('symptoms')}
            />

            <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
              <Button type="button" variant="secondary" onClick={() => setStep('select')}>
                Back
              </Button>
              <Button type="submit" loading={bookMutation.isPending}>
                Confirm Booking
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}