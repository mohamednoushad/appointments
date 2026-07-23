const dateInput = document.getElementById('date-input');
const gridEl = document.getElementById('board-grid');
const agendaEl = document.getElementById('agenda-list');

const FALLBACK_START_MIN = 8 * 60;
const FALLBACK_END_MIN = 18 * 60;
const ROW_GRANULARITY = 30;

let selectedId = null;

function todayStr() {
  const now = new Date();
  return now.toISOString().slice(0, 10);
}

function formatTime(iso) {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function minutesOfDay(iso) {
  const d = new Date(iso);
  return d.getHours() * 60 + d.getMinutes();
}

// resource.hours entries are plain "HH:MM" wall-clock strings (no date/TZ conversion needed).
function toMinutesHHMM(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function formatMinutes(min) {
  const h = String(Math.floor(min / 60)).padStart(2, '0');
  const m = String(min % 60).padStart(2, '0');
  return `${h}:${m}`;
}

function select(id) {
  selectedId = id;
  document.querySelectorAll('.board-block').forEach((el) => el.classList.toggle('selected', el.dataset.id === String(id)));
  document.querySelectorAll('.agenda-item').forEach((el) => el.classList.toggle('selected', el.dataset.id === String(id)));
  const item = agendaEl.querySelector(`.agenda-item[data-id="${id}"]`);
  if (item) item.scrollIntoView({ block: 'nearest' });
}

function renderAgenda(allAppointments, resourceNameById) {
  if (allAppointments.length === 0) {
    agendaEl.innerHTML = '<p class="muted">No bookings for this date.</p>';
    return;
  }
  const sorted = [...allAppointments].sort((a, b) => new Date(a.start_time) - new Date(b.start_time));
  agendaEl.innerHTML = sorted
    .map(
      (a) => `
      <div class="agenda-item" data-id="${a.id}">
        <div class="agenda-time">${formatTime(a.start_time)}&ndash;${formatTime(a.end_time)}</div>
        <div class="agenda-dock">${resourceNameById[a.resource_id]}</div>
        <div>${a.company_name || 'Unknown'} <span class="status-badge status-${a.status}">${a.status}</span></div>
      </div>`
    )
    .join('');
}

function renderGrid(board) {
  const R = board.length;
  const allAppointments = board.flatMap((r) => r.appointments);
  const allHours = board.flatMap((r) => r.hours);

  let minStart = Infinity;
  let maxEnd = -Infinity;
  for (const w of allHours) {
    minStart = Math.min(minStart, toMinutesHHMM(w.start_time));
    maxEnd = Math.max(maxEnd, toMinutesHHMM(w.end_time));
  }
  for (const a of allAppointments) {
    minStart = Math.min(minStart, minutesOfDay(a.start_time));
    maxEnd = Math.max(maxEnd, minutesOfDay(a.end_time));
  }
  if (!isFinite(minStart) || !isFinite(maxEnd)) {
    minStart = FALLBACK_START_MIN;
    maxEnd = FALLBACK_END_MIN;
  }
  minStart = Math.floor(minStart / ROW_GRANULARITY) * ROW_GRANULARITY;
  maxEnd = Math.ceil(maxEnd / ROW_GRANULARITY) * ROW_GRANULARITY;
  const numRows = Math.max(1, (maxEnd - minStart) / ROW_GRANULARITY);

  gridEl.style.gridTemplateColumns = `70px repeat(${R}, minmax(90px, 1fr))`;
  gridEl.style.gridTemplateRows = `auto repeat(${numRows}, minmax(20px, auto))`;

  const parts = [];

  board.forEach((resource, i) => {
    parts.push(
      `<div class="calendar-day-header" style="grid-column:${2 + i}; grid-row:1;">${resource.name}</div>`
    );
  });

  for (let row = 0; row < numRows; row++) {
    const minute = minStart + row * ROW_GRANULARITY;
    const isHour = minute % 60 === 0;
    const gridRow = row + 2;
    parts.push(
      `<div class="calendar-time-label${isHour ? ' hour-mark' : ''}" style="grid-column:1; grid-row:${gridRow};">
        ${isHour ? formatMinutes(minute) : ''}
      </div>`
    );
    if (isHour) {
      parts.push(
        `<div class="calendar-row-line hour-mark" style="grid-column:2 / -1; grid-row:${gridRow};"></div>`
      );
    }
  }

  board.forEach((resource, i) => {
    const col = 2 + i;
    for (const w of resource.hours) {
      const startMin = toMinutesHHMM(w.start_time);
      const endMin = toMinutesHHMM(w.end_time);
      const rowStart = 2 + (startMin - minStart) / ROW_GRANULARITY;
      const rowSpan = Math.max(1, (endMin - startMin) / ROW_GRANULARITY);
      parts.push(
        `<div class="board-open-band" style="grid-column:${col}; grid-row:${rowStart} / span ${rowSpan};"></div>`
      );
    }
  });

  board.forEach((resource, i) => {
    const col = 2 + i;
    for (const a of resource.appointments) {
      const startMin = minutesOfDay(a.start_time);
      const endMin = minutesOfDay(a.end_time);
      const rowStart = 2 + (startMin - minStart) / ROW_GRANULARITY;
      const rowSpan = Math.max(1, (endMin - startMin) / ROW_GRANULARITY);
      parts.push(
        `<button class="board-block status-${a.status}" data-id="${a.id}"
          style="grid-column:${col}; grid-row:${rowStart} / span ${rowSpan};">
          ${formatTime(a.start_time)} ${a.company_name || ''}
        </button>`
      );
    }
  });

  gridEl.innerHTML = allHours.length === 0 && allAppointments.length === 0
    ? '<p class="calendar-empty">No hours configured and no bookings for this date.</p>'
    : parts.join('');

  const resourceNameById = Object.fromEntries(board.map((r) => [r.id, r.name]));
  renderAgenda(allAppointments, resourceNameById);

  if (selectedId && allAppointments.some((a) => a.id === selectedId)) {
    select(selectedId);
  } else {
    selectedId = null;
  }
}

async function loadBoard() {
  const date = dateInput.value || todayStr();
  const data = await api(`/public/board?date=${date}`);
  renderGrid(data.board);
}

gridEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.board-block');
  if (!btn) return;
  select(Number(btn.dataset.id));
});

agendaEl.addEventListener('click', (e) => {
  const item = e.target.closest('.agenda-item');
  if (!item) return;
  select(Number(item.dataset.id));
});

dateInput.value = todayStr();
dateInput.addEventListener('change', () => {
  selectedId = null;
  loadBoard();
});
loadBoard();
setInterval(loadBoard, 30000);
