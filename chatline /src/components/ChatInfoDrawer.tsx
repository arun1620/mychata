import { useRef, useState } from 'react';
import { Archive, Bell, BellOff, Camera, Image as ImageIcon, Pin, Users, X } from 'lucide-react';
import { formatLastSeen, resizeAvatarToDataUrl } from '../lib/media';
import type { ChatMessage, ChatRoom, PublicProfile, UserChat } from '../types/chat';
import { Avatar } from './Avatar';

interface ChatInfoDrawerProps {
  chat: ChatRoom;
  userChat: UserChat | undefined;
  myProfile: PublicProfile;
  profilesMap: Map<string, PublicProfile>;
  messages: ChatMessage[];
  onTogglePin: () => Promise<void>;
  onToggleMute: () => Promise<void>;
  onToggleArchive: () => Promise<void>;
  onUpdateGroupAvatar: (avatarURL: string) => Promise<void>;
  onStartDirectChat: (peer: PublicProfile) => Promise<void>;
  onClose: () => void;
}

export function ChatInfoDrawer({
  chat,
  userChat,
  myProfile,
  profilesMap,
  messages,
  onTogglePin,
  onToggleMute,
  onToggleArchive,
  onUpdateGroupAvatar,
  onStartDirectChat,
  onClose,
}: ChatInfoDrawerProps) {
  const [groupAvatarError, setGroupAvatarError] = useState<string | null>(null);
  const groupFileRef = useRef<HTMLInputElement | null>(null);

  const peerUid = userChat?.peerUid || chat.memberUids.find((u) => u !== myProfile.uid) || myProfile.uid;
  const peerProfile = chat.type === 'direct' ? profilesMap.get(peerUid) : undefined;
  const isSelfChat = chat.type === 'direct' && chat.memberUids.length === 1 && chat.memberUids[0] === myProfile.uid;
  const isGroupCreator = chat.type === 'group' && chat.createdBy === myProfile.uid;

  const title = isSelfChat
    ? 'Saved Messages'
    : chat.type === 'group'
    ? chat.name
    : peerProfile?.displayName || userChat?.title || 'Chat';

  const avatar = isSelfChat
    ? myProfile.photoURL
    : chat.type === 'group'
    ? chat.avatarURL
    : peerProfile?.photoURL || userChat?.avatarURL || '';

  const sharedImages = messages.filter((m) => !m.deleted && m.type === 'image' && m.mediaData);
  const members = chat.memberUids
    .map((uid) => profilesMap.get(uid))
    .filter((p): p is PublicProfile => Boolean(p));

  const handleGroupPhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setGroupAvatarError(null);
    try {
      const resized = await resizeAvatarToDataUrl(file);
      await onUpdateGroupAvatar(resized);
    } catch (err) {
      setGroupAvatarError(err instanceof Error ? err.message : 'Could not update group DP.');
    }
  };

  return (
    <aside className="fixed inset-0 z-40 lg:static w-full lg:w-[340px] shrink-0 h-full bg-white dark:bg-[#111B21] border-l border-slate-200 dark:border-slate-800 flex flex-col">
      <div className="h-16 px-4 bg-[#F0F2F5] dark:bg-[#202C33] border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between shrink-0">
        <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
          {chat.type === 'group' ? 'Group Info' : 'Contact Info'}
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close info panel"
          className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto chat-scroll divide-y divide-slate-100 dark:divide-slate-800">
        {/* Identity Section */}
        <div className="p-6 flex flex-col items-center text-center">
          <div className="relative group">
            <Avatar
              name={title}
              src={avatar}
              size="xl"
              isGroup={chat.type === 'group'}
              isOnline={chat.type === 'direct' && !isSelfChat ? peerProfile?.isOnline : false}
            />
            {isGroupCreator && (
              <>
                <input
                  ref={groupFileRef}
                  type="file"
                  accept="image/*"
                  onChange={handleGroupPhotoPick}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => groupFileRef.current?.click()}
                  aria-label="Change group DP"
                  className="absolute inset-0 rounded-full bg-black/45 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity flex flex-col items-center justify-center text-white text-[11px] font-medium gap-1 cursor-pointer"
                >
                  <Camera className="w-5 h-5" />
                  <span>Group DP</span>
                </button>
              </>
            )}
          </div>

          {groupAvatarError && (
            <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">{groupAvatarError}</p>
          )}

          <h4 className="mt-3 font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            {title}
          </h4>
          {chat.type === 'direct' && peerProfile && (
            <>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                @{peerProfile.handle}
              </p>
              <p className="mt-1 text-xs text-[#00A884] font-medium">
                {isSelfChat
                  ? 'Personal cloud notepad'
                  : formatLastSeen(peerProfile.lastSeen, peerProfile.isOnline)}
              </p>
              {peerProfile.about && (
                <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                  {peerProfile.about}
                </p>
              )}
            </>
          )}
          {chat.type === 'group' && (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Group · {chat.memberUids.length} participants
            </p>
          )}
        </div>

        {/* Chat Controls */}
        <div className="p-3 space-y-1">
          <button
            type="button"
            onClick={() => void onTogglePin()}
            className="w-full px-3 py-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-[#202C33] flex items-center justify-between text-sm text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <span className="flex items-center gap-3">
              <Pin className="w-4 h-4 text-slate-400" />
              {userChat?.pinned ? 'Unpin chat' : 'Pin chat to top'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => void onToggleMute()}
            className="w-full px-3 py-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-[#202C33] flex items-center justify-between text-sm text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <span className="flex items-center gap-3">
              {userChat?.muted ? (
                <Bell className="w-4 h-4 text-slate-400" />
              ) : (
                <BellOff className="w-4 h-4 text-slate-400" />
              )}
              {userChat?.muted ? 'Unmute notifications' : 'Mute notifications'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => void onToggleArchive()}
            className="w-full px-3 py-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-[#202C33] flex items-center justify-between text-sm text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <span className="flex items-center gap-3">
              <Archive className="w-4 h-4 text-slate-400" />
              {userChat?.archived ? 'Unarchive chat' : 'Archive chat'}
            </span>
          </button>
        </div>

        {/* Shared Media Gallery */}
        <div className="p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <ImageIcon className="w-4 h-4 text-[#00A884]" />
              Shared Photos
            </span>
            <span className="text-xs font-mono-nums text-slate-400">{sharedImages.length}</span>
          </div>
          {sharedImages.length === 0 ? (
            <p className="text-xs text-slate-400">No photos shared in this chat yet.</p>
          ) : (
            <div className="grid grid-cols-3 gap-1.5">
              {sharedImages.slice(-9).reverse().map((img) => (
                <img
                  key={img.id}
                  src={img.mediaData}
                  alt="Shared media"
                  referrerPolicy="no-referrer"
                  className="aspect-square w-full object-cover rounded-lg bg-slate-100 dark:bg-slate-800"
                />
              ))}
            </div>
          )}
        </div>

        {/* Group Participants */}
        {chat.type === 'group' && (
          <div className="p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <Users className="w-4 h-4 text-[#00A884]" />
                Participants
              </span>
              <span className="text-xs font-mono-nums text-slate-400">{members.length}</span>
            </div>
            <div className="space-y-1">
              {members.map((member) => {
                const isMe = member.uid === myProfile.uid;
                return (
                  <button
                    key={member.uid}
                    type="button"
                    disabled={isMe}
                    onClick={() => !isMe && void onStartDirectChat(member)}
                    className="w-full px-2 py-2 rounded-xl hover:bg-slate-50 dark:hover:bg-[#202C33] disabled:hover:bg-transparent flex items-center gap-3 text-left transition-colors cursor-pointer disabled:cursor-default"
                  >
                    <Avatar
                      name={member.displayName}
                      src={member.photoURL}
                      size="sm"
                      isOnline={!isMe && member.isOnline}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {isMe ? `${member.displayName} (You)` : member.displayName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {member.about}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
