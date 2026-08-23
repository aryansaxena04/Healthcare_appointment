import { google, calendar_v3 } from 'googleapis';
import { config } from '../../config';
import { AppError } from '../../utils/errors';
import { prisma } from '../../config/prisma';

const oauth2Client = new google.auth.OAuth2(
  config.google.clientId,
  config.google.clientSecret,
  config.google.redirectUri
);

export function getGoogleAuthUrl(state?: string): string {
  return oauth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: config.google.calendarScopes,
    prompt: 'consent',
    state,
  });
}

export async function getTokensFromCode(code: string) {
  const { tokens } = await oauth2Client.getToken(code);
  return tokens;
}

export async function setUserCredentials(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { googleTokens: true },
  });

  if (!user?.googleTokens) {
    throw new AppError('User has not connected Google Calendar', 400, 'GOOGLE_NOT_CONNECTED');
  }

  const { accessToken, refreshToken, expiryDate } = user.googleTokens;

  oauth2Client.setCredentials({
    access_token: accessToken,
    refresh_token: refreshToken,
    expiry_date: expiryDate.getTime(),
  });

  // Auto-refresh if expired
  if (Date.now() >= expiryDate.getTime()) {
    try {
      const { credentials } = await oauth2Client.refreshAccessToken();
      await prisma.googleToken.update({
        where: { userId },
        data: {
          accessToken: credentials.access_token!,
          expiryDate: new Date(credentials.expiry_date!),
        },
      });
      oauth2Client.setCredentials(credentials);
    } catch (error) {
      throw new AppError('Failed to refresh Google token', 401, 'GOOGLE_TOKEN_EXPIRED');
    }
  }

  return oauth2Client;
}

export async function createCalendarEvent(
  userId: string,
  event: {
    summary: string;
    description: string;
    start: Date;
    end: Date;
    attendees?: Array<{ email: string; name?: string }>;
  }
): Promise<string> {
  const auth = await setUserCredentials(userId);
  const calendar = google.calendar({ version: 'v3', auth });

  const response = await calendar.events.insert({
    calendarId: 'primary',
    requestBody: {
      summary: event.summary,
      description: event.description,
      start: {
        dateTime: event.start.toISOString(),
        timeZone: 'Asia/Kolkata',
      },
      end: {
        dateTime: event.end.toISOString(),
        timeZone: 'Asia/Kolkata',
      },
      attendees: event.attendees?.map((a) => ({ email: a.email, displayName: a.name })),
      reminders: {
        useDefault: false,
        overrides: [
          { method: 'email', minutes: 24 * 60 }, // 1 day before
          { method: 'popup', minutes: 30 }, // 30 min before
        ],
      },
    },
    sendUpdates: 'all',
  });

  return response.data.id || '';
}

export async function updateCalendarEvent(
  userId: string,
  eventId: string,
  event: {
    summary?: string;
    description?: string;
    start?: Date;
    end?: Date;
  }
): Promise<void> {
  const auth = await setUserCredentials(userId);
  const calendar = google.calendar({ version: 'v3', auth });

  await calendar.events.patch({
    calendarId: 'primary',
    eventId,
    requestBody: {
      summary: event.summary,
      description: event.description,
      start: event.start
        ? { dateTime: event.start.toISOString(), timeZone: 'Asia/Kolkata' }
        : undefined,
      end: event.end
        ? { dateTime: event.end.toISOString(), timeZone: 'Asia/Kolkata' }
        : undefined,
    },
    sendUpdates: 'all',
  });
}

export async function deleteCalendarEvent(userId: string, eventId: string): Promise<void> {
  const auth = await setUserCredentials(userId);
  const calendar = google.calendar({ version: 'v3', auth });

  await calendar.events.delete({
    calendarId: 'primary',
    eventId,
    sendUpdates: 'all',
  });
}

export async function disconnectGoogleCalendar(userId: string): Promise<void> {
  await prisma.googleToken.delete({ where: { userId } });
}

export async function storeGoogleTokens(
  userId: string,
  tokens: {
    access_token: string;
    refresh_token?: string;
    expiry_date?: number;
    scope?: string;
  }
): Promise<void> {
  await prisma.googleToken.upsert({
    where: { userId },
    create: {
      userId,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiryDate: tokens.expiry_date ? new Date(tokens.expiry_date) : new Date(Date.now() + 3600000),
      scope: tokens.scope || config.google.calendarScopes.join(' '),
    },
    update: {
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token ?? undefined,
      expiryDate: tokens.expiry_date ? new Date(tokens.expiry_date) : new Date(Date.now() + 3600000),
      scope: tokens.scope || config.google.calendarScopes.join(' '),
    },
  });
}