import test from 'node:test'
import assert from 'node:assert/strict'
import { statuses, reconcile } from './track.mjs'

const release = (build, state = 'PUBLISHED') => ({
  track:'alpha', activeArtifacts:[{versionCode:build}], releaseLifecycleState:'RELEASE_LIFECYCLE_STATE_' + state
})
const base = release(14)
const copy = {build:15, version:'1.8.0', topics:[{title:'בדיקת תצוגה', items:['דוגמה בלבד']}]}
const draft = {tag_name:'guide-15', draft:true, author:{id:87697993}, target_commitish:'main',
  prerelease:false, name:'Besimcha 1.8.0 (15)', body:JSON.stringify(copy)}
const run = (state, prev=[], drafts=[draft]) => reconcile(prev,statuses([base, release(15,state)]), drafts)
test('baseline and unsubmitted drafts never surface', () => {
  assert.deepEqual(reconcile([], statuses([base]), [draft]), [])
  for (const state of ['DRAFT','NOT_SENT_FOR_REVIEW','NOT_APPROVED'])
    assert.deepEqual(run(state, [], [{...draft, body:'not public'}]), [])
})
test('pending, approved for later, published and repeated polls', () => {
  const pending = run('IN_REVIEW')
  assert.deepEqual(pending,[{...copy,status:'submitted'}])
  assert.deepEqual(run('APPROVED_NOT_PUBLISHED',pending,[]),pending)
  const active = run('PUBLISHED',pending,[])
  assert.deepEqual(active,[{...copy,status:'available'}])
  assert.deepEqual(run('PUBLISHED',active,[]),active)
  assert.deepEqual(run('IN_REVIEW',active,[]),active)
  assert.deepEqual(reconcile(active,statuses([base]),[]),active)
})
test('withdraw rejected or removed submissions', () => {
  const pending = run('IN_REVIEW')
  assert.deepEqual(run('NOT_APPROVED',pending),[])
  assert.deepEqual(reconcile(pending,statuses([base]),[]),[])
})
test('refuse unrelated tracks, unknown states, malformed or missing builds', () => {
  for (const other of [{...base,track:'production'},release(15,'UNSPECIFIED'),release('15'),{...base,activeArtifacts:[]}])
    assert.throws(()=> statuses([base,other]))
  assert.throws(()=>statuses([]))
  assert.throws(()=>statuses([release(15,'IN_REVIEW')]))
  assert.throws(()=>reconcile([],statuses([{...release(15),releaseName:'15 (1.9.0)'}]),[draft]))
})
test('missing, ambiguous and unverified release copy fail closed', () => {
  for (const list of [[], [draft,draft],...[{body:'{'},{author:{id:1}},{target_commitish:'other'},
    {prerelease:true},{tag_name:'guide-16'},{draft:false},{name:'mismatch'}].map(o=>[{...draft,...o}])])
    assert.throws(()=>run('PUBLISHED',[],list))
})
test('reject unexpected fields, links, contact details and markup', () => {
  for (const body of [{...copy,email:'private'}, {...copy,build:16},
    ...['הודעה a@b.co','כתובת https://example.org','טלפון 050 000 0000','סעיף <b>'].map(item =>
      ({...copy,topics:[{title:'דוגמה',items:[item]}]}))])
    assert.throws(()=>run('PUBLISHED',[],[{...draft,body:JSON.stringify(body)}]))
})
test('missing later copy cannot delay the preceding release', () => {
  const pending = run('IN_REVIEW')
  const map = statuses([release(15),release(16,'IN_REVIEW')])
  let warnings = 0
  const result = reconcile(pending, map, [], () => warnings++)
  assert.equal(warnings, 1)
  assert.deepEqual(result,[{...copy,status:'available'}])
})
test('a retained active artifact beats a pending listing for the same build', () => {
  const map = statuses([release(15),release(15,'IN_REVIEW')])
  assert.equal(reconcile([],map,[draft])[0].status,'available')
})
