import { Resend } from 'resend';
export const sendVerificationEmail = async (user, token) => {
  if (!process.env.RESEND_API_KEY) return;
  const url = `${process.env.CLIENT_URL}/verify-email?token=${token}`;
  const resend = new Resend(process.env.RESEND_API_KEY);
  await resend.emails.send({
    from: process.env.EMAIL_FROM || 'Dayflow <onboarding@resend.dev>',
    to: user.email,
    subject: 'Verify your Dayflow account',
    html: `<div style="font-family:Arial,sans-serif;line-height:1.6"><h2>Welcome to Dayflow</h2><p>Confirm your email address to activate your account.</p><p><a href="${url}" style="background:#0d5c55;color:white;padding:12px 18px;border-radius:8px;text-decoration:none">Verify email</a></p><p>This link expires in 24 hours.</p></div>`
  });
};
