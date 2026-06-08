const memoryForm = document.querySelector('#memory-form');
const recipientForm = document.querySelector('#recipient-form');
const recipientList = document.querySelector('#recipient-list');
const photoFields = document.querySelector('#photo-fields');
const photoTemplate = document.querySelector('#photo-row-template');
const previewFrame = document.querySelector('#newsletter-preview');
const previewWeek = document.querySelector('#preview-week');
const subjectInput = document.querySelector('#subject');

const memoryStatus = document.querySelector('#memory-status');
const recipientStatus = document.querySelector('#recipient-status');
const previewStatus = document.querySelector('#preview-status');

document.querySelector('#add-photo').addEventListener('click', () => addPhotoRow());
document.querySelector('#refresh-preview').addEventListener('click', () => refreshPreview());
document.querySelector('#send-newsletter').addEventListener('click', () => sendNewsletter());

memoryForm.addEventListener('submit', saveMemory);
recipientForm.addEventListener('submit', saveRecipient);

await boot();

async function boot() {
  const meta = await getJson('/api/meta');
  for (const input of document.querySelectorAll('.week-input')) {
    input.value = meta.currentWeek;
  }

  addPhotoRow();
  await Promise.all([loadRecipients(), refreshPreview()]);

  if (meta.emailImagesNeedPublicUrl) {
    setStatus(
      previewStatus,
      'Tip: set PUBLIC_APP_URL in production so uploaded photos render inside email inboxes.',
    );
  }
}

async function saveMemory(event) {
  event.preventDefault();
  setStatus(memoryStatus, 'Saving memory...');

  try {
    const response = await fetch('/api/memories', {
      method: 'POST',
      body: new FormData(memoryForm),
    });
    await expectOk(response);

    setStatus(memoryStatus, 'Memory saved.', 'success');
    const week = memoryForm.elements.week.value;
    memoryForm.reset();
    memoryForm.elements.week.value = week;
    photoFields.replaceChildren();
    addPhotoRow();
    previewWeek.value = week;
    await refreshPreview();
  } catch (error) {
    setStatus(memoryStatus, error.message, 'error');
  }
}

async function saveRecipient(event) {
  event.preventDefault();
  setStatus(recipientStatus, 'Adding recipient...');

  try {
    const response = await fetch('/api/recipients', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(Object.fromEntries(new FormData(recipientForm))),
    });
    await expectOk(response);

    recipientForm.reset();
    setStatus(recipientStatus, 'Recipient saved.', 'success');
    await loadRecipients();
  } catch (error) {
    setStatus(recipientStatus, error.message, 'error');
  }
}

async function loadRecipients() {
  const { recipients } = await getJson('/api/recipients');
  recipientList.replaceChildren(
    ...recipients.map((recipient) => {
      const item = document.createElement('li');
      const details = document.createElement('div');
      const name = document.createElement('strong');
      const email = document.createElement('span');
      const remove = document.createElement('button');

      name.textContent = recipient.name;
      email.textContent = recipient.email;
      details.append(name, email);

      remove.className = 'icon-button';
      remove.type = 'button';
      remove.textContent = 'x';
      remove.setAttribute('aria-label', `Remove ${recipient.name}`);
      remove.addEventListener('click', () => removeRecipient(recipient.id));

      item.append(details, remove);
      return item;
    }),
  );
}

async function removeRecipient(id) {
  await fetch(`/api/recipients/${id}`, { method: 'DELETE' });
  await loadRecipients();
}

async function refreshPreview() {
  const week = previewWeek.value;
  setStatus(previewStatus, 'Refreshing preview...');

  try {
    const { newsletter } = await getJson(`/api/newsletters/preview?week=${encodeURIComponent(week)}`);
    previewFrame.srcdoc = newsletter.html;
    subjectInput.placeholder = newsletter.subject;
    setStatus(
      previewStatus,
      `${newsletter.memoryCount} memories from ${newsletter.participantCount} people in this issue.`,
      'success',
    );
  } catch (error) {
    setStatus(previewStatus, error.message, 'error');
  }
}

async function sendNewsletter() {
  setStatus(previewStatus, 'Sending newsletter...');

  try {
    const response = await fetch('/api/newsletters/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        week: previewWeek.value,
        subject: subjectInput.value,
      }),
    });
    const result = await expectOk(response);
    setStatus(
      previewStatus,
      `Newsletter sent to ${result.sent} recipients${result.failed ? `; ${result.failed} failed` : ''}.`,
      result.failed ? 'error' : 'success',
    );
  } catch (error) {
    setStatus(previewStatus, error.message, 'error');
  }
}

function addPhotoRow() {
  const row = photoTemplate.content.firstElementChild.cloneNode(true);
  row.querySelector('.remove-photo').addEventListener('click', () => {
    if (photoFields.children.length === 1) {
      row.querySelector('input[type="file"]').value = '';
      row.querySelector('input[type="text"]').value = '';
      return;
    }

    row.remove();
  });
  photoFields.append(row);
}

async function getJson(url) {
  const response = await fetch(url);
  return expectOk(response);
}

async function expectOk(response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body.error || 'Request failed.');
  }

  return body;
}

function setStatus(element, message, state) {
  element.textContent = message;
  element.className = `form-status${state ? ` ${state}` : ''}`;
}
