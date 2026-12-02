import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  CornerUpLeft,
  Image as ImageIcon,
  Info,
  Mic,
  Pause,
  Pencil,
  Play,
  Search,
  Send,
  Smile,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  blobToDataUrl,
  formatDateDivider,
  formatDuration,
  formatLastSeen,
  formatMessageTime,
  resizeImageToDataUrl,
} from '../lib/media';
import type {
  ChatMessage,
  ChatRoom,
  PublicProfile,
  TypingStatus,
  UserChat,
  WallpaperTheme,
} from '../types/chat';
import { Avatar } from './Avatar';

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
const EMOJI_PALETTE = [
  '😀', '😂', '🥹', '😍', '🤩', '😎', '🥳', '🤔',
  '🙌', '👏', '🔥', '✨', '💯', '❤️', '💚', '🙏',
  '👍', '👎', '🎉', '🚀', '☕', '🍕', '🎵', '📌',
];

interface AudioPlayerProps {
  src: string;
  duration: number;
  isMine: boolean;
}

function AudioBubblePlayer({ src, duration, isMine }: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDuration, setTotalDuration] = useState(duration || 0);

  useEffect(() => {
    const audio = new Audio(src);
    audioRef.current = audio;

    const onTime = () => setCurrentTime(audio.currentTime || 0);
    const onMeta = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setTotalDuration(audio.duration);
      }
    };
    const onEnded = () => {
      setPlaying(false);
      setCurrentTime(0);
    };

    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.pause();
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('ended', onEnded);
    };
  }, [src]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      void audio.play();
      setPlaying(true);
    }
  };

  const progress = totalDuration > 0 ? Math.min(100, (currentTime / totalDuration) * 100) : 0;

  return (
    <div className="flex items-center gap-3 min-w-[210px] sm:min-w-[240px] py-1">
      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? 'Pause voice message' : 'Play voice message'}
        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
          isMine
            ? 'bg-[#00A884] text-white hover:bg-[#008F72]'
            : 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-300 dark:hover:bg-slate-600'
        }`}
      >
        {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
      </button>

      <div className="flex-1 min-w-0">
        <div className="h-1.5 w-full rounded-full bg-black/10 dark:bg-white/15 overflow-hidden">
          <div
            className="h-full bg-[#00A884] rounded-full transition-all duration-100"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="mt-1 flex items-center justify-between text-[11px] font-mono-nums text-slate-500 dark:text-slate-300">
          <span>{formatDuration(playing ? currentTime : totalDuration)}</span>
          <span>Voice</span>
        </div>
      </div>
    </div>
  );
}

function renderTextWithLinks(text: string) {
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const parts = text.split(urlRegex);
  return parts.map((part, idx) => {
    if (part.startsWith('http://') || part.startsWith('https://')) {
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="underline decoration-1 underline-offset-2 text-sky-700 dark:text-sky-300 break-all"
        >
          {part}
        </a>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

interface ChatWindowProps {
  chat: ChatRoom;
  userChat: UserChat | undefined;
  myProfile: PublicProfile;
  profilesMap: Map<string, PublicProfile>;
  messages: ChatMessage[];
  typingUsers: TypingStatus[];
  wallpaper: WallpaperTheme;
  onBackMobile: () => void;
  onOpenInfo: () => void;
  onSendMessage: (payload: {
    type: 'text' | 'image' | 'audio';
    text?: string;
    mediaData?: string;
    mediaDuration?: number;
    replyTo?: ChatMessage | null;
  }) => Promise<void>;
  onToggleReaction: (message: ChatMessage, emoji: string) => Promise<void>;
  onEditMessage: (messageId: string, newText: string) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
  onTypingChange: (isTyping: boolean) => void;
}

export function ChatWindow({
  chat,
  userChat,
  myProfile,
  profilesMap,
  messages,
  typingUsers,
  wallpaper,
  onBackMobile,
  onOpenInfo,
  onSendMessage,
  onToggleReaction,
  onEditMessage,
  onDeleteMessage,
  onTypingChange,
}: ChatWindowProps) {
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [showEmoji, setShowEmoji] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeReactionMsgId, setActiveReactionMsgId] = useState<string | null>(null);
  const [selectedMsgId, setSelectedMsgId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  // Voice recording state
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartRef = useRef<number>(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);

  const peerUid = userChat?.peerUid || chat.memberUids.find((u) => u !== myProfile.uid) || myProfile.uid;
  const peerProfile = chat.type === 'direct' ? profilesMap.get(peerUid) : undefined;
  const isSelfChat = chat.type === 'direct' && chat.memberUids.length === 1 && chat.memberUids[0] === myProfile.uid;

  const headerTitle = isSelfChat
    ? 'Saved Messages'
    : chat.type === 'group'
    ? chat.name
    : peerProfile?.displayName || userChat?.title || 'Chat';

  const headerAvatar = isSelfChat
    ? myProfile.photoURL
    : chat.type === 'group'
    ? chat.avatarURL
    : peerProfile?.photoURL || userChat?.avatarURL || '';

  const headerSubtitle = useMemo(() => {
    if (typingUsers.length > 0) {
      if (chat.type === 'group') {
        return `${typingUsers.map((t) => t.displayName.split(' ')[0]).join(', ')} typing...`;
      }
      return 'typing...';
    }
    if (isSelfChat) return 'Message yourself';
    if (chat.type === 'group') {
      const onlineCount = chat.memberUids.filter((id) => profilesMap.get(id)?.isOnline).length;
      return `${chat.memberUids.length} members · ${onlineCount} online`;
    }
    if (peerProfile) {
      return formatLastSeen(peerProfile.lastSeen, peerProfile.isOnline);
    }
    return 'offline';
  }, [typingUsers, chat, isSelfChat, peerProfile, profilesMap]);

  // Reset per-chat local UI state on chat switch
  useEffect(() => {
    setReplyTo(null);
    setEditingMsg(null);
    setDraft('');
    setShowEmoji(false);
    setSearchOpen(false);
    setSearchQuery('');
    setActiveReactionMsgId(null);
    setSelectedMsgId(null);
    setMediaError(null);
  }, [chat.id]);

  // Scroll to bottom when messages change
  useEffect(() => {
    if (!searchQuery) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, typingUsers.length, searchQuery]);

  // Clean up voice recording on unmount
  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const visibleMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter(
      (m) =>
        m.text.toLowerCase().includes(q) ||
        m.senderName.toLowerCase().includes(q)
    );
  }, [messages, searchQuery]);

  const handleInputChange = (value: string) => {
    setDraft(value);
    onTypingChange(value.trim().length > 0);
    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    if (value.trim().length > 0) {
      typingTimeoutRef.current = window.setTimeout(() => {
        onTypingChange(false);
      }, 3500);
    }
  };

  const handleSubmitText = async () => {
    const trimmed = draft.trim();
    if (!trimmed || sending) return;

    setSending(true);
    setMediaError(null);
    onTypingChange(false);
    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);

    try {
      if (editingMsg) {
        await onEditMessage(editingMsg.id, trimmed);
        setEditingMsg(null);
      } else {
        await onSendMessage({
          type: 'text',
          text: trimmed,
          replyTo,
        });
        setReplyTo(null);
      }
      setDraft('');
      setShowEmoji(false);
      textareaRef.current?.focus();
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const handlePickImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setMediaError(null);
    setSending(true);
    try {
      const dataUrl = await resizeImageToDataUrl(file);
      await onSendMessage({
        type: 'image',
        text: draft.trim(),
        mediaData: dataUrl,
        replyTo,
      });
      setDraft('');
      setReplyTo(null);
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : 'Unable to send image.');
    } finally {
      setSending(false);
    }
  };

  const startRecording = async () => {
    setMediaError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMediaError('Voice recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32000 })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      recordStartRef.current = Date.now();
      setRecordSeconds(0);
      setRecording(true);

      recordTimerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - recordStartRef.current) / 1000);
        setRecordSeconds(elapsed);
        if (elapsed >= 45) {
          void finishRecording(true);
        }
      }, 250);
    } catch {
      setMediaError('Microphone permission denied. Enable microphone access to send voice notes.');
    }
  };

  const finishRecording = async (shouldSend: boolean) => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }

    const recorder = mediaRecorderRef.current;
    if (!recorder) {
      setRecording(false);
      return;
    }

    const durationSec = Math.max(1, Math.round((Date.now() - recordStartRef.current) / 1000));

    await new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
      if (recorder.state !== 'inactive') {
        recorder.stop();
      } else {
        resolve();
      }
    });

    recorder.stream.getTracks().forEach((t) => t.stop());
    setRecording(false);
    setRecordSeconds(0);

    if (!shouldSend || audioChunksRef.current.length === 0) {
      audioChunksRef.current = [];
      return;
    }

    const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
    audioChunksRef.current = [];

    setSending(true);
    try {
      const dataUrl = await blobToDataUrl(blob);
      await onSendMessage({
        type: 'audio',
        mediaData: dataUrl,
        mediaDuration: durationSec,
        replyTo,
      });
      setReplyTo(null);
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : 'Unable to send voice note.');
    } finally {
      setSending(false);
    }
  };

  const wallpaperClass =
    wallpaper === 'minimal'
      ? 'chat-wallpaper-minimal'
      : wallpaper === 'emerald'
      ? 'chat-wallpaper-emerald'
      : 'chat-wallpaper-classic';

  return (
    <section className="flex-1 h-full flex flex-col min-w-0 relative">
      {/* Chat Header */}
      <header className="h-16 px-3 sm:px-4 flex items-center justify-between gap-3 bg-[#F0F2F5] dark:bg-[#202C33] border-b border-slate-200/80 dark:border-slate-800 shrink-0 z-10">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBackMobile}
            aria-label="Back to chat list"
            className="md:hidden min-h-[44px] min-w-[44px] -ml-1 rounded-xl flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={onOpenInfo}
            className="flex items-center gap-3 min-w-0 text-left rounded-xl py-1 pr-2 hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
          >
            <Avatar
              name={headerTitle}
              src={headerAvatar}
              size="md"
              isGroup={chat.type === 'group'}
              isOnline={chat.type === 'direct' && !isSelfChat ? peerProfile?.isOnline : false}
            />
            <div className="min-w-0">
              <h2 className="font-display text-[15px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                {headerTitle}
              </h2>
              <p
                className={`text-xs truncate ${
                  typingUsers.length > 0 || (peerProfile?.isOnline && !isSelfChat)
                    ? 'text-[#00A884] font-medium'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {headerSubtitle}
              </p>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              setSearchOpen((prev) => !prev);
              setSearchQuery('');
            }}
            aria-label="Search messages in chat"
            className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              searchOpen
                ? 'bg-[#00A884]/15 text-[#00A884]'
                : 'text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10'
            }`}
          >
            <Search className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onOpenInfo}
            aria-label="Chat info"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Info className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* In-Chat Search Bar */}
      {searchOpen && (
        <div className="px-4 py-2 bg-white dark:bg-[#111B21] border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 shrink-0">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search messages in this conversation..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <span className="text-xs font-mono-nums text-slate-400">
            {visibleMessages.length} matches
          </span>
          <button
            type="button"
            onClick={() => {
              setSearchOpen(false);
              setSearchQuery('');
            }}
            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Scrollable Message Stream */}
      <div
        className={`flex-1 overflow-y-auto chat-scroll px-3 sm:px-6 lg:px-12 py-4 space-y-2 ${wallpaperClass}`}
        onClick={() => {
          setActiveReactionMsgId(null);
          setSelectedMsgId(null);
        }}
      >
        {visibleMessages.length === 0 ? (
          <div className="h-full flex items-center justify-center">
            <div className="max-w-xs text-center bg-white/85 dark:bg-[#202C33]/90 backdrop-blur-xs rounded-2xl px-5 py-4 border border-black/5 dark:border-white/5 shadow-xs">
              <p className="font-display text-sm font-semibold text-slate-800 dark:text-slate-100">
                {searchQuery ? 'No matching messages' : 'Say hello'}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {searchQuery
                  ? 'Try another keyword.'
                  : 'Send a text, share a photo, or record a voice note to begin.'}
              </p>
            </div>
          </div>
        ) : (
          visibleMessages.map((msg, index) => {
            const prevMsg = visibleMessages[index - 1];
            const dateLabel = formatDateDivider(msg.createdAt);
            const prevDateLabel = prevMsg ? formatDateDivider(prevMsg.createdAt) : '';
            const showDateDivider = index === 0 || dateLabel !== prevDateLabel;

            if (msg.type === 'system') {
              return (
                <div key={msg.id} className="space-y-2">
                  {showDateDivider && (
                    <div className="flex justify-center my-3">
                      <span className="px-3 py-1 rounded-lg bg-white/90 dark:bg-[#182229] text-slate-600 dark:text-slate-300 text-xs font-medium shadow-xs">
                        {dateLabel}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-center my-2">
                    <span className="px-3 py-1 rounded-lg bg-white/80 dark:bg-[#182229]/90 text-slate-600 dark:text-slate-300 text-xs">
                      {msg.text}
                    </span>
                  </div>
                </div>
              );
            }

            const isMine = msg.senderId === myProfile.uid;
            const otherMemberUids = chat.memberUids.filter((u) => u !== myProfile.uid);
            const isReadByAllPeers =
              otherMemberUids.length === 0 ||
              otherMemberUids.every((u) => msg.readBy.includes(u));
            const reactionEntries = Object.entries(msg.reactions || {}).filter(
              ([, users]) => Array.isArray(users) && users.length > 0
            );
            const showSenderName =
              chat.type === 'group' &&
              !isMine &&
              (!prevMsg || prevMsg.senderId !== msg.senderId || prevMsg.type === 'system' || showDateDivider);

            return (
              <div key={msg.id} id={`msg-${msg.id}`}>
                {showDateDivider && (
                  <div className="flex justify-center my-3">
                    <span className="px-3 py-1 rounded-lg bg-white/90 dark:bg-[#182229] text-slate-600 dark:text-slate-300 text-xs font-medium shadow-xs">
                      {dateLabel}
                    </span>
                  </div>
                )}

                <div className={`group flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                  <div className="relative max-w-[85%] sm:max-w-[72%] lg:max-w-[60%] flex items-end gap-1.5">
                    {/* Hover or Tap Actions for Outgoing Messages (on left) */}
                    {isMine && !msg.deleted && (
                      <div
                        className={`${
                          selectedMsgId === msg.id ? 'flex' : 'hidden group-hover:flex'
                        } items-center gap-0.5 self-center bg-white/95 dark:bg-[#202C33] border border-slate-200/80 dark:border-slate-700 rounded-xl px-1 py-0.5 shadow-xs shrink-0`}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveReactionMsgId(
                              activeReactionMsgId === msg.id ? null : msg.id
                            );
                          }}
                          title="React"
                          className="p-1.5 text-slate-500 hover:text-[#00A884] cursor-pointer"
                        >
                          <Smile className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReplyTo(msg);
                            setEditingMsg(null);
                            textareaRef.current?.focus();
                          }}
                          title="Reply"
                          className="p-1.5 text-slate-500 hover:text-[#00A884] cursor-pointer"
                        >
                          <CornerUpLeft className="w-3.5 h-3.5" />
                        </button>
                        {msg.type === 'text' && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMsg(msg);
                              setReplyTo(null);
                              setDraft(msg.text);
                              textareaRef.current?.focus();
                            }}
                            title="Edit"
                            className="p-1.5 text-slate-500 hover:text-[#00A884] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void onDeleteMessage(msg.id)}
                          title="Delete for everyone"
                          className="p-1.5 text-slate-500 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {/* Message Bubble */}
                    <div
                      onClick={(e) => {
                        if (msg.deleted) return;
                        e.stopPropagation();
                        setSelectedMsgId((prev) => (prev === msg.id ? null : msg.id));
                      }}
                      className={`relative rounded-2xl px-3.5 py-2 shadow-xs border ${
                        isMine
                          ? 'bg-[#D9FDD3] dark:bg-[#005C4B] border-emerald-900/5 dark:border-emerald-400/10 rounded-tr-sm'
                          : 'bg-white dark:bg-[#202C33] border-black/5 dark:border-white/5 rounded-tl-sm'
                      }`}
                    >
                      {showSenderName && (
                        <p className="text-xs font-semibold text-[#00A884] mb-0.5">
                          {msg.senderName}
                        </p>
                      )}

                      {/* Quoted Reply Preview */}
                      {msg.replyToId && !msg.deleted && (
                        <button
                          type="button"
                          onClick={() => {
                            const target = document.getElementById(`msg-${msg.replyToId}`);
                            target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                          }}
                          className="w-full text-left mb-1.5 px-2.5 py-1.5 rounded-lg bg-black/5 dark:bg-black/25 hover:bg-black/10 transition-colors cursor-pointer"
                        >
                          <p className="text-[11px] font-semibold text-[#00A884] truncate">
                            {msg.replyToSender}
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                            {msg.replyToText}
                          </p>
                        </button>
                      )}

                      {msg.deleted ? (
                        <p className="text-sm italic text-slate-500 dark:text-slate-400 pr-2">
                          This message was deleted
                        </p>
                      ) : (
                        <>
                          {msg.type === 'image' && msg.mediaData && (
                            <button
                              type="button"
                              onClick={() => setLightboxImage(msg.mediaData)}
                              className="block mb-1.5 rounded-xl overflow-hidden cursor-pointer focus:outline-none"
                            >
                              <img
                                src={msg.mediaData}
                                alt="Shared attachment"
                                referrerPolicy="no-referrer"
                                className="max-h-72 w-auto object-cover rounded-xl"
                              />
                            </button>
                          )}

                          {msg.type === 'audio' && msg.mediaData && (
                            <AudioBubblePlayer
                              src={msg.mediaData}
                              duration={msg.mediaDuration}
                              isMine={isMine}
                            />
                          )}

                          {msg.text && (
                            <p className="text-[14.5px] leading-relaxed text-slate-900 dark:text-slate-100 whitespace-pre-wrap break-words">
                              {renderTextWithLinks(msg.text)}
                            </p>
                          )}
                        </>
                      )}

                      {/* Timestamp + Read Ticks */}
                      <div className="mt-1 flex items-center justify-end gap-1 select-none">
                        {msg.edited && !msg.deleted && (
                          <span className="text-[10px] text-slate-500 dark:text-slate-300/80">
                            edited
                          </span>
                        )}
                        <span className="text-[11px] font-mono-nums text-slate-500 dark:text-slate-300/80">
                          {formatMessageTime(msg.createdAt)}
                        </span>
                        {isMine && !msg.deleted && (
                          isReadByAllPeers ? (
                            <CheckCheck className="w-3.5 h-3.5 text-[#53BDEB]" />
                          ) : (
                            <Check className="w-3.5 h-3.5 text-slate-500 dark:text-slate-300" />
                          )
                        )}
                      </div>

                      {/* Quick Reaction Picker Popover */}
                      {activeReactionMsgId === msg.id && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className={`absolute -top-11 ${
                            isMine ? 'right-0' : 'left-0'
                          } z-20 flex items-center gap-1 px-2 py-1 rounded-full bg-white dark:bg-[#233138] border border-slate-200 dark:border-slate-700 shadow-md`}
                        >
                          {QUICK_REACTIONS.map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => {
                                void onToggleReaction(msg, emoji);
                                setActiveReactionMsgId(null);
                              }}
                              className="w-7 h-7 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center text-base transition-transform hover:scale-115 cursor-pointer"
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Hover or Tap Actions for Incoming Messages (on right) */}
                    {!isMine && !msg.deleted && (
                      <div
                        className={`${
                          selectedMsgId === msg.id ? 'flex' : 'hidden group-hover:flex'
                        } items-center gap-0.5 self-center bg-white/95 dark:bg-[#202C33] border border-slate-200/80 dark:border-slate-700 rounded-xl px-1 py-0.5 shadow-xs shrink-0`}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveReactionMsgId(
                              activeReactionMsgId === msg.id ? null : msg.id
                            );
                          }}
                          title="React"
                          className="p-1.5 text-slate-500 hover:text-[#00A884] cursor-pointer"
                        >
                          <Smile className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReplyTo(msg);
                            setEditingMsg(null);
                            textareaRef.current?.focus();
                          }}
                          title="Reply"
                          className="p-1.5 text-slate-500 hover:text-[#00A884] cursor-pointer"
                        >
                          <CornerUpLeft className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Reaction Badges Below Bubble */}
                  {reactionEntries.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1 mt-1 px-1">
                      {reactionEntries.map(([emoji, uids]) => {
                        const iReacted = uids.includes(myProfile.uid);
                        return (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => void onToggleReaction(msg, emoji)}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border transition-colors cursor-pointer ${
                              iReacted
                                ? 'bg-[#00A884]/15 border-[#00A884]/40 text-slate-900 dark:text-slate-100'
                                : 'bg-white dark:bg-[#202C33] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <span>{emoji}</span>
                            {uids.length > 1 && (
                              <span className="font-mono-nums text-[11px]">{uids.length}</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {/* Typing Bubble */}
        {typingUsers.length > 0 && (
          <div className="flex items-start pt-1">
            <div className="bg-white dark:bg-[#202C33] rounded-2xl rounded-tl-sm px-3.5 py-2.5 shadow-xs border border-black/5 dark:border-white/5 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce [animation-delay:0ms]" />
              <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce [animation-delay:150ms]" />
              <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce [animation-delay:300ms]" />
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Media Error Banner */}
      {mediaError && (
        <div className="px-4 py-2 bg-rose-50 dark:bg-rose-950/60 border-t border-rose-200 dark:border-rose-900 flex items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
          <span>{mediaError}</span>
          <button
            type="button"
            onClick={() => setMediaError(null)}
            className="p-1 hover:opacity-75 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Reply or Edit Context Banner */}
      {(replyTo || editingMsg) && (
        <div className="px-4 py-2.5 bg-[#F0F2F5] dark:bg-[#202C33] border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1 pl-3 border-l-2 border-[#00A884]">
            <p className="text-xs font-semibold text-[#00A884] truncate">
              {editingMsg ? 'Editing message' : `Replying to ${replyTo?.senderName}`}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
              {editingMsg
                ? editingMsg.text
                : replyTo?.type === 'image'
                ? 'Photo'
                : replyTo?.type === 'audio'
                ? 'Voice message'
                : replyTo?.text}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setReplyTo(null);
              setEditingMsg(null);
              if (editingMsg) setDraft('');
            }}
            aria-label="Cancel reply or edit"
            className="p-1.5 text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Emoji Popover */}
      {showEmoji && (
        <div className="absolute bottom-20 left-4 z-30 w-72 bg-white dark:bg-[#233138] border border-slate-200 dark:border-slate-700 rounded-2xl p-3 shadow-lg">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Emojis
            </span>
            <button
              type="button"
              onClick={() => setShowEmoji(false)}
              className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-8 gap-1">
            {EMOJI_PALETTE.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => {
                  handleInputChange(draft + emoji);
                  textareaRef.current?.focus();
                }}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center text-lg cursor-pointer"
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Composer Bar */}
      <footer className="px-3 sm:px-4 py-2.5 bg-[#F0F2F5] dark:bg-[#202C33] border-t border-slate-200/80 dark:border-slate-800 shrink-0">
        {recording ? (
          <div className="flex items-center justify-between gap-3 h-11 px-2">
            <button
              type="button"
              onClick={() => void finishRecording(false)}
              aria-label="Cancel voice recording"
              className="min-h-[40px] px-3 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              Cancel
            </button>

            <div className="flex items-center gap-2 text-sm font-mono-nums text-slate-800 dark:text-slate-100">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
              <span>Recording {formatDuration(recordSeconds)}</span>
            </div>

            <button
              type="button"
              onClick={() => void finishRecording(true)}
              aria-label="Send voice note"
              className="min-h-[40px] px-4 rounded-xl bg-[#00A884] hover:bg-[#008F72] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              Send
            </button>
          </div>
        ) : (
          <div className="flex items-end gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setShowEmoji((prev) => !prev)}
              aria-label="Toggle emoji picker"
              className="min-h-[44px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              <Smile className="w-5 h-5" />
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePickImage}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={sending}
              aria-label="Attach photo"
              className="min-h-[44px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              <ImageIcon className="w-5 h-5" />
            </button>

            <div className="flex-1 bg-white dark:bg-[#2A3942] rounded-xl px-3.5 py-2 flex items-center border border-slate-200/60 dark:border-transparent">
              <textarea
                ref={textareaRef}
                rows={1}
                value={draft}
                onChange={(e) => handleInputChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSubmitText();
                  }
                }}
                placeholder={editingMsg ? 'Edit your message...' : 'Type a message'}
                className="w-full max-h-28 resize-none bg-transparent text-[15px] text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none leading-snug"
              />
            </div>

            {draft.trim() ? (
              <button
                type="button"
                onClick={() => void handleSubmitText()}
                disabled={sending}
                aria-label="Send message"
                className="min-h-[44px] min-w-[44px] rounded-xl bg-[#00A884] hover:bg-[#008F72] disabled:opacity-60 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <Send className="w-5 h-5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void startRecording()}
                disabled={sending}
                aria-label="Record voice note"
                className="min-h-[44px] min-w-[44px] rounded-xl bg-[#00A884] hover:bg-[#008F72] disabled:opacity-60 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <Mic className="w-5 h-5" />
              </button>
            )}
          </div>
        )}
      </footer>

      {/* Image Lightbox */}
      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            aria-label="Close image preview"
            className="absolute top-4 right-4 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxImage}
            alt="Full size preview"
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[88vh] rounded-xl object-contain"
          />
        </div>
      )}
    </section>
  );
}
