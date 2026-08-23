import { prisma } from '../../config/prisma';
import { AppError } from '../../utils/errors';
import { generateAccessToken, generateRefreshToken, verifyToken } from '../../utils/jwt';
import { storeGoogleTokens } from '../notifications/calendar.service';
import bcrypt from 'bcryptjs';

export async function registerUser(data: {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone?: string;
  role?: 'PATIENT' | 'DOCTOR' | 'ADMIN';
}) {
  const existing = await prisma.user.findUnique({ where: { email: data.email } });
  if (existing) {
    throw new AppError('Email already registered', 409, 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(data.password, 12);

  const user = await prisma.user.create({
    data: {
      email: data.email,
      passwordHash,
      firstName: data.firstName,
      lastName: data.lastName,
      phone: data.phone,
      role: data.role || 'PATIENT',
    },
  });

  // Create role-specific profile
  if (data.role === 'PATIENT' || !data.role) {
    await prisma.patient.create({ data: { userId: user.id } });
  } else if (data.role === 'DOCTOR') {
    await prisma.doctor.create({
      data: {
        userId: user.id,
        specialization: 'General',
        licenseNumber: `TEMP-${user.id.slice(0, 8)}`,
        consultationFee: 0,
      },
    });
  } else if (data.role === 'ADMIN') {
    await prisma.admin.create({ data: { userId: user.id } });
  }

  const accessToken = generateAccessToken({ userId: user.id, email: user.email, role: user.role });
  const refreshToken = generateRefreshToken({ userId: user.id, email: user.email, role: user.role });

  return { user: sanitizeUser(user), accessToken, refreshToken };
}

export async function loginUser(email: string, password: string) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    throw new AppError('Invalid credentials', 401, 'INVALID_CREDENTIALS');
  }

  if (!user.isActive) {
    throw new AppError('Account deactivated', 401, 'ACCOUNT_DEACTIVATED');
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    throw new AppError('Invalid credentials', 401, 'INVALID_CREDENTIALS');
  }

  const accessToken = generateAccessToken({ userId: user.id, email: user.email, role: user.role });
  const refreshToken = generateRefreshToken({ userId: user.id, email: user.email, role: user.role });

  return { user: sanitizeUser(user), accessToken, refreshToken };
}

export async function refreshAccessToken(refreshToken: string) {
  const payload = verifyToken(refreshToken);
  const user = await prisma.user.findUnique({ where: { id: payload.userId } });
  if (!user || !user.isActive) {
    throw new AppError('User not found or inactive', 401, 'UNAUTHORIZED');
  }

  const accessToken = generateAccessToken({ userId: user.id, email: user.email, role: user.role });
  const newRefreshToken = generateRefreshToken({ userId: user.id, email: user.email, role: user.role });

  return { accessToken, refreshToken: newRefreshToken };
}

export async function getGoogleAuthUrl(state?: string) {
  const { getGoogleAuthUrl: getAuthUrl } = await import('../notifications/calendar.service');
  return getAuthUrl(state);
}

export async function handleGoogleCallback(code: string, userId: string) {
  const tokens = await getTokensFromCode(code);
  await storeGoogleTokens(userId, tokens);
  return { success: true };
}

async function getTokensFromCode(code: string) {
  const { google } = await import('googleapis');
  const { config } = await import('../../config');

  const oauth2Client = new google.auth.OAuth2(
    config.google.clientId,
    config.google.clientSecret,
    config.google.redirectUri
  );

  const { tokens } = await oauth2Client.getToken(code);
  
  if (!tokens.access_token) {
    throw new Error('No access token received from Google');
  }

  return {
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token ?? undefined,
    expiry_date: tokens.expiry_date ?? undefined,
    scope: tokens.scope,
  };
}

export async function getCurrentUser(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      patient: true,
      doctor: true,
      admin: true,
    },
  });

  if (!user) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  return sanitizeUser(user);
}

export async function updateUserProfile(userId: string, data: {
  firstName?: string;
  lastName?: string;
  phone?: string;
  avatarUrl?: string;
}) {
  const user = await prisma.user.update({
    where: { id: userId },
    data,
  });

  return sanitizeUser(user);
}

export async function updatePatientProfile(userId: string, data: {
  dateOfBirth?: Date;
  gender?: string;
  address?: string;
  emergencyContact?: string;
  medicalHistory?: string;
  preferences?: any;
}) {
  const patient = await prisma.patient.findUnique({ where: { userId } });
  if (!patient) {
    throw new AppError('Patient profile not found', 404, 'PATIENT_NOT_FOUND');
  }

  return prisma.patient.update({
    where: { userId },
    data,
  });
}

export async function changePassword(userId: string, currentPassword: string, newPassword: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) {
    throw new AppError('Current password is incorrect', 400, 'INVALID_PASSWORD');
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);
  await prisma.user.update({ where: { id: userId }, data: { passwordHash } });

  return { success: true };
}

function sanitizeUser(user: any) {
  const { passwordHash, ...rest } = user;
  return rest;
}