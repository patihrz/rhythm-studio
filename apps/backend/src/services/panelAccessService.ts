import crypto from 'crypto';
import prisma from '../db';

const PANEL_PIN_KEY = 'panel_pin_hash';

function hashPin(pin: string, salt: string): string {
  return crypto.scryptSync(pin, salt, 32).toString('hex');
}

export class PanelAccessService {
  public static async hasPin(): Promise<boolean> {
    const row = await prisma.systemSetting.findUnique({ where: { key: PANEL_PIN_KEY } });
    return Boolean(row?.value);
  }

  public static async setPin(pin: string): Promise<void> {
    const clean = pin.trim();
    if (clean.length < 4 || clean.length > 32) {
      throw new Error('PIN panel harus 4–32 karakter.');
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const value = `${salt}:${hashPin(clean, salt)}`;
    await prisma.systemSetting.upsert({
      where: { key: PANEL_PIN_KEY },
      create: { key: PANEL_PIN_KEY, value },
      update: { value },
    });
  }

  public static async verifyPin(pin?: string | null): Promise<boolean> {
    if (!pin) return false;
    const row = await prisma.systemSetting.findUnique({ where: { key: PANEL_PIN_KEY } });
    if (!row?.value) return false;
    const [salt, expected] = row.value.split(':');
    if (!salt || !expected) return false;
    const actual = hashPin(pin.trim(), salt);
    try {
      return crypto.timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(expected, 'hex'));
    } catch {
      return false;
    }
  }
}
