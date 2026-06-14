import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  updateProfile,
  signInWithPopup,
  GoogleAuthProvider,
  signOut
} from 'firebase/auth';
import { 
  collection, 
  getDocs, 
  query, 
  where, 
  setDoc, 
  doc, 
  serverTimestamp 
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { 
  User, 
  AtSign, 
  Image as ImageIcon, 
  Sparkles, 
  Check, 
  AlertCircle, 
  LogOut, 
  Upload, 
  ArrowRight,
  Shield,
  Cpu
} from 'lucide-react';

const AVATAR_PRESETS = [
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=150&q=80',
  'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=150&q=80',
  'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?auto=format&fit=crop&w=150&q=80',
  'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=150&q=80'
];

interface AuthScreenProps {
  currentUser?: any;
}

export default function AuthScreen({ currentUser }: AuthScreenProps) {
  const isProfileSetupMode = !!currentUser;

  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [customPhotoURL, setCustomPhotoURL] = useState('');
  const [selectedAvatar, setSelectedAvatar] = useState(AVATAR_PRESETS[0]);
  const [isCustomAvatar, setIsCustomAvatar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Drag and drop / upload state
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Inline validation feedback
  const [isCheckingUsername, setIsCheckingUsername] = useState(false);
  const [usernameAvailable, setUsernameAvailable] = useState<boolean | null>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Prefill from Google user profile if available
  useEffect(() => {
    if (currentUser) {
      if (currentUser.displayName) {
        setDisplayName(currentUser.displayName);
      }
      if (currentUser.photoURL) {
        setCustomPhotoURL(currentUser.photoURL);
        setIsCustomAvatar(true);
      }
    }
  }, [currentUser]);

  const handleUsernameChange = (val: string) => {
    const formatted = val.toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 30);
    setUsername(formatted);
    setUsernameAvailable(null);

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    if (formatted.length < 3) {
      return;
    }

    setIsCheckingUsername(true);
    typingTimeoutRef.current = setTimeout(async () => {
      try {
        const usersRef = collection(db, 'users');
        const q = query(usersRef, where('username', '==', formatted));
        const snap = await getDocs(q);
        setUsernameAvailable(snap.empty);
      } catch (err) {
        console.error("Failed to check username: ", err);
      } finally {
        setIsCheckingUsername(false);
      }
    }, 500);
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (err: any) {
      console.error("Google auth failure: ", err);
      if (err.code !== 'auth/popup-closed-by-user') {
        setError(err.message || "Failed to authenticate with Google Account.");
      }
    } finally {
      setLoading(false);
    }
  };

  const processSelectedFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError("Please select a valid image file.");
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const TARGET_SIZE = 120;
        canvas.width = TARGET_SIZE;
        canvas.height = TARGET_SIZE;
        
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const size = Math.min(img.width, img.height);
          ctx.drawImage(
            img,
            (img.width - size) / 2,
            (img.height - size) / 2,
            size,
            size,
            0,
            0,
            TARGET_SIZE,
            TARGET_SIZE
          );
          
          const base64Data = canvas.toDataURL('image/jpeg', 0.7);
          setCustomPhotoURL(base64Data);
          setIsCustomAvatar(true);
        }
      };
      img.onerror = () => {
        setError("Failed to load select image file.");
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processSelectedFile(file);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processSelectedFile(file);
    }
  };

  const handleAction = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    if (isProfileSetupMode) {
      try {
        if (username.length < 3) {
          throw new Error("Username must be at least 3 characters long.");
        }
        if (!displayName.trim()) {
          throw new Error("Please enter your display name.");
        }

        const usersRef = collection(db, 'users');
        const usernameQuery = query(usersRef, where('username', '==', username));
        const usernameSnap = await getDocs(usernameQuery);
        if (!usernameSnap.empty) {
          throw new Error("Username is already taken.");
        }

        const photoURL = isCustomAvatar && customPhotoURL.trim() 
          ? customPhotoURL.trim() 
          : selectedAvatar;

        const userProfileDocPath = `users/${currentUser.uid}`;
        try {
          await setDoc(doc(db, 'users', currentUser.uid), {
            username: username.trim(),
            email: currentUser.email.trim().toLowerCase(),
            displayName: displayName.trim(),
            photoURL,
            status: 'online',
            lastSeen: serverTimestamp(),
            typingInChatId: ''
          });

          await updateProfile(currentUser, {
            displayName: displayName.trim(),
            photoURL
          });
        } catch (dbErr) {
          handleFirestoreError(dbErr, OperationType.CREATE, userProfileDocPath);
        }
      } catch (err: any) {
        setError(err.message || "Error saving profile. Please try again.");
      } finally {
        setLoading(false);
      }
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
    } catch (err) {
      console.error("Sign out fail: ", err);
    }
  };

  return (
    <div id="auth_container" className="min-h-screen flex items-center justify-center bg-black px-4 py-12 relative overflow-hidden font-sans cyber-grid selection:bg-amber-500/30 selection:text-amber-200">
      
      {/* Upper-left & Lower-right Golden & Silver ambient nodes */}
      <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] rounded-full bg-amber-500/10 opacity-30 blur-[130px] animate-pulse" style={{ animationDuration: '8s' }} />
      <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full bg-zinc-400/10 opacity-40 blur-[120px] animate-pulse" style={{ animationDuration: '6s' }} />

      {/* Futuristic Scanline screen filter and dot grid */}
      <div className="absolute inset-0 bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%),linear-gradient(90deg,rgba(255,0,0,0.02),rgba(0,255,0,0.01),rgba(0,0,255,0.02))] bg-[size:100%_4px,6px_100%] pointer-events-none opacity-45" />

      {/* Cybernetic aesthetic corner markers */}
      <div className="absolute top-6 left-6 font-mono text-[9px] uppercase tracking-[0.25em] text-zinc-650 flex items-center gap-2 select-none">
        <Cpu className="h-3 w-3 text-amber-500 animate-pulse" />
        <span>SECURE NODE v4.95</span>
      </div>
      <div className="absolute bottom-6 right-6 font-mono text-[9px] uppercase tracking-[0.25em] text-zinc-650 select-none hidden sm:block">
        <span>GRID ALIGNMENT: STANDARD_C40</span>
      </div>

      <motion.div 
        initial={{ opacity: 0, y: 30, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md bg-zinc-950/90 border border-zinc-800/80 rounded-2xl shadow-[0_0_50px_rgba(251,191,36,0.03)] p-8 relative z-10 backdrop-blur-xl glow-silver-subtle"
      >
        {/* Double high-contrast thin gold accent highlights at top edge of panel */}
        <div className="absolute top-0 left-1/4 right-1/4 h-[1px] bg-gradient-to-r from-transparent via-amber-400 to-transparent opacity-85" />
        <div className="absolute top-0 left-1/3 right-1/3 h-[2px] bg-gradient-to-r from-transparent via-yellow-200 to-transparent opacity-40 blur-[1px]" />

        {/* Header Branding */}
        <div className="flex flex-col items-center mb-9">
          <motion.div 
            whileHover={{ scale: 1.05, rotate: 5 }}
            className="p-3 bg-zinc-900/80 border border-zinc-700/60 rounded-2xl mb-4.5 shadow-[inset_0_2px_4px_rgba(255,255,255,0.05)] relative group"
          >
            {/* Soft inner gold glow behind logo */}
            <div className="absolute inset-0 bg-amber-500/20 blur-md rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
            <Sparkles className="h-8 w-8 text-amber-400 group-hover:text-amber-300 relative z-10 transition-colors" />
          </motion.div>
          
          <h1 className="text-3xl font-extrabold tracking-tight mb-2 text-center select-none">
            <span className="silver-shine-text">Xenon</span> 
            <span className="golden-accent-text ml-2">Secure</span>
          </h1>
          <p className="text-zinc-400 text-xs text-center px-4 leading-relaxed font-sans font-medium">
            {isProfileSetupMode 
              ? "Complete your telemetry profile configuration to finalize encryption handles." 
              : "Synchronize nodes with authorized Google Sign-In certificates."
            }
          </p>
        </div>

        {error && (
          <motion.div 
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            className="mb-6 p-4 bg-red-950/30 border border-red-900/50 rounded-xl text-red-400 text-xs flex items-start gap-2.5"
          >
            <AlertCircle className="w-4.5 h-4.5 shrink-0 mt-0.5 text-red-400" />
            <span className="leading-relaxed font-semibold">{error}</span>
          </motion.div>
        )}

        {/* ----------------- STEP 1: AUTHENTICATION VIA GOOGLE ONLY ----------------- */}
        {!isProfileSetupMode ? (
          <div className="space-y-6">
            <div className="py-2.5 flex items-center justify-center select-none bg-zinc-900/30 border border-zinc-900 p-4 rounded-xl">
              <div className="text-center">
                <p className="text-zinc-500 text-[11px] font-mono leading-relaxed max-w-sm">
                  AUTHORIZED HANDSHAKES REQUIRE CERTIFIED TOKEN SIGNATURES PROVIDED VIA GOOGLE IDENTITY.
                </p>
              </div>
            </div>

            <motion.button
              type="button"
              onClick={handleGoogleLogin}
              disabled={loading}
              whileHover={{ scale: 1.015 }}
              whileTap={{ scale: 0.985 }}
              className="w-full bg-gradient-to-r from-zinc-200 via-white to-zinc-300 text-black hover:from-white hover:to-zinc-200 font-bold text-xs py-4 px-4 rounded-xl transition-all duration-300 flex items-center justify-center gap-3 relative z-10 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-black focus:ring-amber-400 disabled:from-zinc-800 disabled:to-zinc-900 disabled:text-zinc-600 disabled:cursor-not-allowed cursor-pointer uppercase tracking-wider"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24">
                <path
                  fill="#EA4335"
                  d="M12 5.04c1.66 0 3.2.57 4.38 1.69l3.27-3.27C17.67 1.58 14.97 1 12 1 7.35 1 3.4 3.65 1.51 7.5l3.86 3C6.31 7.56 8.91 5.04 12 5.04z"
                />
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.81-.07-1.59-.2-2.27H12v4.51h6.46c-.29 1.48-1.14 2.73-2.4 3.58l3.7 2.87c2.16-2 3.73-4.93 3.73-8.69z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.37 14.5c-.24-.72-.37-1.49-.37-2.3s.13-1.58.37-2.3L1.51 6.9C.55 8.87 0 11.08 0 13.4s.55 4.53 1.51 6.5l3.86-3z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c3.24 0 5.97-1.07 7.96-2.91l-3.7-2.87c-1.03.69-2.35 1.1-4.26 1.1-3.09 0-5.69-2.52-6.63-5.46l-3.86 3C3.4 20.35 7.35 23 12 23z"
                />
              </svg>
              <span>{loading ? "INITIALIZING SECURE LINK..." : "Authenticate with Google"}</span>
            </motion.button>
            
            <div className="flex items-center justify-center gap-2 pt-2 select-none">
              <Shield className="h-3.5 w-3.5 text-amber-500 animate-pulse" />
              <div className="text-[9px] font-mono tracking-[0.2em] text-zinc-650 uppercase font-bold">
                AES-256 P2P SECURED SYSTEM
              </div>
            </div>
          </div>
        ) : (
          /* ----------------- STEP 2: PROFILE SETUP PROFILE FORM ----------------- */
          <form onSubmit={handleAction} className="space-y-5">
            <div>
              <label className="block text-[9px] font-mono font-bold text-zinc-500 mb-1.5 uppercase tracking-widest">AUTHORIZED TOKEN ID</label>
              <div className="w-full bg-zinc-900/30 border border-zinc-900 rounded-xl py-3 px-4 text-zinc-500 text-xs font-mono select-none overflow-hidden text-ellipsis whitespace-nowrap">
                {currentUser?.email || "Google Link Registered"}
              </div>
            </div>

            {/* Username Selection */}
            <div>
              <label className="block text-[10px] font-mono font-extrabold text-zinc-400 mb-1.5 uppercase tracking-widest flex justify-between">
                <span>CHOOSE TELEMETRY CHRONO HANDLE</span>
                <span className="text-amber-500 font-mono italic">@username</span>
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3.5">
                  <AtSign className="h-4 w-4 text-amber-500/60" />
                </span>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => handleUsernameChange(e.target.value)}
                  placeholder="e.g. quantum_abid"
                  className="w-full bg-zinc-900/50 border border-zinc-800/80 focus:border-amber-400/70 rounded-xl py-3 pl-10 pr-10 text-white text-xs outline-none transition-all placeholder-zinc-650 focus:ring-1 focus:ring-amber-500 focus:bg-zinc-950 font-mono"
                />
                <span className="absolute inset-y-0 right-0 flex items-center pr-3.5">
                  {isCheckingUsername && (
                    <div className="h-4 w-4 border-2 border-zinc-700 border-t-amber-400 rounded-full animate-spin" />
                  )}
                  {!isCheckingUsername && usernameAvailable === true && username.length >= 3 && (
                    <Check className="h-4 w-4 text-emerald-400" />
                  )}
                  {!isCheckingUsername && usernameAvailable === false && username.length >= 3 && (
                    <AlertCircle className="h-4 w-4 text-red-500" />
                  )}
                </span>
              </div>
              {username.length > 0 && username.length < 3 && (
                <span className="text-[10px] text-zinc-500 mt-1.5 block font-mono">Minimum 3 alphanumeric parameters.</span>
              )}
              {usernameAvailable === false && username.length >= 3 && (
                <span className="text-[10px] text-red-400 mt-1.5 block font-mono">Handle is currently reserved list.</span>
              )}
              {usernameAvailable === true && username.length >= 3 && (
                <span className="text-[10px] text-emerald-400 mt-1.5 block font-mono">Telemetry link handle secured!</span>
              )}
            </div>

            {/* Display Name */}
            <div>
              <label className="block text-[10px] font-mono font-extrabold text-zinc-400 mb-1.5 uppercase tracking-widest">DISPLAY IDENTITY</label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3.5">
                  <User className="h-4 w-4 text-zinc-500" />
                </span>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Abid Al Hasan"
                  className="w-full bg-zinc-900/50 border border-zinc-800/80 focus:border-amber-400/70 rounded-xl py-3 pl-10 pr-4 text-white text-xs font-semibold tracking-wide outline-none transition-all placeholder-zinc-650 focus:ring-1 focus:ring-amber-500 focus:bg-zinc-950"
                />
              </div>
            </div>

            {/* Avatar Selection & Upload Box */}
            <div>
              <label className="block text-[10px] font-mono font-extrabold text-zinc-400 mb-2 uppercase tracking-widest">SECURE IDENTITY MATRIX AVATAR</label>
              
              {/* Preset avatars selection */}
              <div className="grid grid-cols-6 gap-2 mb-4">
                {AVATAR_PRESETS.map((pUrl, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setSelectedAvatar(pUrl);
                      setIsCustomAvatar(false);
                    }}
                    className={`aspect-square rounded-xl bg-zinc-900 border overflow-hidden relative transition-all duration-300 ${
                      !isCustomAvatar && selectedAvatar === pUrl 
                        ? 'border-amber-400 scale-[1.04] ring-2 ring-amber-500/20' 
                        : 'border-zinc-800 hover:border-zinc-650'
                    }`}
                  >
                    <img src={pUrl} alt="Avatar Preset" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
                    {!isCustomAvatar && selectedAvatar === pUrl && (
                      <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                        <Check className="h-4 w-4 text-amber-400 font-bold" />
                      </div>
                    )}
                  </button>
                ))}
              </div>

              {/* Upload image box details (Full Drag & Drop support) */}
              <div 
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`border border-dashed rounded-xl p-4 text-center cursor-pointer transition-all duration-300 select-none flex flex-col items-center justify-center ${
                  isDragging 
                    ? 'border-amber-400 bg-amber-950/20 text-white' 
                    : isCustomAvatar 
                      ? 'border-amber-400/50 bg-amber-950/10 text-amber-300' 
                      : 'border-zinc-800 hover:border-zinc-700 text-zinc-400 bg-zinc-900/10'
                }`}
              >
                <input 
                  type="file" 
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  accept="image/*"
                  className="hidden" 
                />

                {isCustomAvatar && customPhotoURL ? (
                  <div className="flex items-center gap-3">
                    <img 
                      src={customPhotoURL} 
                      alt="Uploaded Avatar" 
                      className="w-10 h-10 rounded-xl object-cover border border-amber-400/30" 
                      referrerPolicy="no-referrer"
                    />
                    <div className="text-left font-mono">
                      <span className="text-[10.5px] font-bold text-white block">Base64 Mesh Synced</span>
                      <span className="text-[9px] text-amber-400 block font-semibold">Ready for compilation</span>
                    </div>
                  </div>
                ) : (
                  <>
                    <Upload className="h-5 w-5 mb-1.5 text-amber-400/70" />
                    <span className="text-[11px] font-bold block text-zinc-300">Synchronize local photographic asset</span>
                    <span className="text-[9px] text-zinc-550 block mt-0.5 font-mono">Press or drop asset files directly</span>
                  </>
                )}
              </div>

              {/* Custom Image URL fallback */}
              <div className="mt-3.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsCustomAvatar(!isCustomAvatar);
                    if (!isCustomAvatar) {
                      setCustomPhotoURL("");
                    }
                  }}
                  className="flex items-center gap-1.5 text-xs text-zinc-500 hover:text-amber-400 transition-colors cursor-pointer font-sans"
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  <span>{isCustomAvatar ? "Or use preselected preset node avatars" : "Use custom photographic matrix web URL"}</span>
                </button>
                
                <AnimatePresence>
                  {isCustomAvatar && !customPhotoURL.startsWith('data:') && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="mt-2 overflow-hidden"
                    >
                      <input
                        type="url"
                        placeholder="Paste photo web URL: https://..."
                        value={customPhotoURL}
                        onChange={(e) => {
                          setCustomPhotoURL(e.target.value);
                          setIsCustomAvatar(true);
                        }}
                        className="w-full bg-zinc-900/60 border border-zinc-800 focus:border-amber-400 rounded-xl py-2.5 px-3.5 text-xs text-white outline-none font-mono transition-all placeholder-zinc-650"
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Complete Profile Trigger */}
            <motion.button
              type="submit"
              disabled={loading || !username.trim() || !displayName.trim() || usernameAvailable === false}
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.99 }}
              className="w-full bg-gradient-to-r from-zinc-300 via-white to-amber-200 hover:tracking-wide text-black font-extrabold text-xs py-3.5 px-4 rounded-xl transition-all duration-300 flex items-center justify-center gap-2 relative z-10 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-black focus:ring-amber-400 disabled:from-zinc-900 disabled:to-zinc-950 disabled:text-zinc-650 disabled:cursor-not-allowed cursor-pointer uppercase tracking-wider shadow-xl"
            >
              {loading ? (
                <div className="h-5 w-5 border-2 border-zinc-500 border-t-black rounded-full animate-spin" />
              ) : (
                <div className="flex items-center gap-1.5">
                  <span>Activate User Core Matrix</span>
                  <ArrowRight className="h-4 w-4 text-amber-600" />
                </div>
              )}
            </motion.button>

            {/* Cancel & Sign out */}
            <div className="pt-3 border-t border-zinc-900 flex justify-center">
              <button
                type="button"
                onClick={handleSignOut}
                className="text-[10px] text-zinc-500 hover:text-red-400 transition-colors flex items-center gap-1.5 cursor-pointer font-mono uppercase tracking-wider"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Disconnect Node Tunnel</span>
              </button>
            </div>
          </form>
        )}
      </motion.div>
    </div>
  );
}
