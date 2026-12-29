import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { renderGuide } from './render.mjs'
import { statuses, reconcile } from './track.mjs'

if (process.env.GITHUB_REPOSITORY_ID !== '1516415832' ||
    process.env.GITHUB_REF !== 'refs/heads/main' ||
    !['schedule','push','workflow_dispatch'].includes(process.env.GITHUB_EVENT_NAME))
  throw Error('Unexpected workflow context')
const endpoint = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.liroiapps.besimcha/tracks/alpha/releases'
const play = await fetch(endpoint, {headers: {Authorization: 'Bearer ' + process.env.PLAY_TOKEN},
  redirect: 'error', signal: AbortSignal.timeout(25000)})
const data = await play.json()
if (!play.ok) {
  const reason = [data.error?.status, data.error?.errors?.[0]?.reason, data.error?.details?.[0]?.reason]
    .filter(s => typeof s === 'string' && /^[a-zA-Z_]{1,60}$/.test(s)).join(' ')
  throw Error('Play read failed: ' + play.status + ' ' + reason)
}
const eligible = statuses(data.releases)
console.log('Verified the published closed-test track using the read-only account.')

const api = 'https://api.github.com/repos/ELROI123/besimcha-guide/'
async function github(path, body) {
  const response = await fetch(api + path, {
    method: body ? 'PUT' : 'GET', redirect: 'error', signal: AbortSignal.timeout(25000),
    headers: {Authorization: 'Bearer ' + process.env.GH_TOKEN, 'Content-Type': 'application/json'},
    body: body ? JSON.stringify(body) : undefined
  })
  if (!response.ok) throw Error('Guide repository request failed: ' + response.status)
  return response.json()
}
const file = '.github/guide/releases.json'
const source = readFileSync(file,'utf8')
const previous = JSON.parse(source)
const drafts = []
if ([...eligible.keys()].some(b => !previous.some(p => p.build === b)) ||
    process.env.GITHUB_EVENT_NAME === 'workflow_dispatch') {
  for (let page = 1; ; page++) {
    const items = await github('releases?per_page=100&page=' + page)
    if (!Array.isArray(items)) throw Error('Unexpected release list')
    drafts.push(...items)
    if (items.length < 100) break
  }
}
const rows = reconcile(previous, eligible, drafts, () => {
  console.log('::warning::A Play release has no reviewed guide draft. Skipped that release only.')
})
const base = readFileSync('index.html', 'utf8')
const html = renderGuide(base, rows)
const hash = createHash('sha256').update(html).digest('hex')
if ((await github('git/ref/heads/main')).object.sha !== process.env.GITHUB_SHA)
  throw Error('Stale run. Retry from main.')
if (JSON.stringify(previous) !== JSON.stringify(rows)) {
  // Persist only confirmed and validated feature sections, never raw Play data.
  const state = await github('contents/' + file + '?ref=main')
  if (Buffer.from(state.content,'base64').toString() !== source) throw Error('Concurrent change')
  await github('contents/' + file, {
    message: 'Refresh confirmed guide sections', branch: 'main', sha: state.sha,
    content: Buffer.from(JSON.stringify(rows,null,2) + '\n').toString('base64')
  })
}
// A failed deployment is retried even if the recorded release hasn't changed again.
const site = 'https://elroi123.github.io/besimcha-guide/'
const live = await fetch(site + 'guide-sha256.txt?run=' + process.env.GITHUB_RUN_ID,
  {redirect: 'error', signal: AbortSignal.timeout(25000)})
if (!live.ok && live.status !== 404) throw Error('Cannot verify current guide')
if (live.ok && (await live.text()).trim() === hash && process.env.REBUILD !== 'true') {
  console.log('Published guide unchanged.')
} else {
  mkdirSync('_site')
  writeFileSync('_site/index.html', html)
  writeFileSync('_site/guide-sha256.txt', hash + '\n')
  appendFileSync(process.env.GITHUB_OUTPUT, 'deploy=yes\n')
  console.log('Public guide prepared.')
}
