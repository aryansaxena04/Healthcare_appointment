import { Request, Response } from 'express';
import * as prescriptionService from './prescription.service';
import { asyncHandler } from '../../utils/asyncHandler';
import { prescriptionSchema, paginationSchema } from '../../utils/validation';
import { validate } from '../../middleware/validate';
import { authMiddleware, requireDoctor, requirePatient } from '../../middleware/auth';
import { AppError } from '../../utils/errors';

export const createPrescription = [
  authMiddleware,
  requireDoctor,
  validate(prescriptionSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const prescription = await prescriptionService.createPrescription(req.body);
    res.status(201).json({ success: true, data: { prescription } });
  }),
];

export const getPrescriptionByAppointment = [
  authMiddleware,
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user!;
    const prescription = await prescriptionService.getPrescriptionByAppointment(req.params.appointmentId);
    if (!prescription) {
      return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Prescription not found' } });
    }
    // Check authorization
    const isPatient = prescription.patient.userId === user.id;
    const isDoctor = prescription.doctor.userId === user.id;
    if (!isPatient && !isDoctor && user.role !== 'ADMIN') {
      throw new AppError('Not authorized', 403, 'FORBIDDEN');
    }
    res.json({ success: true, data: { prescription } });
  }),
];

export const getMyPrescriptions = [
  authMiddleware,
  requirePatient,
  validate(paginationSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user!;
    const { prisma } = await import('../../config/prisma');
    const patient = await prisma.patient.findUnique({ where: { userId: user.id } });
    if (!patient) {
      throw new AppError('Patient profile not found', 404, 'PATIENT_NOT_FOUND');
    }
    const { page, limit } = req.query;
    const result = await prescriptionService.getPatientPrescriptions(
      patient.id,
      parseInt(page as string) || 1,
      parseInt(limit as string) || 20
    );
    res.json({ success: true, data: result });
  }),
];