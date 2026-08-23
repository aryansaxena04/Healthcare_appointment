import { redis } from '../../config/redis';
import { config } from '../../config';
import { AppError } from '../../utils/errors';

const SLOT_HOLD_PREFIX = 'slot-hold:';
const SLOT_HOLD_TTL = config.slotHold.ttlMinutes * 60; // seconds

export function generateSlotKey(doctorId: string, slotStart: Date): string {
  return `${doctorId}:${slotStart.toISOString()}`;
}

export async function holdSlot(
  doctorId: string,
  slotStart: Date,
  userId: string
): Promise<boolean> {
  const slotKey = generateSlotKey(doctorId, slotStart);
  const holdKey = `${SLOT_HOLD_PREFIX}${slotKey}:${userId}`;

  // Use SET NX EX for atomic hold with TTL
  const result = await redis.set(holdKey, userId, 'EX', SLOT_HOLD_TTL, 'NX');

  if (result === 'OK') {
    // Also store in sorted set for cleanup
    await redis.zadd('slot-holds:active', Date.now() + SLOT_HOLD_TTL * 1000, holdKey);
    return true;
  }

  return false;
}

export async function releaseSlot(doctorId: string, slotStart: Date, userId: string): Promise<void> {
  const slotKey = generateSlotKey(doctorId, slotStart);
  const holdKey = `${SLOT_HOLD_PREFIX}${slotKey}:${userId}`;

  await redis.del(holdKey);
  await redis.zrem('slot-holds:active', holdKey);
}

export async function isSlotHeld(doctorId: string, slotStart: Date, userId?: string): Promise<boolean> {
  const slotKey = generateSlotKey(doctorId, slotStart);
  const pattern = `${SLOT_HOLD_PREFIX}${slotKey}:*`;

  const keys = await redis.keys(pattern);
  if (keys.length === 0) return false;

  if (userId) {
    const userHoldKey = `${SLOT_HOLD_PREFIX}${slotKey}:${userId}`;
    return keys.includes(userHoldKey);
  }

  return true;
}

export async function getSlotHolder(doctorId: string, slotStart: Date): Promise<string | null> {
  const slotKey = generateSlotKey(doctorId, slotStart);
  const pattern = `${SLOT_HOLD_PREFIX}${slotKey}:*`;

  const keys = await redis.keys(pattern);
  if (keys.length === 0) return null;

  // Get the userId from the key
  const holdKey = keys[0];
  const userId = holdKey.replace(`${SLOT_HOLD_PREFIX}${slotKey}:`, '');
  return userId;
}

export async function extendSlotHold(doctorId: string, slotStart: Date, userId: string): Promise<boolean> {
  const slotKey = generateSlotKey(doctorId, slotStart);
  const holdKey = `${SLOT_HOLD_PREFIX}${slotKey}:${userId}`;

  const exists = await redis.exists(holdKey);
  if (!exists) return false;

  await redis.expire(holdKey, SLOT_HOLD_TTL);
  await redis.zadd('slot-holds:active', Date.now() + SLOT_HOLD_TTL * 1000, holdKey);
  return true;
}

export async function cleanupExpiredHolds(): Promise<number> {
  const now = Date.now();
  const expiredKeys = await redis.zrangebyscore('slot-holds:active', 0, now);

  if (expiredKeys.length === 0) return 0;

  const pipeline = redis.pipeline();
  for (const key of expiredKeys) {
    pipeline.del(key);
  }
  pipeline.zrem('slot-holds:active', ...expiredKeys);
  await pipeline.exec();

  return expiredKeys.length;
}

export async function getActiveHoldsForDoctor(doctorId: string): Promise<Array<{ slotStart: Date; userId: string }>> {
  const pattern = `${SLOT_HOLD_PREFIX}${doctorId}:*`;
  const keys = await redis.keys(pattern);

  return keys.map((key) => {
    const parts = key.replace(SLOT_HOLD_PREFIX, '').split(':');
    const userId = parts.pop()!;
    const slotStartStr = parts.join(':');
    return {
      slotStart: new Date(slotStartStr),
      userId,
    };
  });
}