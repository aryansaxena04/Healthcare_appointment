import { Router } from 'express';
import * as prescriptionController from './prescription.controller';

const router = Router();

router.post('/', ...prescriptionController.createPrescription);
router.get('/appointment/:appointmentId', prescriptionController.getPrescriptionByAppointment);
router.get('/', prescriptionController.getMyPrescriptions);

export default router;