import { useMemo, useState } from 'react';
import {
  Archive,
  BellOff,
  Check,
  CheckCheck,
  LogOut,
  MessageSquarePlus,
  Moon,
  Pin,
  Search,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { formatChatListTime } from '../lib/media';
import type { PublicProfile, UserChat } from '../types/chat';
import { Avatar } from './Avatar';

type FilterTab = 'all' | 'unread' | 'groups' | 'archived';

interface SidebarProps {
  myProfile: PublicProfile;
  chats: UserChat[];
  profilesMap: Map<string, PublicProfile>;
  allProfiles: PublicProfile[];
  activeChatId: string | null;
  onSelectChat: (chatId: string) => void;
  onStartDirectChat: (peer: PublicProfile) => Promise<void>;
  onOpenNewChat: () => void;
  onOpenNewGroup: () => void;
  onOpenProfile: () => void;
  onSignOut: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
}

export function Sidebar({
  myProfile,
  chats,
  profilesMap,
  allProfiles,
  activeChatId,
  onSelectChat,
  onStartDirectChat,
  onOpenNewChat,
  onOpenNewGroup,
  onOpenProfile,
  onSignOut,
  isDark,
  onToggleTheme,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<FilterTab>('all');

  const unreadTotal = useMemo(
    () => chats.filter((c) => !c.archived && c.unreadCount > 0).length,
    [chats]
  );
  const archivedCount = useMemo(
    () => chats.filter((c) => c.archived).length,
    [chats]
  );

  const enrichedChats = useMemo(() => {
    return chats.map((chat) => {
      if (chat.type === 'direct' && chat.peerUid) {
        const peer = profilesMap.get(chat.peerUid);
        if (peer) {
          const isSelf = peer.uid === myProfile.uid;
          return {
            ...chat,
            resolvedTitle: isSelf ? 'Saved Messages' : peer.displayName,
            resolvedAvatar: peer.photoURL || chat.avatarURL,
            isOnline: isSelf ? false : peer.isOnline,
          };
        }
      }
      return {
        ...chat,
        resolvedTitle: chat.title,
        resolvedAvatar: chat.avatarURL,
        isOnline: false,
      };
    });
  }, [chats, profilesMap, myProfile.uid]);

  const filteredChats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedChats.filter((chat) => {
      if (filter === 'archived') {
        if (!chat.archived) return false;
      } else {
        if (chat.archived) return false;
        if (filter === 'unread' && chat.unreadCount === 0) return false;
        if (filter === 'groups' && chat.type !== 'group') return false;
      }

      if (!q) return true;
      return (
        chat.resolvedTitle.toLowerCase().includes(q) ||
        chat.lastMessageText.toLowerCase().includes(q)
      );
    });
  }, [enrichedChats, filter, searchQuery]);

  const matchingDiscoverableContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const existingPeerUids = new Set(
      chats.filter((c) => c.type === 'direct').map((c) => c.peerUid)
    );
    return allProfiles.filter(
      (p) =>
        !existingPeerUids.has(p.uid) &&
        (p.displayName.toLowerCase().includes(q) || p.handle.toLowerCase().includes(q))
    );
  }, [allProfiles, chats, searchQuery]);

  return (
    <aside className="w-full md:w-[370px] lg:w-[400px] shrink-0 h-full flex flex-col bg-white dark:bg-[#111B21] border-r border-slate-200 dark:border-slate-800">
      {/* Sidebar Header */}
      <div className="h-16 px-4 flex items-center justify-between bg-[#F0F2F5] dark:bg-[#202C33] border-b border-slate-200/80 dark:border-slate-800 shrink-0">
        <button
          type="button"
          onClick={onOpenProfile}
          className="flex items-center gap-3 min-w-0 text-left rounded-xl py-1 pr-2 hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
        >
          <Avatar
            name={myProfile.displayName}
            src={myProfile.photoURL}
            size="sm"
            isOnline={myProfile.isOnline}
          />
          <div className="min-w-0">
            <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {myProfile.displayName}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              @{myProfile.handle}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onOpenNewGroup}
            title="New Group"
            aria-label="Create new group"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Users className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onOpenNewChat}
            title="New Chat"
            aria-label="Start new chat"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <MessageSquarePlus className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            aria-label="Toggle theme"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>
          <button
            type="button"
            onClick={onSignOut}
            title="Sign out"
            aria-label="Sign out"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Search & Filter Segmented Bar */}
      <div className="px-3 pt-2.5 pb-2 border-b border-slate-100 dark:border-slate-800/80 space-y-2.5 shrink-0">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search chats or find people..."
            className="w-full h-10 pl-10 pr-9 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00A884]/40"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F0F2F5] dark:bg-[#202C33] rounded-xl">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'unread', label: unreadTotal > 0 ? `Unread (${unreadTotal})` : 'Unread' },
              { id: 'groups', label: 'Groups' },
              { id: 'archived', label: archivedCount > 0 ? `Archived (${archivedCount})` : 'Archived' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`flex-1 py-1.5 px-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === tab.id
                  ? 'bg-white dark:bg-[#111B21] text-[#00A884] shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Chat List */}
      <div className="flex-1 overflow-y-auto chat-scroll">
        {filteredChats.length === 0 && matchingDiscoverableContacts.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#00A884]/10 text-[#00A884] flex items-center justify-center mx-auto mb-3">
              {filter === 'archived' ? (
                <Archive className="w-6 h-6" />
              ) : (
                <MessageSquarePlus className="w-6 h-6" />
              )}
            </div>
            <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              {searchQuery
                ? 'No matching chats'
                : filter === 'unread'
                ? 'All caught up'
                : filter === 'archived'
                ? 'No archived chats'
                : 'Start your first conversation'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {searchQuery
                ? 'Try a different name or handle.'
                : 'Pick a contact or create a group room to chat live.'}
            </p>
            {!searchQuery && filter === 'all' && (
              <button
                type="button"
                onClick={onOpenNewChat}
                className="mt-4 px-4 py-2 rounded-xl bg-[#00A884] hover:bg-[#008F72] text-white text-xs font-medium transition-colors cursor-pointer"
              >
                Browse Contacts
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
            {filteredChats.map((chat) => {
              const isSelected = chat.chatId === activeChatId;
              const isMine = chat.lastMessageSenderId === myProfile.uid;

              return (
                <button
                  key={chat.chatId}
                  type="button"
                  onClick={() => onSelectChat(chat.chatId)}
                  className={`w-full px-3.5 py-3 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#F0F2F5] dark:bg-[#2A3942]'
                      : 'hover:bg-slate-50 dark:hover:bg-[#202C33]/70'
                  }`}
                >
                  <Avatar
                    name={chat.resolvedTitle}
                    src={chat.resolvedAvatar}
                    size="lg"
                    isGroup={chat.type === 'group'}
                    isOnline={chat.isOnline}
                  />

                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-display text-[15px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {chat.resolvedTitle}
                      </span>
                      <span
                        className={`text-[11px] font-mono-nums shrink-0 ${
                          chat.unreadCount > 0
                            ? 'text-[#00A884] font-medium'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {formatChatListTime(chat.lastMessageAt)}
                      </span>
                    </div>

                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1 min-w-0 text-[13px] text-slate-500 dark:text-slate-400">
                        {isMine && (
                          <CheckCheck className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                        )}
                        <span className="truncate">{chat.lastMessageText || 'No messages yet'}</span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {chat.muted && <BellOff className="w-3.5 h-3.5 text-slate-400" />}
                        {chat.pinned && <Pin className="w-3.5 h-3.5 text-slate-400" />}
                        {chat.unreadCount > 0 && (
                          <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#00A884] text-white text-[11px] font-mono-nums font-semibold flex items-center justify-center">
                            {chat.unreadCount > 99 ? '99+' : chat.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Quick Contact Results while Searching */}
        {matchingDiscoverableContacts.length > 0 && (
          <div className="border-t border-slate-200 dark:border-slate-800 pt-2">
            <p className="px-4 py-1.5 text-xs font-semibold text-[#00A884]">
              People on ChatLine
            </p>
            {matchingDiscoverableContacts.map((person) => (
              <button
                key={person.uid}
                type="button"
                onClick={() => onStartDirectChat(person)}
                className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left hover:bg-slate-50 dark:hover:bg-[#202C33]/70 transition-colors cursor-pointer"
              >
                <Avatar
                  name={person.displayName}
                  src={person.photoURL}
                  size="md"
                  isOnline={person.isOnline}
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {person.displayName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    @{person.handle} · {person.about}
                  </p>
                </div>
                <Check className="w-4 h-4 text-[#00A884] opacity-0" />
              </button>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
