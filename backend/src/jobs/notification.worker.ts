import { Worker, Job, Queue } from 'bullmq';
import { redis } from '../config/redis';
import { processPendingNotifications } from '../modules/notifications/notification.service';
import { sendPendingMedicationReminders } from '../modules/prescriptions/prescription.service';
import { cleanupExpiredHolds } from '../modules/appointments/slot-hold.service';
import { config } from '../config';

const notificationQueue = new Queue('notifications', { connection: redis });

const notificationWorker = new Worker(
  'notifications',
  async (job: Job) => {
    switch (job.name) {
      case 'process-notifications':
        await processPendingNotifications();
        break;
      case 'medication-reminders':
        await sendPendingMedicationReminders();
        break;
      case 'cleanup-holds':
        await cleanupExpiredHolds();
        break;
      default:
        console.warn(`Unknown job: ${job.name}`);
    }
  },
  { connection: redis, concurrency: 5 }
);

notificationWorker.on('completed', (job) => {
  console.log(`Job ${job.id} (${job.name}) completed`);
});

notificationWorker.on('failed', (job, err) => {
  console.error(`Job ${job?.id} (${job?.name}) failed:`, err);
});

notificationWorker.on('error', (err) => {
  console.error('Worker error:', err);
});

// Schedule recurring jobs
async function scheduleJobs() {
  // Process pending notifications every 30 seconds
  await notificationQueue.add(
    'process-notifications',
    {},
    { repeat: { every: 30000 }, removeOnComplete: 100, removeOnFail: 50 }
  );

  // Send medication reminders every minute
  await notificationQueue.add(
    'medication-reminders',
    {},
    { repeat: { every: 60000 }, removeOnComplete: 100, removeOnFail: 50 }
  );

  // Cleanup expired slot holds every 5 minutes
  await notificationQueue.add(
    'cleanup-holds',
    {},
    { repeat: { every: 300000 }, removeOnComplete: 50, removeOnFail: 20 }
  );

  console.log('Recurring jobs scheduled');
}

scheduleJobs().catch(console.error);

export { notificationWorker, notificationQueue };