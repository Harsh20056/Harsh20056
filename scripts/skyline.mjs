// Draws the last year of GitHub contributions as a city at night.
// Each building is one week, and each lit window is one contribution.
// Run: node scripts/skyline.mjs [github-username] [output-file]
import { writeFile } from 'node:fs/promises';

const user = process.argv[2] || 'Harsh20056';
const output = process.argv[3] || 'skyline.svg';

const WIDTH = 900;
const HEIGHT = 280;
const GROUND = 230;
const MARGIN = 26;
const COLUMNS = 2;
const FLOOR = 7;
const MAX_HEIGHT = 154;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// The same activity always gives the same picture
let seed = 20056;
const random = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const pick = (list) => list[Math.floor(random() * list.length)];

async function getWeeks() {
  const response = await fetch(`https://github.com/users/${encodeURIComponent(user)}/contributions`);
  if (!response.ok) throw new Error(`GitHub answered with ${response.status}`);
  const html = await response.text();

  const counts = new Map();
  for (const [, id, text] of html.matchAll(/<tool-tip[^>]*\bfor="([\w-]+)"[^>]*>([^<]+)/g)) {
    const match = text.match(/^([\d,]+) contribution/);
    counts.set(id, match ? Number(match[1].replaceAll(',', '')) : 0);
  }

  const weeks = new Map();
  for (const [, date, id] of html.matchAll(/data-date="([\d-]+)" id="([\w-]+)"/g)) {
    if (!counts.has(id)) throw new Error(`No count found for ${date}`);
    const start = new Date(`${date}T00:00:00Z`);
    start.setUTCDate(start.getUTCDate() - start.getUTCDay());
    const key = start.toISOString().slice(0, 10);
    weeks.set(key, (weeks.get(key) || 0) + counts.get(id));
  }
  // Stop here if GitHub changes its page, so the last good picture is kept
  if (weeks.size < 50) throw new Error(`Expected a year of activity but found ${weeks.size} weeks`);
  return [...weeks].sort(([a], [b]) => a.localeCompare(b)).map(([start, count]) => ({ start, count }));
}

