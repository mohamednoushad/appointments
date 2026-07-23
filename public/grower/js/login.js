const form = document.getElementById('login-form');
const message = document.getElementById('message');

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const formData = new FormData(form);
  const body = Object.fromEntries(formData.entries());
  try {
    await api('/auth/login', { method: 'POST', body: JSON.stringify(body) });
    window.location.href = '/grower/book.html';
  } catch (err) {
    showError(message, err);
  }
});
