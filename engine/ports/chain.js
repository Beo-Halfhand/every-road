// The chain seam. A run can be fingerprinted, committed choice by choice, revealed, verified, and anchored once per
// chapter. The fingerprints and the verification are real; anything that would write to a chain returns
// { status: "off" } with exactly what it would have sent. Turning the calls on is a later milestone, built and
// checked against the network's current tools first (story.config.json "chain"; the config check refuses it until
// runs are held by the Worker).
//
//   commitChoice(run, seq)    the commitment for event seq: the rolling fingerprint up to and including it
//   reveal(run, seq)          the event itself, to be checked against its commitment
//   anchorChapter(run, ch)    the fingerprint of the run up to the end of chapter ch
//   verify(receipt, run, contents, config)   recompute the fingerprint and re-play the log against the story
import { digest, rolling, digestBody, sha256 } from '../core/digest.js';
import { replayRun } from '../core/view.js';
import { DIGEST_FORM } from '../core/events.js';

export function createChain(config = {}, { subtle } = {}) {
  const c = config.chain || {};
  const on = !!c.enabled;
  const off = (extra) => ({ status: 'off', network: c.network || 'none', form: DIGEST_FORM, ...extra });
  return {
    enabled: on,
    async commitChoice(run, seq) {
      const i = run.events.findIndex((e) => e.seq === seq);
      if (i < 0) throw new Error(`no event ${seq}`);
      const chain = await rolling(run, subtle);
      return off({ kind: 'commit', run: run.run, seq, commitment: chain[i] });
    },
    async reveal(run, seq) {
      const ev = run.events.find((e) => e.seq === seq);
      if (!ev) throw new Error(`no event ${seq}`);
      return off({ kind: 'reveal', run: run.run, seq, event: ev });
    },
    async anchorChapter(run, ch) {
      const end = run.events.findIndex((e) => e.type === 'chapter.end' && e.ch === ch);
      if (end < 0) throw new Error(`chapter ${ch} is not finished in this run`);
      const upTo = { ...run, events: run.events.slice(0, end + 1) };
      return off({ kind: 'anchor', run: run.run, ch, seq: run.events[end].seq, digest: await digest(upTo, subtle) });
    },
    // receipt: { kind: 'anchor', digest, seq } or { kind: 'commit', commitment, seq }. Re-plays the run (strict).
    async verify(receipt, run, contents, cfg = config, { tools = false } = {}) {
      const problems = [];
      try { replayRun(run, contents, { config: cfg, strict: true, tools }); } catch (e) { problems.push(`re-play: ${e.message}`); }
      if (receipt && receipt.kind === 'anchor') {
        const end = run.events.findIndex((e) => e.seq === receipt.seq);
        const got = end < 0 ? '' : await digest({ ...run, events: run.events.slice(0, end + 1) }, subtle);
        if (got !== receipt.digest) problems.push('the fingerprint does not match the anchor');
      } else if (receipt && receipt.kind === 'commit') {
        const chain = await rolling(run, subtle); const i = run.events.findIndex((e) => e.seq === receipt.seq);
        if (i < 0 || chain[i] !== receipt.commitment) problems.push('the event does not match its commitment');
      } else problems.push('unknown receipt');
      return { ok: problems.length === 0, problems };
    },
  };
}
export { digest, rolling, digestBody, sha256 };
