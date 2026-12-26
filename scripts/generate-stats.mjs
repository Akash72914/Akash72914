// Draws assets/stats.svg from public GitHub data. Runs daily in .github/workflows/stats.yml.
// Run it by hand with: node scripts/generate-stats.mjs <username>
import { mkdir, writeFile } from 'node:fs/promises'

const user = process.argv[2] ?? process.env.GITHUB_REPOSITORY_OWNER
if (!user) throw new Error('Pass a GitHub username')

const token = process.env.GITHUB_TOKEN
const get = async (url, headers = {}) => {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(20_000) })
  if (!response.ok) throw new Error(`${response.status} from ${url}`)
  return response
}
const api = async (path) =>
  (await get(`https://api.github.com${path}`, token ? { authorization: `Bearer ${token}` } : {})).json()

/* ---------- data ---------- */

const repos = (await api(`/users/${user}/repos?per_page=100&type=owner`)).filter((repo) => !repo.fork)
const stars = repos.reduce((sum, repo) => sum + repo.stargazers_count, 0)

const bytes = {}
for (const languages of await Promise.all(repos.map((repo) => api(`/repos/${user}/${repo.name}/languages`)))) {
  for (const [name, size] of Object.entries(languages)) bytes[name] = (bytes[name] ?? 0) + size
}
const totalBytes = Object.values(bytes).reduce((sum, size) => sum + size, 0) || 1
const languages = Object.entries(bytes)
  .sort((a, b) => b[1] - a[1])
  .slice(0, 5)
  .map(([name, size]) => ({ name, share: size / totalBytes }))

const html = await (await get(`https://github.com/users/${user}/contributions`)).text()
const counts = new Map(
  [...html.matchAll(/<tool-tip[^>]*\bfor="([^"]+)"[^>]*>\s*(No|[\d,]+) contribution/g)].map(([, id, count]) => [
    id,
    count === 'No' ? 0 : Number(count.replace(/,/g, '')),
  ])
)
const days = [...html.matchAll(/<td[^>]*data-date="([^"]+)"[^>]*id="([^"]+)"/g)]
  .map(([, date, id]) => ({ date, count: counts.get(id) ?? 0 }))
  .sort((a, b) => a.date.localeCompare(b.date))
// Fail instead of publishing zeros if GitHub ever changes this page.
if (days.length < 360 || counts.size < 360) throw new Error('Could not read the contribution calendar')

const total = days.reduce((sum, day) => sum + day.count, 0)
let longest = 0
let run = 0
for (const { count } of days) longest = Math.max(longest, (run = count ? run + 1 : 0))
// Today may still be empty, so a streak that reached yesterday counts as current.
const upToNow = days.at(-1).count ? days : days.slice(0, -1)
let current = 0
while (current < upToNow.length && upToNow.at(-1 - current).count) current++

const weeks = []
for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7).reduce((sum, day) => sum + day.count, 0))

/* ---------- drawing ---------- */

