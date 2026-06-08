# Memories Newsletter

A small newsletter platform for collecting weekly photos, captions, and highlight summaries from
multiple people, compiling them into a polished issue, and sending that issue to everyone on an
email recipient list.

## Features

- Submit a person's weekly highlight summary.
- Upload photos with per-photo captions.
- Manage the email recipient list.
- Preview a compiled newsletter grouped by person.
- Send the newsletter to every recipient.
- Store submissions, recipients, newsletter records, and delivery attempts in a local JSON file.
- Use SMTP in production or a JSON email transport during local development/tests.

## Getting started

```bash
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000).

## Configuration

The app works locally without email credentials. Without SMTP settings, Nodemailer uses a JSON
transport, so send attempts are recorded without delivering real email.

Set these environment variables for production email delivery:

| Variable | Description |
| --- | --- |
| `PORT` | Server port. Defaults to `3000`. |
| `DATA_DIR` | Directory for JSON data and uploads. Defaults to `./data`. |
| `DATA_FILE` | JSON database path. Defaults to `./data/newsletter.json`. |
| `UPLOAD_DIR` | Uploaded image directory. Defaults to `./data/uploads`. |
| `PUBLIC_APP_URL` | Public base URL, such as `https://newsletter.example.com`. Required for uploaded images to render in email inboxes. |
| `EMAIL_FROM` | Sender address. Defaults to `Memories Newsletter <newsletter@example.com>`. |
| `SMTP_HOST` | SMTP host for real email delivery. |
| `SMTP_PORT` | SMTP port. Defaults to `587`. |
| `SMTP_SECURE` | Set to `true` for secure SMTP connections. |
| `SMTP_USER` | SMTP username. |
| `SMTP_PASS` | SMTP password. |

## Scripts

```bash
npm start    # run the web app
npm test     # run API tests
```

## API overview

- `POST /api/memories` - multipart form submission with `personName`, `personEmail`, `week`,
  `highlightSummary`, `photos`, and `photoCaptions`.
- `GET /api/newsletters/preview?week=YYYY-W##` - preview the compiled newsletter.
- `POST /api/recipients` - add an email recipient.
- `DELETE /api/recipients/:id` - remove an email recipient.
- `POST /api/newsletters/send` - send the selected week's newsletter to all recipients.
