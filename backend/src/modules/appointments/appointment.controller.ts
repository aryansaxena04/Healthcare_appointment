import { Request, Response } from 'express';
import * as appointmentService from './appointment.service';
import * as doctorService from '../doctors/doctor.service';
import { asyncHandler } from '../../utils/asyncHandler';
import {
  bookAppointmentSchema,
  confirmAppointmentSchema,
  cancelAppointmentSchema,
  rescheduleAppointmentSchema,
  paginationSchema,
} from '../../utils/validation';
import { validate } from '../../middleware/validate';
import { authMiddleware, requirePatient, requireDoctor } from '../../middleware/auth';
import { AppError } from '../../utils/errors';

export const getAvailableSlots = asyncHandler(async (req: Request, res: Response) => {
  const { doctorId, date } = req.query;
  if (!doctorId || !date) {
    throw new AppError('doctorId and date are required', 400, 'MISSING_PARAMS');
  }
  const slots = await appointmentService.getAvailableSlots(doctorId as string, new Date(date as string));
  res.json({ success: true, data: { slots } });
});

export const bookAppointment = [
  authMiddleware,
  requirePatient,
  validate(bookAppointmentSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const patient = await req.user!;
    const appointment = await appointmentService.bookAppointment(
      patient.id,
      req.body.doctorId,
      new Date(req.body.slotStart),
      req.body.symptoms
    );
    res.status(201).json({ success: true, data: { appointment } });
  }),
];

export const getMyAppointments = [
  authMiddleware,
  requirePatient,
  validate(paginationSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const patient = await req.user!;
    const { page, limit, status } = req.query;
    const result = await appointmentService.getPatientAppointments(
      patient.id,
      status as any,
      parseInt(page as string) || 1,
      parseInt(limit as string) || 20
    );
    res.json({ success: true, data: result });
  }),
];

export const getAppointmentById = [
  authMiddleware,
  asyncHandler(async (req: Request, res: Response) => {
    const appointment = await appointmentService.getAppointmentById(req.params.id);
    // Check authorization
    const user = req.user!;
    const isPatient = appointment.patient.userId === user.id;
    const isDoctor = appointment.doctor.userId === user.id;
    if (!isPatient && !isDoctor && user.role !== 'ADMIN') {
      throw new AppError('Not authorized', 403, 'FORBIDDEN');
    }
    res.json({ success: true, data: { appointment } });
  }),
];

export const cancelAppointment = [
  authMiddleware,
  requirePatient,
  validate(cancelAppointmentSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user!;
    await appointmentService.cancelAppointment(req.body.appointmentId, user.id, req.body.reason, false);
    res.json({ success: true, message: 'Appointment cancelled successfully' });
  }),
];

export const rescheduleAppointment = [
  authMiddleware,
  requirePatient,
  validate(rescheduleAppointmentSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user!;
    const appointment = await appointmentService.rescheduleAppointment(
      req.body.appointmentId,
      user.id,
      new Date(req.body.newSlotStart),
      false
    );
    res.json({ success: true, data: { appointment } });
  }),
];

// Doctor routes
export const getDoctorAppointments = [
  authMiddleware,
  requireDoctor,
  validate(paginationSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const doctor = await req.user!;
    const doctorProfile = await doctorService.getDoctorById(doctor.id);
    const { page, limit, status } = req.query;
    const result = await appointmentService.getDoctorAppointments(
      doctorProfile.id,
      status as any,
      parseInt(page as string) || 1,
      parseInt(limit as string) || 20
    );
    res.json({ success: true, data: result });
  }),
];

export const completeAppointment = [
  authMiddleware,
  requireDoctor,
  asyncHandler(async (req: Request, res: Response) => {
    const doctor = await req.user!;
    const doctorProfile = await doctorService.getDoctorById(doctor.id);
    const { notes } = req.body;
    if (!notes || notes.length < 10) {
      throw new AppError('Notes are required (at least 10 characters)', 400, 'INVALID_NOTES');
    }
    const appointment = await appointmentService.completeAppointment(req.params.id, doctorProfile.id, notes);
    res.json({ success: true, data: { appointment } });
  }),
];