// Digit outlines from the Anton typeface (SIL Open Font License): [path, advance width] at 64px.
const digits = {"0":["M15.8 0.5L15.8 0.5Q8.8 0.5 5.0-3.4Q1.3-7.3 1.3-14.7L1.3-14.7L1.3-39.5Q1.3-47.2 4.9-51.4Q8.5-55.5 15.8-55.5L15.8-55.5Q23.2-55.5 26.8-51.4Q30.4-47.2 30.4-39.5L30.4-39.5L30.4-14.7Q30.4-7.3 26.6-3.4Q22.8 0.5 15.8 0.5ZM15.8-9.6L15.8-9.6Q17.1-9.6 17.8-10.8Q18.5-11.9 18.5-13.4L18.5-13.4L18.5-40.5Q18.5-42.5 18.1-43.9Q17.7-45.4 15.8-45.4L15.8-45.4Q13.9-45.4 13.5-43.9Q13.1-42.5 13.1-40.5L13.1-40.5L13.1-13.4Q13.1-11.9 13.8-10.8Q14.6-9.6 15.8-9.6Z",31.6],"1":["M19.3 0L7.6 0L7.6-42.4Q6.5-41.0 4.5-40.2Q2.5-39.4 0.8-39.4L0.8-39.4L0.8-48.2Q2.4-48.4 4.3-49.2Q6.3-50.1 7.9-51.5Q9.5-53.0 10.4-55.0L10.4-55.0L19.3-55.0L19.3 0Z",21.2],"2":["M30.5 0L1.9 0L1.9-2.6Q1.9-6.7 3.2-10.0Q4.5-13.3 6.5-16.0Q8.5-18.8 10.7-21.5L10.7-21.5Q12.8-24.2 14.8-26.9Q16.8-29.7 18.0-32.9Q19.2-36.2 19.2-40.2L19.2-40.2Q19.2-42.1 18.6-43.5Q18.1-44.9 16.3-44.9L16.3-44.9Q13.5-44.9 13.5-40L13.5-40L13.5-33.3L1.9-33.3Q1.9-34 1.9-34.9Q1.8-35.8 1.8-36.7L1.8-36.7Q1.8-42.6 3.1-46.7Q4.3-50.9 7.5-53.0Q10.7-55.2 16.4-55.2L16.4-55.2Q23.3-55.2 27.0-51.4Q30.8-47.5 30.8-40.4L30.8-40.4Q30.8-35.6 29.6-31.9Q28.3-28.3 26.3-25.3Q24.2-22.3 21.8-19.3L21.8-19.3Q20-17.3 18.4-15.1Q16.7-12.9 15.5-10.4L15.5-10.4L30.5-10.4L30.5 0Z",31.6],"3":["M15.1 0.6L15.1 0.6Q7.8 0.6 4.5-3.2Q1.2-7.1 1.2-14.8L1.2-14.8L1.2-20.6L12.5-20.6L12.5-14.8Q12.5-12.6 13.0-11.1Q13.6-9.6 15.5-9.6L15.5-9.6Q17.4-9.6 18.0-11.2Q18.5-12.8 18.5-16.6L18.5-16.6L18.5-17.9Q18.5-20.8 17.5-22.9Q16.6-25.0 13.8-25.0L13.8-25.0Q13.5-25.0 13.2-25.0Q12.9-25 12.8-25.0L12.8-25.0L12.8-34.8Q15.6-34.8 17.1-36.1Q18.6-37.4 18.6-40.3L18.6-40.3Q18.6-45 15.9-45L15.9-45Q14.2-45 13.5-43.6Q12.9-42.3 12.9-40.2L12.9-40.2L12.9-38.5L1.6-38.5Q1.5-38.9 1.5-39.4Q1.5-40.0 1.5-40.5L1.5-40.5Q1.5-48.0 5.0-51.6Q8.6-55.1 15.8-55.1L15.8-55.1Q29.9-55.1 29.9-40.5L29.9-40.5Q29.9-36.4 28.8-33.8Q27.7-31.1 24.8-30.1L24.8-30.1Q27.1-28.9 28.2-27.2Q29.3-25.4 29.7-22.8Q30.0-20.3 30.0-16.6L30.0-16.6Q30.0-8.3 26.6-3.8Q23.1 0.6 15.1 0.6Z",31.6],"4":["M28.1 0.0L16.9 0.0L16.9-8.7L0.6-8.7L0.6-17.3L11.0-55.0L28.1-55.0L28.1-17.9L31.0-17.9L31.0-8.7L28.1-8.7L28.1 0.0ZM16.9-45.6L10.4-17.9L16.9-17.9L16.9-45.6Z",31.6],"5":["M15.8 0.8L15.8 0.8Q9.5 0.8 5.5-2.4Q1.4-5.5 1.4-12L1.4-12L1.4-20.2L12.9-20.2L12.9-15.5Q12.9-14 13.0-12.6Q13.2-11.3 13.8-10.4Q14.5-9.5 15.8-9.5L15.8-9.5Q17.6-9.5 18.2-10.7Q18.7-11.9 18.7-13.8L18.7-13.8L18.7-24.6Q18.7-25.9 18.5-27.3Q18.4-28.6 17.8-29.4Q17.2-30.3 15.9-30.3L15.9-30.3Q12.8-30.3 12.8-25.8L12.8-25.8L2.7-25.8L2.7-55.0L28.9-55.0L28.9-44.7L13.1-44.7L13.1-37.0Q13.9-38.0 15.3-38.7Q16.7-39.5 18.6-39.5L18.6-39.5Q22.3-39.5 24.7-38.1Q27.0-36.6 28.3-34.1Q29.6-31.5 30.0-28.1Q30.5-24.8 30.5-20.9L30.5-20.9Q30.5-15.9 30.0-11.9Q29.5-7.9 28.0-5.1Q26.5-2.3 23.5-0.7Q20.6 0.8 15.8 0.8Z",31.6],"6":["M16.5 0.5L16.5 0.5Q10.8 0.5 7.6-1.5Q4.3-3.4 3.0-7.3Q1.7-11.3 1.7-17.2L1.7-17.2L1.7-32.0Q1.7-37.8 2.2-42.1Q2.7-46.5 4.2-49.5Q5.7-52.4 8.8-54.0Q11.8-55.5 16.8-55.5L16.8-55.5Q20.3-55.5 23.3-54.3Q26.3-53.1 28.2-50.7Q30-48.3 30-44.7L30-44.7L30-38.8L19.4-38.8L19.4-39.9Q19.4-41.3 19.3-42.7Q19.1-44.0 18.6-44.9Q18-45.8 16.7-45.8L16.7-45.8Q14.8-45.8 14.1-44.8Q13.4-43.8 13.4-41.9L13.4-41.9L13.4-30.9Q14.2-32.3 15.7-33.2Q17.3-34.1 19.5-34.1L19.5-34.1Q24.1-34.1 26.5-32.3Q29-30.5 29.9-26.8Q30.9-23.2 30.9-17.8L30.9-17.8Q30.9-12.3 29.5-8.2Q28.2-4.1 25.0-1.8Q21.9 0.5 16.5 0.5ZM16.1-9.6L16.1-9.6Q18.1-9.6 18.4-11.3Q18.8-12.9 18.8-15.5L18.8-15.5L18.8-19.9Q18.8-24.4 16.3-24.4L16.3-24.4Q13.4-24.4 13.4-20.5L13.4-20.5L13.4-13.7Q13.4-9.6 16.1-9.6Z",31.6],"7":["M17.0-0.0L4.5-0.0Q5.0-7.7 6.7-14.4Q8.3-21.1 10.5-26.9Q12.7-32.6 14.7-37.4L14.7-37.4L17.7-44.8L2.2-44.8L2.2-55.0L29.9-55.0L29.9-49.0Q29.9-45.7 28.8-42.3Q27.8-39.0 26.0-34.9L26.0-34.9Q22.1-26.1 19.8-17.4Q17.5-8.6 17.0-0.0L17.0-0.0Z",31.6],"8":["M15.8 0.6L15.8 0.6Q8.1 0.6 4.8-3.8Q1.4-8.3 1.4-16.4L1.4-16.4L1.4-20.1Q1.4-24.3 2.4-26.8Q3.4-29.4 6.1-30.8L6.1-30.8Q3.6-31.8 2.5-34.3Q1.5-36.7 1.5-40.3L1.5-40.3L1.5-41.7Q1.5-49.0 5.1-52.4Q8.8-55.7 15.8-55.7L15.8-55.7Q23-55.7 26.6-52.3Q30.1-48.8 30.1-41.3L30.1-41.3Q30.1-37.3 29.2-34.6Q28.3-31.9 25.5-30.8L25.5-30.8Q28.4-29.2 29.3-26.7Q30.2-24.3 30.2-20.1L30.2-20.1L30.2-16.4Q30.2-8.3 26.9-3.8Q23.6 0.6 15.8 0.6ZM15.8-35.4L15.8-35.4Q18.7-35.4 18.7-40.7L18.7-40.7Q18.7-42.4 18.1-44Q17.5-45.6 15.8-45.6L15.8-45.6Q14.1-45.6 13.5-44Q12.9-42.4 12.9-40.7L12.9-40.7Q12.9-35.4 15.8-35.4ZM15.8-10.3L15.8-10.3Q18.8-10.3 18.8-15.1L18.8-15.1L18.8-20.2Q18.8-22.7 18.1-24.1Q17.5-25.5 15.8-25.5L15.8-25.5Q14.1-25.5 13.5-24.1Q12.8-22.7 12.8-20.2L12.8-20.2L12.8-15.1Q12.8-10.3 15.8-10.3Z",31.6],"9":["M15.7 0.5L15.7 0.5Q12.3 0.5 9.3-0.7Q6.3-1.9 4.4-4.3Q2.6-6.7 2.6-10.3L2.6-10.3L2.6-16.2L13.2-16.2L13.2-15.1Q13.2-13.7 13.3-12.3Q13.4-11.0 14.0-10.1Q14.6-9.2 15.9-9.2L15.9-9.2Q17.8-9.2 18.5-10.2Q19.2-11.2 19.2-13.1L19.2-13.1L19.2-24.1Q18.4-22.7 16.8-21.8Q15.3-20.9 13.0-20.9L13.0-20.9Q8.5-20.9 6.0-22.7Q3.6-24.5 2.6-28.2Q1.7-31.8 1.7-37.2L1.7-37.2Q1.7-42.7 3.0-46.8Q4.4-50.9 7.5-53.2Q10.7-55.5 16.0-55.5L16.0-55.5Q21.8-55.5 25-53.5Q28.2-51.6 29.5-47.7Q30.9-43.8 30.9-37.8L30.9-37.8L30.9-23.0Q30.9-17.3 30.4-12.9Q29.9-8.5 28.4-5.5Q26.8-2.6 23.8-1.0Q20.8 0.5 15.7 0.5ZM16.3-30.6L16.3-30.6Q19.2-30.6 19.2-34.5L19.2-34.5L19.2-41.3Q19.2-45.4 16.4-45.4L16.4-45.4Q14.5-45.4 14.1-43.7Q13.8-42.1 13.8-39.5L13.8-39.5L13.8-35.1Q13.8-30.6 16.3-30.6Z",31.6],",":["M10.2 7.3L3.6 7.3L5.7-0.0L1.7-0.0L1.7-9.3L13.4-9.3L13.4-0.3L10.2 7.3Z",15.1]}

