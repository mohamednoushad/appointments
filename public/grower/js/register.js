const form = document.getElementById('register-form');
const message = document.getElementById('message');

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const formData = new FormData(form);
  const body = Object.fromEntries(formData.entries());
  try {
    await api('/auth/register', { method: 'POST', body: JSON.stringify(body) });
    window.location.href = '/grower/book.html';
  } catch (err) {
    showError(message, err);
  }
});
