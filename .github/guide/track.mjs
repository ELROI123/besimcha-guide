import { validateManifest } from './schema.mjs'

function requireValue(ok, reason) {
  if (!ok) throw Error(reason)
}

export function statuses(releases) {
  requireValue(Array.isArray(releases) && releases.length > 0, 'Missing closed-test releases')
  const eligible = new Map()
  let published = false
  for (const r of releases) {
    requireValue(r.track === 'alpha', 'Unexpected track')
    const state = r.releaseLifecycleState
    if (['RELEASE_LIFECYCLE_STATE_DRAFT', 'RELEASE_LIFECYCLE_STATE_NOT_SENT_FOR_REVIEW',
      'RELEASE_LIFECYCLE_STATE_NOT_APPROVED'].includes(state)) continue
    const live = state === 'RELEASE_LIFECYCLE_STATE_PUBLISHED'
    requireValue(live || ['RELEASE_LIFECYCLE_STATE_IN_REVIEW',
      'RELEASE_LIFECYCLE_STATE_APPROVED_NOT_PUBLISHED'].includes(state), 'Unknown Play state')
    requireValue(Array.isArray(r.activeArtifacts) && r.activeArtifacts.length, 'Missing Play artifacts')
    for (const {versionCode: build} of r.activeArtifacts) {
      requireValue(Number.isSafeInteger(build) && build > 0, 'Missing Play build')
      if (live && build >= 14) published = true
      if (build <= 14) continue
      // Use Play's artifact ID. A custom release title is never a source of public copy.
      const label = /^(\d+) \((\d+\.\d+\.\d+)\)$/.exec(r.releaseName)
      const version = label && Number(label[1]) === build ? label[2] : null
      if (!eligible.has(build) || live) eligible.set(build, {status: live ? 'available' : 'submitted', version})
    }
  }
  requireValue(published, 'No published baseline in the closed-test track')
  return eligible
}

function publicCopy(build, drafts) {
  const candidates = drafts.filter(d => d.tag_name === 'guide-' + build)
  requireValue(candidates.length === 1, 'Expected one reviewed guide draft per new Play build')
  const [draft] = candidates
  requireValue(draft.draft === true && draft.prerelease === false && draft.target_commitish === 'main' &&
    draft.author?.id === 87697993 && typeof draft.body === 'string', 'Unexpected guide draft metadata')
  let copy
  try { copy = JSON.parse(draft.body) } catch { throw Error('Malformed guide data') }
  validateManifest(copy, {build, version: copy?.version})
  requireValue(draft.name === 'Besimcha ' + copy.version + ' (' + build + ')' &&
    JSON.stringify(copy) === draft.body, 'Draft version or content mismatch')
  return copy
}

export function reconcile(previous, eligible, drafts, onMissing) {
  const seen = new Map()
  for (const {status, ...copy} of previous) {
    requireValue(['available','submitted'].includes(status) && !seen.has(copy.build), 'Invalid published history')
    validateManifest(copy, copy)
    seen.set(copy.build, {...copy, status})
  }
  // Keep previously published features when Play ages a build out of the list.
  // Withdraw a pending section if Play no longer reports it as submitted.
  const result = new Map([...seen].filter(([, row]) => row.status === 'available'))
  for (const [build, {status, version}] of eligible) {
    const existing = seen.get(build)
    if (!existing && onMissing && !drafts.some(d => d.tag_name === 'guide-' + build)) {
      onMissing()
      continue
    }
    const row = existing || publicCopy(build, drafts)
    requireValue(!version || version === row.version, 'Play version mismatch')
    if (existing?.status === 'available') continue
    result.set(build, {...row, status})
  }
  return [...result.values()].sort((a,b) => a.build - b.build)
}
