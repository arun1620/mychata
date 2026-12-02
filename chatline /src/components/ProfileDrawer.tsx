import { useEffect, useRef, useState } from 'react';
import { Camera, Check, Phone, Trash2, Volume2, VolumeX, X } from 'lucide-react';
import { resizeAvatarToDataUrl } from '../lib/media';
import { SCHEMA_LIMITS, type PublicProfile, type WallpaperTheme } from '../types/chat';
import { Avatar } from './Avatar';

const ABOUT_PRESETS = [
  'Available on ChatLine',
  'At work',
  'In a meeting',
  'Busy — text only',
  'Battery about to die',
];

function createPresetAvatarDataUrl(bgHex: string, accentHex: string, label: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
    <rect width="256" height="256" fill="${bgHex}"/>
    <circle cx="128" cy="100" r="46" fill="${accentHex}" opacity="0.9"/>
    <path d="M44 236c0-46 38-78 84-78s84 32 84 78" fill="${accentHex}" opacity="0.75"/>
    <text x="128" y="114" text-anchor="middle" font-family="sans-serif" font-size="38" font-weight="700" fill="#ffffff">${label}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

interface ProfileDrawerProps {
  profile: PublicProfile;
  currentPhoneNumber: string;
  wallpaper: WallpaperTheme;
  soundEnabled: boolean;
  onChangeWallpaper: (theme: WallpaperTheme) => void;
  onToggleSound: () => void;
  onSaveProfile: (updates: {
    displayName: string;
    handle: string;
    about: string;
    photoURL: string;
    phoneNumber: string;
    previousPhoneNumber: string;
  }) => Promise<void>;
  onClose: () => void;
}

export function ProfileDrawer({
  profile,
  currentPhoneNumber,
  wallpaper,
  soundEnabled,
  onChangeWallpaper,
  onToggleSound,
  onSaveProfile,
  onClose,
}: ProfileDrawerProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [handle, setHandle] = useState(profile.handle);
  const [about, setAbout] = useState(profile.about);
  const [photoURL, setPhotoURL] = useState(profile.photoURL);
  const [phoneNumber, setPhoneNumber] = useState(currentPhoneNumber);
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setPhoneNumber(currentPhoneNumber);
  }, [currentPhoneNumber]);

  const initials = (displayName || profile.displayName || 'U')
    .trim()
    .split(/\s+/)
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const presetAvatars = [
    { id: 'emerald', bg: '#065F46', accent: '#10B981' },
    { id: 'ocean', bg: '#0C4A6E', accent: '#38BDF8' },
    { id: 'indigo', bg: '#312E81', accent: '#818CF8' },
    { id: 'amber', bg: '#78350F', accent: '#F59E0B' },
    { id: 'rose', bg: '#881337', accent: '#FB7185' },
  ].map((p) => ({
    id: p.id,
    url: createPresetAvatarDataUrl(p.bg, p.accent, initials || 'U'),
  }));

  const handlePickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    try {
      const resized = await resizeAvatarToDataUrl(file);
      setPhotoURL(resized);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to process photo.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim() || saving) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await onSaveProfile({
        displayName: displayName.trim(),
        handle: handle.trim(),
        about: about.trim(),
        photoURL,
        phoneNumber: phoneNumber.trim(),
        previousPhoneNumber: currentPhoneNumber,
      });
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 2000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex justify-start"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm h-full bg-white dark:bg-[#111B21] border-r border-slate-200 dark:border-slate-800 flex flex-col shadow-xl"
      >
        <div className="h-16 px-5 bg-[#00A884] dark:bg-[#202C33] text-white flex items-center justify-between shrink-0">
          <h2 className="font-display text-base font-semibold">Profile & Settings</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile drawer"
            className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-white/15 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex-1 overflow-y-auto chat-scroll p-5 space-y-6">
          {/* DP / Profile Picture Section */}
          <div className="flex flex-col items-center text-center">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePickPhoto}
              className="hidden"
            />
            <div className="relative group">
              <Avatar
                name={displayName || profile.displayName}
                src={photoURL}
                size="xl"
                isOnline={profile.isOnline}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Change profile photo"
                className="absolute inset-0 rounded-full bg-black/45 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity flex flex-col items-center justify-center text-white text-[11px] font-medium gap-1 cursor-pointer"
              >
                <Camera className="w-5 h-5" />
                <span>Change DP</span>
              </button>
            </div>

            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-1.5 rounded-xl bg-[#00A884]/12 hover:bg-[#00A884]/20 text-[#00A884] text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                Upload Photo
              </button>
              {photoURL && (
                <button
                  type="button"
                  onClick={() => setPhotoURL('')}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#202C33] hover:bg-rose-50 dark:hover:bg-rose-950/50 text-slate-600 dark:text-slate-300 hover:text-rose-600 text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove DP
                </button>
              )}
            </div>

            {/* Quick Avatar Presets */}
            <div className="mt-3 flex items-center justify-center gap-2">
              {presetAvatars.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setPhotoURL(preset.url)}
                  title="Use avatar preset"
                  className={`w-8 h-8 rounded-full overflow-hidden border-2 transition-transform hover:scale-105 cursor-pointer ${
                    photoURL === preset.url
                      ? 'border-[#00A884]'
                      : 'border-transparent'
                  }`}
                >
                  <img src={preset.url} alt={preset.id} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Display Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={SCHEMA_LIMITS.DISPLAY_NAME_MAX}
                required
                className="w-full h-10 px-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00A884]/40"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Mobile Number (for friend lookup)
              </label>
              <div className="relative flex items-center">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                <input
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="+91 98765 43210"
                  maxLength={SCHEMA_LIMITS.PHONE_MAX}
                  className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] text-sm font-mono-nums text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00A884]/40"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Public Handle
              </label>
              <div className="relative flex items-center">
                <span className="absolute left-3 text-sm text-slate-400">@</span>
                <input
                  type="text"
                  value={handle}
                  onChange={(e) => setHandle(e.target.value.replace(/[^a-zA-Z0-9_.-]/g, ''))}
                  maxLength={SCHEMA_LIMITS.HANDLE_MAX}
                  required
                  className="w-full h-10 pl-7 pr-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00A884]/40"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                About Status
              </label>
              <input
                type="text"
                value={about}
                onChange={(e) => setAbout(e.target.value)}
                maxLength={SCHEMA_LIMITS.ABOUT_MAX}
                className="w-full h-10 px-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00A884]/40"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {ABOUT_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAbout(preset)}
                    className={`px-2.5 py-1 rounded-lg text-xs border transition-colors cursor-pointer ${
                      about === preset
                        ? 'bg-[#00A884]/15 border-[#00A884] text-[#00A884]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {errorMsg && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{errorMsg}</p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full h-10 rounded-xl bg-[#00A884] hover:bg-[#008F72] disabled:opacity-60 text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {savedBanner ? (
                <>
                  <Check className="w-4 h-4" />
                  Saved
                </>
              ) : saving ? (
                'Saving...'
              ) : (
                'Save Profile & DP'
              )}
            </button>
          </div>

          <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-4">
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                Chat Wallpaper
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'classic', label: 'Classic' },
                    { id: 'minimal', label: 'Minimal' },
                    { id: 'emerald', label: 'Emerald' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChangeWallpaper(item.id)}
                    className={`py-2 px-3 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                      wallpaper === item.id
                        ? 'border-[#00A884] bg-[#00A884]/10 text-[#00A884]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={onToggleSound}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] flex items-center justify-between text-sm text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                {soundEnabled ? (
                  <Volume2 className="w-4 h-4 text-[#00A884]" />
                ) : (
                  <VolumeX className="w-4 h-4 text-slate-400" />
                )}
                Incoming message chime
              </span>
              <span className="text-xs font-medium text-[#00A884]">
                {soundEnabled ? 'On' : 'Off'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
