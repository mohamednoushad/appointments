const resourceForm = document.getElementById('resource-form');
const resourceMessage = document.getElementById('resource-message');
const resourcesTbody = document.querySelector('#resources-table tbody');
const resourceSelect = document.getElementById('resource-select');

const ruleForm = document.getElementById('rule-form');
const rulesTbody = document.querySelector('#rules-table tbody');

const exceptionForm = document.getElementById('exception-form');
const exceptionsTbody = document.querySelector('#exceptions-table tbody');
const availabilityMessage = document.getElementById('availability-message');

const logoutLink = document.getElementById('logout-link');

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

async function requireAdmin() {
  try {
    const data = await api('/auth/me');
    if (data.user.role !== 'admin') throw new Error('not admin');
  } catch {
    window.location.href = '/admin/login.html';
  }
}

async function loadResources() {
  const data = await api('/admin/resources');
  resourcesTbody.innerHTML = data.resources
    .map(
      (r) => `
      <tr>
        <td data-label="Name">${r.name}</td>
        <td data-label="Type">${r.resource_type}</td>
        <td data-label="Slot (min)">${r.slot_duration_minutes}</td>
        <td data-label="Active">${r.is_active ? 'Yes' : 'No'}</td>
        <td data-label=""><button class="secondary toggle-active" data-id="${r.id}" data-active="${r.is_active}">
          ${r.is_active ? 'Deactivate' : 'Activate'}
        </button></td>
      </tr>`
    )
    .join('');

  const currentSelection = resourceSelect.value;
  resourceSelect.innerHTML = data.resources.map((r) => `<option value="${r.id}">${r.name}</option>`).join('');
  if (currentSelection) resourceSelect.value = currentSelection;
}

resourceForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = Object.fromEntries(new FormData(resourceForm).entries());
  body.slot_duration_minutes = Number(body.slot_duration_minutes);
  try {
    await api('/admin/resources', { method: 'POST', body: JSON.stringify(body) });
    resourceForm.reset();
    showSuccess(resourceMessage, 'Resource added.');
    await loadResources();
    await loadRulesAndExceptions();
  } catch (err) {
    showError(resourceMessage, err);
  }
});

resourcesTbody.addEventListener('click', async (e) => {
  const btn = e.target.closest('.toggle-active');
  if (!btn) return;
  const isActive = btn.dataset.active === 'true';
  try {
    await api(`/admin/resources/${btn.dataset.id}`, {
      method: 'PUT',
      body: JSON.stringify({ is_active: !isActive }),
    });
    await loadResources();
  } catch (err) {
    showError(resourceMessage, err);
  }
});

async function loadRulesAndExceptions() {
  const resourceId = resourceSelect.value;
  if (!resourceId) return;

  const rulesData = await api(`/admin/resources/${resourceId}/rules`);
  rulesTbody.innerHTML = rulesData.rules
    .map(
      (r) => `
      <tr>
        <td data-label="Day">${DAY_NAMES[r.day_of_week]}</td>
        <td data-label="Start">${r.start_time}</td>
        <td data-label="End">${r.end_time}</td>
        <td data-label=""><button class="danger delete-rule" data-id="${r.id}">Delete</button></td>
      </tr>`
    )
    .join('');

  const exceptionsData = await api(`/admin/resources/${resourceId}/exceptions`);
  exceptionsTbody.innerHTML = exceptionsData.exceptions
    .map(
      (ex) => `
      <tr>
        <td data-label="Date">${ex.exception_date}</td>
        <td data-label="Type">${ex.exception_type}</td>
        <td data-label="Start">${ex.start_time || '(whole day)'}</td>
        <td data-label="End">${ex.end_time || ''}</td>
        <td data-label="Reason">${ex.reason || ''}</td>
        <td data-label=""><button class="danger delete-exception" data-id="${ex.id}">Delete</button></td>
      </tr>`
    )
    .join('');
}

ruleForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const resourceId = resourceSelect.value;
  if (!resourceId) return showError(availabilityMessage, new Error('Select a resource first.'));
  const body = Object.fromEntries(new FormData(ruleForm).entries());
  body.day_of_week = Number(body.day_of_week);
  try {
    await api(`/admin/resources/${resourceId}/rules`, { method: 'POST', body: JSON.stringify(body) });
    showSuccess(availabilityMessage, 'Hours added.');
    await loadRulesAndExceptions();
  } catch (err) {
    showError(availabilityMessage, err);
  }
});

rulesTbody.addEventListener('click', async (e) => {
  const btn = e.target.closest('.delete-rule');
  if (!btn) return;
  await api(`/admin/rules/${btn.dataset.id}`, { method: 'DELETE' });
  await loadRulesAndExceptions();
});

exceptionForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const resourceId = resourceSelect.value;
  if (!resourceId) return showError(availabilityMessage, new Error('Select a resource first.'));
  const body = Object.fromEntries(new FormData(exceptionForm).entries());
  if (!body.start_time) delete body.start_time;
  if (!body.end_time) delete body.end_time;
  try {
    await api(`/admin/resources/${resourceId}/exceptions`, { method: 'POST', body: JSON.stringify(body) });
    exceptionForm.reset();
    showSuccess(availabilityMessage, 'Exception added.');
    await loadRulesAndExceptions();
  } catch (err) {
    showError(availabilityMessage, err);
  }
});

exceptionsTbody.addEventListener('click', async (e) => {
  const btn = e.target.closest('.delete-exception');
  if (!btn) return;
  await api(`/admin/exceptions/${btn.dataset.id}`, { method: 'DELETE' });
  await loadRulesAndExceptions();
});

resourceSelect.addEventListener('change', loadRulesAndExceptions);

logoutLink.addEventListener('click', async (e) => {
  e.preventDefault();
  await api('/auth/logout', { method: 'POST' });
  window.location.href = '/';
});

(async function init() {
  await requireAdmin();
  await loadResources();
  await loadRulesAndExceptions();
})();
