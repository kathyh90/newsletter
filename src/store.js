import fs from 'node:fs/promises';
import path from 'node:path';
import { v4 as uuid } from 'uuid';

const EMPTY_DATA = {
  people: [],
  recipients: [],
  memories: [],
  newsletters: [],
  deliveries: [],
};

export class JsonStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.writeQueue = Promise.resolve();
  }

  async init() {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });

    try {
      await fs.access(this.filePath);
    } catch {
      await this.writeAll(EMPTY_DATA);
    }
  }

  async readAll() {
    const raw = await fs.readFile(this.filePath, 'utf8');
    const parsed = JSON.parse(raw);

    return {
      ...EMPTY_DATA,
      ...parsed,
      people: parsed.people ?? [],
      recipients: parsed.recipients ?? [],
      memories: parsed.memories ?? [],
      newsletters: parsed.newsletters ?? [],
      deliveries: parsed.deliveries ?? [],
    };
  }

  async writeAll(data) {
    const nextData = {
      ...EMPTY_DATA,
      ...data,
    };

    this.writeQueue = this.writeQueue.then(() =>
      fs.writeFile(this.filePath, `${JSON.stringify(nextData, null, 2)}\n`, 'utf8'),
    );

    return this.writeQueue;
  }

  async update(mutator) {
    const data = await this.readAll();
    const result = await mutator(data);
    await this.writeAll(data);
    return result;
  }

  async listPeople() {
    const data = await this.readAll();
    return sortByName(data.people);
  }

  async upsertPerson({ name, email }) {
    const normalizedName = normalizeName(name);
    const normalizedEmail = normalizeEmail(email);

    return this.update((data) => {
      const existing = data.people.find(
        (person) => person.name.toLowerCase() === normalizedName.toLowerCase(),
      );

      if (existing) {
        if (normalizedEmail && !existing.email) existing.email = normalizedEmail;
        existing.updatedAt = new Date().toISOString();
        return existing;
      }

      const person = {
        id: uuid(),
        name: normalizedName,
        email: normalizedEmail || null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      data.people.push(person);
      return person;
    });
  }

  async listRecipients() {
    const data = await this.readAll();
    return sortByName(data.recipients);
  }

  async addRecipient({ name, email }) {
    const normalizedName = normalizeName(name);
    const normalizedEmail = requireEmail(email);

    return this.update((data) => {
      const existing = data.recipients.find(
        (recipient) => recipient.email.toLowerCase() === normalizedEmail.toLowerCase(),
      );

      if (existing) {
        existing.name = normalizedName || existing.name;
        existing.updatedAt = new Date().toISOString();
        return existing;
      }

      const recipient = {
        id: uuid(),
        name: normalizedName || normalizedEmail,
        email: normalizedEmail,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      data.recipients.push(recipient);
      return recipient;
    });
  }

  async removeRecipient(id) {
    return this.update((data) => {
      const before = data.recipients.length;
      data.recipients = data.recipients.filter((recipient) => recipient.id !== id);
      return before !== data.recipients.length;
    });
  }

  async listMemories({ week } = {}) {
    const data = await this.readAll();
    const memories = week
      ? data.memories.filter((memory) => memory.week === week)
      : data.memories;

    return memories
      .map((memory) => ({
        ...memory,
        person: data.people.find((person) => person.id === memory.personId) ?? null,
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async addMemory({ personName, personEmail, week, highlightSummary, photos }) {
    validateWeek(week);
    if (!highlightSummary?.trim() && photos.length === 0) {
      throw new ValidationError('Add a highlight summary or at least one photo.');
    }

    const person = await this.upsertPerson({ name: personName, email: personEmail });

    return this.update((data) => {
      const memory = {
        id: uuid(),
        personId: person.id,
        week,
        highlightSummary: String(highlightSummary || '').trim(),
        photos,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      data.memories.push(memory);
      return {
        ...memory,
        person,
      };
    });
  }

  async recordNewsletter({ week, subject, html, text, recipientCount }) {
    return this.update((data) => {
      const newsletter = {
        id: uuid(),
        week,
        subject,
        html,
        text,
        recipientCount,
        createdAt: new Date().toISOString(),
      };

      data.newsletters.push(newsletter);
      return newsletter;
    });
  }

  async recordDelivery({ newsletterId, recipient, status, messageId, error }) {
    return this.update((data) => {
      const delivery = {
        id: uuid(),
        newsletterId,
        recipient,
        status,
        messageId: messageId ?? null,
        error: error ?? null,
        createdAt: new Date().toISOString(),
      };

      data.deliveries.push(delivery);
      return delivery;
    });
  }
}

export class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
    this.statusCode = 400;
  }
}

export function currentIsoWeek(date = new Date()) {
  const copy = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = copy.getUTCDay() || 7;
  copy.setUTCDate(copy.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(copy.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((copy - yearStart) / 86400000 + 1) / 7);
  return `${copy.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

function normalizeName(value) {
  const name = String(value || '').trim();
  if (!name) throw new ValidationError('Name is required.');
  return name;
}

function normalizeEmail(value) {
  const email = String(value || '').trim();
  if (!email) return '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ValidationError('Enter a valid email address.');
  }
  return email;
}

function requireEmail(value) {
  const email = normalizeEmail(value);
  if (!email) throw new ValidationError('Email is required.');
  return email;
}

function validateWeek(value) {
  if (!/^\d{4}-W\d{2}$/.test(String(value || ''))) {
    throw new ValidationError('Week must use the format YYYY-W##.');
  }
}

function sortByName(records) {
  return [...records].sort((a, b) => a.name.localeCompare(b.name));
}
