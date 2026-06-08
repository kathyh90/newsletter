import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';

let tempDir;

beforeEach(async () => {
  tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'newsletter-test-'));
});

afterEach(async () => {
  await fs.rm(tempDir, { recursive: true, force: true });
});

test('collects a weekly memory and renders it into a newsletter preview', async () => {
  const { app } = await createTestApp();

  await request(app)
    .post('/api/memories')
    .field('personName', 'Avery')
    .field('week', '2026-W23')
    .field('highlightSummary', 'Built a backyard obstacle course.')
    .expect(201);

  const preview = await request(app)
    .get('/api/newsletters/preview?week=2026-W23')
    .expect(200);

  assert.equal(preview.body.newsletter.week, '2026-W23');
  assert.equal(preview.body.newsletter.memoryCount, 1);
  assert.equal(preview.body.newsletter.participantCount, 1);
  assert.match(preview.body.newsletter.html, /Avery/);
  assert.match(preview.body.newsletter.text, /backyard obstacle course/);
});

test('adds recipients and sends the compiled newsletter through the mailer', async () => {
  const sent = [];
  const mailer = {
    async sendNewsletter(message) {
      sent.push(message);
      return { messageId: `test-${sent.length}` };
    },
  };
  const { app } = await createTestApp({ mailer });

  await request(app)
    .post('/api/recipients')
    .send({ name: 'Grandma Jo', email: 'jo@example.com' })
    .expect(201);

  await request(app)
    .post('/api/memories')
    .field('personName', 'Mina')
    .field('week', '2026-W23')
    .field('highlightSummary', 'Won the spelling bee.')
    .expect(201);

  const response = await request(app)
    .post('/api/newsletters/send')
    .send({ week: '2026-W23', subject: 'Our week together' })
    .expect(202);

  assert.equal(response.body.sent, 1);
  assert.equal(response.body.failed, 0);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].recipient.email, 'jo@example.com');
  assert.equal(sent[0].subject, 'Our week together');
  assert.match(sent[0].html, /Mina/);
});

test('does not send a newsletter until at least one recipient exists', async () => {
  const { app } = await createTestApp();

  await request(app)
    .post('/api/memories')
    .field('personName', 'Sam')
    .field('week', '2026-W23')
    .field('highlightSummary', 'Learned to ride a bike.')
    .expect(201);

  const response = await request(app)
    .post('/api/newsletters/send')
    .send({ week: '2026-W23' })
    .expect(400);

  assert.match(response.body.error, /recipient/i);
});

async function createTestApp(options = {}) {
  return createApp({
    dataDir: tempDir,
    uploadDir: path.join(tempDir, 'uploads'),
    dataFile: path.join(tempDir, 'newsletter.json'),
    publicAppUrl: 'https://newsletter.example.test',
    ...options,
  });
}
