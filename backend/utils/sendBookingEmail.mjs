import nodemailer from "nodemailer";
import QRCode from "qrcode";

let cachedTransporter = null;

function getTransporter() {
  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });
  }
  return cachedTransporter;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export const sendBookingEmail = async ({
  email,
  fullName,
  bookingId,
  movieName,
  seatType,
  seats,
  transactionId,
}) => {
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) return;

  const transporter = getTransporter();
  const seatsList = seats.join(", ");

  const qrData = JSON.stringify({
    bookingId: String(bookingId),
    transactionId: String(transactionId),
    movie: movieName,
    seatType,
    seats,
  });

  const qrBuffer = await QRCode.toBuffer(qrData, { width: 200 });

  const mailOptions = {
    from: process.env.EMAIL_USER,
    to: email,
    subject: `Quick Show – Booking Confirmed (#${escapeHtml(bookingId)})`,
    html: `
      <div style="font-family: sans-serif; max-width: 600px; margin:auto; padding:20px; background: #09090b; border-radius:16px; color:#f5f5f5;">
        <h2 style="text-align:center; color:#eab308; margin-bottom:8px;">Quick Show</h2>
        <h3 style="text-align:center; color:#e6e6e6; margin-bottom:20px;">Booking Confirmed!</h3>
        <p><strong>Booking ID:</strong> ${escapeHtml(bookingId)}</p>
        <p><strong>Transaction ID:</strong> ${escapeHtml(transactionId)}</p>
        <p><strong>Name:</strong> ${escapeHtml(fullName)}</p>
        <p><strong>Movie:</strong> ${escapeHtml(movieName)}</p>
        <p><strong>Seat Type:</strong> ${escapeHtml(seatType)}</p>
        <p><strong>Seats:</strong> ${escapeHtml(seatsList)}</p>
        <div style="text-align:center; margin-top:20px;">
          <img src="cid:qrCode" alt="Booking QR Code" style="width:200px; height:200px;"/>
          <p style="font-size:14px; color:#ccc; margin-top:8px;">Scan this QR at the theater entrance</p>
        </div>
      </div>
    `,
    attachments: [
      {
        filename: `booking-${bookingId}.png`,
        content: qrBuffer,
        cid: "qrCode",
      },
    ],
  };

  await transporter.sendMail(mailOptions);
};
