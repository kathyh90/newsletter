import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

export function getConfig(overrides = {}) {
  const dataDir = overrides.dataDir ?? process.env.DATA_DIR ?? path.join(rootDir, 'data');
  const uploadDir = overrides.uploadDir ?? process.env.UPLOAD_DIR ?? path.join(dataDir, 'uploads');

  return {
    rootDir,
    port: Number(overrides.port ?? process.env.PORT ?? 3000),
    dataDir,
    uploadDir,
    dataFile: overrides.dataFile ?? process.env.DATA_FILE ?? path.join(dataDir, 'newsletter.json'),
    publicAppUrl: trimTrailingSlash(overrides.publicAppUrl ?? process.env.PUBLIC_APP_URL ?? ''),
    emailFrom: overrides.emailFrom ?? process.env.EMAIL_FROM ?? 'Memories Newsletter <newsletter@example.com>',
    smtp: {
      host: overrides.smtp?.host ?? process.env.SMTP_HOST,
      port: Number(overrides.smtp?.port ?? process.env.SMTP_PORT ?? 587),
      secure: parseBoolean(overrides.smtp?.secure ?? process.env.SMTP_SECURE),
      user: overrides.smtp?.user ?? process.env.SMTP_USER,
      pass: overrides.smtp?.pass ?? process.env.SMTP_PASS,
    },
  };
}

function trimTrailingSlash(value) {
  return String(value || '').replace(/\/+$/, '');
}

function parseBoolean(value) {
  if (typeof value === 'boolean') return value;
  return String(value).toLowerCase() === 'true';
}
