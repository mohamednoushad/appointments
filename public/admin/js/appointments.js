const dateFilter = document.getElementById('date-filter');
const resourceFilter = document.getElementById('resource-filter');
const statusFilter = document.getElementById('status-filter');
const tbody = document.querySelector('#appointments-table tbody');
const message = document.getElementById('message');
const logoutLink = document.getElementById('logout-link');

const ACTIONS = {
  booked: [
    { status: 'checked_in', label: 'Check In' },
    { status: 'no_show', label: 'No Show' },
    { status: 'cancelled', label: 'Cancel' },
  ],
  checked_in: [
    { status: 'completed', label: 'Complete' },
    { status: 'cancelled', label: 'Cancel' },
  ],
};

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function formatDateTime(iso) {
  return new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

async function requireAdmin() {
  try {
    const data = await api('/auth/me');
    if (data.user.role !== 'admin') throw new Error('not admin');
  } catch {
    window.location.href = '/admin/login.html';
  }
}

async function loadResourceOptions() {
  const data = await api('/admin/resources');
  resourceFilter.innerHTML =
    '<option value="">All</option>' +
    data.resources.map((r) => `<option value="${r.id}">${r.name}</option>`).join('');
}

async function loadAppointments() {
  const params = new URLSearchParams();
  if (dateFilter.value) params.set('date', dateFilter.value);
  if (resourceFilter.value) params.set('resource_id', resourceFilter.value);
  if (statusFilter.value) params.set('status', statusFilter.value);

  const data = await api(`/admin/appointments?${params.toString()}`);
  tbody.innerHTML = data.appointments
    .map((a) => {
      const actions = (ACTIONS[a.status] || [])
        .map((act) => `<button data-id="${a.id}" data-status="${act.status}">${act.label}</button>`)
        .join(' ');
      return `
      <tr>
        <td data-label="Dock">${a.resource_name}</td>
        <td data-label="Grower">${a.full_name || ''}</td>
        <td data-label="Company">${a.company_name || ''}</td>
        <td data-label="Start">${formatDateTime(a.start_time)}</td>
        <td data-label="End">${formatDateTime(a.end_time)}</td>
        <td data-label="Status"><span class="status-badge status-${a.status}">${a.status}</span></td>
        <td data-label="Actions">${actions}</td>
      </tr>`;
    })
    .join('');
}

tbody.addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-id]');
  if (!btn) return;
  try {
    await api(`/admin/appointments/${btn.dataset.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: btn.dataset.status }),
    });
    await loadAppointments();
  } catch (err) {
    showError(message, err);
  }
});

[dateFilter, resourceFilter, statusFilter].forEach((el) => el.addEventListener('change', loadAppointments));

logoutLink.addEventListener('click', async (e) => {
  e.preventDefault();
  await api('/auth/logout', { method: 'POST' });
  window.location.href = '/';
});

(async function init() {
  await requireAdmin();
  dateFilter.value = todayStr();
  await loadResourceOptions();
  await loadAppointments();
})();
