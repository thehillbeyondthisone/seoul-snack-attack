// Silkscreen stickers for the radio show. The same artwork is used on the
// journal page, the roadside signs and the curtain call.
const outline = '#291933', ivory = '#fff4cf';
const pictures = {
  milk: `<path fill="#fff3a6" d="M38 29h44q2 9 9 18c12 16 1 34-5 52q-26 7-52 0C28 81 17 63 29 47q7-9 9-18Z"/>
    <path fill="#ffd52c" stroke="none" d="M34 92q26 4 52 0l-2 5q-24 5-48 0Z"/>
    <path fill="#1ed7ab" d="M34 28l4-10h44l4 10-4 6H38Z"/><path fill="none" d="M45 21v7m10-7v7m10-7v7m10-7v7"/>
    <path fill="#ff659b" d="M28 78q32 8 64 0l-3 10q-29 8-58 0Z"/>`,
  cake: `<path fill="#fc5854" d="M25 47h70l-11 52q-24 5-48 0Z"/>
    <path fill="#fff0cd" d="M34 42L24 25q0-9 12-8l15 24m6 3 1-23q6-9 14 0l-3 25m5 0 9-15q11-5 14 6l-8 12"/>
    <path fill="#f09c3c" d="M20 43q40-11 80 0v10q-40 6-80 0Z"/>
    <path fill="none" stroke="#ffdf92" d="M37 88q23 7 46 0"/>`,
  fish: `<path fill="#ffb24f" d="M19 56C15 28 54 18 75 36L86 26l-2 17 18-12q-4 16-3 25l4 25-22-10Q76 96 45 91l-14 9 1-15Q13 81 19 56Z"/>
    <path fill="none" stroke="#b45a35" d="M76 43q13 14 0 33m-9-33q9 12 0 31m25-25-5 6m5 11-5-3M38 38l5-3m5 5 6-4"/>`,
  mandu: `<path fill="#fff5d8" d="M14 70q1-20 14-24 0-15 15-15 6-15 20-7 14-5 20 10 12 0 13 15 12 9 8 22Q99 98 59 98T14 70Z"/>
    <path fill="#f1be85" stroke="none" d="M22 76q36 18 77-1Q92 94 59 94T22 76Z"/>
    <path d="m27 46 12 6m4-21 8 12m12-19-2 16m22-6-10 11m23 4-12 4" fill="none"/>`,
  roll: `<path fill="#245650" d="M17 54C17 13 89 8 96 43l6 24c3 31-59 44-77 15Z"/>
    <ellipse fill="#fff9e8" cx="55" cy="51" rx="39" ry="32" transform="rotate(-12 55 51)"/>
    <path fill="#ffdf42" d="m31 43 8-12 16 2 2 13-11 6Z"/><path fill="#ff7a4a" d="m58 33 17-4 5 12-13 7Z"/>
    <path fill="none" stroke="#82a180" d="m41 88 4 6m31-12 3 5m6-12 5 5"/>`,
  kimchi: `<path fill="#bc483b" d="M31 39C2 65 35 98 35 98q25 7 50 0s33-33 4-59Z"/>
    <path fill="#72cf91" d="M34 36Q12 28 25 19q9-5 19 3c1-17 19-18 24 0q7-15 22-10 13 10-1 24Z"/>
    <path fill="#ffc269" d="M28 33h64l4 10q-36 6-72 0Z"/><path d="M29 81q31 12 62 0m-58 8q27 9 54 0" fill="none" stroke="#ff9b61"/>`,
  moon: `<circle cx="60" cy="60" r="48" fill="#ffbe30"/>
    <path d="M19 51C10 92 80 124 101 68q-34 43-82-17" fill="#fa8129" stroke="none"/>
    <path d="M33 40q10-16 26-16" fill="none" stroke="#fff0a8" stroke-width="7"/>
    <path fill="#ea7425" stroke="none" d="M82 37a5 4 0 1 0 1 0m6 8a3 3 0 1 0 1 0M42 80a6 5 0 1 0 1 0"/>`,
};
export function sticker(id, singing = false) {
  const x = id === 'fish' ? -16 : id === 'roll' ? -4 : 0;
  const y = id === 'cake' ? 9 : id === 'roll' ? -4 : 0;
  const pale = id === 'kimchi' || id === 'cake';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="240" height="240" aria-hidden="true">
    <g stroke="${outline}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">
    ${pictures[id] || pictures.moon}
    <g transform="translate(${x} ${y})">
      <path d="M40 65h5m30 0h5" fill="none" stroke="${pale ? '#fdb1aa' : '#fd7b70'}" stroke-width="6"/>
      <path stroke="${pale ? ivory : outline}" d="M46 56v3m28-3v3" stroke-width="5"/>
      ${singing ? '<ellipse fill="#61254a" cx="60" cy="65" rx="7" ry="8"/><path fill="#ff8a93" stroke="none" d="M55 68q4-6 10-1-3 7-10 1"/>'
        : `<path d="M54 64q5 9 12 0" stroke="${pale ? ivory : outline}" fill="none"/>`}
    </g>
    ${id === 'moon' ? '<path d="M12 57C3 8 97-22 108 53" fill="none" stroke-width="7"/><rect x="4" y="44" width="18" height="33" rx="8" fill="#56dfce"/><rect x="98" y="44" width="18" height="33" rx="8" fill="#56dfce"/><path d="M106 77q-3 13-23 12" fill="none"/><rect x="71" y="85" width="14" height="8" rx="4" fill="#ff7296"/>' : ''}
    </g></svg>`;
}
