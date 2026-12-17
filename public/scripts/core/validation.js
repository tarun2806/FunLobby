export function validateClientName(raw, fallback) {
  if (/[<>\u0000-\u001F\u007F]/.test(raw)) {
    return { ok: false, message: 'Name contains disallowed characters.' };
  }
  const collapsed = raw.replace(/\s+/g, ' ').trim();
  if (collapsed.length === 0) {
    if (raw.length > 0) {
      return { ok: false, message: 'Name cannot be only spaces.' };
    }
    return { ok: true, name: fallback };
  }
  if (collapsed.length > 16) {
    return { ok: false, message: 'Name must be 16 characters or fewer.' };
  }
  return { ok: true, name: collapsed };
}

export function normalizeCodeValue(raw) {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}
