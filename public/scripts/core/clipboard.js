let copyTimer = null;
let lastCopyMessage = '';

export function legacyCopy(text) {
  const prevFocus = document.activeElement;
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
  document.body.appendChild(field);
  field.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  } finally {
    field.remove();
    prevFocus?.focus?.({ preventScroll: true });
  }
  return ok;
}

export async function copyTextWithFeedback({ text, successMsg, statusEl, copyIcon, checkIcon }) {
  if (!text) return;
  let ok = false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      ok = true;
    } else {
      ok = legacyCopy(text);
    }
  } catch {
    ok = legacyCopy(text);
  }

  clearTimeout(copyTimer);
  let msg = ok ? successMsg : 'Copy failed — select and copy manually.';
  if (msg === lastCopyMessage) msg += '\u00A0';
  lastCopyMessage = msg;

  if (statusEl) {
    statusEl.textContent = msg;
    statusEl.classList.toggle('error', !ok);
  }

  if (ok && copyIcon && checkIcon) {
    copyIcon.style.display = 'none';
    checkIcon.style.display = 'block';
  }

  copyTimer = setTimeout(() => {
    if (copyIcon) copyIcon.style.display = '';
    if (checkIcon) checkIcon.style.display = 'none';
    if (statusEl) {
      statusEl.textContent = '';
      statusEl.classList.remove('error');
    }
  }, 2200);
}
