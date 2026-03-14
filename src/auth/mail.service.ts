import { Injectable } from "@nestjs/common";
import * as nodemailer from "nodemailer";

@Injectable()
export class MailService {
  private transporter: nodemailer.Transporter;

  constructor() {
    this.transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 587,
      secure: false, // true only for 465
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }

  async sendVerifyEmail(email: string, token: string) {
    const link = `${process.env.FRONTEND_URL}/verify-email?token=${token}`;

    await this.transporter.sendMail({
      to: email,
      subject: "Verify your email",
      html: `
        <h3>Welcome!</h3>
        <p>Please verify your email:</p>
        <a href="${link}">Verify Email</a>
      `,
    });
  }

  async sendResetPasswordEmail(email: string, token: string) {
    const link = `${process.env.FRONTEND_URL}/reset-password?token=${token}`;

    await this.transporter.sendMail({
      to: email,
      subject: "Reset your password",
      html: `
        <p>You requested a password reset.</p>
        <a href="${link}">Reset Password</a>
      `,
    });
  }

  async sendOtpEmail(email: string, otp: string) {
  await this.transporter.sendMail({
    to: email,
    subject: "Your login OTP",
    html: `
      <p>Your login OTP:</p>
      <h2>${otp}</h2>
      <p>Valid for 5 minutes.</p>
    `,
  });
}

async sendSuspiciousLoginAlert(data: {
  email: string;
  device: string;
  ipAddress: string;
  time: Date;
}) {
  await this.transporter.sendMail({
    to: data.email,
    subject: "⚠ New Login Detected",
    html: `
      <h2>New Login Alert</h2>
      <p>We detected a new login to your account.</p>

      <p><strong>Device:</strong> ${data.device}</p>
      <p><strong>IP Address:</strong> ${data.ipAddress}</p>
      <p><strong>Time:</strong> ${data.time.toLocaleString()}</p>

      <p>If this was you, you can ignore this message.</p>
      <p>If this was NOT you, please reset your password immediately.</p>
    `,
  });
}
}