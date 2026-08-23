import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, Badge, Button, Select, Input, Alert } from '@components/ui';
import { Users, Stethoscope, Shield, Search, Plus, Loader2 } from 'lucide-react';
import { doctorApi } from '@services/api';
import { Doctor } from '@types';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { format } from 'date-fns';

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

export function AdminDoctors() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [specialization, setSpecialization] = useState('');
  const [search, setSearch] = useState('');

  const { data: doctorsData } = useQuery({
    queryKey: ['admin-doctors', page, specialization, search],
    queryFn: () => doctorApi.getAll({ page, limit: 20, specialization: specialization || undefined }),
    select: (data) => data.data,
  });

  const updateAvailabilityMutation = useMutation({
    mutationFn: ({ doctorId, isAvailable }: { doctorId: string; isAvailable: boolean }) =>
      doctorApi.updateAvailability(doctorId, isAvailable),
    onSuccess: () => {
      toast.success('Doctor availability updated');
      queryClient.invalidateQueries({ queryKey: ['admin-doctors'] });
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error?.message || 'Failed to update');
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Manage Doctors</h1>
          <p className="text-gray-600 mt-1">View and manage all doctors in the system</p>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-4">
            <Select
              value={specialization}
              onValueChange={setSpecialization}
              options={[{ value: '', label: 'All Specializations' }, ...SPECIALIZATIONS.map((s) => ({ value: s, label: s }))]}
              className="w-56"
            />
            <Input
              placeholder="Search by name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-64"
            />
            <Button variant="outline" onClick={() => { setSpecialization(''); setSearch(''); setPage(1); }}>
              <Search className="h-4 w-4 mr-2" />
              Clear
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Doctors Table */}
      <Card>
        <CardContent className="p-0">
          {doctorsData?.data.length === 0 ? (
            <Alert variant="info" className="m-4">No doctors found.</Alert>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Doctor</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Specialization</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">License</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Fee</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Slot Duration</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {doctorsData?.data.map((doctor: Doctor) => (
                    <tr key={doctor.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 rounded-lg bg-primary-100 flex items-center justify-center">
                            <Stethoscope className="h-5 w-5 text-primary-600" />
                          </div>
                          <div>
                            <p className="font-medium text-gray-900">Dr. {doctor.user?.firstName} {doctor.user?.lastName}</p>
                            <p className="text-sm text-gray-500">{doctor.user?.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-gray-700">{doctor.specialization}</td>
                      <td className="px-6 py-4 text-gray-700 font-mono text-sm">{doctor.licenseNumber}</td>
                      <td className="px-6 py-4 text-gray-700">₹{Number(doctor.consultationFee).toLocaleString()}</td>
                      <td className="px-6 py-4 text-gray-700">{doctor.slotDuration} min</td>
                      <td className="px-6 py-4">
                        <Badge variant={doctor.isAvailable ? 'success' : 'gray'}>
                          {doctor.isAvailable ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <Select
                            value={String(doctor.isAvailable)}
                            onValueChange={(v) => updateAvailabilityMutation.mutate({ doctorId: doctor.id, isAvailable: v === 'true' })}
                            options={[{ value: 'true', label: 'Active' }, { value: 'false', label: 'Inactive' }]}
                            className="w-32"
                            disabled={updateAvailabilityMutation.isPending}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {doctorsData && doctorsData.totalPages > 1 && (
            <div className="px-6 py-4 border-t border-gray-200 flex items-center justify-between">
              <p className="text-sm text-gray-500">
                Page {doctorsData.page} of {doctorsData.totalPages} ({doctorsData.total} total)
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={doctorsData.page === 1}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.min(doctorsData.totalPages, p + 1))}
                  disabled={doctorsData.page === doctorsData.totalPages}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}