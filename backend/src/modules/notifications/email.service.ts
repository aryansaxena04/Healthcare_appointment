import nodemailer from 'nodemailer';
import { config } from '../../config';
import { AppError } from '../../utils/errors';

const transporter = nodemailer.createTransport({
  host: config.email.host,
  port: config.email.port,
  secure: config.email.secure,
  auth: {
    user: config.email.user,
    pass: config.email.password,
  },
});

transporter.verify((error) => {
  if (error) {
    console.error('Email transporter verification failed:', error);
  } else {
    console.log('Email transporter ready');
  }
});

export interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export async function sendEmail(options: EmailOptions): Promise<void> {
  try {
    await transporter.sendMail({
      from: `"Healthcare Appointments" <${config.email.user}>`,
      to: options.to,
      subject: options.subject,
      html: options.html,
      text: options.text || options.html.replace(/<[^>]*>/g, ''),
    });
  } catch (error) {
    console.error('Email send failed:', error);
    throw new AppError('Failed to send email', 500, 'EMAIL_SEND_FAILED');
  }
}

export function generateBookingConfirmationEmail(
  patientName: string,
  doctorName: string,
  appointmentDate: Date,
  appointmentTime: string,
  appointmentId: string
): { subject: string; html: string } {
  const formattedDate = appointmentDate.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return {
    subject: `Appointment Confirmed - ${formattedDate} at ${appointmentTime}`,
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
      </head>
      <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%); padding: 30px; border-radius: 12px 12px 0 0; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 24px;">Appointment Confirmed</h1>
        </div>
        <div style="background: #f8fafc; padding: 30px; border-radius: 0 0 12px 12px; border: 1px solid #e2e8f0;">
          <p style="font-size: 16px;">Hi <strong>${patientName}</strong>,</p>
          <p>Your appointment has been confirmed. Here are the details:</p>
          <div style="background: white; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #2563eb;">
            <p style="margin: 8px 0;"><strong>Doctor:</strong> Dr. ${doctorName}</p>
            <p style="margin: 8px 0;"><strong>Date:</strong> ${formattedDate}</p>
            <p style="margin: 8px 0;"><strong>Time:</strong> ${appointmentTime}</p>
            <p style="margin: 8px 0;"><strong>Appointment ID:</strong> ${appointmentId}</p>
          </div>
          <p>Please arrive 10 minutes before your scheduled time. If you need to reschedule or cancel, please do so at least 24 hours in advance.</p>
          <p style="color: #64748b; font-size: 14px;">This is an automated message. Please do not reply to this email.</p>
        </div>
      </body>
      </html>
    `,
  };
}

export function generateAppointmentReminderEmail(
  patientName: string,
  doctorName: string,
  appointmentDate: Date,
  appointmentTime: string,
  appointmentId: string
): { subject: string; html: string } {
  const formattedDate = appointmentDate.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return {
    subject: `Reminder: Appointment Tomorrow - ${formattedDate} at ${appointmentTime}`,
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
      </head>
      <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%); padding: 30px; border-radius: 12px 12px 0 0; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 24px;">Appointment Reminder</h1>
        </div>
        <div style="background: #f8fafc; padding: 30px; border-radius: 0 0 12px 12px; border: 1px solid #e2e8f0;">
          <p style="font-size: 16px;">Hi <strong>${patientName}</strong>,</p>
          <p>This is a reminder for your appointment tomorrow:</p>
          <div style="background: white; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #f59e0b;">
            <p style="margin: 8px 0;"><strong>Doctor:</strong> Dr. ${doctorName}</p>
            <p style="margin: 8px 0;"><strong>Date:</strong> ${formattedDate}</p>
            <p style="margin: 8px 0;"><strong>Time:</strong> ${appointmentTime}</p>
            <p style="margin: 8px 0;"><strong>Appointment ID:</strong> ${appointmentId}</p>
          </div>
          <p>Please arrive 10 minutes before your scheduled time. Bring any relevant medical records or test results.</p>
          <p style="color: #64748b; font-size: 14px;">This is an automated message. Please do not reply to this email.</p>
        </div>
      </body>
      </html>
    `,
  };
}

