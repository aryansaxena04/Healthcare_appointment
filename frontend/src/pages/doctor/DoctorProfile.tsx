import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Card, CardContent, CardHeader, Input, Textarea, Select, Button, Alert } from '@components/ui';
import { User, Stethoscope, CreditCard, Clock, Save, Loader2 } from 'lucide-react';
import { doctorApi } from '@services/api';
import { Doctor } from '@types';
import toast from 'react-hot-toast';

const profileSchema = z.object({
  specialization: z.string().min(1, 'Specialization is required'),
  licenseNumber: z.string().min(1, 'License number is required'),
  bio: z.string().optional(),
  consultationFee: z.number().positive('Fee must be positive'),
  slotDuration: z.number().int().positive().default(30),
});

type ProfileForm = z.infer<typeof profileSchema>;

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

const SLOT_DURATIONS = [15, 20, 30, 45, 60];

export function DoctorProfile() {
  const queryClient = useQueryClient();

  const { data: doctor, isLoading } = useQuery({
    queryKey: ['doctor-profile'],
    queryFn: () => doctorApi.getMyProfile(),
    select: (data) => data.data?.doctor,
  });

  const form = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      specialization: '',
      licenseNumber: '',
      bio: '',
      consultationFee: 0,
      slotDuration: 30,
    },
  });

  const updateMutation = useMutation({
    mutationFn: (data: ProfileForm) => doctorApi.updateProfile(data),
    onSuccess: () => {
      toast.success('Profile updated successfully');
      queryClient.invalidateQueries({ queryKey: ['doctor-profile'] });
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error?.message || 'Failed to update profile');
    },
  });

  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><div className="animate-spin rounded-full h-8 w-8 border-3 border-primary-500 border-t-transparent" /></div>;
  }

  if (!doctor) {
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center gap-4">
          <h1 className="text-2xl font-bold text-gray-900">Doctor Profile</h1>
        </div>
        <Card>
          <CardContent className="p-12 text-center">
            <Stethoscope className="h-16 w-16 text-gray-300 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">Profile Not Created</h3>
            <p className="text-gray-500 mb-6">Create your doctor profile to start accepting appointments</p>
            <form onSubmit={form.handleSubmit((data) => createMutation.mutate(data))} className="space-y-4 max-w-md mx-auto">
              <Select
                id="specialization"
                label="Specialization"
                placeholder="Select specialization"
                options={SPECIALIZATIONS.map((s) => ({ value: s, label: s }))}
                {...form.register('specialization')}
              />
              <Input
                id="licenseNumber"
                label="License Number"
                placeholder="Enter your medical license number"
                {...form.register('licenseNumber')}
              />
              <Input
                id="consultationFee"
                label="Consultation Fee (₹)"
                type="number"
                min="0"
                step="100"
                {...form.register('consultationFee', { valueAsNumber: true })}
              />
              <Select
                id="slotDuration"
                label="Slot Duration (minutes)"
                options={SLOT_DURATIONS.map((d) => ({ value: String(d), label: `${d} minutes` }))}
                {...form.register('slotDuration', { valueAsNumber: true })}
              />
              <Textarea id="bio" label="Bio (Optional)" placeholder="Tell patients about yourself" rows={3} {...form.register('bio')} />
              <Button type="submit" className="w-full" loading={createMutation.isPending}>
                <Save className="h-4 w-4 mr-2" />
                Create Profile
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Pre-fill form with existing data
  React.useEffect(() => {
    if (doctor) {
      form.reset({
        specialization: doctor.specialization,
        licenseNumber: doctor.licenseNumber,
        bio: doctor.bio || '',
        consultationFee: Number(doctor.consultationFee),
        slotDuration: doctor.slotDuration,
      });
    }
  }, [doctor, form]);

  const createMutation = useMutation({
    mutationFn: (data: ProfileForm) => doctorApi.createDoctorProfile(data),
    onSuccess: () => {
      toast.success('Profile created successfully');
      queryClient.invalidateQueries({ queryKey: ['doctor-profile'] });
    },
  });

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Doctor Profile</h1>

      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold">Professional Information</h2>
        </CardHeader>
        <CardContent>
          <form onSubmit={form.handleSubmit((data) => updateMutation.mutate(data))} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Select
                id="specialization"
                label="Specialization"
                options={SPECIALIZATIONS.map((s) => ({ value: s, label: s }))}
                error={form.formState.errors.specialization?.message}
                {...form.register('specialization')}
              />
              <Input
                id="licenseNumber"
                label="License Number"
                error={form.formState.errors.licenseNumber?.message}
                {...form.register('licenseNumber')}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                id="consultationFee"
                label="Consultation Fee (₹)"
                type="number"
                min="0"
                step="100"
                error={form.formState.errors.consultationFee?.message}
                {...form.register('consultationFee', { valueAsNumber: true })}
              />
              <Select
                id="slotDuration"
                label="Slot Duration (minutes)"
                options={SLOT_DURATIONS.map((d) => ({ value: String(d), label: `${d} minutes` }))}
                error={form.formState.errors.slotDuration?.message}
                {...form.register('slotDuration', { valueAsNumber: true })}
              />
            </div>

            <Textarea
              id="bio"
              label="Bio (Optional)"
              placeholder="Tell patients about your experience, approach, etc."
              rows={4}
              {...form.register('bio')}
            />

            <div className="flex justify-end pt-4 border-t border-gray-100">
              <Button type="submit" loading={updateMutation.isPending}>
                <Save className="h-4 w-4 mr-2" />
                Save Changes
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Availability Status */}
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold">Availability</h2>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-gray-900">Accepting Appointments</p>
              <p className="text-sm text-gray-500">Toggle to enable/disable booking</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={doctor.isAvailable}
                onChange={(e) => updateMutation.mutate({ isAvailable: e.target.checked })}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-600"></div>
            </label>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}