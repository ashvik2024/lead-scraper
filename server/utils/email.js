const nodemailer = require('nodemailer');

function createTransport() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return null;
  }
  return nodemailer.createTransport({
    host:   process.env.SMTP_HOST,
    port:   Number(process.env.SMTP_PORT) || 587,
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

async function sendPasswordReset(toEmail, resetUrl) {
  const transport = createTransport();
  if (!transport) {
    // SMTP not configured — log to console in dev so the dev can still test
    console.log(`\n  [DEV] Password reset link for ${toEmail}:\n  ${resetUrl}\n`);
    return { dev: true };
  }

  await transport.sendMail({
    from:    process.env.SMTP_FROM || process.env.SMTP_USER,
    to:      toEmail,
    subject: 'Reset your Contact Finder password',
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px">
        <h2 style="color:#1e293b;margin-bottom:8px">Reset your password</h2>
        <p style="color:#475569;margin-bottom:24px">
          Click the button below to set a new password. This link expires in 1 hour.
        </p>
        <a href="${resetUrl}"
           style="display:inline-block;background:#2563eb;color:#fff;text-decoration:none;
                  padding:12px 24px;border-radius:8px;font-weight:600">
          Reset Password
        </a>
        <p style="color:#94a3b8;margin-top:24px;font-size:13px">
          If you didn't request this, you can safely ignore this email.
        </p>
      </div>
    `,
  });

  return { sent: true };
}

async function sendWelcome(toEmail, name) {
  const transport = createTransport();
  if (!transport) return;

  await transport.sendMail({
    from:    process.env.SMTP_FROM || process.env.SMTP_USER,
    to:      toEmail,
    subject: 'Welcome to Contact Finder',
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px">
        <h2 style="color:#1e293b">Welcome${name ? `, ${name}` : ''}!</h2>
        <p style="color:#475569">Your Contact Finder account is ready. Start scraping leads from the dashboard.</p>
      </div>
    `,
  }).catch(() => {}); // fire-and-forget
}

module.exports = { sendPasswordReset, sendWelcome };
