let last = 0;

/** The current time, but always later than the previous stamp, so "most recent" has no ties. */
export function nextStamp(): number {
  last = Math.max(Date.now(), last + 1);
  return last;
}
