const nodemailer = require('nodemailer');
const config = require('../config/constants');

const transporter = nodemailer.createTransport({
  host: config.email.host,
  port: config.email.port,
  secure: false,
  auth: {
    user: config.email.user,
    pass: config.email.pass
  }
});

const sendEmail = async (to, subject, html) => {
  try {
    await transporter.sendMail({
      from: `"Smart Parking System" <${config.email.user}>`,
      to,
      subject,
      html
    });
    console.log(`📧 Email sent to ${to}`);
  } catch (error) {
    console.error('Email error:', error.message);
  }
};

const sendBookingConfirmation = async (user, reservation) => {
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center;">
        <h1 style="color: white; margin: 0;">🅿️ Smart Parking</h1>
      </div>
      <div style="padding: 30px; background: #f8f9fa;">
        <h2>Booking Confirmed!</h2>
        <p>Hi ${user.firstName},</p>
        <p>Your parking reservation has been confirmed:</p>
        <div style="background: white; padding: 20px; border-radius: 10px; margin: 20px 0;">
          <p><strong>Vehicle:</strong> ${reservation.vehicleNumber}</p>
          <p><strong>Start:</strong> ${new Date(reservation.startTime).toLocaleString()}</p>
          <p><strong>End:</strong> ${new Date(reservation.endTime).toLocaleString()}</p>
          <p><strong>Amount:</strong> ₹${reservation.totalAmount}</p>
        </div>
        <p>Show your QR code at entry for quick check-in.</p>
      </div>
    </div>
  `;
  await sendEmail(user.email, 'Parking Reservation Confirmed', html);
};

const sendExpiryReminder = async (user, reservation) => {
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <div style="background: #ff6b6b; padding: 30px; text-align: center;">
        <h1 style="color: white;">⏰ Parking Expiry Reminder</h1>
      </div>
      <div style="padding: 30px;">
        <p>Hi ${user.firstName},</p>
        <p>Your parking reservation for vehicle <strong>${reservation.vehicleNumber}</strong> is expiring soon.</p>
        <p>End time: ${new Date(reservation.endTime).toLocaleString()}</p>
        <p>Please exit the parking zone or extend your reservation.</p>
      </div>
    </div>
  `;
  await sendEmail(user.email, 'Parking Reservation Expiring Soon', html);
};

const sendPasswordResetEmail = async (user, resetUrl) => {
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <div style="background: linear-gradient(135deg, #00838f, #4fb3bf); padding: 30px; text-align: center; border-radius: 12px 12px 0 0;">
        <h1 style="color: white; margin: 0;">🔐 Password Reset</h1>
      </div>
      <div style="padding: 30px; background: #f8f9fa; border-radius: 0 0 12px 12px;">
        <h2 style="color: #333;">Hi ${user.firstName},</h2>
        <p style="color: #555; font-size: 15px;">We received a request to reset your password for your Smart Parking account.</p>
        <div style="text-align: center; margin: 30px 0;">
          <a href="${resetUrl}" style="background: linear-gradient(135deg, #00838f, #4fb3bf); color: white; padding: 14px 32px; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 16px; display: inline-block;">Reset Password</a>
        </div>
        <p style="color: #777; font-size: 13px;">This link will expire in <strong>1 hour</strong>.</p>
        <p style="color: #777; font-size: 13px;">If you didn't request this, please ignore this email.</p>
        <hr style="border: none; border-top: 1px solid #ddd; margin: 20px 0;">
        <p style="color: #999; font-size: 12px;">Smart Parking System &bull; Jaipur, Rajasthan</p>
      </div>
    </div>
  `;
  await sendEmail(user.email, 'Reset Your Password - Smart Parking', html);
};

module.exports = { sendEmail, sendBookingConfirmation, sendExpiryReminder, sendPasswordResetEmail };
