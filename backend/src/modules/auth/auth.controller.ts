import { Request, Response } from 'express';
import * as authService from './auth.service';
import { asyncHandler } from '../../utils/asyncHandler';
import { registerSchema, loginSchema, googleAuthSchema } from '../../utils/validation';
import { validate } from '../../middleware/validate';

export const register = [
  validate(registerSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { user, accessToken, refreshToken } = await authService.registerUser(req.body);
    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
    });
    res.status(201).json({ success: true, data: { user, accessToken } });
  }),
];

export const login = [
  validate(loginSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { user, accessToken, refreshToken } = await authService.loginUser(req.body.email, req.body.password);
    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });
    res.json({ success: true, data: { user, accessToken } });
  }),
];

export const logout = asyncHandler(async (_req: Request, res: Response) => {
  res.clearCookie('refreshToken');
  res.json({ success: true, message: 'Logged out successfully' });
});

export const refresh = asyncHandler(async (req: Request, res: Response) => {
  const refreshToken = req.cookies?.refreshToken || req.body.refreshToken;
  if (!refreshToken) {
    return res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Refresh token required' } });
  }
  const { accessToken, refreshToken: newRefreshToken } = await authService.refreshAccessToken(refreshToken);
  res.cookie('refreshToken', newRefreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
  res.json({ success: true, data: { accessToken } });
});

export const googleAuthUrl = asyncHandler(async (req: Request, res: Response) => {
  const state = req.query.state as string | undefined;
  const url = await authService.getGoogleAuthUrl(state);
  res.json({ success: true, data: { url } });
});

export const googleCallback = [
  validate(googleAuthSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { code } = req.body;
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } });
    }
    await authService.handleGoogleCallback(code, userId);
    res.json({ success: true, message: 'Google Calendar connected successfully' });
  }),
];

export const getMe = asyncHandler(async (req: Request, res: Response) => {
  const user = await authService.getCurrentUser(req.user!.id);
  res.json({ success: true, data: { user } });
});

export const updateProfile = asyncHandler(async (req: Request, res: Response) => {
  const user = await authService.updateUserProfile(req.user!.id, req.body);
  res.json({ success: true, data: { user } });
});

export const updatePatientProfile = asyncHandler(async (req: Request, res: Response) => {
  const profile = await authService.updatePatientProfile(req.user!.id, req.body);
  res.json({ success: true, data: { profile } });
});

export const changePassword = asyncHandler(async (req: Request, res: Response) => {
  const { currentPassword, newPassword } = req.body;
  await authService.changePassword(req.user!.id, currentPassword, newPassword);
  res.json({ success: true, message: 'Password changed successfully' });
});