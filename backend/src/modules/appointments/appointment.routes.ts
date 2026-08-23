import { Router } from 'express';
import * as appointmentController from './appointment.controller';

const router = Router();

// Public: Get available slots for a doctor on a date
router.get('/slots', appointmentController.getAvailableSlots);

// Patient routes
router.post('/', ...appointmentController.bookAppointment);
router.get('/', ...appointmentController.getMyAppointments);
router.get('/:id', ...appointmentController.getAppointmentById);
router.post('/cancel', ...appointmentController.cancelAppointment);
router.post('/reschedule', ...appointmentController.rescheduleAppointment);

// Doctor routes
router.get('/doctor/list', ...appointmentController.getDoctorAppointments);
router.post('/:id/complete', ...appointmentController.completeAppointment);

export default router;