import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Card, CardContent, CardHeader, Select, Input, Textarea, Button, Alert, Badge } from '@components/ui';
import { Calendar, Plus, Trash2, AlertTriangle, Loader2, Clock } from 'lucide-react';
import { doctorApi } from '@services/api';
import { DoctorLeave } from '@types';
import toast from 'react-hot-toast';
import { format } from 'date-fns';

const leaveSchema = z.object({
  startDate: z.string().min(1, 'Start date is required'),
  endDate: z.string().min(1, 'End date is required'),
  leaveType: z.enum(['FULL_DAY', 'HALF_DAY_MORNING', 'HALF_DAY_AFTERNOON', 'CUSTOM_HOURS']),
  reason: z.string().optional(),
});

type LeaveForm = z.infer<typeof leaveSchema>;

const LEAVE_TYPES = [
  { value: 'FULL_DAY', label: 'Full Day' },
  { value: 'HALF_DAY_MORNING', label: 'Half Day - Morning' },
  { value: 'HALF_DAY_AFTERNOON', label: 'Half Day - Afternoon' },
  { value: 'CUSTOM_HOURS', label: 'Custom Hours' },
];

export function DoctorLeave() {
  const queryClient = useQueryClient();

  const { data: leaves } = useQuery({
    queryKey: ['doctor-leaves'],
    queryFn: () => doctorApi.getLeaves(),
    select: (data) => data.data?.leaves || [],
  });

  const form = useForm<LeaveForm>({
    resolver: zodResolver(leaveSchema),
    defaultValues: {
      startDate: format(new Date(), 'yyyy-MM-dd'),
      endDate: format(new Date(), 'yyyy-MM-dd'),
      leaveType: 'FULL_DAY',
      reason: '',
    },
  });

  const addMutation = useMutation({
    mutationFn: (data: LeaveForm) => doctorApi.addLeave({
      startDate: new Date(data.startDate),
      endDate: new Date(data.endDate),
      leaveType: data.leaveType as any,
      reason: data.reason,
    }),
    onSuccess: () => {
      toast.success('Leave added. Affected patients have been notified.');
      queryClient.invalidateQueries({ queryKey: ['doctor-leaves'] });
      queryClient.invalidateQueries({ queryKey: ['doctor-dashboard'] });
      form.reset({ leaveType: 'FULL_DAY', reason: '' });
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error?.message || 'Failed to add leave');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => doctorApi.deleteLeave(id),
    onSuccess: () => {
      toast.success('Leave deleted');
      queryClient.invalidateQueries({ queryKey: ['doctor-leaves'] });
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error?.message || 'Failed to delete leave');
    },
  });

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Leave Management</h1>
      <p className="text-gray-600">Mark days you are unavailable. Patients with appointments will be automatically notified.</p>

      {/* Add Leave Form */}
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-warning-600" />
            Add Leave
          </h2>
        </CardHeader>
        <CardContent>
          <form onSubmit={form.handleSubmit((data) => addMutation.mutate(data))} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                id="startDate"
                label="Start Date"
                type="date"
                min={format(new Date(), 'yyyy-MM-dd')}
                {...form.register('startDate')}
              />
              <Input
                id="endDate"
                label="End Date"
                type="date"
                min={format(new Date(), 'yyyy-MM-dd')}
                {...form.register('endDate')}
              />
            </div>
            <Select
              id="leaveType"
              label="Leave Type"
              options={LEAVE_TYPES}
              {...form.register('leaveType')}
            />
            <Textarea
              id="reason"
              label="Reason (Optional)"
              placeholder="e.g., Conference, Vacation, Medical Leave"
              rows={2}
              {...form.register('reason')}
            />
            <Button type="submit" loading={addMutation.isPending} className="w-full md:w-auto">
              <Plus className="h-4 w-4 mr-2" />
              Add Leave
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Current Leaves */}
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold">Scheduled Leaves</h2>
        </CardHeader>
        <CardContent>
          {leaves.length === 0 ? (
            <Alert variant="info">No leaves scheduled.</Alert>
          ) : (
            <div className="space-y-3">
              {leaves.map((leave: DoctorLeave) => (
                <div key={leave.id} className="flex items-center justify-between p-4 border border-gray-200 rounded-lg">
                  <div className="flex items-center gap-4">
                    <div className="h-12 w-12 rounded-lg bg-warning-100 flex items-center justify-center">
                      <Calendar className="h-6 w-6 text-warning-600" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-gray-900">
                          {format(parseISO(leave.startDate), 'MMM d, yyyy')}
                          {leave.startDate !== leave.endDate && (
                            <> - {format(parseISO(leave.endDate), 'MMM d, yyyy')}</>
                          )}
                        </span>
                        <Badge variant="warning">{leave.leaveType.replace('_', ' ')}</Badge>
                      </div>
                      {leave.reason && <p className="text-sm text-gray-500 mt-1">{leave.reason}</p>}
                    </div>
                  </div>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => deleteMutation.mutate(leave.id)}
                    loading={deleteMutation.variables === leave.id}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}