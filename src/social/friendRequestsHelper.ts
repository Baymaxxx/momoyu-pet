export interface RawFriendRequestCard {
  id: string;
  name: string;
  breed?: string;
  incoming?: boolean;
}

export interface PartitionedFriendRequests<T extends RawFriendRequestCard = RawFriendRequestCard> {
  incoming: T[];
  outgoing: T[];
}

/**
 * Partitions raw backend `home.requests` (which contains both incoming and outgoing rows)
 * into incoming requests (for accept/reject) and outgoing requests (for cancel),
 * while filtering out any stale rows whose peer is already in the accepted friends list
 * or missing a valid pet id.
 */
export function partitionFriendRequests<T extends RawFriendRequestCard>(
  requests: readonly T[] | null | undefined,
  existingFriendIds?: ReadonlySet<string>,
): PartitionedFriendRequests<T> {
  const incoming: T[] = [];
  const outgoing: T[] = [];
  if (!Array.isArray(requests)) {
    return { incoming, outgoing };
  }
  const seenIncoming = new Set<string>();
  const seenOutgoing = new Set<string>();
  for (const r of requests) {
    if (!r || typeof r.id !== 'string' || !r.id.trim()) continue;
    if (existingFriendIds && existingFriendIds.has(r.id)) continue;
    if (r.incoming === false) {
      if (seenOutgoing.has(r.id)) continue;
      seenOutgoing.add(r.id);
      outgoing.push(r);
    } else {
      if (seenIncoming.has(r.id)) continue;
      seenIncoming.add(r.id);
      incoming.push(r);
    }
  }
  return { incoming, outgoing };
}

/**
 * Returns true when an RPC error indicates the friend request or invite token is
 * already consumed, revoked, expired, or no longer exists, so the UI should clear
 * the stale card immediately rather than trapping the user.
 */
export function isStaleRequestOrInviteError(err: unknown): boolean {
  const text = String(err ?? '').toLowerCase();
  return (
    text.includes('request not found') ||
    text.includes('已不存在') ||
    text.includes('invalid invite') ||
    text.includes('invite already used') ||
    text.includes('invite unavailable') ||
    text.includes('self invite') ||
    text.includes('失效') ||
    text.includes('无效') ||
    text.includes('已被使用') ||
    text.includes('已过期')
  );
}
