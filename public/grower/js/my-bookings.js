const tbody = document.querySelector('#bookings-table tbody');
const message = document.getElementById('message');
const logoutLink = document.getElementById('logout-link');

function formatDateTime(iso) {
  return new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

async function requireLogin() {
  try {
    await api('/auth/me');
  } catch {
    window.location.href = '/grower/login.html';
  }
}

async function loadBookings() {
  const data = await api('/appointments/mine');
  tbody.innerHTML = data.appointments
    .map(
      (a) => `
      <tr>
        <td data-label="Dock">${a.resource_name}</td>
        <td data-label="Start">${formatDateTime(a.start_time)}</td>
        <td data-label="End">${formatDateTime(a.end_time)}</td>
        <td data-label="Status"><span class="status-badge status-${a.status}">${a.status}</span></td>
        <td data-label="">${
          a.status === 'booked'
            ? `<button class="danger" data-id="${a.id}">Cancel</button>`
            : ''
        }</td>
      </tr>`
    )
    .join('');
}

tbody.addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-id]');
  if (!btn) return;
  try {
    await api(`/appointments/${btn.dataset.id}/cancel`, { method: 'PATCH' });
    showSuccess(message, 'Booking cancelled.');
    loadBookings();
  } catch (err) {
    showError(message, err);
  }
});

logoutLink.addEventListener('click', async (e) => {
  e.preventDefault();
  await api('/auth/logout', { method: 'POST' });
  window.location.href = '/';
});

(async function init() {
  await requireLogin();
  await loadBookings();
})();
