import nodemailer from 'nodemailer';
import { getSmtpConfig } from '../config/env.ts';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const emailService = {
  isConfigured(): boolean {
    return getSmtpConfig().configured;
  },

  async sendPasswordResetEmail(params: {
    to: string;
    fullName: string;
    resetUrl: string;
    expiresMinutes: number;
  }): Promise<void> {
    const smtp = getSmtpConfig();
    if (!smtp.configured) {
      throw new Error('SMTP email service is not configured.');
    }

    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.port === 465,
      auth: {
        user: smtp.user,
        pass: smtp.pass,
      },
    });

    const safeName = escapeHtml(params.fullName);
    const safeUrl = escapeHtml(params.resetUrl);

    const text = [
      `Hello ${params.fullName},`,
      '',
      'We received a request to reset your PeopleLedger password.',
      `Open this link to choose a new password (valid for ${params.expiresMinutes} minutes):`,
      params.resetUrl,
      '',
      'If you did not request this, you can safely ignore this email.',
    ].join('\n');

    const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f6f7f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;">
      <tr>
        <td style="padding:32px;">
          <p style="margin:0 0 12px;font-size:13px;font-weight:700;color:#1d4ed8;letter-spacing:0.04em;">PEOPLELEDGER</p>
          <h1 style="margin:0 0 12px;font-size:20px;font-weight:600;color:#0f172a;">Reset your password</h1>
          <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475569;">
            Hello ${safeName}, we received a request to reset the password for your account.
            Use the button below to set a new password. This link expires in ${params.expiresMinutes} minutes and can only be used once.
          </p>
          <p style="margin:0 0 24px;">
            <a href="${safeUrl}" style="display:inline-block;padding:12px 22px;background:#1d4ed8;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;border-radius:8px;">
              Reset password
            </a>
          </p>
          <p style="margin:0 0 8px;font-size:12px;color:#64748b;">Or copy and paste this link into your browser:</p>
          <p style="margin:0 0 20px;font-size:12px;color:#1d4ed8;word-break:break-all;">${safeUrl}</p>
          <p style="margin:0;font-size:12px;line-height:1.5;color:#64748b;border-top:1px solid #e2e8f0;padding-top:16px;">
            If you did not request a password reset, no action is needed and your password will stay the same.
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

    await transporter.sendMail({
      from: smtp.from,
      to: params.to,
      subject: 'Reset your PeopleLedger password',
      text,
      html,
    });
  },
};
