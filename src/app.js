import fs from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import { v4 as uuid } from 'uuid';
import { getConfig } from './config.js';
import { createMailer } from './email.js';
import { buildNewsletter } from './newsletter.js';
import { currentIsoWeek, JsonStore, ValidationError } from './store.js';

export async function createApp(options = {}) {
  const config = getConfig(options);
  await fs.mkdir(config.uploadDir, { recursive: true });

  const store = options.store ?? new JsonStore(config.dataFile);
  await store.init();

  const mailer = options.mailer ?? createMailer(config);
  const upload = createUpload(config.uploadDir);
  const app = express();

  app.locals.config = config;
  app.locals.store = store;
  app.locals.mailer = mailer;

  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use('/uploads', express.static(config.uploadDir));
  app.use(express.static(path.join(config.rootDir, 'public')));

  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/meta', (_req, res) => {
    res.json({
      currentWeek: currentIsoWeek(),
      publicAppUrl: config.publicAppUrl,
      emailImagesNeedPublicUrl: !config.publicAppUrl,
    });
  });

  app.get('/api/people', async (_req, res) => {
    res.json({ people: await store.listPeople() });
  });

  app.post('/api/people', async (req, res) => {
    const person = await store.upsertPerson(req.body);
    res.status(201).json({ person });
  });

  app.get('/api/recipients', async (_req, res) => {
    res.json({ recipients: await store.listRecipients() });
  });

  app.post('/api/recipients', async (req, res) => {
    const recipient = await store.addRecipient(req.body);
    res.status(201).json({ recipient });
  });

  app.delete('/api/recipients/:id', async (req, res) => {
    const removed = await store.removeRecipient(req.params.id);
    res.status(removed ? 204 : 404).send();
  });

  app.get('/api/memories', async (req, res) => {
    res.json({ memories: await store.listMemories({ week: req.query.week }) });
  });

  app.post('/api/memories', upload.array('photos', 12), async (req, res) => {
    const captions = toArray(req.body.photoCaptions);
    const photos = (req.files ?? []).map((file, index) => ({
      id: uuid(),
      originalName: file.originalname,
      filename: file.filename,
      mimeType: file.mimetype,
      size: file.size,
      caption: captions[index]?.trim() || '',
      url: `/uploads/${file.filename}`,
    }));

    const memory = await store.addMemory({
      personName: req.body.personName,
      personEmail: req.body.personEmail,
      week: req.body.week || currentIsoWeek(),
      highlightSummary: req.body.highlightSummary,
      photos,
    });

    res.status(201).json({ memory });
  });

  app.get('/api/newsletters/preview', async (req, res) => {
    const week = String(req.query.week || currentIsoWeek());
    const newsletter = await newsletterForWeek(store, config, week);
    res.json({ newsletter });
  });

  app.post('/api/newsletters/send', async (req, res) => {
    const week = String(req.body.week || currentIsoWeek());
    const recipients = await store.listRecipients();

    if (recipients.length === 0) {
      throw new ValidationError('Add at least one recipient before sending a newsletter.');
    }

    const newsletter = await newsletterForWeek(store, config, week);
    if (newsletter.memoryCount === 0) {
      throw new ValidationError('Add at least one memory before sending a newsletter.');
    }

    const subject = req.body.subject?.trim() || newsletter.subject;
    const record = await store.recordNewsletter({
      week,
      subject,
      html: newsletter.html,
      text: newsletter.text,
      recipientCount: recipients.length,
    });

    const deliveries = [];
    for (const recipient of recipients) {
      try {
        const info = await mailer.sendNewsletter({
          recipient,
          subject,
          html: newsletter.html,
          text: newsletter.text,
        });

        deliveries.push(
          await store.recordDelivery({
            newsletterId: record.id,
            recipient,
            status: 'sent',
            messageId: info.messageId,
          }),
        );
      } catch (error) {
        deliveries.push(
          await store.recordDelivery({
            newsletterId: record.id,
            recipient,
            status: 'failed',
            error: error.message,
          }),
        );
      }
    }

    res.status(202).json({
      newsletter: {
        ...record,
        html: undefined,
        text: undefined,
      },
      deliveries,
      sent: deliveries.filter((delivery) => delivery.status === 'sent').length,
      failed: deliveries.filter((delivery) => delivery.status === 'failed').length,
    });
  });

  app.use((error, _req, res, _next) => {
    if (error instanceof multer.MulterError) {
      res.status(400).json({ error: error.message });
      return;
    }

    const statusCode = error.statusCode || 500;
    res.status(statusCode).json({
      error: statusCode === 500 ? 'Something went wrong.' : error.message,
    });
  });

  return { app, store, config };
}

function createUpload(uploadDir) {
  const storage = multer.diskStorage({
    destination: (_req, _file, callback) => {
      callback(null, uploadDir);
    },
    filename: (_req, file, callback) => {
      const ext = path.extname(file.originalname).toLowerCase();
      callback(null, `${Date.now()}-${uuid()}${ext}`);
    },
  });

  return multer({
    storage,
    limits: {
      fileSize: 10 * 1024 * 1024,
      files: 12,
    },
    fileFilter: (_req, file, callback) => {
      if (!file.mimetype.startsWith('image/')) {
        callback(new ValidationError('Only image uploads are supported.'));
        return;
      }

      callback(null, true);
    },
  });
}

async function newsletterForWeek(store, config, week) {
  const memories = await store.listMemories({ week });
  return buildNewsletter({
    week,
    memories,
    publicAppUrl: config.publicAppUrl,
  });
}

function toArray(value) {
  if (Array.isArray(value)) return value;
  if (value === undefined || value === null) return [];
  return [String(value)];
}
