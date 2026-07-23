const gridEl = document.getElementById('calendar-grid');
const weekLabelEl = document.getElementById('week-label');
const dayStripEl = document.getElementById('day-strip');
const message = document.getElementById('message');
const logoutLink = document.getElementById('logout-link');
const prevWeekBtn = document.getElementById('prev-week');
const thisWeekBtn = document.getElementById('this-week');
const nextWeekBtn = document.getElementById('next-week');

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const FALLBACK_START_MIN = 8 * 60;
const FALLBACK_END_MIN = 18 * 60;
const MOBILE_QUERY = window.matchMedia('(max-width: 640px)');

let resources = [];
let weekStart = mondayOf(new Date());
let currentDays = null; // cached from the last fetch, so switching days on mobile needs no refetch
let currentSlotsByDay = null;
let selectedDayIndex = 0;

function isMobile() {
  return MOBILE_QUERY.matches;
}

function mondayOf(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diff = (d.getDay() + 6) % 7; // Mon=0 ... Sun=6
  d.setDate(d.getDate() - diff);
  return d;
}

function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

function dateStr(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function minutesOfDay(iso) {
  const d = new Date(iso);
  return d.getHours() * 60 + d.getMinutes();
}

function formatMinutes(min) {
  const h = String(Math.floor(min / 60)).padStart(2, '0');
  const m = String(min % 60).padStart(2, '0');
  return `${h}:${m}`;
}

function formatTime(iso) {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

async function requireLogin() {
  try {
    await api('/auth/me');
  } catch {
    window.location.href = '/grower/login.html';
  }
}

async function loadResources() {
  const data = await api('/resources');
  resources = data.resources;
}

async function bookSlot(resourceId, startTime, endTime) {
  message.textContent = '';
  try {
    await api('/appointments', {
      method: 'POST',
      body: JSON.stringify({ resource_id: resourceId, start_time: startTime, end_time: endTime }),
    });
    showSuccess(message, 'Booked! See "My Bookings" for details.');
  } catch (err) {
    showError(message, err);
  }
  await loadWeek({ preserveSelectedDay: true }); // refresh either way — someone else may have just taken the slot
}

async function loadWeek({ preserveSelectedDay = false } = {}) {
  if (resources.length === 0) {
    gridEl.innerHTML = '<p class="calendar-empty">No active docks configured yet.</p>';
    return;
  }

  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const weekEnd = days[6];
  weekLabelEl.textContent = `${dateStr(weekStart)} – ${dateStr(weekEnd)}`;

  gridEl.innerHTML = '<p class="calendar-empty">Loading…</p>';

  // slotsByDay[dayIndex][resourceIndex] = [{ start_time, end_time, available }]
  const slotsByDay = await Promise.all(
    days.map((day) =>
      Promise.all(
        resources.map((r) => api(`/resources/${r.id}/availability?date=${dateStr(day)}`).then((d) => d.slots))
      )
    )
  );

  currentDays = days;
  currentSlotsByDay = slotsByDay;

  if (!preserveSelectedDay) {
    const todayIndex = days.findIndex((d) => dateStr(d) === dateStr(new Date()));
    selectedDayIndex = todayIndex >= 0 ? todayIndex : 0;
  }

  renderDayStrip();
  render();
}

// Re-renders from the already-fetched week (no refetch) — used when switching
// the selected day on mobile, or when crossing the mobile/desktop breakpoint.
function render() {
  if (!currentDays) return;
  if (isMobile()) {
    renderCalendar([currentDays[selectedDayIndex]], [currentSlotsByDay[selectedDayIndex]]);
  } else {
    renderCalendar(currentDays, currentSlotsByDay);
  }
}

function renderDayStrip() {
  dayStripEl.innerHTML = currentDays
    .map(
      (day, i) => `
      <button type="button" class="${i === selectedDayIndex ? 'active' : ''}" data-day-index="${i}">
        ${DAY_LABELS[day.getDay()]} ${dateStr(day).slice(5)}
      </button>`
    )
    .join('');
}

function renderCalendar(days, slotsByDay) {
  const R = resources.length;
  const rowGranularity = Math.min(...resources.map((r) => r.slot_duration_minutes));

  let minStart = Infinity;
  let maxEnd = -Infinity;
  for (const dayList of slotsByDay) {
    for (const slots of dayList) {
      for (const s of slots) {
        minStart = Math.min(minStart, minutesOfDay(s.start_time));
        maxEnd = Math.max(maxEnd, minutesOfDay(s.end_time));
      }
    }
  }
  if (!isFinite(minStart) || !isFinite(maxEnd)) {
    minStart = FALLBACK_START_MIN;
    maxEnd = FALLBACK_END_MIN;
  }
  minStart = Math.floor(minStart / rowGranularity) * rowGranularity;
  maxEnd = Math.ceil(maxEnd / rowGranularity) * rowGranularity;
  const numRows = Math.max(1, (maxEnd - minStart) / rowGranularity);

  const mobile = days.length === 1;
  gridEl.style.gridTemplateColumns = mobile
    ? `60px repeat(${R}, minmax(100px, 1fr))`
    : `70px repeat(${days.length * R}, minmax(70px, 1fr))`;
  gridEl.style.gridTemplateRows = `auto auto repeat(${numRows}, minmax(20px, auto))`;
  gridEl.style.minWidth = mobile ? '' : '640px';

  const parts = [];

  // Row 1: day headers, spanning R dock columns each.
  days.forEach((day, dayIndex) => {
    const col = 2 + dayIndex * R;
    parts.push(
      `<div class="calendar-day-header" style="grid-column:${col} / span ${R}; grid-row:1;">
        ${DAY_LABELS[day.getDay()]} ${dateStr(day).slice(5)}
      </div>`
    );
  });

  // Row 2: dock sub-headers.
  days.forEach((day, dayIndex) => {
    resources.forEach((r, dockIndex) => {
      const col = 2 + dayIndex * R + dockIndex;
      parts.push(
        `<div class="calendar-dock-header" style="grid-column:${col}; grid-row:2;">${r.name}</div>`
      );
    });
  });

  // Time-axis labels + hour gridlines across the content area.
  for (let row = 0; row < numRows; row++) {
    const minute = minStart + row * rowGranularity;
    const isHour = minute % 60 === 0;
    const gridRow = row + 3;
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

  // Slot cells.
  days.forEach((day, dayIndex) => {
    resources.forEach((r, dockIndex) => {
      const col = 2 + dayIndex * R + dockIndex;
      const slots = slotsByDay[dayIndex][dockIndex];
      for (const s of slots) {
        const startMin = minutesOfDay(s.start_time);
        const endMin = minutesOfDay(s.end_time);
        const rowStart = 3 + (startMin - minStart) / rowGranularity;
        const rowSpan = Math.max(1, (endMin - startMin) / rowGranularity);
        parts.push(
          `<button class="calendar-slot" ${s.available ? '' : 'disabled'}
            data-resource-id="${r.id}" data-start="${s.start_time}" data-end="${s.end_time}"
            style="grid-column:${col}; grid-row:${rowStart} / span ${rowSpan};">
            ${formatTime(s.start_time)}
          </button>`
        );
      }
    });
  });

  gridEl.innerHTML = parts.join('');
}

gridEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.calendar-slot');
  if (!btn || btn.disabled) return;
  bookSlot(btn.dataset.resourceId, btn.dataset.start, btn.dataset.end);
});

dayStripEl.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-day-index]');
  if (!btn) return;
  selectedDayIndex = Number(btn.dataset.dayIndex);
  renderDayStrip();
  render();
});

// Switching between mobile (single-day) and desktop (weekly) layout is a
// pure re-render from already-fetched data — no need to hit the API again.
MOBILE_QUERY.addEventListener('change', render);

prevWeekBtn.addEventListener('click', () => {
  weekStart = addDays(weekStart, -7);
  loadWeek();
});
nextWeekBtn.addEventListener('click', () => {
  weekStart = addDays(weekStart, 7);
  loadWeek();
});
thisWeekBtn.addEventListener('click', () => {
  weekStart = mondayOf(new Date());
  loadWeek();
});

logoutLink.addEventListener('click', async (e) => {
  e.preventDefault();
  await api('/auth/logout', { method: 'POST' });
  window.location.href = '/';
});

(async function init() {
  await requireLogin();
  await loadResources();
  await loadWeek();
})();