const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const number = (value, x, y) => {
  let offset = x
  return [...value.toLocaleString('en-US')]
    .map((char) => {
      const [d, width] = digits[char]
      const glyph = `<path transform="translate(${offset.toFixed(1)} ${y})" d="${d}"/>`
      offset += width
      return glyph
    })
    .join('')
}

const W = 900
const H = 420
const pad = 34
const inner = W - pad * 2
const plural = (value, word) => `${word}${value === 1 ? '' : 's'}`

const tiles = [
  [total, 'Contributions in 12 months'],
  [current, `${plural(current, 'Day')}, current streak`],
  [longest, `${plural(longest, 'Day')}, longest streak`],
  [stars, plural(stars, 'Star') + ' earned'],
]
const tileX = [pad, 300, 510, 720]
const tileMarkup = tiles
  .map(([value, label], i) => `<g class="in" style="animation-delay:${i * 0.12}s"><g fill="url(#red)">${number(value, tileX[i], 96)}</g><text x="${tileX[i]}" y="128" font-size="17" fill="#c9c4c4">${label}</text></g>`)
  .join('\n')

const peak = Math.max(...weeks, 1)
const step = inner / weeks.length
const chartBase = 292
const bars = weeks
  .map((count, i) => {
    const height = count ? 6 + (count / peak) * 104 : 3
    return `<rect class="bar" style="animation-delay:${(0.3 + i * 0.02).toFixed(2)}s" x="${(pad + i * step).toFixed(1)}" y="${(chartBase - height).toFixed(1)}" width="${(step - 4).toFixed(1)}" height="${height.toFixed(1)}" rx="3" fill="${count ? 'url(#red)' : '#333'}"/>`
  })
  .join('')

