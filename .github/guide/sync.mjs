const endpoint = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.liroiapps.besimcha/tracks/alpha/releases'
const play = await fetch(endpoint, {headers: {Authorization: 'Bearer ' + process.env.PLAY_TOKEN},
  redirect: 'error', signal: AbortSignal.timeout(25000)})
const data = await play.json()
if (!play.ok) {
  const reason = [data.error?.status, data.error?.errors?.[0]?.reason, data.error?.details?.[0]?.reason]
    .filter(s => typeof s === 'string' && /^[a-zA-Z_]{1,60}$/.test(s)).join(' ')
  throw Error('Play read failed: ' + play.status + ' ' + reason)
}
if (!data.releases?.some(r => r.track === 'alpha' &&
  r.releaseLifecycleState === 'RELEASE_LIFECYCLE_STATE_PUBLISHED' &&
  r.activeArtifacts?.some(a => a.versionCode >= 14))) throw Error('Cannot confirm a published guide baseline')
console.log('Verified the published closed-test track using the read-only account.')
