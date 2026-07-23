// Pure time/interval math used by the availability engine. No DB, no I/O.

// '09:30:00' -> 570
function toMinutes(timeStr) {
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
}

// Subtract a [blockStart, blockEnd) minute interval from a list of {start,end} minute windows.
function subtractInterval(windows, blockStart, blockEnd) {
  const result = [];
  for (const w of windows) {
    if (blockEnd <= w.start || blockStart >= w.end) {
      result.push(w); // no overlap
      continue;
    }
    if (blockStart > w.start) result.push({ start: w.start, end: Math.min(blockStart, w.end) });
    if (blockEnd < w.end) result.push({ start: Math.max(blockEnd, w.start), end: w.end });
  }
  return result.filter((w) => w.end > w.start);
}

// Split minute windows into fixed-size slots. Returns [{ startMin, endMin }].
function chunkIntoSlots(windows, slotDurationMinutes) {
  const slots = [];
  for (const w of windows) {
    let cursor = w.start;
    while (cursor + slotDurationMinutes <= w.end) {
      slots.push({ startMin: cursor, endMin: cursor + slotDurationMinutes });
      cursor += slotDurationMinutes;
    }
  }
  return slots;
}

module.exports = { toMinutes, subtractInterval, chunkIntoSlots };
