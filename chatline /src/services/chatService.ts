import type { User } from 'firebase/auth';
import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  type ChatMessage,
  type ChatRoom,
  type MessageType,
  type PublicProfile,
  type TypingStatus,
  type UserChat,
  SCHEMA_LIMITS,
  clampString,
  hashPhoneNumber,
  normalizePhoneNumber,
  sanitizeHandle,
} from '../types/chat';

function makeRandomId(prefix: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${randomPart}`.slice(0, SCHEMA_LIMITS.ID_MAX);
}

export async function syncUserOnSignIn(user: User, preferredName?: string): Promise<PublicProfile> {
  const uid = user.uid;
  const email = clampString(user.email || '', 254);
  const authPhone = normalizePhoneNumber(user.phoneNumber || '');
  const fallbackLabel = email ? email.split('@')[0] : authPhone ? `User ${authPhone.slice(-4)}` : 'ChatLine User';
  const defaultName = clampString(
    preferredName?.trim() || user.displayName || fallbackLabel,
    SCHEMA_LIMITS.DISPLAY_NAME_MAX
  );
  const photoURL = clampString(user.photoURL || '', SCHEMA_LIMITS.PHOTO_URL_MAX);

  const privateRef = doc(db, 'users', uid);
  try {
    const privateSnap = await getDoc(privateRef);
    if (!privateSnap.exists()) {
      await setDoc(privateRef, {
        uid,
        email,
        phoneNumber: authPhone,
        displayName: defaultName,
        photoURL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = privateSnap.data();
      const needsMigration = existing.phoneNumber === undefined;
      if (needsMigration || (authPhone && existing.phoneNumber !== authPhone)) {
        await updateDoc(privateRef, {
          displayName: existing.displayName || defaultName,
          photoURL: existing.photoURL ?? photoURL,
          phoneNumber: authPhone || existing.phoneNumber || '',
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }

  if (authPhone) {
    const phoneHash = await hashPhoneNumber(authPhone);
    if (phoneHash) {
      try {
        await setDoc(doc(db, 'phoneIndex', phoneHash), {
          phoneHash,
          uid,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        console.warn('Phone index sync skipped:', error);
      }
    }
  }

  const publicRef = doc(db, 'publicProfiles', uid);
  try {
    const publicSnap = await getDoc(publicRef);
    if (!publicSnap.exists()) {
      const handleBase = email
        ? email.split('@')[0]
        : authPhone
        ? `user_${authPhone.slice(-6)}`
        : defaultName;
      const handle = sanitizeHandle(handleBase, uid);
      const profilePayload = {
        uid,
        displayName: defaultName,
        handle,
        photoURL,
        about: 'Available on ChatLine',
        hasPhone: Boolean(authPhone),
        isOnline: true,
        isDiscoverable: true,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(publicRef, profilePayload);
      const createdSnap = await getDoc(publicRef);
      return createdSnap.data() as PublicProfile;
    } else {
      const existingPub = publicSnap.data();
      if (existingPub.hasPhone === undefined) {
        await updateDoc(publicRef, {
          displayName: existingPub.displayName || defaultName,
          handle: existingPub.handle || sanitizeHandle(defaultName, uid),
          photoURL: existingPub.photoURL ?? photoURL,
          about: existingPub.about ?? 'Available on ChatLine',
          hasPhone: Boolean(authPhone),
          isDiscoverable: true,
          updatedAt: serverTimestamp(),
        });
      }
      await updateDoc(publicRef, {
        isOnline: true,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const updatedSnap = await getDoc(publicRef);
      return updatedSnap.data() as PublicProfile;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `publicProfiles/${uid}`);
  }
}

export async function getMyPrivatePhone(uid: string): Promise<string> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      return String(snap.data().phoneNumber || '');
    }
    return '';
  } catch {
    return '';
  }
}

export async function updatePresence(uid: string, isOnline: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'publicProfiles', uid), {
      isOnline,
      lastSeen: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Presence update skipped:', error);
  }
}

export async function updateMyProfile(
  uid: string,
  updates: {
    displayName: string;
    handle: string;
    about: string;
    photoURL: string;
    phoneNumber: string;
    previousPhoneNumber?: string;
  }
): Promise<void> {
  const cleanName = clampString(updates.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'ChatLine User';
  const cleanHandle = sanitizeHandle(updates.handle, uid);
  const cleanAbout = clampString(updates.about, SCHEMA_LIMITS.ABOUT_MAX);
  const cleanPhoto = clampString(updates.photoURL, SCHEMA_LIMITS.PHOTO_URL_MAX);
  const cleanPhone = updates.phoneNumber.trim()
    ? normalizePhoneNumber(updates.phoneNumber)
    : '';
  const prevPhone = updates.previousPhoneNumber
    ? normalizePhoneNumber(updates.previousPhoneNumber)
    : '';

  if (updates.phoneNumber.trim() && !cleanPhone) {
    throw new Error('Please enter a valid mobile number with 7–15 digits (e.g. +91 9876543210).');
  }

  try {
    await updateDoc(doc(db, 'publicProfiles', uid), {
      displayName: cleanName,
      handle: cleanHandle,
      about: cleanAbout,
      photoURL: cleanPhoto,
      hasPhone: Boolean(cleanPhone),
      isDiscoverable: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `publicProfiles/${uid}`);
  }

  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: cleanName,
      photoURL: cleanPhoto,
      phoneNumber: cleanPhone,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }

  if (prevPhone && prevPhone !== cleanPhone) {
    const oldHash = await hashPhoneNumber(prevPhone);
    if (oldHash) {
      try {
        await deleteDoc(doc(db, 'phoneIndex', oldHash));
      } catch {
        // Ignore if index doc didn't exist or belonged to someone else
      }
    }
  }

  if (cleanPhone) {
    const newHash = await hashPhoneNumber(cleanPhone);
    if (newHash) {
      try {
        await setDoc(doc(db, 'phoneIndex', newHash), {
          phoneHash: newHash,
          uid,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `phoneIndex/${newHash}`);
      }
    }
  }
}

export async function findUserByPhone(
  rawPhone: string,
  defaultCountryCode = '+91'
): Promise<PublicProfile | null> {
  const normalized = normalizePhoneNumber(rawPhone, defaultCountryCode);
  if (!normalized) return null;
  const phoneHash = await hashPhoneNumber(normalized);
  if (!phoneHash) return null;

  try {
    const idxSnap = await getDoc(doc(db, 'phoneIndex', phoneHash));
    if (!idxSnap.exists()) return null;
    const uid = String(idxSnap.data().uid || '');
    if (!uid) return null;
    const profileSnap = await getDoc(doc(db, 'publicProfiles', uid));
    return profileSnap.exists() ? (profileSnap.data() as PublicProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `phoneIndex/${phoneHash}`);
  }
}

export function subscribePublicProfiles(
  onUpdate: (profiles: PublicProfile[]) => void
): () => void {
  const path = 'publicProfiles';
  const q = query(collection(db, path), where('isDiscoverable', '==', true));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as PublicProfile);
      list.sort((a, b) => {
        if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
        return a.displayName.localeCompare(b.displayName);
      });
      onUpdate(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeMyChats(
  uid: string,
  onUpdate: (chats: UserChat[]) => void
): () => void {
  const path = `userChats/${uid}/chats`;
  const q = query(collection(db, 'userChats', uid, 'chats'), orderBy('lastMessageAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      const chats = snap.docs.map((d) => d.data() as UserChat);
      chats.sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        const tA = a.lastMessageAt?.toMillis?.() ?? 0;
        const tB = b.lastMessageAt?.toMillis?.() ?? 0;
        return tB - tA;
      });
      onUpdate(chats);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeChatRoom(
  chatId: string,
  onUpdate: (room: ChatRoom | null) => void
): () => void {
  const path = `chats/${chatId}`;
  return onSnapshot(
    doc(db, 'chats', chatId),
    (snap) => {
      onUpdate(snap.exists() ? (snap.data() as ChatRoom) : null);
    },
    (error) => handleFirestoreError(error, OperationType.GET, path)
  );
}

export function subscribeMessages(
  chatId: string,
  uid: string,
  onUpdate: (messages: ChatMessage[]) => void
): () => void {
  const path = `chats/${chatId}/messages`;
  const q = query(
    collection(db, 'chats', chatId, 'messages'),
    where('memberUids', 'array-contains', uid),
    limit(250)
  );
  return onSnapshot(
    q,
    (snap) => {
      const msgs = snap.docs.map((d) => d.data() as ChatMessage);
      msgs.sort((a, b) => {
        const tA = a.createdAt?.toMillis?.() ?? Number.MAX_SAFE_INTEGER;
        const tB = b.createdAt?.toMillis?.() ?? Number.MAX_SAFE_INTEGER;
        if (tA !== tB) return tA - tB;
        return a.id.localeCompare(b.id);
      });
      onUpdate(msgs);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeTyping(
  chatId: string,
  uid: string,
  onUpdate: (typingUsers: TypingStatus[]) => void
): () => void {
  const path = `chats/${chatId}/typing`;
  const q = query(
    collection(db, 'chats', chatId, 'typing'),
    where('memberUids', 'array-contains', uid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const now = Date.now();
      const active = snap.docs
        .map((d) => d.data() as TypingStatus)
        .filter((t) => {
          if (t.uid === uid || !t.isTyping) return false;
          const updatedMs = t.updatedAt?.toMillis?.() ?? now;
          return now - updatedMs < 8000;
        });
      onUpdate(active);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function startDirectChat(
  myProfile: PublicProfile,
  peerProfile: PublicProfile
): Promise<string> {
  const isSelf = myProfile.uid === peerProfile.uid;
  const sortedUids = isSelf
    ? [myProfile.uid]
    : [myProfile.uid, peerProfile.uid].sort();
  const directKey = isSelf
    ? `${myProfile.uid}_${myProfile.uid}`
    : `${sortedUids[0]}_${sortedUids[1]}`;

  try {
    const existingChatsSnap = await getDocs(
      query(collection(db, 'chats'), where('memberUids', 'array-contains', myProfile.uid))
    );
    const match = existingChatsSnap.docs.find(
      (d) => (d.data() as ChatRoom).type === 'direct' && (d.data() as ChatRoom).directKey === directKey
    );
    if (match) {
      return match.id;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'chats');
  }

  const chatId = makeRandomId('dm');
  const batch = writeBatch(db);
  const initialPreview = isSelf ? 'Personal notes & saved messages' : 'Say hello!';

  batch.set(doc(db, 'chats', chatId), {
    id: chatId,
    type: 'direct',
    name: isSelf ? 'Saved Messages' : '',
    avatarURL: '',
    createdBy: myProfile.uid,
    directKey,
    memberUids: sortedUids,
    lastMessageText: initialPreview,
    lastMessageSenderId: myProfile.uid,
    lastMessageSenderName: myProfile.displayName,
    lastMessageType: 'system',
    lastMessageAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  for (const uid of sortedUids) {
    batch.set(doc(db, 'chats', chatId, 'members', uid), {
      uid,
      role: uid === myProfile.uid ? 'admin' : 'member',
      joinedAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'userChats', myProfile.uid, 'chats', chatId), {
    chatId,
    type: 'direct',
    title: isSelf ? 'Saved Messages' : clampString(peerProfile.displayName, SCHEMA_LIMITS.CHAT_NAME_MAX),
    avatarURL: isSelf ? myProfile.photoURL : peerProfile.photoURL,
    peerUid: peerProfile.uid,
    lastMessageText: initialPreview,
    lastMessageSenderId: myProfile.uid,
    lastMessageAt: serverTimestamp(),
    unreadCount: 0,
    pinned: false,
    archived: false,
    muted: false,
    updatedAt: serverTimestamp(),
  });

  if (!isSelf) {
    batch.set(doc(db, 'userChats', peerProfile.uid, 'chats', chatId), {
      chatId,
      type: 'direct',
      title: clampString(myProfile.displayName, SCHEMA_LIMITS.CHAT_NAME_MAX),
      avatarURL: myProfile.photoURL,
      peerUid: myProfile.uid,
      lastMessageText: initialPreview,
      lastMessageSenderId: myProfile.uid,
      lastMessageAt: serverTimestamp(),
      unreadCount: 0,
      pinned: false,
      archived: false,
      muted: false,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return chatId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `chats/${chatId}`);
  }
}

export async function createGroupChat(
  myProfile: PublicProfile,
  groupName: string,
  members: PublicProfile[]
): Promise<string> {
  const cleanName = clampString(groupName, SCHEMA_LIMITS.CHAT_NAME_MAX) || 'New Group';
  const uniqueMembers = Array.from(
    new Map([myProfile, ...members].map((m) => [m.uid, m])).values()
  ).slice(0, SCHEMA_LIMITS.MAX_MEMBERS);

  const memberUids = uniqueMembers.map((m) => m.uid);
  const chatId = makeRandomId('grp');
  const welcomeId = makeRandomId('msg');
  const welcomeText = `${myProfile.displayName} created group "${cleanName}"`;

  const batch = writeBatch(db);

  batch.set(doc(db, 'chats', chatId), {
    id: chatId,
    type: 'group',
    name: cleanName,
    avatarURL: '',
    createdBy: myProfile.uid,
    directKey: '',
    memberUids,
    lastMessageText: clampString(welcomeText, SCHEMA_LIMITS.LAST_MESSAGE_TEXT_MAX),
    lastMessageSenderId: myProfile.uid,
    lastMessageSenderName: myProfile.displayName,
    lastMessageType: 'system',
    lastMessageAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  for (const m of uniqueMembers) {
    batch.set(doc(db, 'chats', chatId, 'members', m.uid), {
      uid: m.uid,
      role: m.uid === myProfile.uid ? 'admin' : 'member',
      joinedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'userChats', m.uid, 'chats', chatId), {
      chatId,
      type: 'group',
      title: cleanName,
      avatarURL: '',
      peerUid: '',
      lastMessageText: clampString(welcomeText, SCHEMA_LIMITS.LAST_MESSAGE_TEXT_MAX),
      lastMessageSenderId: myProfile.uid,
      lastMessageAt: serverTimestamp(),
      unreadCount: m.uid === myProfile.uid ? 0 : 1,
      pinned: false,
      archived: false,
      muted: false,
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'chats', chatId, 'messages', welcomeId), {
    id: welcomeId,
    chatId,
    senderId: myProfile.uid,
    senderName: myProfile.displayName,
    senderPhoto: myProfile.photoURL,
    type: 'system',
    text: clampString(welcomeText, SCHEMA_LIMITS.MESSAGE_TEXT_MAX),
    mediaData: '',
    mediaDuration: 0,
    replyToId: '',
    replyToSender: '',
    replyToText: '',
    memberUids,
    readBy: [myProfile.uid],
    reactions: {},
    edited: false,
    deleted: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return chatId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `chats/${chatId}`);
  }
}

export async function updateGroupAvatar(chatId: string, avatarURL: string): Promise<void> {
  const path = `chats/${chatId}`;
  try {
    await updateDoc(doc(db, 'chats', chatId), {
      avatarURL: clampString(avatarURL, SCHEMA_LIMITS.PHOTO_URL_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function sendMessage(params: {
  chat: ChatRoom;
  senderProfile: PublicProfile;
  type: MessageType;
  text?: string;
  mediaData?: string;
  mediaDuration?: number;
  replyTo?: ChatMessage | null;
}): Promise<void> {
  const { chat, senderProfile, type, text = '', mediaData = '', mediaDuration = 0, replyTo } = params;
  const cleanText = clampString(text, SCHEMA_LIMITS.MESSAGE_TEXT_MAX);
  if (type === 'text' && !cleanText) return;
  if ((type === 'image' || type === 'audio') && !mediaData) return;

  const msgId = makeRandomId('msg');
  const previewText =
    type === 'image'
      ? cleanText ? `Photo: ${cleanText}` : 'Photo'
      : type === 'audio'
      ? 'Voice message'
      : cleanText;

  const clampedPreview = clampString(previewText, SCHEMA_LIMITS.LAST_MESSAGE_TEXT_MAX);
  const clampedSenderName = clampString(senderProfile.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'User';

  const replyPreview = replyTo
    ? replyTo.type === 'image'
      ? 'Photo'
      : replyTo.type === 'audio'
      ? 'Voice message'
      : replyTo.text
    : '';

  const batch = writeBatch(db);

  batch.set(doc(db, 'chats', chat.id, 'messages', msgId), {
    id: msgId,
    chatId: chat.id,
    senderId: senderProfile.uid,
    senderName: clampedSenderName,
    senderPhoto: clampString(senderProfile.photoURL, SCHEMA_LIMITS.PHOTO_URL_MAX),
    type,
    text: cleanText,
    mediaData: mediaData.slice(0, SCHEMA_LIMITS.MEDIA_DATA_MAX),
    mediaDuration: Math.min(Math.max(0, mediaDuration), SCHEMA_LIMITS.MEDIA_DURATION_MAX),
    replyToId: replyTo?.id ?? '',
    replyToSender: clampString(replyTo?.senderName ?? '', SCHEMA_LIMITS.DISPLAY_NAME_MAX),
    replyToText: clampString(replyPreview, SCHEMA_LIMITS.REPLY_TEXT_MAX),
    memberUids: chat.memberUids,
    readBy: [senderProfile.uid],
    reactions: {},
    edited: false,
    deleted: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'chats', chat.id), {
    lastMessageText: clampedPreview,
    lastMessageSenderId: senderProfile.uid,
    lastMessageSenderName: clampedSenderName,
    lastMessageType: type,
    lastMessageAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  for (const uid of chat.memberUids) {
    batch.update(doc(db, 'userChats', uid, 'chats', chat.id), {
      lastMessageText: clampedPreview,
      lastMessageSenderId: senderProfile.uid,
      lastMessageAt: serverTimestamp(),
      unreadCount: uid === senderProfile.uid ? 0 : increment(1),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `chats/${chat.id}/messages/${msgId}`);
  }
}

export async function markMessagesAsRead(
  chatId: string,
  myUid: string,
  messages: ChatMessage[],
  currentUnreadCount: number
): Promise<void> {
  const unreadMsgs = messages.filter((m) => !m.readBy.includes(myUid)).slice(-20);
  if (unreadMsgs.length === 0 && currentUnreadCount === 0) return;

  const batch = writeBatch(db);
  if (currentUnreadCount > 0) {
    batch.update(doc(db, 'userChats', myUid, 'chats', chatId), {
      unreadCount: 0,
      updatedAt: serverTimestamp(),
    });
  }

  for (const m of unreadMsgs) {
    batch.update(doc(db, 'chats', chatId, 'messages', m.id), {
      readBy: arrayUnion(myUid),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    console.warn('Mark read skipped:', error);
  }
}

export async function toggleReaction(
  chatId: string,
  message: ChatMessage,
  myUid: string,
  emoji: string
): Promise<void> {
  const path = `chats/${chatId}/messages/${message.id}`;
  const currentMap: Record<string, string[]> = { ...(message.reactions || {}) };
  const list = Array.isArray(currentMap[emoji]) ? [...currentMap[emoji]] : [];

  if (list.includes(myUid)) {
    const filtered = list.filter((u) => u !== myUid);
    if (filtered.length === 0) {
      delete currentMap[emoji];
    } else {
      currentMap[emoji] = filtered;
    }
  } else {
    if (!currentMap[emoji] && Object.keys(currentMap).length >= SCHEMA_LIMITS.MAX_REACTIONS) {
      return;
    }
    currentMap[emoji] = [...list, myUid];
  }

  try {
    await updateDoc(doc(db, 'chats', chatId, 'messages', message.id), {
      reactions: currentMap,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function editMessage(
  chatId: string,
  messageId: string,
  newText: string
): Promise<void> {
  const cleanText = clampString(newText, SCHEMA_LIMITS.MESSAGE_TEXT_MAX);
  if (!cleanText) return;
  const path = `chats/${chatId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'chats', chatId, 'messages', messageId), {
      text: cleanText,
      edited: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMessage(chatId: string, messageId: string): Promise<void> {
  const path = `chats/${chatId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'chats', chatId, 'messages', messageId), {
      text: '',
      mediaData: '',
      deleted: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setTyping(
  chatId: string,
  myProfile: PublicProfile,
  memberUids: string[],
  isTyping: boolean
): Promise<void> {
  const typingRef = doc(db, 'chats', chatId, 'typing', myProfile.uid);
  try {
    if (!isTyping) {
      await deleteDoc(typingRef);
      return;
    }
    await setDoc(typingRef, {
      uid: myProfile.uid,
      displayName: clampString(myProfile.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'User',
      isTyping: true,
      memberUids,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore transient typing indicator write failures
  }
}

export async function updateUserChatPrefs(
  myUid: string,
  chatId: string,
  prefs: Partial<Pick<UserChat, 'pinned' | 'archived' | 'muted' | 'unreadCount'>>
): Promise<void> {
  const path = `userChats/${myUid}/chats/${chatId}`;
  try {
    await updateDoc(doc(db, 'userChats', myUid, 'chats', chatId), {
      ...prefs,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
