// The Inbox compose under a thread (web/InboxPage.tsx), kept in this browser per thread (R2-F9): Forward's note and
// edited To/Cc have no place on the service (its draft is the reply text only), so a thread switch, a reload or closing
// the app lost them. Restored when the thread opens; Send and Cancel clear them. Like the chat's `draft:<task>` keys.
import { read, write } from './newdraft.ts';

/** What the compose does: Reply (sender), Reply all, or Forward; `msg` the message it answers. */
export type InboxCompose = { mode: 'reply' | 'all' | 'forward'; msg?: string; to?: string; cc?: string; edited?: boolean; /** forward: attachments the person took out (their numbers) */ drop?: number[] };
/** `last`: the message a new reply answered when it was kept (`replyTarget`), so a newer message drops it. */
export type KeptCompose = { compose: InboxCompose; fwdText: string; last?: string };

const key = (threadId: string) => `inbox-compose:${threadId}`;
const MODES = ['reply', 'all', 'forward'];

/** The plain Reply all with nothing typed: nothing to keep. */
const plain = (c: InboxCompose, fwdText: string) => c.mode === 'all' && !c.msg && !c.edited && !c.drop?.length && !fwdText.trim();

/** Keeps the thread's compose (or forgets it when it is the plain one). */
export function keepCompose(threadId: string, compose: InboxCompose, fwdText: string, last?: string) {
  write(key(threadId), plain(compose, fwdText) ? null : JSON.stringify({ compose, fwdText, last }));
}

/** The message a new reply answers: the last one not from me, else the last (as `answered` in InboxPage.tsx). */
export const replyTarget = (ms: readonly { id: string; fromMe?: boolean }[]) => ([...ms].reverse().find((m) => !m.fromMe) ?? ms.at(-1))?.id;

/** The kept compose if it still fits the thread (its messages in order), else null: a newer message to answer, or the
 *  answered one gone, would leave a reply pinned to the old message, frozen recipients and drop numbers that now
 *  point at another message's attachments. */
export function currentCompose(kept: KeptCompose | null, ms: readonly { id: string; fromMe?: boolean }[]): KeptCompose | null {
  if (!kept || !kept.last || kept.last !== replyTarget(ms)) return null;
  if (kept.compose.msg && !ms.some((m) => m.id === kept.compose.msg)) return null;
  return kept;
}

/** Forgets the thread's compose (Send). */
export function dropCompose(threadId: string) {
  write(key(threadId), null);
}

/** The thread's kept compose, or null (none, or not readable). */
export function keptCompose(threadId: string): KeptCompose | null {
  try {
    const v = JSON.parse(read(key(threadId)) ?? 'null') as { compose?: Record<string, unknown>; fwdText?: unknown } | null;
    const c = v?.compose;
    if (!c || !MODES.includes(c.mode as string)) return null;
    const str = (x: unknown) => (typeof x === 'string' ? x : undefined);
    const compose: InboxCompose = { mode: c.mode as InboxCompose['mode'] };
    for (const k of ['msg', 'to', 'cc'] as const) if (str(c[k]) !== undefined) compose[k] = str(c[k]);
    if (c.edited === true) compose.edited = true;
    if (Array.isArray(c.drop)) compose.drop = c.drop.filter((n): n is number => typeof n === 'number');
    const last = str((v as { last?: unknown }).last);
    return { compose, fwdText: str(v?.fwdText) ?? '', ...(last ? { last } : {}) };
  } catch {
    return null;
  }
}

/** The reply text to save when the page closes: undefined when it did not change since the last save, null to clear
 *  the draft (an emptied box), as `saveDraft` in InboxPage.tsx does on blur. */
export function leavingDraft(dirty: boolean, draft: string): string | null | undefined {
  if (!dirty) return undefined;
  return draft.trim() ? draft : null;
}
