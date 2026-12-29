import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import nodemailer from 'nodemailer';

import { DatabaseService } from '../../database/database.service';
import { hashPassword } from '../crypto/password';

const RESET_COLLECTION = 'password_reset_tokens';
const CODE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const MAX_ATTEMPTS = 5;

export class InvalidResetCodeError extends Error {
  constructor(message = 'Invalid or expired reset code. Please request a new one.') {
    super(message);
    this.name = 'InvalidResetCodeError';
  }
}

interface PasswordResetTokenDoc {
  readonly userId: string;
  readonly email: string;
  readonly codeHash: string;
  readonly tokenHash: string;
  readonly expiresAt: Date;
  readonly usedAt: Date | null;
  readonly attempts: number;
  readonly createdAt: Date;
}

function hashValue(value: string): string {
  return createHash('sha256').update(value.trim()).digest('hex');
}

function safeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);
  private indexReady = false;

  constructor(private readonly database: DatabaseService) {}

  private get tokenCollection() {
    return this.database.mongoDb.collection<PasswordResetTokenDoc>(RESET_COLLECTION);
  }

  private async ensureIndexes(): Promise<void> {
    if (this.indexReady) return;
    try {
      await this.tokenCollection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
      await this.tokenCollection.createIndex({ email: 1, usedAt: 1, createdAt: -1 });
      this.indexReady = true;
    } catch {
      // Non-fatal; retry on next call
    }
  }

  private resolveWebBaseUrl(requestOrigin?: string): string {
    const envUrl = process.env.WEB_APP_URL?.trim();
    if (envUrl) return envUrl.replace(/\/+$/, '');

    const allowedOrigins = (process.env.CORS_ORIGINS || '')
      .split(',')
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter(Boolean);

    if (requestOrigin) {
      const cleanOrigin = requestOrigin.trim().replace(/\/+$/, '');
      if (
        allowedOrigins.includes(cleanOrigin) ||
        (process.env.NODE_ENV !== 'production' &&
          /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cleanOrigin))
      ) {
        return cleanOrigin;
      }
    }

    if (process.env.NODE_ENV !== 'production') {
      const localOrigin = allowedOrigins.find((o) =>
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(o),
      );
      if (localOrigin) return localOrigin;
      return 'http://localhost:5173';
    }

    return 'https://domainexprt.com';
  }

  async requestReset(
    email: string,
    requestOrigin?: string,
    client: 'web' | 'mobile' = 'web',
  ): Promise<{ success: true; message: string }> {
    const normalizedEmail = email.trim().toLowerCase();
    const genericResponse = {
      success: true as const,
      message:
        client === 'mobile'
          ? 'If an account with this email exists, a 6-digit password reset code has been sent to your registered email.'
          : 'If an account with this email exists, a password reset link has been sent to your registered email.',
    };

    const collections = this.database.collections;
    const user = await collections.users.findOne({
      $or: [
        { normalizedEmail },
        { email: normalizedEmail },
      ],
    } as any);
    if (!user) {
      this.logger.warn(`Password reset requested for unmatched email (no user found)`);
      return genericResponse;
    }

    await this.ensureIndexes();

    const code = randomInt(100000, 1000000).toString();
    const token = randomBytes(32).toString('hex');
    const codeHash = hashValue(code);
    const tokenHash = hashValue(token);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + CODE_TTL_MS);

    await this.tokenCollection.deleteMany({ userId: user.id });
    await this.tokenCollection.insertOne({
      userId: user.id,
      email: normalizedEmail,
      codeHash,
      tokenHash,
      expiresAt,
      usedAt: null,
      attempts: 0,
      createdAt: now,
    });

    const baseUrl = this.resolveWebBaseUrl(requestOrigin);
    const resetLink = `${baseUrl}/reset-password?token=${encodeURIComponent(token)}&email=${encodeURIComponent(normalizedEmail)}`;

    await this.sendResetEmail(normalizedEmail, code, resetLink, client);
    return genericResponse;
  }

  async resetPassword(input: {
    email: string;
    code?: string;
    token?: string;
    newPassword: string;
  }): Promise<{ success: true; message: string }> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const cleanCode = input.code?.trim() || '';
    const cleanToken = input.token?.trim() || '';
    const now = new Date();

    const record = await this.tokenCollection.findOne(
      { email: normalizedEmail, usedAt: null },
      { sort: { createdAt: -1 } },
    );

    if (!record || record.expiresAt.getTime() <= now.getTime()) {
      throw new InvalidResetCodeError(
        'This password reset link or code is invalid or has expired. Please request a new one.',
      );
    }

    if (record.attempts >= MAX_ATTEMPTS) {
      throw new InvalidResetCodeError(
        'Too many invalid attempts. Please request a new password reset link.',
      );
    }

    let matched = false;
    if (cleanToken && record.tokenHash) {
      matched = safeHexEqual(hashValue(cleanToken), record.tokenHash);
    } else if (cleanCode) {
      matched = safeHexEqual(hashValue(cleanCode), record.codeHash);
    }

    if (!matched) {
      await this.tokenCollection.updateOne(
        { _id: (record as any)._id },
        { $inc: { attempts: 1 } },
      );
      throw new InvalidResetCodeError(
        cleanToken
          ? 'Invalid password reset link. Please request a new one.'
          : 'Invalid reset code. Please check and try again.',
      );
    }

    const newPasswordHash = await hashPassword(input.newPassword);
    const collections = this.database.collections;

    const existingCred = await collections.passwordCredentials.findOne({
      userId: record.userId,
    });
    if (existingCred) {
      await collections.passwordCredentials.updateOne(
        { userId: record.userId },
        { $set: { passwordHash: newPasswordHash, updatedAt: now } },
      );
    } else {
      await collections.passwordCredentials.insertOne({
        id: record.userId,
        userId: record.userId,
        passwordHash: newPasswordHash,
        createdAt: now,
        updatedAt: now,
      } as any);
    }

    await this.tokenCollection.updateOne(
      { _id: (record as any)._id },
      { $set: { usedAt: now } },
    );

    try {
      await collections.sessions.updateMany(
        { userId: record.userId, revokedAt: null },
        { $set: { revokedAt: now } },
      );
    } catch {
      // Non-fatal
    }

    return {
      success: true,
      message: 'Password reset successful. You can now sign in with your new password.',
    };
  }

  private async sendResetEmail(
    toEmail: string,
    code: string,
    resetLink: string,
    client: 'web' | 'mobile',
  ): Promise<void> {
    const host = process.env.SMTP_HOST?.trim();
    const user = process.env.SMTP_USER?.trim();
    const pass = process.env.SMTP_PASS?.trim();
    const port = Number(process.env.SMTP_PORT || 587);
    const secure = process.env.SMTP_SECURE === 'true' || port === 465;
    const from =
      process.env.SMTP_FROM?.trim() ||
      user ||
      'DomainExpert Support <no-reply@domainexprt.com>';

    if (!host || !user || !pass) {
      this.logger.warn(
        `SMTP credentials not configured (SMTP_HOST/SMTP_USER/SMTP_PASS). Cannot send password reset email to ${toEmail}.`,
      );
      if (process.env.NODE_ENV !== 'production') {
        if (client === 'mobile') {
          this.logger.warn(`[DEV ONLY] Password reset CODE for ${toEmail}: ${code}`);
        } else {
          this.logger.warn(`[DEV ONLY] Password reset LINK for ${toEmail}: ${resetLink}`);
        }
      }
      return;
    }

    try {
      const transporter = nodemailer.createTransport({
        host,
        port: Number.isFinite(port) ? port : 587,
        secure,
        auth: { user, pass },
      });

      const isMobile = client === 'mobile';
      const subject = isMobile
        ? 'DomainExpert — Your Password Reset Code'
        : 'DomainExpert — Reset Your Password';

      const textBody = isMobile
        ? [
            'Password Reset Verification Code',
            '================================',
            '',
            'We received a request to reset your DomainExpert password from the mobile app.',
            '',
            `Your 6-digit verification code is: ${code}`,
            '',
            'This code expires in 15 minutes.',
            '',
            'If you did not request a password reset, you can safely ignore this email.',
          ].join('\n')
        : [
            'Password Reset Request',
            '======================',
            '',
            'We received a request to reset your DomainExpert password.',
            '',
            'Click the link below to reset your password:',
            resetLink,
            '',
            'This link expires in 15 minutes.',
            '',
            'If you did not request a password reset, you can safely ignore this email.',
          ].join('\n');

      const htmlBody = isMobile
        ? `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 540px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden;">
          <div style="background: #321E48; color: #D9FFF4; padding: 20px 24px;">
            <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em; color: #65DCD5; font-weight: 700;">DomainExpert Security</div>
            <h2 style="margin: 6px 0 0; font-size: 20px;">Password Reset Code</h2>
          </div>
          <div style="padding: 24px; background: #ffffff; color: #1e293b;">
            <p style="margin: 0 0 16px; font-size: 14px; line-height: 1.6;">
              We received a request to reset the password for your DomainExpert account. Enter this 6-digit verification code in the mobile app:
            </p>
            <div style="margin: 22px 0; padding: 18px; border-radius: 12px; background: #f1f5f9; border: 1px solid #cbd5e1; text-align: center;">
              <div style="font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 6px;">Verification Code</div>
              <span style="font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #0f172a; font-family: monospace;">${code}</span>
            </div>
            <p style="margin: 0 0 10px; font-size: 13px; color: #475569;">
              This code will expire in <strong>15 minutes</strong>.
            </p>
            <p style="margin: 0; font-size: 12px; color: #64748b;">
              If you did not request this, you can safely ignore this email — your password will remain unchanged.
            </p>
          </div>
        </div>
      `
        : `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 540px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden;">
          <div style="background: #321E48; color: #D9FFF4; padding: 20px 24px;">
            <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em; color: #65DCD5; font-weight: 700;">DomainExpert Security</div>
            <h2 style="margin: 6px 0 0; font-size: 20px;">Reset Your Password</h2>
          </div>
          <div style="padding: 24px; background: #ffffff; color: #1e293b;">
            <p style="margin: 0 0 16px; font-size: 14px; line-height: 1.6;">
              We received a request to reset the password for your DomainExpert account. Click the button below to choose a new password:
            </p>
            <div style="margin: 22px 0; text-align: center;">
              <a href="${resetLink}" style="display: inline-block; padding: 13px 28px; border-radius: 10px; background: #321E48; color: #D9FFF4; font-weight: 700; font-size: 15px; text-decoration: none;">
                Reset Password
              </a>
            </div>
            <p style="margin: 0 0 14px; font-size: 12px; color: #475569; word-break: break-all;">
              Or copy and paste this link into your browser:<br />
              <a href="${resetLink}" style="color: #0284c7;">${resetLink}</a>
            </p>
            <p style="margin: 0 0 10px; font-size: 13px; color: #475569;">
              This link will expire in <strong>15 minutes</strong>.
            </p>
            <p style="margin: 0; font-size: 12px; color: #64748b;">
              If you did not request this, you can safely ignore this email — your password will remain unchanged.
            </p>
          </div>
        </div>
      `;

      await transporter.sendMail({
        from,
        to: toEmail,
        subject,
        text: textBody,
        html: htmlBody,
      });

      this.logger.log(`Password reset email (${client}) sent to ${toEmail}`);
    } catch (err: any) {
      this.logger.error(
        `Failed to send password reset email (${client}) to ${toEmail}: ${err?.message || err}`,
      );
    }
  }
}

