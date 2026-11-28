export function ghostButton(label: string, onClick: () => void, signal: AbortSignal) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'ghost';
  button.textContent = label;
  button.addEventListener('click', onClick, { signal });
  return button;
}
