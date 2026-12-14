// R2-F9: the Inbox compose under a thread (Forward's note, edited To/Cc, Reply or Reply all) is kept in this browser per
// thread, so a thread switch, a reload or closing the app loses nothing; the reply text goes to the service when the
// page closes (pagehide), not only on blur or Esc.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { currentCompose, dropCompose, keepCompose, keptCompose, leavingDraft } from './inboxcompose.ts';

test('a forward note and edited recipients come back per thread, until Send or Cancel clears them', () => {
  keepCompose('th-a', { mode: 'forward', msg: 'm1', to: 'ann@example.com', cc: 'bob@example.com', edited: true, drop: [1] }, 'FYI, see below');
  keepCompose('th-b', { mode: 'all', to: 'cy@example.com', cc: '', edited: true }, '');
  // Another thread opened in between, then a reload: each thread has its own.
  assert.deepEqual(keptCompose('th-a'), { compose: { mode: 'forward', msg: 'm1', to: 'ann@example.com', cc: 'bob@example.com', edited: true, drop: [1] }, fwdText: 'FYI, see below' });
  assert.deepEqual(keptCompose('th-b'), { compose: { mode: 'all', to: 'cy@example.com', cc: '', edited: true }, fwdText: '' });
  assert.equal(keptCompose('th-c'), null);
  // Send: gone for that thread only.
  dropCompose('th-a');
  assert.equal(keptCompose('th-a'), null);
  assert.ok(keptCompose('th-b'));
  // Cancel brings the plain Reply all back: nothing is kept.
  keepCompose('th-b', { mode: 'all' }, '');
  assert.equal(keptCompose('th-b'), null);
});

test('leaving the page sends the reply text only when it changed since the last save', () => {
  assert.equal(leavingDraft(false, 'Thanks!'), undefined, 'nothing typed: nothing to send');
  assert.equal(leavingDraft(true, 'Thanks, see you Friday'), 'Thanks, see you Friday');
  assert.equal(leavingDraft(true, '   '), null, 'an emptied box clears the draft, like saveDraft');
});

test('a kept compose comes back only while the thread still ends where it was left (R2-F9 review)', () => {
  const ms = [{ id: 'm1' }, { id: 'm2', fromMe: true }];
  // Kept while m1 was the message a new reply answers (the last one not from me).
  keepCompose('th-d', { mode: 'forward', msg: 'm1', to: 'ann@example.com', edited: true, drop: [0] }, 'FYI', 'm1');
  const kept = keptCompose('th-d');
  assert.equal(kept?.last, 'm1');
  assert.deepEqual(currentCompose(kept, ms), kept, 'nothing new: it comes back');
  // A new message arrived: the reply pinned to m1, the frozen recipients and the dropped attachments no longer fit.
  assert.equal(currentCompose(kept, [...ms, { id: 'm3' }]), null);
  // The answered message is gone from the thread.
  keepCompose('th-e', { mode: 'reply', msg: 'm0', to: 'x@example.com', edited: true }, '', 'm1');
  assert.equal(currentCompose(keptCompose('th-e'), ms), null);
  // Kept before this rule (no anchor): not trusted.
  assert.equal(currentCompose({ compose: { mode: 'forward' }, fwdText: 'old' }, ms), null);
  assert.equal(currentCompose(null, ms), null);
});
