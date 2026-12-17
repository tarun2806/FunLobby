import { $ } from '../core/dom.js';

const connStatus = $('conn-status');
const connLabel = connStatus.querySelector('.conn-label');

export function setConnectionStatus(mode, text) {
  connStatus.classList.remove('connected', 'reconnecting');
  if (mode === 'connected') connStatus.classList.add('connected');
  if (mode === 'reconnecting') connStatus.classList.add('reconnecting');
  connLabel.textContent = text;
}
