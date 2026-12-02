import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { MessageSquare, MessageSquarePlus, ShieldCheck, Users } from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { ChatInfoDrawer } from './components/ChatInfoDrawer';
import { ChatWindow } from './components/ChatWindow';
import { ErrorBoundary } from './components/ErrorBoundary';
import { NewChatModal } from './components/NewChatModal';
import { ProfileDrawer } from './components/ProfileDrawer';
import { Sidebar } from './components/Sidebar';
import { auth, googleProvider } from './lib/firebase';
import { playMessageChime } from './lib/media';
import {
  createGroupChat,
  deleteMessage,
  editMessage,
  findUserByPhone,
  getMyPrivatePhone,
  markMessagesAsRead,
  sendMessage,
  setTyping,
  startDirectChat,
  subscribeChatRoom,
  subscribeMessages,
  subscribeMyChats,
  subscribePublicProfiles,
  subscribeTyping,
  syncUserOnSignIn,
  toggleReaction,
  updateGroupAvatar,
  updateMyProfile,
  updatePresence,
  updateUserChatPrefs,
} from './services/chatService';
import type {
  ChatMessage,
  ChatRoom,
  PublicProfile,
  TypingStatus,
  UserChat,
  WallpaperTheme,
} from './types/chat';

function ChatLineWorkspace() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [myProfile, setMyProfile] = useState<PublicProfile | null>(null);
  const [myPhoneNumber, setMyPhoneNumber] = useState<string>('');
  const [allProfiles, setAllProfiles] = useState<PublicProfile[]>([]);
  const [myChats, setMyChats] = useState<UserChat[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);

  const [activeChatRoom, setActiveChatRoom] = useState<ChatRoom | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [typingUsers, setTypingUsers] = useState<TypingStatus[]>([]);

  const [newChatModal, setNewChatModal] = useState<'direct' | 'group' | null>(null);
  const [showProfileDrawer, setShowProfileDrawer] = useState(false);
  const [showInfoDrawer, setShowInfoDrawer] = useState(false);

  const [isDark, setIsDark] = useState<boolean>(() => {
    const stored = localStorage.getItem('chatline_theme');
    if (stored === 'dark') return true;
    if (stored === 'light') return false;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });

  const [wallpaper, setWallpaper] = useState<WallpaperTheme>(() => {
    const stored = localStorage.getItem('chatline_wallpaper');
    if (stored === 'minimal' || stored === 'emerald' || stored === 'classic') return stored;
    return 'classic';
  });

  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    return localStorage.getItem('chatline_sound') !== 'off';
  });

  const prevUnreadSignatureRef = useRef<string>('');
  const preferredNameRef = useRef<string>('');

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('chatline_theme', isDark ? 'dark' : 'light');
  }, [isDark]);

  // Auth listener & initial profile sync
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          const profile = await syncUserOnSignIn(user, preferredNameRef.current);
          setMyProfile(profile);
          const phone = await getMyPrivatePhone(user.uid);
          setMyPhoneNumber(phone);
        } catch (err) {
          console.error('Failed to sync user:', err);
        }
      } else {
        setMyProfile(null);
        setMyPhoneNumber('');
        setMyChats([]);
        setActiveChatId(null);
        setActiveChatRoom(null);
        setMessages([]);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Presence lifecycle
  useEffect(() => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;

    const handleVisibility = () => {
      void updatePresence(uid, document.visibilityState === 'visible');
    };
    const handleBeforeUnload = () => {
      void updatePresence(uid, false);
    };

    const heartbeat = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void updatePresence(uid, true);
      }
    }, 45000);

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.clearInterval(heartbeat);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [firebaseUser]);

  // Global subscriptions (profiles directory + user's inbox)
  useEffect(() => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;

    const unsubProfiles = subscribePublicProfiles((profiles) => {
      setAllProfiles(profiles);
      const mine = profiles.find((p) => p.uid === uid);
      if (mine) setMyProfile(mine);
    });

    const unsubChats = subscribeMyChats(uid, (chats) => {
      setMyChats(chats);
    });

    return () => {
      unsubProfiles();
      unsubChats();
    };
  }, [firebaseUser]);

  // Notification sound on incoming unread message
  useEffect(() => {
    if (!firebaseUser || !soundEnabled) return;
    const totalUnread = myChats
      .filter((c) => !c.muted && c.chatId !== activeChatId)
      .reduce((acc, c) => acc + c.unreadCount, 0);
    const sig = myChats
      .map((c) => `${c.chatId}:${c.unreadCount}:${c.lastMessageSenderId}`)
      .join('|');

    if (prevUnreadSignatureRef.current && sig !== prevUnreadSignatureRef.current && totalUnread > 0) {
      const hasNewPeerMsg = myChats.some(
        (c) =>
          !c.muted &&
          c.chatId !== activeChatId &&
          c.unreadCount > 0 &&
          c.lastMessageSenderId !== firebaseUser.uid
      );
      if (hasNewPeerMsg) {
        playMessageChime();
      }
    }
    prevUnreadSignatureRef.current = sig;
  }, [myChats, firebaseUser, activeChatId, soundEnabled]);

  // Active chat subscriptions (room metadata, messages, typing)
  useEffect(() => {
    if (!firebaseUser || !activeChatId) {
      setActiveChatRoom(null);
      setMessages([]);
      setTypingUsers([]);
      return;
    }

    const uid = firebaseUser.uid;
    const unsubRoom = subscribeChatRoom(activeChatId, setActiveChatRoom);
    const unsubMsgs = subscribeMessages(activeChatId, uid, setMessages);
    const unsubTyping = subscribeTyping(activeChatId, uid, setTypingUsers);

    return () => {
      unsubRoom();
      unsubMsgs();
      unsubTyping();
    };
  }, [firebaseUser, activeChatId]);

  const activeUserChat = useMemo(
    () => myChats.find((c) => c.chatId === activeChatId),
    [myChats, activeChatId]
  );

  // Mark messages as read when viewing an active chat
  useEffect(() => {
    if (!firebaseUser || !activeChatId) return;
    const unread = activeUserChat?.unreadCount ?? 0;
    const hasUnreadMessages = messages.some((m) => !m.readBy.includes(firebaseUser.uid));
    if (unread > 0 || hasUnreadMessages) {
      void markMessagesAsRead(activeChatId, firebaseUser.uid, messages, unread);
    }
  }, [firebaseUser, activeChatId, messages, activeUserChat?.unreadCount]);

  const profilesMap = useMemo(
    () => new Map(allProfiles.map((p) => [p.uid, p])),
    [allProfiles]
  );

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Google sign-in was cancelled or blocked by your browser.'
      );
    }
  };

  const handlePhoneVerified = async (user: User, displayName: string) => {
    preferredNameRef.current = displayName;
    const profile = await syncUserOnSignIn(user, displayName);
    setMyProfile(profile);
    const phone = await getMyPrivatePhone(user.uid);
    setMyPhoneNumber(phone);
  };

  const handleSignOut = async () => {
    if (firebaseUser) {
      await updatePresence(firebaseUser.uid, false);
    }
    preferredNameRef.current = '';
    await signOut(auth);
  };

  const handleStartDirectChat = async (peer: PublicProfile) => {
    if (!myProfile) return;
    const chatId = await startDirectChat(myProfile, peer);
    setActiveChatId(chatId);
    setShowInfoDrawer(false);
  };

  const handleCreateGroup = async (name: string, members: PublicProfile[]) => {
    if (!myProfile) return;
    const chatId = await createGroupChat(myProfile, name, members);
    setActiveChatId(chatId);
    setShowInfoDrawer(false);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F0F2F5] dark:bg-[#0B141A]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#00A884] text-white flex items-center justify-center shadow-sm">
            <MessageSquare className="w-6 h-6" />
          </div>
          <p className="font-display text-sm font-medium text-slate-600 dark:text-slate-300">
            Connecting to ChatLine...
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !myProfile) {
    return (
      <AuthScreen
        onGoogleSignIn={handleGoogleSignIn}
        onPhoneVerified={handlePhoneVerified}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        authError={authError}
      />
    );
  }

  return (
    <div className="h-dvh w-full overflow-hidden flex bg-[#F0F2F5] dark:bg-[#0B141A]">
      {/* Left Sidebar (hidden on mobile when a chat is active) */}
      <div
        className={`${
          activeChatId ? 'hidden md:flex' : 'flex'
        } w-full md:w-auto h-full shrink-0`}
      >
        <Sidebar
          myProfile={myProfile}
          chats={myChats}
          profilesMap={profilesMap}
          allProfiles={allProfiles}
          activeChatId={activeChatId}
          onSelectChat={(chatId) => {
            setActiveChatId(chatId);
            setShowInfoDrawer(false);
          }}
          onStartDirectChat={handleStartDirectChat}
          onOpenNewChat={() => setNewChatModal('direct')}
          onOpenNewGroup={() => setNewChatModal('group')}
          onOpenProfile={() => setShowProfileDrawer(true)}
          onSignOut={handleSignOut}
          isDark={isDark}
          onToggleTheme={() => setIsDark((d) => !d)}
        />
      </div>

      {/* Main Conversation Pane */}
      <main
        className={`${
          activeChatId ? 'flex' : 'hidden md:flex'
        } flex-1 h-full min-w-0`}
      >
        {activeChatRoom ? (
          <>
            <ChatWindow
              chat={activeChatRoom}
              userChat={activeUserChat}
              myProfile={myProfile}
              profilesMap={profilesMap}
              messages={messages}
              typingUsers={typingUsers}
              wallpaper={wallpaper}
              onBackMobile={() => {
                setActiveChatId(null);
                setShowInfoDrawer(false);
              }}
              onOpenInfo={() => setShowInfoDrawer((prev) => !prev)}
              onSendMessage={async (payload) => {
                await sendMessage({
                  chat: activeChatRoom,
                  senderProfile: myProfile,
                  ...payload,
                });
              }}
              onToggleReaction={async (message, emoji) => {
                await toggleReaction(activeChatRoom.id, message, myProfile.uid, emoji);
              }}
              onEditMessage={async (messageId, newText) => {
                await editMessage(activeChatRoom.id, messageId, newText);
              }}
              onDeleteMessage={async (messageId) => {
                await deleteMessage(activeChatRoom.id, messageId);
              }}
              onTypingChange={(isTyping) => {
                void setTyping(
                  activeChatRoom.id,
                  myProfile,
                  activeChatRoom.memberUids,
                  isTyping
                );
              }}
            />

            {showInfoDrawer && (
              <ChatInfoDrawer
                chat={activeChatRoom}
                userChat={activeUserChat}
                myProfile={myProfile}
                profilesMap={profilesMap}
                messages={messages}
                onTogglePin={async () => {
                  await updateUserChatPrefs(myProfile.uid, activeChatRoom.id, {
                    pinned: !activeUserChat?.pinned,
                  });
                }}
                onToggleMute={async () => {
                  await updateUserChatPrefs(myProfile.uid, activeChatRoom.id, {
                    muted: !activeUserChat?.muted,
                  });
                }}
                onToggleArchive={async () => {
                  await updateUserChatPrefs(myProfile.uid, activeChatRoom.id, {
                    archived: !activeUserChat?.archived,
                  });
                }}
                onUpdateGroupAvatar={async (avatarURL) => {
                  await updateGroupAvatar(activeChatRoom.id, avatarURL);
                }}
                onStartDirectChat={handleStartDirectChat}
                onClose={() => setShowInfoDrawer(false)}
              />
            )}
          </>
        ) : (
          <div className="flex-1 h-full flex flex-col items-center justify-center p-8 bg-[#F8FAFC] dark:bg-[#222E35] border-b-[6px] border-[#00A884]">
            <div className="max-w-md w-full text-center">
              <div className="w-16 h-16 rounded-2xl bg-[#00A884]/12 text-[#00A884] flex items-center justify-center mx-auto mb-5">
                <MessageSquare className="w-8 h-8" />
              </div>
              <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 text-balance">
                ChatLine Web
              </h1>
              <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Select a conversation on the left, find friends by mobile number or handle, or create a group room to message together in real time.
              </p>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setNewChatModal('direct')}
                  className="px-4 py-2.5 rounded-xl bg-[#00A884] hover:bg-[#008F72] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <MessageSquarePlus className="w-4 h-4" />
                  New Chat
                </button>
                <button
                  type="button"
                  onClick={() => setNewChatModal('group')}
                  className="px-4 py-2.5 rounded-xl bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#182229] text-slate-800 dark:text-slate-100 text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Users className="w-4 h-4 text-[#00A884]" />
                  New Group
                </button>
              </div>

              <div className="mt-10 flex items-center justify-center gap-1.5 text-xs text-slate-400">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Synced across your devices in real time</span>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Modals & Drawers */}
      {newChatModal && (
        <NewChatModal
          mode={newChatModal}
          myProfile={myProfile}
          profiles={allProfiles}
          onClose={() => setNewChatModal(null)}
          onStartDirectChat={handleStartDirectChat}
          onFindByPhone={(rawPhone) => findUserByPhone(rawPhone)}
          onCreateGroup={handleCreateGroup}
        />
      )}

      {showProfileDrawer && (
        <ProfileDrawer
          profile={myProfile}
          currentPhoneNumber={myPhoneNumber}
          wallpaper={wallpaper}
          soundEnabled={soundEnabled}
          onChangeWallpaper={(theme) => {
            setWallpaper(theme);
            localStorage.setItem('chatline_wallpaper', theme);
          }}
          onToggleSound={() => {
            setSoundEnabled((prev) => {
              const next = !prev;
              localStorage.setItem('chatline_sound', next ? 'on' : 'off');
              return next;
            });
          }}
          onSaveProfile={async (updates) => {
            await updateMyProfile(myProfile.uid, updates);
            setMyPhoneNumber(updates.phoneNumber);
          }}
          onClose={() => setShowProfileDrawer(false)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ChatLineWorkspace />
    </ErrorBoundary>
  );
}
