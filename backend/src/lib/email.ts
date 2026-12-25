import { logger } from './logger';

const RESEND_API_URL = 'https://api.resend.com/emails';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export interface SendOtpEmailParams {
  to: string;
  name?: string;
  otp: string;
  expiresMinutes?: number;
}

export async function sendPasswordResetOtpEmail({
  to,
  name,
  otp,
  expiresMinutes = 10,
}: SendOtpEmailParams): Promise<{ ok: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return { ok: false, error: 'RESEND_API_KEY is not configured' };
  }

  const from = process.env.EMAIL_FROM?.trim() || 'Green Godavari <onboarding@resend.dev>';
  const safeName = escapeHtml(name?.trim() || 'there');
  const safeOtp = escapeHtml(otp);

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; background: #F6F7F1; border-radius: 14px; color: #1f2b1f;">
      <h2 style="margin: 0 0 8px; color: #1f4d2b; font-size: 20px;">Green Godavari</h2>
      <p style="margin: 0 0 16px; font-size: 14px; color: #465446;">Hi ${safeName},</p>
      <p style="margin: 0 0 18px; font-size: 14px; line-height: 1.5; color: #2b382b;">
        Use the verification code below to reset your account password. This code expires in <strong>${expiresMinutes} minutes</strong>.
      </p>
      <div style="background: #ffffff; border: 1px solid #d5dec8; border-radius: 10px; padding: 16px; text-align: center; margin: 0 0 18px;">
        <span style="font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #1f4d2b; font-family: 'Courier New', monospace;">${safeOtp}</span>
      </div>
      <p style="margin: 0; font-size: 12px; color: #647364; line-height: 1.5;">
        If you did not request a password reset, you can safely ignore this email. Never share this code with anyone.
      </p>
    </div>
  `.trim();

  const text = `Hi ${name?.trim() || 'there'},\n\nYour Green Godavari password reset code is: ${otp}\n\nThis code expires in ${expiresMinutes} minutes. If you did not request this, please ignore this email.`;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);

    const response = await fetch(RESEND_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: `${otp} is your Green Godavari reset code`,
        html,
        text,
      }),
      signal: controller.signal,
    }).finally(() => clearTimeout(timeout));

    if (!response.ok) {
      const bodyText = await response.text().catch(() => '');
      logger.error(`Resend email API failed with status ${response.status}`, { detail: bodyText.slice(0, 300) });
      return { ok: false, error: `Email provider returned ${response.status}` };
    }

    return { ok: true };
  } catch (err: any) {
    logger.error('Failed to send email via Resend', { message: err?.message });
    return { ok: false, error: err?.message || 'Network error while sending email' };
  }
}
