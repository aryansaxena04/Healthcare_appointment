import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Card, CardContent, CardHeader, Select, Input, Button, Alert, Badge } from '@components/ui';
import { Calendar, Plus, Trash2, Clock, Save, Loader2 } from 'lucide-react';
import { doctorApi } from '@services/api';
import { DoctorSchedule } from '@types';
import toast from 'react-hot-toast';
import { format } from 'date-fns';

const scheduleSchema = z.object({
  dayOfWeek: z.number().min(0).max(6),
  startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Invalid time format (HH:mm)'),
  endTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Invalid time format (HH:mm)'),
});

type ScheduleForm = z.infer<typeof scheduleSchema>;

const DAYS = [
  { value: 0, label: 'Sunday' },
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
];

const TIME_OPTIONS = Array.from({ length: 48 }, (_, i) => {
  const hour = Math.floor(i / 2);
  const minute = i % 2 === 0 ? '00' : '30';
  return `${hour.toString().padStart(2, '0')}:${minute}`;
}).filter((t) => t >= '06:00' && t <= '22:00');

export function DoctorSchedule() {
  const queryClient = useQueryClient();

  const { data: schedules } = useQuery({
    queryKey: ['doctor-schedules'],
    queryFn: () => doctorApi.getSchedules(),
    select: (data) => data.data?.schedules || [],
  });

  const form = useForm<ScheduleForm>({
    resolver: zodResolver(scheduleSchema),
    defaultValues: { dayOfWeek: 1, startTime: '09:00', endTime: '17:00' },
  });

  const addMutation = useMutation({
    mutationFn: (data: ScheduleForm) => doctorApi.addSchedule(data),
    onSuccess: () => {
      toast.success('Schedule added');
      queryClient.invalidateQueries({ queryKey: ['doctor-schedules'] });
      form.reset();
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error?.message || 'Failed to add schedule');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => doctorApi.deleteSchedule(id),
    onSuccess: () => {
      toast.success('Schedule deleted');
      queryClient.invalidateQueries({ queryKey: ['doctor-schedules'] });
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error?.message || 'Failed to delete schedule');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<ScheduleForm> }) => doctorApi.updateSchedule(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['doctor-schedules'] });
    },
  });

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Weekly Schedule</h1>
      <p className="text-gray-600">Set your available hours for patient appointments</p>

      {/* Add Schedule Form */}
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold">Add Working Hours</h2>
        </CardHeader>
        <CardContent>
          <form onSubmit={form.handleSubmit((data) => addMutation.mutate(data))} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Select
                id="dayOfWeek"
                label="Day"
                options={DAYS}
                {...form.register('dayOfWeek', { valueAsNumber: true })}
              />
              <Select
                id="startTime"
                label="Start Time"
                options={TIME_OPTIONS.map((t) => ({ value: t, label: format(parseISO(`2000-01-01T${t}`), 'h:mm a') }))}
                {...form.register('startTime')}
              />
              <Select
                id="endTime"
                label="End Time"
                options={TIME_OPTIONS.map((t) => ({ value: t, label: format(parseISO(`2000-01-01T${t}`), 'h:mm a') }))}
                {...form.register('endTime')}
              />
            </div>
            <Button type="submit" loading={addMutation.isPending} className="w-full md:w-auto">
              <Plus className="h-4 w-4 mr-2" />
              Add Schedule
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Current Schedules */}
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold">Current Schedule</h2>
        </CardHeader>
        <CardContent>
          {schedules.length === 0 ? (
            <Alert variant="info">No working hours set yet. Add your availability above.</Alert>
          ) : (
            <div className="space-y-3">
              {DAYS.map((day) => {
                const daySchedules = schedules.filter((s: DoctorSchedule) => s.dayOfWeek === day.value && s.isActive);
                return daySchedules.length > 0 ? (
                  <div key={day.value} className="border border-gray-200 rounded-lg overflow-hidden">
                    <div className="bg-gray-50 px-4 py-3 font-medium text-gray-900">{day.label}</div>
                    <div className="divide-y divide-gray-100">
                      {daySchedules.map((schedule: DoctorSchedule) => (
                        <div key={schedule.id} className="flex items-center justify-between px-4 py-3">
                          <div className="flex items-center gap-4">
                            <Clock className="h-5 w-5 text-gray-400" />
                            <span className="text-gray-700">
                              {format(parseISO(`2000-01-01T${schedule.startTime}`), 'h:mm a')} -{' '}
                              {format(parseISO(`2000-01-01T${schedule.endTime}`), 'h:mm a')}
                            </span>
                          </div>
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => deleteMutation.mutate(schedule.id)}
                            loading={deleteMutation.variables === schedule.id}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null;
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}