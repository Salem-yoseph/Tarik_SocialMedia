const nodemailer = require('nodemailer');
const { EMAIL_HOST, EMAIL_PORT, EMAIL_USER, EMAIL_PASS, APP_URL } = require('../config');

function isSmtpConfigured() {
  return Boolean(EMAIL_HOST && EMAIL_USER && EMAIL_PASS);
}

function createTransporter() {
  return nodemailer.createTransport({
    host: EMAIL_HOST,
    port: EMAIL_PORT,
    secure: EMAIL_PORT === 465,
    auth: {
      user: EMAIL_USER,
      pass: EMAIL_PASS,
    },
  });
}

function escapeHtmlText(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function sendMailOrLog({ to, subject, text, html, fallbackLabel, fallbackUrl }) {
  if (!isSmtpConfigured()) {
    console.log(`[Email Fallback - ${fallbackLabel}] To: ${to} | Link: ${fallbackUrl}`);
    return { sent: false, mode: 'console', link: fallbackUrl };
  }

  try {
    const transporter = createTransporter();
    await transporter.sendMail({
      from: `"Tarik (ታሪክ)" <${EMAIL_USER}>`,
      to,
      subject,
      text,
      html,
    });
    return { sent: true, mode: 'smtp', link: fallbackUrl };
  } catch (err) {
    console.error(`[Email Error - ${fallbackLabel}] Failed to send via SMTP:`, err.message);
    console.log(`[Email Fallback - ${fallbackLabel}] To: ${to} | Link: ${fallbackUrl}`);
    return { sent: false, mode: 'console', link: fallbackUrl };
  }
}

async function sendVerificationEmail({ to, fullName, token }) {
  const verifyUrl = `${APP_URL}/?verifyToken=${encodeURIComponent(token)}`;
  const safeName = escapeHtmlText(fullName || 'there');

  return sendMailOrLog({
    to,
    subject: 'Verify your Tarik (ታሪክ) email address',
    text: `Selam ${fullName || 'there'},\n\nWelcome to Tarik! Verify your email address by visiting:\n${verifyUrl}\n\nThis link expires in 24 hours.`,
    html: `
      <div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#1c1917;">
        <h2 style="color:#146c43;margin-top:0;">Welcome to Tarik (ታሪክ)</h2>
        <p>Selam ${safeName},</p>
        <p>Please verify your email address by clicking the button below:</p>
        <p style="margin:24px 0;">
          <a href="${verifyUrl}" style="background:#146c43;color:#ffffff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600;display:inline-block;">
            Verify Email Address
          </a>
        </p>
        <p style="font-size:13px;color:#6f675b;">Or copy and paste this link: ${escapeHtmlText(verifyUrl)}</p>
        <p style="font-size:13px;color:#6f675b;">This link expires in 24 hours.</p>
      </div>
    `,
    fallbackLabel: 'Verification',
    fallbackUrl: verifyUrl,
  });
}

async function sendPasswordResetEmail({ to, fullName, token }) {
  const resetUrl = `${APP_URL}/?resetToken=${encodeURIComponent(token)}`;
  const safeName = escapeHtmlText(fullName || 'there');

  return sendMailOrLog({
    to,
    subject: 'Reset your Tarik (ታሪክ) password',
    text: `Selam ${fullName || 'there'},\n\nWe received a request to reset your Tarik password. Open this link to set a new password:\n${resetUrl}\n\nThis link expires in 1 hour. If you didn't request this, you can safely ignore this message.`,
    html: `
      <div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#1c1917;">
        <h2 style="color:#146c43;margin-top:0;">Reset your Tarik password</h2>
        <p>Selam ${safeName},</p>
        <p>Click the button below to choose a new password for your Tarik account:</p>
        <p style="margin:24px 0;">
          <a href="${resetUrl}" style="background:#146c43;color:#ffffff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600;display:inline-block;">
            Reset Password
          </a>
        </p>
        <p style="font-size:13px;color:#6f675b;">Or copy and paste this link: ${escapeHtmlText(resetUrl)}</p>
        <p style="font-size:13px;color:#6f675b;">This link expires in 1 hour. If you did not request a password reset, you can ignore this email.</p>
      </div>
    `,
    fallbackLabel: 'Password Reset',
    fallbackUrl: resetUrl,
  });
}

module.exports = {
  isSmtpConfigured,
  sendVerificationEmail,
  sendPasswordResetEmail,
};
