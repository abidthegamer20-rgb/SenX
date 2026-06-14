import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  setDoc, 
  updateDoc,
  doc, 
  serverTimestamp 
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { UserProfile, Chat, FriendRequest } from '../types';
import { 
  Search, 
  User, 
  MessageSquare, 
  AtSign, 
  Settings2, 
  UserPlus, 
  Check, 
  X, 
  Sparkles, 
  Users,
  Send,
  Loader2,
  Clock,
  ShieldAlert,
  Zap,
  Star
} from 'lucide-react';

interface ChatListProps {
  currentUserProfile: UserProfile;
  chats: Chat[];
  allProfiles: UserProfile[];
  activeChatId: string | null;
  onSelectChat: (chatId: string) => void;
  onOpenProfile: () => void;
  friendRequests?: FriendRequest[];
}

export default function ChatList({
  currentUserProfile,
  chats,
  allProfiles,
  activeChatId,
  onSelectChat,
  onOpenProfile,
  friendRequests = []
}: ChatListProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [activeTab, setActiveTab] = useState<'chats' | 'friends'>('chats');
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // Map profile array for fast lookup
  const profileMap = useMemo(() => {
    const map = new Map<string, UserProfile>();
    allProfiles.forEach(p => map.set(p.uid, p));
    return map;
  }, [allProfiles]);

  // Find all Accepted Friends UIDs
  const friendUids = useMemo(() => {
    const uids = new Set<string>();
    friendRequests.forEach(req => {
      if (req.status === 'accepted') {
        const friendUid = req.senderId === currentUserProfile.uid ? req.receiverId : req.senderId;
        uids.add(friendUid);
      }
    });
    return uids;
  }, [friendRequests, currentUserProfile.uid]);

  // Filter actual Friend Profiles (real-time statuses synced)
  const friendProfiles = useMemo(() => {
    return allProfiles.filter(p => friendUids.has(p.uid));
  }, [allProfiles, friendUids]);

  // Horizontal active / online users list - only show if there are other users online
  const onlineProfiles = useMemo(() => {
    return allProfiles.filter(p => p.uid !== currentUserProfile.uid && p.status === 'online');
  }, [allProfiles, currentUserProfile.uid]);

  // List of incoming pending friend requests destined for me
  const incomingPendingRequests = useMemo(() => {
    return friendRequests.filter(req => req.receiverId === currentUserProfile.uid && req.status === 'pending');
  }, [friendRequests, currentUserProfile.uid]);

  // Handle building sorted chats with full recipient profiles
  const chatSessions = useMemo(() => {
    return chats
      .map(chat => {
        const recipientId = chat.participantIds.find(id => id !== currentUserProfile.uid) || '';
        const recipientProfile = profileMap.get(recipientId);

        return {
          chat,
          recipientId,
          recipientProfile,
          lastMessageAt: chat.lastMessageAt?.toDate() || new Date(0)
        };
      })
      .sort((a, b) => b.lastMessageAt.getTime() - a.lastMessageAt.getTime());
  }, [chats, currentUserProfile.uid, profileMap]);

  // Handle searching through all registered users except current logged in user
  const searchResults = useMemo(() => {
    const cleanQuery = searchQuery.trim().toLowerCase();
    if (!cleanQuery) return [];

    let isAtSearch = cleanQuery.startsWith('@');
    let term = isAtSearch ? cleanQuery.substring(1) : cleanQuery;

    return allProfiles.filter(profile => {
      if (profile.uid === currentUserProfile.uid) return false;
      
      const emailMatch = profile.email.toLowerCase().includes(term);
      const usernameMatch = profile.username.toLowerCase().includes(term);
      const nameMatch = profile.displayName.toLowerCase().includes(term);

      return emailMatch || usernameMatch || nameMatch;
    });
  }, [searchQuery, allProfiles, currentUserProfile.uid]);

  // Send a Friend Request Doc
  const handleSendFriendRequest = async (targetUid: string) => {
    const requestId = `${currentUserProfile.uid}_${targetUid}`;
    setActionLoadingId(requestId);
    const requestDocPath = `friendRequests/${requestId}`;

    try {
      await setDoc(doc(db, 'friendRequests', requestId), {
        id: requestId,
        senderId: currentUserProfile.uid,
        receiverId: targetUid,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      console.error("Failed to send friend request:", err);
      handleFirestoreError(err, OperationType.CREATE, requestDocPath);
    } finally {
      setActionLoadingId(null);
    }
  };

  // Manage existing Friend Request states (Accept / Decline)
  const handleUpdateFriendRequest = async (requestId: string, newStatus: 'accepted' | 'declined') => {
    setActionLoadingId(requestId);
    const requestDocPath = `friendRequests/${requestId}`;

    try {
      await updateDoc(doc(db, 'friendRequests', requestId), {
        status: newStatus,
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      console.error(`Failed to ${newStatus} friend request:`, err);
      handleFirestoreError(err, OperationType.UPDATE, requestDocPath);
    } finally {
      setActionLoadingId(null);
    }
  };

  // Open or Create a dual participant chat session
  const handleOpenOrCreateChat = async (recipient: UserProfile) => {
    const combinedId = currentUserProfile.uid < recipient.uid 
      ? `${currentUserProfile.uid}_${recipient.uid}` 
      : `${recipient.uid}_${currentUserProfile.uid}`;

    const existing = chats.find(c => c.id === combinedId);
    if (existing) {
      onSelectChat(combinedId);
      setSearchQuery('');
      setIsSearching(false);
      return;
    }

    const chatDocPath = `chats/${combinedId}`;
    try {
      await setDoc(doc(db, 'chats', combinedId), {
        id: combinedId,
        participantIds: [currentUserProfile.uid, recipient.uid],
        lastMessage: "Secure chat channel established between friends.",
        lastMessageAt: serverTimestamp(),
        lastSenderId: currentUserProfile.uid
      });
      
      onSelectChat(combinedId);
      setSearchQuery('');
      setIsSearching(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, chatDocPath);
    }
  };

  const formatTime = (date: Date) => {
    if (!date || date.getTime() === 0) return '';
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();
    
    if (isToday) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  const getFriendshipState = (targetUid: string) => {
    const req = friendRequests.find(r => 
      (r.senderId === currentUserProfile.uid && r.receiverId === targetUid) ||
      (r.receiverId === currentUserProfile.uid && r.senderId === targetUid)
    );

    if (!req) return { status: 'none', req: null };
    return { status: req.status, req };
  };

  return (
    <div id="channels_sidebar" className="h-full flex flex-col bg-zinc-950 border-r border-zinc-900 overflow-hidden select-none font-sans relative">
      
      {/* Decorative vertical golden border separator highlight */}
      <div className="absolute right-0 top-0 bottom-0 w-[1px] bg-gradient-to-b from-amber-500/20 via-transparent to-zinc-100/10" />

      {/* Sidebar Personal Info Profile Block */}
      <div className="p-4.5 border-b border-zinc-900 bg-black/60 relative flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button 
            type="button"
            onClick={onOpenProfile}
            className="h-11 w-11 rounded-xl overflow-hidden bg-zinc-900 border border-amber-500/30 relative group cursor-pointer focus:outline-none"
          >
            <img 
              src={currentUserProfile.photoURL} 
              alt={currentUserProfile.displayName} 
              className="h-full w-full object-cover group-hover:scale-110 transition-all duration-300"
              referrerPolicy="no-referrer"
            />
            {/* Pulsing Green status marker indicating user themselves are currently online */}
            <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-black bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]" />
          </button>
          
          <div className="min-w-0">
            <h3 className="text-xs font-bold text-white tracking-tight leading-4 select-none flex items-center gap-1">
              <span className="truncate silver-shine-text font-bold">{currentUserProfile.displayName}</span>
              <Star className="h-3 w-3 text-amber-400 shrink-0 fill-amber-400/10" />
            </h3>
            <span className="text-[10px] font-mono text-zinc-500 flex items-center gap-0.5 mt-0.5">
              <AtSign className="h-2.5 w-2.5 text-amber-500/40 inline" />
              <span className="text-zinc-400 truncate">{currentUserProfile.username}</span>
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenProfile}
          className="p-2 text-zinc-400 hover:text-amber-400 hover:bg-zinc-900/60 rounded-xl transition-all duration-200 cursor-pointer border border-zinc-905"
        >
          <Settings2 className="h-4.5 w-4.5 animate-spin-hover" />
        </button>
      </div>

      {/* Modern High Contrast Search Input block */}
      <div className="p-3">
        <div className="relative">
          <span className="absolute inset-y-0 left-0 flex items-center pl-3">
            <Search className="h-4 w-4 text-amber-500/65" />
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setIsSearching(e.target.value.length > 0);
            }}
            placeholder="Search telemetry node or @username..."
            className="w-full bg-zinc-905 border border-zinc-900 text-white rounded-xl py-3 pl-9 pr-12 text-xs font-semibold outline-none placeholder-zinc-650 transition-all focus:border-amber-500/40 focus:bg-black/40 focus:ring-1 focus:ring-amber-500/20"
          />
          {isSearching && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setIsSearching(false);
              }}
              className="absolute inset-y-0 right-0 flex items-center pr-3 text-[9px] uppercase font-bold tracking-widest text-amber-400 hover:text-white cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* ---------------- ACTIVE/ONLINE MEMBERS RIBBON SECTION ---------------- */}
      {!isSearching && onlineProfiles.length > 0 && (
        <div className="px-3 pb-3 pt-1 border-b border-zinc-900/40 select-none">
          <div className="px-1.5 pb-2 text-[10px] uppercase font-bold tracking-widest text-zinc-500 flex items-center justify-between leading-relaxed">
            <span className="flex items-center gap-1.5 text-zinc-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.8)]" />
              <span>ACTIVE NOW ({onlineProfiles.length})</span>
            </span>
            <span className="font-mono text-zinc-600 text-[9px]">REAL-TIME LINK</span>
          </div>

          <div className="flex items-center gap-3.5 overflow-x-auto pb-1 px-1 scrollbar-none scroll-smooth">
            {onlineProfiles.map(profile => (
              <button
                key={profile.uid}
                type="button"
                onClick={() => {
                  const friendState = getFriendshipState(profile.uid);
                  if (friendState.status === 'accepted') {
                    handleOpenOrCreateChat(profile);
                  } else {
                    setSearchQuery(profile.username);
                    setIsSearching(true);
                  }
                }}
                className="flex flex-col items-center shrink-0 w-11.5 gap-1 focus:outline-none group relative cursor-pointer"
              >
                <div className="h-10 w-10 rounded-xl overflow-hidden bg-zinc-900 relative border border-transparent group-hover:border-amber-400/50 transition-all duration-300 shadow-[0_0_10px_rgba(0,0,0,0.5)]">
                  <img 
                    src={profile.photoURL} 
                    alt={profile.displayName} 
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform" 
                    referrerPolicy="no-referrer" 
                  />
                  {/* Glowing Green status indicating profile is online */}
                  <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border border-black bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.9)]" />
                </div>
                <span className="text-[9px] font-semibold text-zinc-400 group-hover:text-amber-400 truncate w-full text-center transition-colors font-mono">
                  {profile.displayName.split(' ')[0]}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ---------------- SEGMENTED NAVIGATION TABS (Chats vs Friends) ---------------- */}
      {!isSearching && (
        <div className="px-3 py-2.5 flex gap-2 bg-gradient-to-b from-black/20 to-transparent relative z-10">
          <button
            type="button"
            onClick={() => setActiveTab('chats')}
            className={`flex-1 py-2 text-[10px] font-bold tracking-widest uppercase rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer border ${
              activeTab === 'chats'
                ? 'bg-zinc-900/80 border-zinc-800 text-white shadow-[0_2px_10px_rgba(0,0,0,0.5)]'
                : 'bg-transparent border-transparent text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <MessageSquare className={`h-3.5 w-3.5 ${activeTab === 'chats' ? 'text-amber-400' : ''}`} />
            <span>Node Chats</span>
          </button>
          
          <button
            type="button"
            onClick={() => setActiveTab('friends')}
            className={`flex-1 py-2 text-[10px] font-bold tracking-widest uppercase rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer border ${
              activeTab === 'friends'
                ? 'bg-zinc-900/80 border-zinc-800 text-white shadow-[0_2px_10px_rgba(0,0,0,0.5)]'
                : 'bg-transparent border-transparent text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <Users className={`h-3.5 w-3.5 ${activeTab === 'friends' ? 'text-amber-400' : ''}`} />
            <span>Friends</span>
            {friendProfiles.length > 0 && (
              <span className="text-[8px] bg-amber-400/20 text-amber-300 px-1.5 py-0.2 rounded-full font-mono font-bold">{friendProfiles.length}</span>
            )}
          </button>
        </div>
      )}

      {/* Main scrolling items content area */}
      <div className="flex-1 overflow-y-auto px-2 space-y-1 bg-gradient-to-b from-zinc-950 to-black">
        <AnimatePresence mode="popLayout" initial={false}>
          
          {isSearching ? (
            /* ================= Search Results View ================= */
            <div className="space-y-1.5 py-2">
              <div className="px-2 pb-1.5 text-[10px] uppercase font-bold tracking-widest text-zinc-500 flex items-center justify-between">
                <span className="flex items-center gap-1.5"><AtSign className="h-3.5 w-3.5 text-amber-500/70" /> Xenon Matrix Directory</span>
                <span className="text-[9px] font-mono font-normal">RESULTS: {searchResults.length}</span>
              </div>
              
              {searchResults.length > 0 ? (
                searchResults.map(profile => {
                  const friendState = getFriendshipState(profile.uid);
                  const isLoading = actionLoadingId === `${currentUserProfile.uid}_${profile.uid}` || 
                                    actionLoadingId === `${profile.uid}_${currentUserProfile.uid}`;

                  return (
                    <motion.div
                      key={profile.uid}
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="w-full bg-zinc-950/80 hover:bg-zinc-900/50 border border-zinc-900 rounded-xl p-3 flex items-center gap-3 transition-colors relative"
                    >
                      <div className="absolute top-0 right-0 h-[1px] w-12 bg-gradient-to-r from-transparent to-amber-400/20" />

                      {/* Avatar with Status badge */}
                      <div className="h-10.5 w-10.5 rounded-xl overflow-hidden bg-zinc-900 relative border border-zinc-850">
                        <img 
                          src={profile.photoURL} 
                          alt={profile.displayName} 
                          className="h-full w-full object-cover" 
                          referrerPolicy="no-referrer" 
                        />
                        {/* Status marker next to profile avatar */}
                        <span className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-black ${
                          profile.status === 'online' ? 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.8)]' : 'bg-zinc-500'
                        }`} />
                      </div>

                      {/* Info details */}
                      <div className="flex-1 min-w-0">
                        <span className="text-xs font-bold text-white block truncate leading-4">
                          {profile.displayName}
                        </span>
                        <span className="text-[10px] text-zinc-500 font-mono truncate block mt-0.5">
                          @{profile.username}
                        </span>
                      </div>

                      {/* Integrated Action Flow Trigger buttons */}
                      <div className="shrink-0">
                        <AnimatePresence mode="wait">
                          {isLoading ? (
                            <div className="p-2">
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                            </div>
                          ) : friendState.status === 'none' || friendState.status === 'declined' ? (
                            /* NOT FRIENDS: Add Friend */
                            <button
                              type="button"
                              onClick={() => handleSendFriendRequest(profile.uid)}
                              className="px-3 py-1.5 bg-gradient-to-r from-amber-400 to-yellow-300 text-black hover:brightness-110 rounded-lg text-[9px] font-extrabold uppercase tracking-widest flex items-center gap-1 cursor-pointer transition-all active:scale-95"
                            >
                              <UserPlus className="h-3 w-3 text-black" />
                              <span>Add</span>
                            </button>
                          ) : friendState.status === 'pending' && friendState.req?.senderId === currentUserProfile.uid ? (
                            /* REQUEST SENT: Pending state */
                            <div className="px-3 py-1.5 bg-zinc-900 text-zinc-500 rounded-lg text-[9px] font-extrabold uppercase tracking-widest flex items-center gap-1 border border-zinc-850">
                              <Clock className="h-3 w-3 animate-pulse text-amber-500/50" />
                              <span>Sent</span>
                            </div>
                          ) : friendState.status === 'pending' && friendState.req?.receiverId === currentUserProfile.uid ? (
                            /* REQUEST RECEIVED: Accept or Decline option */
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleUpdateFriendRequest(friendState.req!.id, 'accepted')}
                                className="p-1 px-1.5 bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500 hover:text-black rounded-lg text-[9px] font-bold cursor-pointer transition-all"
                                title="Accept Request"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateFriendRequest(friendState.req!.id, 'declined')}
                                className="p-1 px-1.5 bg-red-500/20 text-red-400 hover:bg-red-500 hover:text-white rounded-lg text-[9px] font-bold cursor-pointer transition-all"
                                title="Decline Request"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            /* ALREADY FRIENDS: Send message */
                            <button
                              type="button"
                              onClick={() => handleOpenOrCreateChat(profile)}
                              className="px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-white border border-zinc-800 rounded-lg text-[9px] font-extrabold uppercase tracking-widest flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <Send className="h-3 w-3 text-amber-400" />
                              <span>Chat</span>
                            </button>
                          )}
                        </AnimatePresence>
                      </div>
                    </motion.div>
                  );
                })
              ) : (
                <div className="flex flex-col items-center justify-center p-8 text-center text-zinc-650 bg-zinc-950/40 rounded-2xl border border-zinc-900/60 font-sans">
                  <ShieldAlert className="h-8 w-8 mb-2 text-zinc-750" />
                  <p className="text-xs font-semibold text-zinc-550 leading-relaxed">No registered Xenon nodes matched the inputs.</p>
                </div>
              )}
            </div>
          ) : activeTab === 'friends' ? (
            /* ================= Tab 2: Friends directory ================= */
            <div className="space-y-1.5 py-2">
              
              {/* Incoming Pending Friend requests accordion */}
              {incomingPendingRequests.length > 0 && (
                <div className="mb-4 bg-zinc-950 border border-amber-500/10 rounded-xl p-2.5 shadow-[0_0_15px_rgba(245,158,11,0.02)]">
                  <span className="text-[9px] uppercase tracking-widest font-extrabold text-amber-400 block mb-2 px-1 flex items-center justify-between">
                    <span>Incoming Link Proposals</span>
                    <Zap className="h-3 w-3 text-amber-400 animate-bounce" />
                  </span>
                  
                  <div className="space-y-1.5 animate-pulse-subtle">
                    {incomingPendingRequests.map(req => {
                      const senderProfile = profileMap.get(req.senderId);
                      if (!senderProfile) return null;
                      const isLoading = actionLoadingId === req.id;

                      return (
                        <div key={req.id} className="flex items-center justify-between gap-1.5 bg-zinc-900/60 rounded-lg p-2 border border-zinc-850">
                          <div className="flex items-center gap-2 min-w-0">
                            <img src={senderProfile.photoURL} alt="" className="h-7 w-7 rounded-lg object-cover shrink-0" referrerPolicy="no-referrer" />
                            <div className="min-w-0">
                              <span className="text-[11px] font-bold text-white block truncate leading-3">{senderProfile.displayName}</span>
                              <span className="text-[9px] font-mono text-zinc-500 block leading-3 truncate mt-0.5">@{senderProfile.username}</span>
                            </div>
                          </div>

                          {isLoading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400 px-1" />
                          ) : (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleUpdateFriendRequest(req.id, 'accepted')}
                                className="p-1 px-1.5 bg-gradient-to-r from-amber-400 to-yellow-300 hover:brightness-110 text-black rounded-md transition-all cursor-pointer"
                                title="Accept"
                              >
                                <Check className="h-3 w-3 text-black font-extrabold" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateFriendRequest(req.id, 'declined')}
                                className="p-1 px-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-400 rounded-md transition-all cursor-pointer"
                                title="Decline"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* General Friends List - showing online status indicator nicely */}
              <div className="px-1.5 pb-1 text-[10px] uppercase font-bold tracking-widest text-zinc-500 flex items-center gap-1.5 mb-1 justify-between">
                <span className="flex items-center gap-1.5"><Users className="h-3.5 w-3.5 text-zinc-650" /> Secure Friends</span>
                <span className="font-mono text-[9px] text-zinc-600 font-normal">NODES: {friendProfiles.length}</span>
              </div>

              {friendProfiles.length > 0 ? (
                friendProfiles.map(profile => (
                  <motion.button
                    key={profile.uid}
                    type="button"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    onClick={() => handleOpenOrCreateChat(profile)}
                    className="w-full text-left p-3 rounded-xl bg-zinc-950/40 border border-zinc-900/60 flex items-center gap-3 transition-all hover:bg-zinc-900 hover:border-amber-400/20 group cursor-pointer"
                  >
                    <div className="h-10 w-10 rounded-xl overflow-hidden bg-zinc-900 relative shrink-0">
                      <img src={profile.photoURL} alt={profile.displayName} className="h-full w-full object-cover" referrerPolicy="no-referrer" />
                      {/* Pulse Status marker beside profile avatar */}
                      <span className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border border-black ${
                        profile.status === 'online' ? 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.95)]' : 'bg-zinc-500'
                      }`} />
                    </div>
                    
                    <div className="flex-1 min-w-0 font-sans">
                      <span className="text-xs font-bold text-zinc-200 group-hover:text-white transition-colors block truncate leading-4">
                        {profile.displayName}
                      </span>
                      <span className="text-[10px] text-zinc-500 font-mono block leading-3 mt-0.5 truncate">
                        @{profile.username}
                      </span>
                    </div>

                    <div className="p-2 bg-zinc-900 group-hover:bg-amber-400 group-hover:text-black text-zinc-400 rounded-lg transition-all border border-zinc-850">
                      <Send className="h-3 w-3 shrink-0" />
                    </div>
                  </motion.button>
                ))
              ) : (
                <div className="flex flex-col items-center justify-center py-16 text-center text-zinc-600 border border-zinc-900/50 rounded-2xl bg-zinc-950/20 p-6">
                  <div className="p-4 bg-zinc-900 border border-zinc-800 rounded-2xl mb-4 text-zinc-700">
                    <Users className="h-6 w-6 text-amber-500/40" />
                  </div>
                  <h4 className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 mb-1 leading-5">Establish Handshakes First</h4>
                  <p className="text-xs text-zinc-500 max-w-[200px] leading-relaxed mx-auto font-sans">
                    Use the searching tool at the top of the pane to locate a handle and initiate a secure chat or send a premium relationship hook.
                  </p>
                </div>
              )}
            </div>
          ) : (
            /* ================= Tab 1: Live Chat session summaries ================= */
            <div className="space-y-1.5 py-1">
              {chatSessions.length > 0 ? (
                chatSessions.map(({ chat, recipientProfile }) => {
                  if (!recipientProfile) return null;
                  const isActive = activeChatId === chat.id;
                  const isTyping = recipientProfile.typingInChatId === chat.id;

                  return (
                    <motion.button
                      key={chat.id}
                      type="button"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      onClick={() => onSelectChat(chat.id)}
                      className={`w-full text-left p-3 rounded-2xl flex items-center gap-3.5 transition-all relative cursor-pointer border ${
                        isActive 
                          ? 'bg-zinc-900 border-amber-500/30 shadow-[0_4px_15px_rgba(245,158,11,0.03)]' 
                          : 'bg-transparent border-transparent hover:bg-zinc-900/40 hover:border-zinc-90%/'
                      }`}
                    >
                      {/* Avatar with dynamic presence & surrounding golden halo on active */}
                      <div className={`h-11 w-11 rounded-xl overflow-hidden bg-zinc-900 shrink-0 relative border ${
                        isActive ? 'border-amber-400/50' : 'border-zinc-850'
                      }`}>
                        <img 
                          src={recipientProfile.photoURL} 
                          alt={recipientProfile.displayName} 
                          className="h-full w-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                        {/* Pulse presence circle right next to user's profile icon */}
                        <span className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border border-black ${
                          recipientProfile.status === 'online' ? 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.95)]' : 'bg-zinc-500'
                        }`} />
                      </div>

                      {/* Info and typing logs */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between mb-0.5">
                          <span className={`text-xs font-bold truncate leading-4 ${
                            isActive ? 'text-white' : 'text-zinc-200'
                          }`}>
                            {recipientProfile.displayName}
                          </span>
                          <span className="text-[9px] font-mono text-zinc-500 select-none shrink-0 pl-2">
                            {formatTime(chat.lastMessageAt?.toDate() || new Date(0))}
                          </span>
                        </div>

                        {isTyping ? (
                          <span className="text-[11px] text-amber-400 font-bold italic flex items-center gap-1 animate-pulse font-mono">
                            typing...
                          </span>
                        ) : (
                          <p className={`text-[11px] truncate leading-4 font-mono ${
                            chat.lastSenderId === currentUserProfile.uid 
                              ? 'text-zinc-500' 
                              : isActive 
                              ? 'text-zinc-200 font-medium' 
                              : 'text-zinc-400'
                          }`}>
                            {chat.lastSenderId === currentUserProfile.uid ? <span className="text-amber-500/50 mr-0.5">You:</span> : ''}
                            {chat.lastMessage}
                          </p>
                        )}
                      </div>
                    </motion.button>
                  );
                })
              ) : (
                <div id="no_conversations" className="flex flex-col items-center justify-center py-20 px-4 text-center">
                  <div className="p-4 bg-zinc-900/60 border border-zinc-800 rounded-3xl mb-4.5">
                    <MessageSquare className="h-6 w-6 text-zinc-500" />
                  </div>
                  <h4 className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 mb-1">NO ACTIVE ENCRYPTIONS</h4>
                  <p className="text-xs text-zinc-500 max-w-[200px] leading-relaxed mx-auto font-sans">
                    Switch to the **Friends** directory or type a unique handle in the search panel above to synchronize channels.
                  </p>
                </div>
              )}
            </div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
