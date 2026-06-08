import { currentIsoWeek, ValidationError } from './store.js';

export function buildNewsletter({ week = currentIsoWeek(), memories, publicAppUrl = '' }) {
  if (!/^\d{4}-W\d{2}$/.test(week)) {
    throw new ValidationError('Week must use the format YYYY-W##.');
  }

  const grouped = groupByPerson(memories);
  const subject = `Weekly Memories Newsletter - ${week}`;
  const text = buildTextNewsletter({ week, grouped });
  const html = buildHtmlNewsletter({ week, grouped, publicAppUrl });

  return {
    week,
    subject,
    html,
    text,
    participantCount: grouped.length,
    memoryCount: memories.length,
  };
}

function groupByPerson(memories) {
  const byPerson = new Map();

  for (const memory of memories) {
    const person = memory.person ?? { id: memory.personId, name: 'Someone' };
    if (!byPerson.has(person.id)) {
      byPerson.set(person.id, {
        person,
        memories: [],
        photos: [],
      });
    }

    const group = byPerson.get(person.id);
    group.memories.push(memory);
    group.photos.push(...memory.photos);
  }

  return [...byPerson.values()].sort((a, b) => a.person.name.localeCompare(b.person.name));
}

function buildTextNewsletter({ week, grouped }) {
  if (grouped.length === 0) {
    return `Weekly Memories Newsletter - ${week}\n\nNo memories were submitted for this week yet.`;
  }

  const sections = grouped.map((group) => {
    const highlights = group.memories
      .map((memory) => memory.highlightSummary)
      .filter(Boolean)
      .map((summary) => `- ${summary}`)
      .join('\n');

    const photos = group.photos
      .map((photo) => `- ${photo.caption || photo.originalName || 'Photo'} (${photo.url})`)
      .join('\n');

    return [
      group.person.name,
      highlights ? `Highlights:\n${highlights}` : '',
      photos ? `Photos:\n${photos}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  });

  return [`Weekly Memories Newsletter - ${week}`, ...sections].join('\n\n');
}

function buildHtmlNewsletter({ week, grouped, publicAppUrl }) {
  const content =
    grouped.length === 0
      ? `<p class="empty">No memories were submitted for this week yet.</p>`
      : grouped.map((group) => personSection(group, publicAppUrl)).join('');

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Weekly Memories Newsletter - ${escapeHtml(week)}</title>
    <style>
      body {
        margin: 0;
        background: #f7efe6;
        color: #2b2a27;
        font-family: Arial, Helvetica, sans-serif;
      }
      .shell {
        margin: 0 auto;
        max-width: 720px;
        padding: 28px 18px 48px;
      }
      .hero {
        background: linear-gradient(135deg, #fcf2d9, #f6d6c5);
        border-radius: 28px;
        padding: 34px;
        text-align: center;
      }
      .eyebrow {
        color: #9d5f4b;
        font-size: 13px;
        font-weight: 700;
        letter-spacing: 0.16em;
        margin: 0 0 8px;
        text-transform: uppercase;
      }
      h1 {
        font-size: 34px;
        line-height: 1.15;
        margin: 0;
      }
      .subtitle {
        color: #6d655c;
        font-size: 16px;
        margin: 12px 0 0;
      }
      .person {
        background: #fffaf5;
        border: 1px solid #f0dfd2;
        border-radius: 22px;
        box-shadow: 0 16px 34px rgba(84, 55, 42, 0.08);
        margin-top: 22px;
        overflow: hidden;
      }
      .person-header {
        border-bottom: 1px solid #f0dfd2;
        padding: 22px 24px 16px;
      }
      .person h2 {
        font-size: 25px;
        margin: 0;
      }
      .highlights {
        color: #443f39;
        line-height: 1.55;
        margin: 12px 0 0;
        padding-left: 20px;
      }
      .photos {
        display: grid;
        gap: 16px;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        padding: 20px 24px 24px;
      }
      figure {
        margin: 0;
      }
      img {
        border-radius: 18px;
        display: block;
        height: auto;
        width: 100%;
      }
      figcaption {
        color: #6d655c;
        font-size: 14px;
        line-height: 1.45;
        margin-top: 8px;
      }
      .empty {
        background: #fffaf5;
        border-radius: 18px;
        color: #6d655c;
        padding: 24px;
        text-align: center;
      }
      .footer {
        color: #8f8178;
        font-size: 13px;
        margin-top: 28px;
        text-align: center;
      }
    </style>
  </head>
  <body>
    <main class="shell">
      <section class="hero">
        <p class="eyebrow">${escapeHtml(week)}</p>
        <h1>Weekly Memories Newsletter</h1>
        <p class="subtitle">A cozy roundup of photos, captions, and highlights from everyone.</p>
      </section>
      ${content}
      <p class="footer">Sent with care by the Memories Newsletter platform.</p>
    </main>
  </body>
</html>`;
}

function personSection(group, publicAppUrl) {
  const highlights = group.memories
    .map((memory) => memory.highlightSummary)
    .filter(Boolean)
    .map((summary) => `<li>${escapeHtml(summary)}</li>`)
    .join('');

  const photos = group.photos.map((photo) => photoFigure(photo, publicAppUrl)).join('');

  return `<section class="person">
  <div class="person-header">
    <h2>${escapeHtml(group.person.name)}</h2>
    ${
      highlights
        ? `<ul class="highlights">${highlights}</ul>`
        : '<p class="subtitle">Shared photos this week.</p>'
    }
  </div>
  ${photos ? `<div class="photos">${photos}</div>` : ''}
</section>`;
}

function photoFigure(photo, publicAppUrl) {
  const src = absoluteUrl(photo.url, publicAppUrl);
  const caption = photo.caption || photo.originalName || 'Photo memory';

  return `<figure>
  <img src="${escapeAttribute(src)}" alt="${escapeAttribute(caption)}" />
  <figcaption>${escapeHtml(caption)}</figcaption>
</figure>`;
}

function absoluteUrl(url, publicAppUrl) {
  if (!url || /^https?:\/\//.test(url)) return url;
  return `${publicAppUrl}${url}`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function escapeAttribute(value) {
  return escapeHtml(value).replaceAll('`', '&#96;');
}
