import { Request, Response } from 'express';
import * as doctorService from './doctor.service';
import { asyncHandler } from '../../utils/asyncHandler';
import {
  doctorProfileSchema,
  doctorScheduleSchema,
  doctorLeaveSchema,
  paginationSchema,
} from '../../utils/validation';
import { validate } from '../../middleware/validate';
import { authMiddleware, requireDoctor, requireAdmin } from '../../middleware/auth';
import { AppError } from '../../utils/errors';

export const createDoctorProfile = [
  authMiddleware,
  requireDoctor,
  validate(doctorProfileSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user!;
    const profile = await doctorService.createDoctorProfile(user.id, req.body);
    res.status(201).json({ success: true, data: { profile } });
  }),
];

export const updateDoctorProfile = [
  authMiddleware,
  requireDoctor,
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user!;
    const doctor = await doctorService.getDoctorById(user.id);
    const profile = await doctorService.updateDoctorProfile(doctor.id, req.body);
    res.json({ success: true, data: { profile } });
  }),
];

export const getDoctorProfile = [
  authMiddleware,
  requireDoctor,
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user!;
    const doctor = await doctorService.getDoctorById(user.id);
    res.json({ success: true, data: { doctor } });
  }),
];

export const getDoctorsBySpecialization = asyncHandler(async (req: Request, res: Response) => {
  const { specialization } = req.query;
  if (!specialization) {
    throw new AppError('Specialization is required', 400, 'MISSING_SPECIALIZATION');
  }
  const { page, limit } = req.query;
  const result = await doctorService.getDoctorsBySpecialization(
    specialization as string,
    parseInt(page as string) || 1,
    parseInt(limit as string) || 20
  );
  res.json({ success: true, data: result });
});

export const getDoctorById = asyncHandler(async (req: Request, res: Response) => {
  const doctor = await doctorService.getDoctorById(req.params.id);
  res.json({ success: true, data: { doctor } });
});

// Schedule management
export const addSchedule = [
  authMiddleware,
  requireDoctor,
  validate(doctorScheduleSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user!;
    const doctor = await doctorService.getDoctorById(user.id);
    const schedule = await doctorService.addDoctorSchedule(doctor.id, req.body);
    res.status(201).json({ success: true, data: { schedule } });
  }),
];

export const updateSchedule = [
  authMiddleware,
  requireDoctor,
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user!;
    const doctor = await doctorService.getDoctorById(user.id);
    const schedule = await doctorService.updateDoctorSchedule(req.params.id, doctor.id, req.body);
    res.json({ success: true, data: { schedule } });
  }),
];

export const deleteSchedule = [
  authMiddleware,
  requireDoctor,
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user!;
    const doctor = await doctorService.getDoctorById(user.id);
    await doctorService.deleteDoctorSchedule(req.params.id, doctor.id);
    res.json({ success: true, message: 'Schedule deleted' });
  }),
];

export const getSchedules = [
  authMiddleware,
  requireDoctor,
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user!;
    const doctor = await doctorService.getDoctorById(user.id);
    res.json({ success: true, data: { schedules: doctor.schedules } });
  }),
];

// Leave management
export const addLeave = [
  authMiddleware,
  requireDoctor,
  validate(doctorLeaveSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user!;
    const doctor = await doctorService.getDoctorById(user.id);
    const leave = await doctorService.addDoctorLeave(doctor.id, {
      startDate: new Date(req.body.startDate),
      endDate: new Date(req.body.endDate),
      leaveType: req.body.leaveType,
      reason: req.body.reason,
    });
    res.status(201).json({ success: true, data: { leave } });
  }),
];

export const deleteLeave = [
  authMiddleware,
  requireDoctor,
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user!;
    const doctor = await doctorService.getDoctorById(user.id);
    await doctorService.deleteDoctorLeave(req.params.id, doctor.id);
    res.json({ success: true, message: 'Leave deleted' });
  }),
];

export const getLeaves = [
  authMiddleware,
  requireDoctor,
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user!;
    const doctor = await doctorService.getDoctorById(user.id);
    res.json({ success: true, data: { leaves: doctor.leaves } });
  }),
];

// Dashboard
export const getDoctorDashboard = [
  authMiddleware,
  requireDoctor,
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user!;
    const doctor = await doctorService.getDoctorById(user.id);
    const dashboard = await doctorService.getDoctorDashboard(doctor.id);
    res.json({ success: true, data: dashboard });
  }),
];

// Admin routes
export const getAllDoctors = [
  authMiddleware,
  requireAdmin,
  validate(paginationSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit, specialization } = req.query;
    let result;
    if (specialization) {
      result = await doctorService.getDoctorsBySpecialization(
        specialization as string,
        parseInt(page as string) || 1,
        parseInt(limit as string) || 20
      );
} else {
        // Get all doctors with pagination
        const { prisma } = await import('../../config/prisma');
        const [doctors, total] = await Promise.all([
          prisma.doctor.findMany({
            include: { user: true },
            orderBy: { createdAt: 'desc' },
            skip: (parseInt(page as string) - 1) * parseInt(limit as string),
            take: parseInt(limit as string),
          }),
          prisma.doctor.count(),
        ]);
        result = { doctors, total, page: parseInt(page as string) || 1, limit: parseInt(limit as string) || 20, totalPages: Math.ceil(total / parseInt(limit as string)) };
      }
    res.json({ success: true, data: result });
  }),
];

export const updateDoctorAvailability = [
  authMiddleware,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const { doctorId } = req.params;
    const { isAvailable } = req.body;
    if (typeof isAvailable !== 'boolean') {
      throw new AppError('isAvailable must be a boolean', 400, 'INVALID_INPUT');
    }
    const profile = await doctorService.updateDoctorProfile(doctorId, { isAvailable });
    res.json({ success: true, data: { profile } });
  }),
];