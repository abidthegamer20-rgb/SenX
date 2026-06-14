import { useState, useEffect } from 'react';
import { AnimatePresence } from 'motion/react';
import { onAuthStateChanged } from 'firebase/auth';
import { 
  collection, 
  doc, 
  onSnapshot, 
  query, 
  where, 
  updateDoc, 
  serverTimestamp 
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { UserProfile, Chat, FriendRequest } from './types';
import AuthScreen from './components/AuthScreen';
import ChatList from './components/ChatList';
import ChatWindow from './components/ChatWindow';
import ProfileModal from './components/ProfileModal';
import { MessageSquare, ShieldCheck, Sparkles, Loader } from 'lucide-react';

export default function App() {
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [currentUserProfile, setCurrentUserProfile] = useState<UserProfile | null>(null);
  const [allProfiles, setAllProfiles] = useState<UserProfile[]>([]);
  const [chats, setChats] = useState<Chat[]>([]);
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  // 1. Manage Authentication State Changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      if (!user) {
        setCurrentUserProfile(null);
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, []);

  // 2. Fetch/Subscribe to current logged in User Profile document
  useEffect(() => {
    if (!currentUser) return;

    const userDocPath = `users/${currentUser.uid}`;
    const unsubscribeUserProfile = onSnapshot(doc(db, 'users', currentUser.uid), (snapshot) => {
      if (snapshot.exists()) {
        setCurrentUserProfile({ uid: snapshot.id, ...snapshot.data() } as UserProfile);
      }
      setLoading(false);
    }, (error) => {
      console.error("Failed to sync personal user profile: ", error);
      handleFirestoreError(error, OperationType.GET, userDocPath);
    });

    return () => unsubscribeUserProfile();
  }, [currentUser]);

  // 3. Keep Presence online/offline state updated dynamically in Firestore
  useEffect(() => {
    if (!currentUser || !currentUserProfile) return;

    const updateStatus = async (statusVal: 'online' | 'offline') => {
      try {
        const userRef = doc(db, 'users', currentUser.uid);
        await updateDoc(userRef, {
          status: statusVal,
          lastSeen: serverTimestamp()
        });
      } catch (err) {
        console.error("Failed to update status in presence effect: ", err);
      }
    };

    // Initialize state as 'online' instantly on boot
    updateStatus('online');

    // Attach listeners for tab visibility and unload events
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        updateStatus('online');
      } else {
        updateStatus('offline');
      }
    };

    const handleBeforeUnload = () => {
      updateStatus('offline');
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      updateStatus('offline'); // set as away on logout/cleanup
    };
  }, [currentUser, currentUserProfile]);

  // 4. Listen to ALL registered user profiles on network (for searches and status badges)
  useEffect(() => {
    if (!currentUser || !currentUserProfile) return;

    const unsubscribeAllProfiles = onSnapshot(collection(db, 'users'), (snapshot) => {
      const list: UserProfile[] = [];
      snapshot.forEach((doc) => {
        list.push({ uid: doc.id, ...doc.data() } as UserProfile);
      });
      setAllProfiles(list);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'users');
    });

    return () => unsubscribeAllProfiles();
  }, [currentUser, currentUserProfile]);

  // 5. Listen to secure personal Chat sessions collection paths
  useEffect(() => {
    if (!currentUser || !currentUserProfile) return;

    const chatsQueryPath = 'chats';
    const q = query(
      collection(db, 'chats'),
      where('participantIds', 'array-contains', currentUser.uid)
    );

    const unsubscribeChats = onSnapshot(q, (snapshot) => {
      const list: Chat[] = [];
      snapshot.forEach((doc) => {
        list.push({ id: doc.id, ...doc.data() } as Chat);
      });
      setChats(list);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, chatsQueryPath);
    });

    return () => unsubscribeChats();
  }, [currentUser, currentUserProfile]);

  // 6. Listen to Friend Requests (where current user is sender or receiver)
  useEffect(() => {
    if (!currentUser || !currentUserProfile) return;

    const reqsRef = collection(db, 'friendRequests');
    const qSender = query(reqsRef, where('senderId', '==', currentUser.uid));
    const qReceiver = query(reqsRef, where('receiverId', '==', currentUser.uid));

    let senderRequests: FriendRequest[] = [];
    let receiverRequests: FriendRequest[] = [];

    const handleCombinedUpdate = (sReqs: FriendRequest[], rReqs: FriendRequest[]) => {
      const map = new Map<string, FriendRequest>();
      sReqs.forEach(req => map.set(req.id, req));
      rReqs.forEach(req => map.set(req.id, req));
      setFriendRequests(Array.from(map.values()));
    };

    const unsubscribeSender = onSnapshot(qSender, (snapshot) => {
      const list: FriendRequest[] = [];
      snapshot.forEach((doc) => {
        list.push({ id: doc.id, ...doc.data() } as FriendRequest);
      });
      senderRequests = list;
      handleCombinedUpdate(senderRequests, receiverRequests);
    }, (error) => {
      console.error("Error syncing sender requests: ", error);
      handleFirestoreError(error, OperationType.LIST, 'friendRequests');
    });

    const unsubscribeReceiver = onSnapshot(qReceiver, (snapshot) => {
      const list: FriendRequest[] = [];
      snapshot.forEach((doc) => {
        list.push({ id: doc.id, ...doc.data() } as FriendRequest);
      });
      receiverRequests = list;
      handleCombinedUpdate(senderRequests, receiverRequests);
    }, (error) => {
      console.error("Error syncing receiver requests: ", error);
      handleFirestoreError(error, OperationType.LIST, 'friendRequests');
    });

    return () => {
      unsubscribeSender();
      unsubscribeReceiver();
    };
  }, [currentUser, currentUserProfile]);

  if (loading) {
    return (
      <div id="loader_root" className="min-h-screen bg-black flex flex-col items-center justify-center text-white select-none">
        <Loader className="h-8 w-8 text-zinc-400 animate-spin mb-4" />
        <h4 className="text-xs font-mono tracking-widest text-zinc-500 uppercase">Verifying Network Tokens</h4>
      </div>
    );
  }

  if (!currentUser || !currentUserProfile) {
    return <AuthScreen currentUser={currentUser} />;
  }

  return (
    <div className="h-screen flex bg-black text-white relative font-sans overflow-hidden">
      {/* Sidebar Section */}
      <div 
        id="app_sidebar_panel"
        className={`w-full md:w-80 h-full border-r border-zinc-900 shrink-0 md:flex flex-col select-none ${
          activeChatId ? 'hidden' : 'flex'
        }`}
      >
        <ChatList
          currentUserProfile={currentUserProfile}
          chats={chats}
          allProfiles={allProfiles}
          activeChatId={activeChatId}
          onSelectChat={(chatId) => setActiveChatId(chatId)}
          onOpenProfile={() => setIsProfileOpen(true)}
          friendRequests={friendRequests}
        />
      </div>

      {/* Main Chat/Default placeholder panel */}
      <div 
        id="app_chat_window_panel"
        className={`flex-1 h-full md:flex flex-col relative ${
          !activeChatId ? 'hidden' : 'flex'
        }`}
      >
        {activeChatId ? (
          <ChatWindow
            chatId={activeChatId}
            currentUserProfile={currentUserProfile}
            allProfiles={allProfiles}
            onBack={() => setActiveChatId(null)}
          />
        ) : (
          <div className="hidden md:flex flex-col items-center justify-center bg-black flex-1 relative select-none overflow-hidden cyber-grid">
            {/* Rotating space ring accents */}
            <div className="absolute w-[440px] h-[440px] rounded-full border border-dashed border-amber-400/10 animate-spin" style={{ animationDuration: '40s' }} />
            <div className="absolute w-[360px] h-[360px] rounded-full border border-dashed border-zinc-100/5 animate-spin" style={{ animationDuration: '60s', animationDirection: 'reverse' }} />

            {/* Ambient Background glow nodes */}
            <div className="absolute top-[30%] left-[30%] w-[40%] h-[40%] rounded-full bg-amber-500/5 opacity-40 blur-[130px] animate-pulse" />
            
            <div className="text-center relative z-10 max-w-sm p-8 bg-zinc-950/80 border border-zinc-900 rounded-3xl glow-silver-subtle flex flex-col items-center">
              <div className="p-4 bg-zinc-900/60 border border-zinc-800 rounded-3xl mb-6 shadow-inner relative group">
                <div className="absolute inset-0 bg-amber-500/15 blur-md rounded-3xl opacity-0 group-hover:opacity-100 transition-opacity" />
                <Sparkles className="h-7 w-7 text-amber-400 animate-pulse relative z-10" />
              </div>

              <h2 className="text-xl font-extrabold tracking-widest text-white mb-2 uppercase select-none font-sans">
                <span className="silver-shine-text font-extrabold">Xenon Secured</span>
                <span className="block text-[10px] text-amber-500/80 font-mono tracking-[0.25em] mt-1 font-bold">REAL-TIME WORKSPACE</span>
              </h2>

              <p className="text-zinc-400 text-xs leading-relaxed font-sans font-medium">
                No active session has been verified. Initiate a secure handshake query, or search for external handles above to establish encrypted peer routing channels.
              </p>
            </div>

            <div className="absolute bottom-6 flex items-center gap-2 text-[9px] font-mono tracking-[0.2em] text-zinc-500 select-none uppercase">
              <ShieldCheck className="h-4 w-4 text-amber-500 animate-pulse" />
              <span>AES-256 P2P End Point Protected</span>
            </div>
          </div>
        )}
      </div>

      {/* User Profile Configurations Overlay */}
      <AnimatePresence>
        {isProfileOpen && (
          <ProfileModal
            currentProfile={currentUserProfile}
            onClose={() => setIsProfileOpen(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
