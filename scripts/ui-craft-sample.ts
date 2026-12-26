/** DEV-only offline sample, scoped to this preview instance. No tickets or network. */
import type { GroupChatApiClient, GroupMember, GroupMessage, GroupSummary } from '../src/social/groupChatApi';

export function installConversationSample(api: GroupChatApiClient, self: string, friend: string) {
  const now = Date.now();
  const members: GroupMember[] = [
    [self, '奶盖', 'ragdoll'], [friend, '花卷', 'calico'], ['sample-2', '黑米', 'black'],
  ].map(([petId, name, breed], index) => ({
    petId, name, breed, skin: null, accessories: {}, role: index ? 'member' : 'owner',
    online: true, joinedAt: now - 3600000,
  }));
  const group: GroupSummary = {
    id: 'sample-room', name: '午饭研究所', ownerPetId: self, myRole: 'owner',
    muted: false, memberCount: members.length, latestSeq: 0, lastReadSeq: 0, unreadCount: 0,
    hasUnreadMention: false, previewMembers: members, lastMessage: null, lastMessageAt: now,
    createdAt: now - 3600000, updatedAt: now,
  };
  const messages: GroupMessage[] = [];
  const append = (who: number, body: string, extra: Partial<GroupMessage> = {}) => {
    const sender = members[who];
    const seq = ++group.latestSeq;
    const message: GroupMessage = {
      id: 'sample-' + seq, groupId: group.id, seq, mine: who === 0, kind: 'text', body,
      senderPetId: sender.petId, senderBreed: sender.breed, senderName: sender.name,
      senderAccessories: {}, senderSkin: null, mentions: [], stickerId: null,
      signalKey: null, createdAt: Date.now(), ...extra,
    };
    messages.push(message);
    group.lastMessage = message;
    group.lastMessageAt = message.createdAt;
    return message;
  };
  append(1, '中午去街角那家面馆吗？');
  append(2, '好呀，我想试试新出的番茄牛腩面。');
  append(0, '那就十二点楼下见。');
  const ok = <T>(data: T) => ({ok: true, status: 200, data});
  api.listGroups = async () => ok({ groups: [group], cursor: 0 });
  api.listMessages = async () => ok({ messages: messages.slice(), hasMore: false });
  api.getGroupDetail = async () => ok({ group, members, invite: null });
  api.markRead = async (_, lastReadSeq) => ok({ lastReadSeq });
  api.sendTextMessage = async (_, body, mentions) => ok({ message: append(0, body, {mentions}) });
  api.sendSignal = async (_, signalKey) => ok({ message: append(0, '', { kind: 'signal', signalKey }) });
  api.sendStickerMessage = async (_, stickerId, label) => ok({ message: append(0, label ?? '', {kind: 'sticker', stickerId}) });
  return {
    groupId: group.id,
    others: [
      {id: 'sample-2', name: '黑米', breed: 'black', mood: '暂时离开', friend: true, dnd: true},
      {id: 'sample-3', name: '汤圆', breed: 'orange-tabby', mood: '在窗边晒太阳', friend: true},
    ],
  };
}
