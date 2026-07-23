async function api(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

function showError(el, err) {
  el.textContent = err.message || String(err);
  el.classList.remove('success');
  el.classList.add('error');
}

function showSuccess(el, message) {
  el.textContent = message;
  el.classList.remove('error');
  el.classList.add('success');
}
