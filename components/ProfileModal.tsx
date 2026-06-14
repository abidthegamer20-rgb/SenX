import React, { useState } from 'react';
import { motion } from 'motion/react';
import { updateProfile, signOut } from 'firebase/auth';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { UserProfile } from '../types';
import { X, LogOut, Check, Save, User, AtSign, Loader, Shield, Sparkles } from 'lucide-react';

interface ProfileModalProps {
  currentProfile: UserProfile;
  onClose: () => void;
}

const AVATAR_PRESETS = [
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=150&q=80',
  'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=150&q=80',
  'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?auto=format&fit=crop&w=150&q=80',
  'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=150&q=80'
];

export default function ProfileModal({ currentProfile, onClose }: ProfileModalProps) {
  const [displayName, setDisplayName] = useState(currentProfile.displayName);
  const [selectedAvatar, setSelectedAvatar] = useState(currentProfile.photoURL);
  const [customAvatar, setCustomAvatar] = useState(
    AVATAR_PRESETS.includes(currentProfile.photoURL) ? '' : currentProfile.photoURL
  );
  const [status, setStatus] = useState<'online' | 'offline'>(currentProfile.status);
  const [isCustom, setIsCustom] = useState(!AVATAR_PRESETS.includes(currentProfile.photoURL));
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setSuccess(false);

    try {
      const user = auth.currentUser;
      if (!user) throw new Error("No active user session.");

      const finalPhoto = isCustom && customAvatar.trim() ? customAvatar.trim() : selectedAvatar;

      // 1. Update Auth state user object profile values
      await updateProfile(user, {
        displayName: displayName.trim(),
        photoURL: finalPhoto
      });

      // 2. Update securely in Firestore with custom path mapping
      const userDocRef = doc(db, 'users', user.uid);
      await updateDoc(userDocRef, {
        displayName: displayName.trim(),
        photoURL: finalPhoto,
        status: status,
        lastSeen: serverTimestamp()
      });

      setSuccess(true);
      setTimeout(() => {
        setSuccess(false);
        onClose();
      }, 1500);

    } catch (err) {
      console.error(err);
      handleFirestoreError(err, OperationType.UPDATE, `users/${currentProfile.uid}`);
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      const user = auth.currentUser;
      if (user) {
        const userDocRef = doc(db, 'users', user.uid);
        await updateDoc(userDocRef, {
          status: 'offline',
          lastSeen: serverTimestamp()
        });
      }
      await signOut(auth);
    } catch (err) {
      console.error("Logout status offline error: ", err);
      await signOut(auth); // fallback logout
    }
  };

  return (
    <div id="profile_modal_overlay" className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 select-none">
      
      {/* Background elegant glows */}
      <div className="absolute top-[35%] left-[35%] w-[30%] h-[30%] rounded-full bg-amber-500/5 blur-[100px] pointer-events-none" />

      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-md bg-zinc-950/95 border border-zinc-800/80 rounded-2xl shadow-[0_0_40px_rgba(245,158,11,0.02)] overflow-hidden p-6 text-white relative glow-silver-subtle"
      >
        {/* Double high-contrast gold highlight lines */}
        <div className="absolute top-0 left-12 right-12 h-[1px] bg-gradient-to-r from-transparent via-amber-400/35 to-transparent" />

        <div className="flex items-center justify-between mb-6 pb-4 border-b border-zinc-900">
          <div className="flex items-center gap-2">
            <User className="h-5 w-5 text-amber-500/80" />
            <h2 className="text-base font-extrabold tracking-widest uppercase">
              <span className="silver-shine-text">Xenon Identity Config</span>
            </h2>
          </div>
          <button 
            type="button"
            onClick={onClose}
            className="p-1 px-1.5 rounded-lg text-zinc-500 hover:text-white hover:bg-zinc-900 transition-colors cursor-pointer border border-transparent hover:border-zinc-850"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleUpdateProfile} className="space-y-4">
          
          {/* Email and Username Details (Read only standard fields) */}
          <div className="grid grid-cols-2 gap-3 pb-1">
            <div>
              <label className="text-[9px] uppercase font-bold tracking-widest text-zinc-500 block mb-1 font-mono">NODE MAIL</label>
              <div className="bg-zinc-905 border border-zinc-900 text-zinc-400 text-[10px] px-3 py-2.5 rounded-xl flex items-center gap-1.5 font-mono overflow-hidden text-ellipsis whitespace-nowrap" title={currentProfile.email}>
                <span className="truncate">{currentProfile.email}</span>
              </div>
            </div>
            
            <div>
              <label className="text-[9px] uppercase font-bold tracking-widest text-zinc-500 block mb-1 font-mono">SECURE KEY HANDLE</label>
              <div className="bg-zinc-905 border border-zinc-900 text-zinc-400 text-[10px] px-3 py-2.5 rounded-xl flex items-center gap-1 text-ellipsis whitespace-nowrap overflow-hidden" title={currentProfile.username}>
                <AtSign className="h-3 w-3 text-amber-500/40 shrink-0" />
                <span className="truncate">@{currentProfile.username}</span>
              </div>
            </div>
          </div>

          <hr className="border-zinc-900" />

          {/* Edit Display Name */}
          <div>
            <label className="block text-[9px] font-mono font-bold text-zinc-400 mb-1.5 uppercase tracking-widest">DISPLAY IDENTITY</label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full bg-zinc-905 border border-zinc-900 focus:border-amber-400/40 rounded-xl py-3 px-4 text-xs font-semibold text-white outline-none transition-all focus:ring-1 focus:ring-amber-500/10 focus:bg-zinc-950 font-sans tracking-wide"
            />
          </div>

          {/* Edit Status */}
          <div>
            <label className="block text-[9px] font-mono font-bold text-zinc-400 mb-1.5 uppercase tracking-widest">PRESENCE SIGNATURE</label>
            <div className="flex bg-zinc-900/40 border border-zinc-900 p-1 rounded-xl gap-1">
              <button
                type="button"
                onClick={() => setStatus('online')}
                className={`flex-1 py-2 text-[10px] rounded-lg font-mono transition-all duration-200 cursor-pointer ${
                  status === 'online' 
                    ? 'bg-zinc-900 text-emerald-400 border border-zinc-850 shadow-[0_2px_10px_rgba(16,185,129,0.05)] font-bold' 
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                ● ONLINE_TUNNEL
              </button>

              <button
                type="button"
                onClick={() => setStatus('offline')}
                className={`flex-1 py-2 text-[10px] rounded-lg font-mono transition-all duration-200 cursor-pointer ${
                  status === 'offline' 
                    ? 'bg-zinc-900 text-amber-400 border border-zinc-850 shadow-[0_2px_10px_rgba(245,158,11,0.05)] font-bold' 
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                ○ AWAY_STATE
              </button>
            </div>
          </div>

          {/* Change Avatar */}
          <div>
            <label className="block text-[9px] font-mono font-bold text-zinc-400 mb-2 uppercase tracking-widest">IDENTITY VECTOR MATRIX</label>
            <div className="grid grid-cols-6 gap-2 mb-3">
              {AVATAR_PRESETS.map((pUrl, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setSelectedAvatar(pUrl);
                    setIsCustom(false);
                  }}
                  className={`aspect-square rounded-xl bg-zinc-900 border overflow-hidden relative transition-all duration-300 ${
                    !isCustom && selectedAvatar === pUrl 
                      ? 'border-amber-400 scale-[1.04] ring-2 ring-amber-550/20' 
                      : 'border-zinc-900 hover:border-zinc-700'
                  }`}
                >
                  <img src={pUrl} alt="Preset Profile" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
                  {!isCustom && selectedAvatar === pUrl && (
                    <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                      <Check className="h-3.5 w-3.5 text-amber-400 font-extrabold" />
                    </div>
                  )}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setIsCustom(!isCustom)}
              className="text-[10px] text-zinc-500 hover:text-amber-400 transition-colors cursor-pointer mb-2 block font-mono uppercase tracking-wider"
            >
              {isCustom ? "Or choose a standard vector node asset" : "Input custom base64 or photo web link?"}
            </button>

            {isCustom && (
              <input
                type="url"
                placeholder="https://example.com/your-image.jpg"
                value={customAvatar}
                onChange={(e) => setCustomAvatar(e.target.value)}
                className="w-full bg-zinc-905 border border-zinc-900 focus:border-amber-400/50 rounded-xl py-2.5 px-3.5 text-[11px] text-white outline-none transition-all placeholder-zinc-650 font-mono"
              />
            )}
          </div>

          {/* Actions Footer */}
          <div className="flex gap-3 pt-4 border-t border-zinc-900">
            <button
              type="button"
              onClick={handleSignOut}
              className="flex items-center justify-center gap-1.5 px-3.5 bg-zinc-900 hover:bg-red-950/20 text-zinc-500 hover:text-red-400 border border-zinc-850 font-mono text-[10px] uppercase py-3 rounded-xl transition-all cursor-pointer whitespace-nowrap tracking-wider"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>DISCONNECT</span>
            </button>

            <button
              type="submit"
              disabled={loading || success}
              className="flex-1 bg-gradient-to-r from-zinc-300 via-white to-amber-200 text-black font-extrabold text-[10px] py-3 rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:bg-zinc-900 disabled:text-zinc-600 disabled:cursor-not-allowed uppercase tracking-widest shadow-lg"
            >
              {loading ? (
                <Loader className="h-3.5 w-3.5 animate-spin" />
              ) : success ? (
                <>
                  <Check className="h-3.5 w-3.5 text-black font-extrabold" />
                  <span>SYNC COMPLETE</span>
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5 text-black" />
                  <span>COMPILE MATRIX</span>
                </>
              )}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
