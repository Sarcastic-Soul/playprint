// Last step of the live game's pipelines: the stored game as everyone may
// see it. Names and scores, how many have answered, never player ids, the
// host key hash, or who answered what. Same as partyView() in src/lib/party.ts.
export function request(ctx) {
  return { payload: ctx.prev.result };
}

export function response(ctx) {
  const it = ctx.result;
  if (!it) return null;
  const stored = it.players || {};
  const players = [];
  for (const pid of Object.keys(stored)) {
    const p = stored[pid] || {};
    players.push({ k: pid.slice(0, 6), n: p.n || 0, s: p.s || 0 });
  }
  // (unsorted: the AppSync runtime can't take a sort function; the browser sorts)
  const round = it.round || 0;
  const phase = ['lobby', 'ask', 'reveal', 'end'].indexOf(it.phase) >= 0 ? it.phase : 'lobby';
  const answers = (it.answers || {})[`r${round}`] || {};
  return {
    code: it.id,
    group: it.group || '',
    phase,
    round,
    total: it.total || 0,
    question: it.question || null,
    reveal: phase === 'reveal' || phase === 'end' ? it.reveal || null : null,
    recap: phase === 'end' ? it.recap || null : null,
    players,
    answered: Object.keys(answers).length,
  };
}
