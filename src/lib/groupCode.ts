// Group codes: a short name a class, team or club shares (?g=cs101) so
// everyone's home lands on one page. Shared by the app and the Lambdas.

/** Most homes one group keeps. */
export const GROUP_MAX = 200;
/** Reserved: the demo group is made of sample players and can't be joined. */
export const DEMO_GROUP = 'demo';

/** Lowercase letters, digits and dashes, 3 to 24 long (spaces become dashes). Null if not valid. */
export function cleanGroup(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const g = raw.trim().toLowerCase().replace(/\s+/g, '-');
  return /^[a-z0-9][a-z0-9-]{1,22}[a-z0-9]$/.test(g) && !g.includes('--') ? g : null;
}

/** Stats item that lists a group's homes. */
export const groupListId = (g: string) => `group-${g}`;
