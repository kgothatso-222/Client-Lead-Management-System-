// Cache DOM elements for the lead form, lead list, and filter dropdown.
const leadForm = document.getElementById('leadForm');
const leadsContainer = document.getElementById('leadsContainer');
const statusFilter = document.getElementById('statusFilter');

// Store lead data fetched from the backend.
let leads = [];

// Fetch all leads from the API and render them to the page.
async function fetchLeads() {
  const response = await fetch('/api/leads');
  leads = await response.json();
  renderLeads();
}

// Build CSS class string for a lead status badge.
function getBadgeClass(status) {
  return `badge ${status}`;
}

// Format an ISO date string into a readable local date/time value.
function formatDate(iso) {
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

// Render the lead cards based on the selected status filter.
function renderLeads() {
  const filter = statusFilter.value;
  const filtered = filter === 'all' ? leads : leads.filter((lead) => lead.status === filter);

  if (!filtered.length) {
    leadsContainer.innerHTML = '<p class="empty-state">No leads match this filter yet.</p>';
    return;
  }

  // Create HTML for each lead card and insert into the page.
  leadsContainer.innerHTML = filtered
    .map((lead) => {
      const notesHtml = lead.notes
        .map(
          (note) => `
          <article class="note-item">
            <time>${formatDate(note.createdAt)}</time>
            <p>${note.text}</p>
          </article>`
        )
        .join('');

      return `
      <article class="lead-card" data-id="${lead.id}">
        <header>
          <div>
            <h3>${lead.name}</h3>
            <span class="badge ${lead.status}">${lead.status}</span>
          </div>
          <button class="secondary" data-action="delete">Delete</button>
        </header>

        <div class="lead-meta">
          <div>Email: <strong>${lead.email}</strong></div>
          <div>Source: <strong>${lead.source}</strong></div>
          <div>Created: <strong>${formatDate(lead.createdAt)}</strong></div>
        </div>

        <div class="note-block">
          <label>
            Update status
            <select data-action="status" data-id="${lead.id}">
              <option value="new" ${lead.status === 'new' ? 'selected' : ''}>New</option>
              <option value="contacted" ${lead.status === 'contacted' ? 'selected' : ''}>Contacted</option>
              <option value="converted" ${lead.status === 'converted' ? 'selected' : ''}>Converted</option>
            </select>
          </label>
        </div>

        <div class="notes">
          <h4>Follow-up notes</h4>
          ${notesHtml || '<p>No notes yet.</p>'}
          <form class="note-form" data-id="${lead.id}">
            <textarea name="note" rows="3" placeholder="Add a follow-up note"></textarea>
            <button type="submit" class="secondary">Save note</button>
          </form>
        </div>
      </article>`;
    })
    .join('');

  attachLeadEvents();
}

// Attach event listeners to buttons, status selects, and note forms inside each lead card.
function attachLeadEvents() {
  leadsContainer.querySelectorAll('[data-action="delete"]').forEach((button) => {
    button.addEventListener('click', async () => {
      const leadCard = button.closest('.lead-card');
      const leadId = leadCard.dataset.id;

      await fetch(`/api/leads/${leadId}`, { method: 'DELETE' });
      fetchLeads();
    });
  });

  leadsContainer.querySelectorAll('[data-action="status"]').forEach((select) => {
    select.addEventListener('change', async (event) => {
      const leadId = event.target.dataset.id;
      const newStatus = event.target.value;
      const lead = leads.find((item) => item.id === leadId);
      if (!lead) return;

      await fetch(`/api/leads/${leadId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus, notes: lead.notes })
      });
      fetchLeads();
    });
  });

  leadsContainer.querySelectorAll('.note-form').forEach((form) => {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const leadId = form.dataset.id;
      const textarea = form.querySelector('textarea[name="note"]');
      const text = textarea.value.trim();
      if (!text) return;

      const lead = leads.find((item) => item.id === leadId);
      if (!lead) return;

      const updatedNotes = [
        ...lead.notes,
        { text, createdAt: new Date().toISOString() }
      ];

      await fetch(`/api/leads/${leadId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: updatedNotes, status: lead.status })
      });
      textarea.value = '';
      fetchLeads();
    });
  });
}

// Handle submission of the new lead form.
leadForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const formData = new FormData(leadForm);
  const payload = {
    name: formData.get('name'),
    email: formData.get('email'),
    source: formData.get('source'),
    status: formData.get('status')
  };

  await fetch('/api/leads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  leadForm.reset();
  fetchLeads();
});

// Re-render leads when the filter selection changes.
statusFilter.addEventListener('change', renderLeads);

// Load leads when the page first loads and handle potential errors.
fetchLeads().catch((error) => {
  leadsContainer.innerHTML = '<p class="empty-state">Unable to load leads. Please start the server and refresh.</p>';
  console.error(error);
});
