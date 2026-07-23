const form = document.getElementById('login-form');
const message = document.getElementById('message');

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const formData = new FormData(form);
  const body = Object.fromEntries(formData.entries());
  try {
    const data = await api('/auth/login', { method: 'POST', body: JSON.stringify(body) });
    if (data.user.role !== 'admin') {
      throw new Error('That account is not an admin account.');
    }
    window.location.href = '/admin/dashboard.html';
  } catch (err) {
    showError(message, err);
  }
});
