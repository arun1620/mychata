import { useMemo, useState } from 'react';
import { Check, Copy, Phone, Search, Share2, Users, X } from 'lucide-react';
import type { PublicProfile } from '../types/chat';
import { Avatar } from './Avatar';

interface NewChatModalProps {
  mode: 'direct' | 'group';
  myProfile: PublicProfile;
  profiles: PublicProfile[];
  onClose: () => void;
  onStartDirectChat: (peer: PublicProfile) => Promise<void>;
  onFindByPhone: (rawPhone: string) => Promise<PublicProfile | null>;
  onCreateGroup: (name: string, members: PublicProfile[]) => Promise<void>;
}

export function NewChatModal({
  mode: initialMode,
  myProfile,
  profiles,
  onClose,
  onStartDirectChat,
  onFindByPhone,
  onCreateGroup,
}: NewChatModalProps) {
  const [mode, setMode] = useState<'direct' | 'group'>(initialMode);
  const [search, setSearch] = useState('');
  const [phoneLookup, setPhoneLookup] = useState('');
  const [phoneResult, setPhoneResult] = useState<PublicProfile | null>(null);
  const [phoneSearchState, setPhoneSearchState] = useState<'idle' | 'searching' | 'not_found'>('idle');
  const [groupName, setGroupName] = useState('');
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const filteredProfiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return profiles
      .filter((p) => {
        if (mode === 'group' && p.uid === myProfile.uid) return false;
        if (!q) return true;
        return (
          p.displayName.toLowerCase().includes(q) ||
          p.handle.toLowerCase().includes(q) ||
          p.about.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.uid === myProfile.uid) return -1;
        if (b.uid === myProfile.uid) return 1;
        if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
        return a.displayName.localeCompare(b.displayName);
      });
  }, [profiles, search, mode, myProfile.uid]);

  const toggleMember = (uid: string) => {
    setSelectedUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid].slice(0, 19)
    );
  };

  const handlePhoneLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneLookup.trim()) return;
    setPhoneSearchState('searching');
    setPhoneResult(null);
    try {
      const found = await onFindByPhone(phoneLookup.trim());
      if (found) {
        setPhoneResult(found);
        setPhoneSearchState('idle');
      } else {
        setPhoneSearchState('not_found');
      }
    } catch {
      setPhoneSearchState('not_found');
    }
  };

  const handleCreateGroup = async () => {
    if (!groupName.trim() || selectedUids.length === 0 || busy) return;
    setBusy(true);
    try {
      const selectedProfiles = profiles.filter((p) => selectedUids.includes(p.uid));
      await onCreateGroup(groupName.trim(), selectedProfiles);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleCopyInvite = async () => {
    const shareText = `Chat with me on ChatLine (@${myProfile.handle}): ${window.location.origin}`;
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[88vh]"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-[#F0F2F5] dark:bg-[#202C33] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 p-1 bg-white dark:bg-[#111B21] rounded-xl">
            <button
              type="button"
              onClick={() => setMode('direct')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                mode === 'direct'
                  ? 'bg-[#00A884] text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              New Chat
            </button>
            <button
              type="button"
              onClick={() => setMode('group')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                mode === 'group'
                  ? 'bg-[#00A884] text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              New Group
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Invite Friend Banner */}
        <div className="px-4 py-2.5 bg-[#00A884]/10 border-b border-[#00A884]/20 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Share2 className="w-4 h-4 text-[#00A884] shrink-0" />
            <p className="text-xs text-slate-700 dark:text-slate-200 truncate">
              Invite friends to sign in at this link to chat live
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyInvite}
            className="px-2.5 py-1 rounded-lg bg-[#00A884] hover:bg-[#008F72] text-white text-xs font-medium flex items-center gap-1 shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy Link'}</span>
          </button>
        </div>

        {/* Find by Mobile Number (Direct mode) */}
        {mode === 'direct' && (
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 space-y-2">
            <form onSubmit={handlePhoneLookup} className="flex items-center gap-2">
              <div className="relative flex-1 flex items-center">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                <input
                  type="tel"
                  value={phoneLookup}
                  onChange={(e) => {
                    setPhoneLookup(e.target.value);
                    setPhoneSearchState('idle');
                  }}
                  placeholder="Find friend by mobile number (+91...)"
                  className="w-full h-9 pl-9 pr-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] text-xs font-mono-nums text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00A884]/40"
                />
              </div>
              <button
                type="submit"
                disabled={phoneSearchState === 'searching' || !phoneLookup.trim()}
                className="h-9 px-3 rounded-xl bg-[#00A884] hover:bg-[#008F72] disabled:opacity-50 text-white text-xs font-medium cursor-pointer shrink-0"
              >
                {phoneSearchState === 'searching' ? 'Finding...' : 'Find'}
              </button>
            </form>

            {phoneResult && (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onStartDirectChat(phoneResult);
                    onClose();
                  } finally {
                    setBusy(false);
                  }
                }}
                className="w-full p-2.5 rounded-xl bg-[#00A884]/10 border border-[#00A884]/30 flex items-center gap-3 text-left hover:bg-[#00A884]/15 cursor-pointer"
              >
                <Avatar
                  name={phoneResult.displayName}
                  src={phoneResult.photoURL}
                  size="sm"
                  isOnline={phoneResult.isOnline}
                />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {phoneResult.displayName}
                  </p>
                  <p className="text-[11px] text-[#00A884] truncate">
                    @{phoneResult.handle} · Tap to chat
                  </p>
                </div>
              </button>
            )}

            {phoneSearchState === 'not_found' && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                No user linked to that mobile number yet. Make sure they saved their mobile number in Profile.
              </p>
            )}
          </div>
        )}

        {/* Group Name Input */}
        {mode === 'group' && (
          <div className="px-4 pt-3 pb-2 border-b border-slate-100 dark:border-slate-800">
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
              Group Name
            </label>
            <input
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="e.g. Weekend Trip, Family Group"
              maxLength={80}
              className="w-full h-10 px-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00A884]/40"
            />
          </div>
        )}

        {/* Search Contacts Input */}
        <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search contacts by name or @handle..."
              className="w-full h-9 pl-9 pr-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
            />
          </div>
        </div>

        {/* Contacts List */}
        <div className="flex-1 overflow-y-auto chat-scroll divide-y divide-slate-100 dark:divide-slate-800/70">
          {filteredProfiles.length === 0 ? (
            <div className="py-12 px-6 text-center">
              <Users className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No contacts found
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Copy the invite link above so your friends can sign in and appear here automatically.
              </p>
            </div>
          ) : (
            filteredProfiles.map((person) => {
              const isSelf = person.uid === myProfile.uid;
              const isSelected = selectedUids.includes(person.uid);

              return (
                <button
                  key={person.uid}
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    if (mode === 'group') {
                      toggleMember(person.uid);
                    } else {
                      setBusy(true);
                      try {
                        await onStartDirectChat(person);
                        onClose();
                      } finally {
                        setBusy(false);
                      }
                    }
                  }}
                  className="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-slate-50 dark:hover:bg-[#202C33]/70 transition-colors cursor-pointer"
                >
                  <Avatar
                    name={isSelf ? 'Saved Messages' : person.displayName}
                    src={person.photoURL}
                    size="md"
                    isOnline={!isSelf && person.isOnline}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {isSelf ? `${person.displayName} (You · Saved Messages)` : person.displayName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      @{person.handle} · {person.about}
                    </p>
                  </div>

                  {mode === 'group' && (
                    <div
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-[#00A884] border-[#00A884] text-white'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5" />}
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Create Group Footer */}
        {mode === 'group' && (
          <div className="px-4 py-3 bg-[#F0F2F5] dark:bg-[#202C33] border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <span className="text-xs text-slate-600 dark:text-slate-300 font-mono-nums">
              {selectedUids.length} selected
            </span>
            <button
              type="button"
              disabled={!groupName.trim() || selectedUids.length === 0 || busy}
              onClick={handleCreateGroup}
              className="px-5 py-2 rounded-xl bg-[#00A884] hover:bg-[#008F72] disabled:opacity-50 text-white text-sm font-medium transition-colors cursor-pointer"
            >
              {busy ? 'Creating...' : 'Create Group'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