export function generateCancellationEmail(
  patientName: string,
  doctorName: string,
  appointmentDate: Date,
  appointmentTime: string,
  reason: string,
  cancelledBy: 'patient' | 'doctor'
): { subject: string; html: string } {
  const formattedDate = appointmentDate.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return {
    subject: `Appointment Cancelled - ${formattedDate} at ${appointmentTime}`,
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
      </head>
      <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%); padding: 30px; border-radius: 12px 12px 0 0; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 24px;">Appointment Cancelled</h1>
        </div>
        <div style="background: #f8fafc; padding: 30px; border-radius: 0 0 12px 12px; border: 1px solid #e2e8f0;">
          <p style="font-size: 16px;">Hi <strong>${patientName}</strong>,</p>
          <p>Your appointment has been cancelled by the ${cancelledBy === 'patient' ? 'patient' : 'doctor'}.</p>
          <div style="background: white; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #ef4444;">
            <p style="margin: 8px 0;"><strong>Doctor:</strong> Dr. ${doctorName}</p>
            <p style="margin: 8px 0;"><strong>Date:</strong> ${formattedDate}</p>
            <p style="margin: 8px 0;"><strong>Time:</strong> ${appointmentTime}</p>
            <p style="margin: 8px 0;"><strong>Reason:</strong> ${reason}</p>
          </div>
          <p>You can book a new appointment at your convenience.</p>
          <p style="color: #64748b; font-size: 14px;">This is an automated message. Please do not reply to this email.</p>
        </div>
      </body>
      </html>
    `,
  };
}

export function generateDoctorLeaveEmail(
  patientName: string,
  doctorName: string,
  appointmentDate: Date,
  appointmentTime: string,
  leaveReason: string
): { subject: string; html: string } {
  const formattedDate = appointmentDate.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return {
    subject: `Doctor Unavailable - Your Appointment on ${formattedDate}`,
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
      </head>
      <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%); padding: 30px; border-radius: 12px 12px 0 0; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 24px;">Doctor on Leave</h1>
        </div>
        <div style="background: #f8fafc; padding: 30px; border-radius: 0 0 12px 12px; border: 1px solid #e2e8f0;">
          <p style="font-size: 16px;">Hi <strong>${patientName}</strong>,</p>
          <p>Dr. ${doctorName} is on leave on your appointment date. Your appointment has been cancelled.</p>
          <div style="background: white; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #8b5cf6;">
            <p style="margin: 8px 0;"><strong>Doctor:</strong> Dr. ${doctorName}</p>
            <p style="margin: 8px 0;"><strong>Original Date:</strong> ${formattedDate}</p>
            <p style="margin: 8px 0;"><strong>Time:</strong> ${appointmentTime}</p>
            <p style="margin: 8px 0;"><strong>Reason:</strong> ${leaveReason}</p>
          </div>
          <p>We apologize for the inconvenience. Please book a new appointment with another doctor or when Dr. ${doctorName} returns.</p>
          <p style="color: #64748b; font-size: 14px;">This is an automated message. Please do not reply to this email.</p>
        </div>
      </body>
      </html>
    `,
  };
}

export function generateMedicationReminderEmail(
  patientName: string,
  medicationName: string,
  dosage: string,
  frequency: string,
  instructions?: string
): { subject: string; html: string } {
  return {
    subject: `Medication Reminder: ${medicationName}`,
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
      </head>
      <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #10b981 0%, #059669 100%); padding: 30px; border-radius: 12px 12px 0 0; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 24px;">Medication Reminder</h1>
        </div>
        <div style="background: #f8fafc; padding: 30px; border-radius: 0 0 12px 12px; border: 1px solid #e2e8f0;">
          <p style="font-size: 16px;">Hi <strong>${patientName}</strong>,</p>
          <p>Time to take your medication:</p>
          <div style="background: white; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #10b981;">
            <p style="margin: 8px 0;"><strong>Medication:</strong> ${medicationName}</p>
            <p style="margin: 8px 0;"><strong>Dosage:</strong> ${dosage}</p>
            <p style="margin: 8px 0;"><strong>Frequency:</strong> ${frequency}</p>
            ${instructions ? `<p style="margin: 8px 0;"><strong>Instructions:</strong> ${instructions}</p>` : ''}
          </div>
          <p>Take your medication as prescribed. If you have any questions, contact your doctor.</p>
          <p style="color: #64748b; font-size: 14px;">This is an automated message. Please do not reply to this email.</p>
        </div>
      </body>
      </html>
    `,
  };
}

export function generatePreVisitSummaryReadyEmail(
  patientName: string,
  doctorName: string,
  appointmentDate: Date
): { subject: string; html: string } {
  const formattedDate = appointmentDate.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return {
    subject: `Pre-Visit Summary Ready for ${formattedDate}`,
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
      </head>
      <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #06b6d4 0%, #0891b2 100%); padding: 30px; border-radius: 12px 12px 0 0; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 24px;">Pre-Visit Summary Ready</h1>
        </div>
        <div style="background: #f8fafc; padding: 30px; border-radius: 0 0 12px 12px; border: 1px solid #e2e8f0;">
          <p style="font-size: 16px;">Hi <strong>Dr. ${doctorName}</strong>,</p>
          <p>The AI-generated pre-visit summary for your patient <strong>${patientName}</strong> on ${formattedDate} is ready.</p>
          <p>Log in to your doctor portal to review the urgency level, chief complaint, and suggested questions before the appointment.</p>
          <p style="color: #64748b; font-size: 14px;">This is an automated message. Please do not reply to this email.</p>
        </div>
      </body>
      </html>
    `,
  };
}

export function generatePostVisitSummaryReadyEmail(
  patientName: string,
  doctorName: string,
  appointmentDate: Date
): { subject: string; html: string } {
  const formattedDate = appointmentDate.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return {
    subject: `Post-Visit Summary Available - ${formattedDate}`,
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
      </head>
      <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%); padding: 30px; border-radius: 12px 12px 0 0; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 24px;">Post-Visit Summary Ready</h1>
        </div>
        <div style="background: #f8fafc; padding: 30px; border-radius: 0 0 12px 12px; border: 1px solid #e2e8f0;">
          <p style="font-size: 16px;">Hi <strong>${patientName}</strong>,</p>
          <p>Your post-visit summary from your appointment with Dr. ${doctorName} on ${formattedDate} is now available.</p>
          <p>It includes a patient-friendly summary of your visit, medication schedule, and follow-up steps.</p>
          <p>Log in to your patient portal to view the complete summary.</p>
          <p style="color: #64748b; font-size: 14px;">This is an automated message. Please do not reply to this email.</p>
        </div>
      </body>
      </html>
    `,
  };
}