const shades = ['#f3202f', '#f5f5f5', '#8f0f1c', '#8a8585', '#ff8a90']
let barX = pad
const shown = languages.reduce((sum, { share }) => sum + share, 0) || 1
const languageBar = languages
  .map(({ share }, i) => {
    const width = (share / shown) * inner
    const segment = `<rect x="${barX.toFixed(1)}" y="336" width="${Math.max(width - 3, 2).toFixed(1)}" height="12" fill="${shades[i]}"/>`
    barX += width
    return segment
  })
  .join('')
const legend = languages
  .map(({ name, share }, i) => {
    const x = pad + i * (inner / 5)
    return `<circle cx="${x + 6}" cy="380" r="6" fill="${shades[i]}"/><text x="${x + 20}" y="386" font-size="16" fill="#f5f5f5">${escape(name)} <tspan fill="#9a9494">${share < 0.01 ? '&lt;1' : Math.round(share * 100)}%</tspan></text>`
  })
  .join('')

const title = `GitHub activity: ${total} contributions in the last 12 months, current streak ${current} ${plural(current, 'day')}, longest streak ${longest} ${plural(longest, 'day')}, ${stars} ${plural(stars, 'star')}. Top languages: ${languages.map(({ name }) => name).join(', ')}.`

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escape(title)}">
<title>${escape(title)}</title>
<style>
text{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','Noto Sans',Helvetica,Arial,sans-serif}
.in{animation:in .7s ease-out backwards}@keyframes in{from{opacity:0;transform:translateY(14px)}}
.bar{animation:grow .9s cubic-bezier(.22,1,.36,1) backwards;transform-origin:0 ${chartBase}px}@keyframes grow{from{transform:scaleY(0)}}
.wipe{animation:wipe 1.4s cubic-bezier(.22,1,.36,1) .6s backwards;transform-origin:${pad}px 0}@keyframes wipe{from{transform:scaleX(0)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style>
<defs><linearGradient id="red" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff2638"/><stop offset="1" stop-color="#b80c1e"/></linearGradient>
<clipPath id="lang"><rect x="${pad}" y="336" width="${inner - 3}" height="12" rx="6"/></clipPath></defs>
<rect x=".75" y=".75" width="${W - 1.5}" height="${H - 1.5}" rx="18" fill="#080808" stroke="#2b2b2b" stroke-width="1.5"/>
${tileMarkup}
${bars}
<text x="${pad}" y="316" font-size="15" fill="#9a9494">Contributions per week, last 12 months</text>
<g clip-path="url(#lang)"><g class="wipe">${languageBar}</g></g>
${legend}
</svg>
`

await mkdir('assets', { recursive: true })
await writeFile('assets/stats.svg', svg)
console.log(title)
