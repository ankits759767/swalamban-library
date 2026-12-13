import nodemailer from "nodemailer";

export function emailConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM && process.env.SMTP_USER && process.env.SMTP_PASS);
}

export async function sendAccountEmail(to: string, subject: string, url: string, body: string) {
  if (!emailConfigured()) return false;
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_PORT === "465",
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    connectionTimeout: 10_000,
    socketTimeout: 15_000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  await transporter.sendMail({ from: process.env.SMTP_FROM, to, subject, text: `${body}\n\n${url}\n\nThis link expires in 30 minutes. If you did not request it, ignore this email.` });
  return true;
}