function draw(weeks) {
  const total = weeks.reduce((sum, week) => sum + week.count, 0);
  const slot = (WIDTH - MARGIN * 2) / weeks.length;
  const busiest = Math.max(...weeks.map((week) => week.count));
  // Every building shares one floor height, so a busier week is never a shorter building.
  // Floors get thinner when the busiest week would not fit.
  const floorHeight = Math.min(FLOOR, MAX_HEIGHT / Math.max(1, Math.ceil(busiest / COLUMNS)));
  const windowHeight = floorHeight * 0.57;
  const svg = [];
  const labels = [];

  for (let i = 0; i < 70; i++) {
    const twinkle = i % 4 === 0 ? ` class="twinkle" style="animation-delay:${(random() * 4).toFixed(1)}s"` : '';
    svg.push(`<circle cx="${(random() * WIDTH).toFixed(1)}" cy="${(random() * 130).toFixed(1)}" r="${(0.4 + random() * 0.8).toFixed(1)}" fill="#fff" opacity="${(0.3 + random() * 0.5).toFixed(2)}"${twinkle}/>`);
  }
  svg.push('<path d="M838 34a18 18 0 1 0 16 27a15 15 0 0 1-16-27z" fill="#fdf3d0"/>');

  // Distant buildings are only scenery
  let far = '';
  for (let x = 0; x < WIDTH; ) {
    const width = 16 + random() * 26;
    const height = 18 + random() * 48;
    far += `M${x.toFixed(1)} ${GROUND}v-${height.toFixed(1)}h${width.toFixed(1)}v${height.toFixed(1)}z`;
    x += width;
  }
  svg.push(`<path d="${far}" fill="#1a2650"/>`);

  let lastMonth = '';
  weeks.forEach(({ start, count }, index) => {
    const x = MARGIN + index * slot;
    const width = slot - 2;
    const month = MONTHS[Number(start.slice(5, 7)) - 1];
    if (month !== lastMonth) {
      if (index < weeks.length - 1 && (index > 0 || weeks[2].start.slice(5, 7) === start.slice(5, 7))) {
        labels.push(`<text x="${x.toFixed(1)}" y="${GROUND + 19}" class="label">${month}</text>`);
      }
      lastMonth = month;
    }

    if (count === 0) {
      // A quiet week is a small park
      if (index % 2 === 0) {
        const middle = x + width / 2;
        svg.push(`<path d="M${middle.toFixed(1)} ${GROUND}v-5" stroke="#5b4636" stroke-width="1.5"/><circle cx="${middle.toFixed(1)}" cy="${GROUND - 8}" r="4.5" fill="#1f6b4f"/>`);
      }
      return;
    }

    const floors = Math.ceil(count / COLUMNS);
    const height = floors * floorHeight + 5;
    const top = GROUND - height;
    const isBusiest = count === busiest;
    const windows = [];
    const gap = 2;
    const windowWidth = Math.min(4, (width - gap * (COLUMNS + 1)) / COLUMNS);
    const left = x + (width - (COLUMNS * windowWidth + (COLUMNS - 1) * gap)) / 2;
    for (let n = 0; n < count; n++) {
      const wx = left + (n % COLUMNS) * (windowWidth + gap);
      const wy = GROUND - 2 - windowHeight - Math.floor(n / COLUMNS) * floorHeight;
      const flicker = random() < 0.12 ? ` class="flicker" style="animation-delay:${(random() * 7).toFixed(1)}s"` : '';
      windows.push(`<rect x="${wx.toFixed(1)}" y="${wy.toFixed(1)}" width="${windowWidth.toFixed(1)}" height="${windowHeight.toFixed(1)}" fill="${pick(['#ffd66b', '#ffe49a', '#ffc247'])}"${flicker}/>`);
    }
    svg.push(
      `<g class="rise" style="animation-delay:${(index * 0.025).toFixed(2)}s">`,
      `<title>Week of ${start}: ${count} contribution${count === 1 ? '' : 's'}</title>`,
      `<rect x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${width.toFixed(1)}" height="${height.toFixed(1)}" fill="${pick(['#33407a', '#3a4888', '#2d3970'])}"/>`,
      ...windows,
      isBusiest ? `<path d="M${(x + width / 2).toFixed(1)} ${top.toFixed(1)}v-14" stroke="#8a96c8" stroke-width="1.5"/><circle cx="${(x + width / 2).toFixed(1)}" cy="${(top - 15).toFixed(1)}" r="2.5" fill="#ff5a5f" class="twinkle"/>` : '',
      '</g>',
    );
  });

  const summary = `${total.toLocaleString('en-US')} contributions in the last year`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}" role="img" aria-label="${summary}, drawn as a city skyline">
<style>
text{font-family:'Segoe UI',Ubuntu,Helvetica,Arial,sans-serif;fill:#fff}
.label{font-size:11px;fill:#aeb9e6}
.twinkle{animation:twinkle 3s ease-in-out infinite}
.flicker{animation:flicker 9s steps(1) infinite}
.rise{animation:rise .8s ease-out backwards}
@keyframes twinkle{50%{opacity:.15}}
@keyframes flicker{70%{opacity:.25}85%{opacity:1}}
@keyframes rise{from{transform:translateY(24px);opacity:0}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style>
<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#0b1330"/><stop offset=".75" stop-color="#1d2a5c"/><stop offset="1" stop-color="#4a3f73"/></linearGradient><clipPath id="frame"><rect width="${WIDTH}" height="${HEIGHT}" rx="12"/></clipPath></defs>
<g clip-path="url(#frame)">
<rect width="${WIDTH}" height="${HEIGHT}" fill="url(#sky)"/>
${svg.filter(Boolean).join('\n')}
<rect y="${GROUND}" width="${WIDTH}" height="${HEIGHT - GROUND}" fill="#262b57"/>
<rect y="${GROUND}" width="${WIDTH}" height="2" fill="#6b78b5"/>
${labels.join('\n')}
<text x="${MARGIN}" y="34" font-size="17" font-weight="600">${summary}</text>
<text x="${MARGIN}" y="${HEIGHT - 12}" class="label">Each building is a week. Each lit window is one contribution.</text>
</g>
</svg>
`;
}

const weeks = await getWeeks();
await writeFile(output, draw(weeks));
console.log(`Drew ${weeks.length} weeks and ${weeks.reduce((sum, week) => sum + week.count, 0)} contributions in ${output}`);
