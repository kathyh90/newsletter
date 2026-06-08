import nodemailer from 'nodemailer';

export function createMailer(config) {
  const transporter = createTransporter(config);

  return {
    async sendNewsletter({ from = config.emailFrom, recipient, subject, html, text }) {
      return transporter.sendMail({
        from,
        to: formatAddress(recipient),
        subject,
        html,
        text,
      });
    },
  };
}

function createTransporter(config) {
  if (config.smtp.host) {
    return nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      auth: config.smtp.user
        ? {
            user: config.smtp.user,
            pass: config.smtp.pass,
          }
        : undefined,
    });
  }

  return nodemailer.createTransport({
    jsonTransport: true,
  });
}

function formatAddress(recipient) {
  if (!recipient.name) return recipient.email;
  return `"${recipient.name.replaceAll('"', '\\"')}" <${recipient.email}>`;
}
