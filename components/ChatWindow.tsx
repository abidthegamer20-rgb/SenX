import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  collection, 
  query, 
  orderBy, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  doc, 
  serverTimestamp 
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { UserProfile, Message } from '../types';
import { Send, ArrowLeft, AtSign, Loader, Video, Phone, ShieldCheck, Star } from 'lucide-react';

interface ChatWindowProps {
  chatId: string;
  currentUserProfile: UserProfile;
  allProfiles: UserProfile[];
  onBack: () => void;
}

export default function ChatWindow({
  chatId,
  currentUserProfile,
  allProfiles,
  onBack
}: ChatWindowProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(true);
  const [typingTimer, setTypingTimer] = useState<NodeJS.Timeout | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Retrieve details of the chat recipient
  const recipientProfile = useEffectRecipient(chatId, currentUserProfile.uid, allProfiles);

  function useEffectRecipient(chatId: string, currentUid: string, profiles: UserProfile[]) {
    const parts = chatId.split('_');
    const recipientId = parts.find(id => id !== currentUid) || '';
    return profiles.find(p => p.uid === recipientId);
  }

  // Subscribe to real-time chat messages
  useEffect(() => {
    setLoading(true);
    const messagesPath = `chats/${chatId}/messages`;
    const q = query(
      collection(db, 'chats', chatId, 'messages'),
      orderBy('createdAt', 'asc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const msgs: Message[] = [];
      snapshot.forEach((doc) => {
        msgs.push({
          id: doc.id,
          ...doc.data()
        } as Message);
      });
      setMessages(msgs);
      setLoading(false);
      
      // Smooth scroll to bottom on new message influx
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 50);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, messagesPath);
    });

    return () => unsubscribe();
  }, [chatId]);

  // Smooth scroll to bottom on active message changes
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  // Handle typing state updating to Firestore
  const handleInputChange = (val: string) => {
    setInputText(val);

    // Cancel existing typing threshold timer
    if (typingTimer) clearTimeout(typingTimer);

    // Update state user profile typing status to Firestore
    setMyTypingState(true);

    // Setup 2500ms timeout threshold to flag as idle
    const timer = setTimeout(() => {
      setMyTypingState(false);
    }, 2500);

    setTypingTimer(timer);
  };

  const setMyTypingState = async (isTyping: boolean) => {
    try {
      const userRef = doc(db, 'users', currentUserProfile.uid);
      await updateDoc(userRef, {
        typingInChatId: isTyping ? chatId : ''
      });
    } catch (err) {
      console.error("Failed to update typing status: ", err);
    }
  };

  // Guarantee typing status cleared on swap/unmount
  useEffect(() => {
    return () => {
      if (typingTimer) clearTimeout(typingTimer);
      setMyTypingState(false);
    };
  }, [chatId]);

  // Command message dispatching
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;

    const messageText = inputText.trim();
    setInputText('');

    // Cancel typing triggers
    if (typingTimer) clearTimeout(typingTimer);
    await setMyTypingState(false);

    try {
      // 1. Create subdocument writing inside "chats/{chatId}/messages" path
      await addDoc(collection(db, 'chats', chatId, 'messages'), {
        senderId: currentUserProfile.uid,
        text: messageText,
        createdAt: serverTimestamp()
      });

      // 2. Synchronously update root level chats meta summary
      const chatRef = doc(db, 'chats', chatId);
      await updateDoc(chatRef, {
        lastMessage: messageText,
        lastMessageAt: serverTimestamp(),
        lastSenderId: currentUserProfile.uid
      });

    } catch (err) {
      console.error(err);
      handleFirestoreError(err, OperationType.WRITE, `chats/${chatId}`);
    }
  };

  const formatMessageTime = (ts: any) => {
    if (!ts) return '';
    const date = ts.toDate();
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const isOtherUserTyping = recipientProfile?.typingInChatId === chatId;

  return (
    <div id="active_chat_window" className="h-full flex flex-col bg-black overflow-hidden relative">
      
      {/* Background cyber futuristic aesthetic grids overlay */}
      <div className="absolute inset-0 bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.15)_50%),linear-gradient(90deg,rgba(255,215,0,0.003),transparent,rgba(255,255,255,0.005))] bg-[size:100%_4px,6px_100%] pointer-events-none opacity-40" />

      {/* Header Panel */}
      <div className="p-4 bg-stone-950/60 border-b border-zinc-900/80 flex items-center justify-between shadow-md z-10 backdrop-blur-md">
        
        {/* Delicate golden layout indicator */}
        <div className="absolute bottom-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-amber-400/25 to-transparent" />

        <div className="flex items-center gap-3">
          {/* Back Trigger on Mobile Display */}
          <button
            type="button"
            onClick={onBack}
            className="md:hidden p-2 text-zinc-400 hover:text-white hover:bg-zinc-900 rounded-xl transition-colors cursor-pointer mr-1"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          {recipientProfile ? (
            <div className="flex items-center gap-3">
              <div className="h-10.5 w-10.5 rounded-xl overflow-hidden bg-zinc-900 relative border border-zinc-850">
                <img 
                  src={recipientProfile.photoURL} 
                  alt={recipientProfile.displayName} 
                  className="h-full w-full object-cover"
                  referrerPolicy="no-referrer"
                />
                <span className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-black ${
                  recipientProfile.status === 'online' ? 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.9)] animate-pulse' : 'bg-zinc-500'
                }`} />
              </div>
              
              <div>
                <h4 className="text-xs font-extrabold text-white leading-4 flex items-center gap-1">
                  <span className="silver-shine-text">{recipientProfile.displayName}</span>
                </h4>
                {isOtherUserTyping ? (
                  <span className="text-[10px] text-amber-400 italic block mt-0.5 animate-pulse font-mono">
                    typing telemetry...
                  </span>
                ) : (
                  <span className="text-[10px] font-mono text-zinc-500 flex items-center gap-1 mt-0.5">
                    <AtSign className="h-2.5 w-2.5 text-amber-500/40" />
                    <span className="text-zinc-400">{recipientProfile.username}</span>
                    <span className="mx-0.5">•</span>
                    <span className={recipientProfile.status === 'online' ? 'text-emerald-400 font-semibold' : 'text-zinc-600'}>
                      {recipientProfile.status === 'online' ? 'ONLINE_LINK' : 'OFFLINE'}
                    </span>
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <div className="h-10.5 w-10.5 bg-zinc-90) border border-zinc-850 rounded-xl animate-pulse" />
              <div className="space-y-1">
                <div className="h-3.5 w-24 bg-zinc-900 rounded animate-pulse" />
                <div className="h-2.5 w-32 bg-zinc-900 rounded animate-pulse" />
              </div>
            </div>
          )}
        </div>

        {/* Security / Action icons */}
        <div className="flex items-center gap-2 text-zinc-500">
          <button type="button" className="p-2 hover:text-amber-400 hover:bg-zinc-900/60 rounded-xl transition-all cursor-pointer border border-transparent hover:border-zinc-800">
            <Phone className="h-4 w-4" />
          </button>
          <button type="button" className="p-2 hover:text-amber-500 hover:bg-zinc-900/60 rounded-xl transition-all cursor-pointer border border-transparent hover:border-zinc-800">
            <Video className="h-4 w-4" />
          </button>
          <div className="h-4 w-[1px] bg-zinc-900 mx-1" />
          <div className="text-[9px] uppercase tracking-widest font-bold flex items-center gap-1 bg-zinc-900/60 border border-zinc-850 text-zinc-400 px-3 py-1.5 rounded-lg select-none font-mono glow-silver-subtle">
            <ShieldCheck className="h-3.5 w-3.5 text-amber-400" />
            <span className="hidden sm:inline">AES-256 MATRIX SECURE</span>
          </div>
        </div>
      </div>

      {/* Messages Scrolling Container */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-gradient-to-b from-stone-950 to-black">
        {loading ? (
          <div className="h-full flex items-center justify-center">
            <Loader className="h-6 w-6 text-amber-500 animate-spin" />
          </div>
        ) : messages.length > 0 ? (
          /* Rendered Stream list with Framer animation */
          <div className="space-y-4">
            {messages.map((message) => {
              const isMe = message.senderId === currentUserProfile.uid;
              return (
                <div 
                  key={message.id} 
                  className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}
                >
                  <div className={`max-w-[75%] ${isMe ? 'text-right' : 'text-left'}`}>
                    <div 
                      className={`px-4.5 py-3.5 text-xs leading-5 rounded-2xl ${
                        isMe 
                          ? 'bg-gradient-to-r from-zinc-200 via-neutral-150 to-zinc-350 text-black rounded-tr-sm font-semibold shadow-[0_2px_15px_rgba(255,255,255,0.04)] font-sans' 
                          : 'bg-zinc-905 text-zinc-200 border border-zinc-850 rounded-tl-sm font-mono shadow-[0_2px_10px_rgba(0,0,0,0.4)]'
                      }`}
                    >
                      <p className="whitespace-pre-wrap break-words">{message.text}</p>
                    </div>
                    <span className="text-[8.5px] font-mono text-zinc-550 block mt-1 px-1 tracking-wider">
                      {formatMessageTime(message.createdAt)}
                    </span>
                  </div>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-center text-zinc-650 p-8">
            <div className="p-4 bg-gradient-to-tr from-zinc-950 to-zinc-900 border border-zinc-800 rounded-3xl mb-4 text-center">
              <ShieldCheck className="h-7 w-7 text-amber-400 stroke-[1.5] mx-auto animate-pulse" />
            </div>
            <span className="text-[10px] text-amber-400 font-extrabold uppercase tracking-widest mb-1.5 font-mono">INITIATED SECURE NODAL SESSION</span>
            <p className="text-xs text-zinc-500 max-w-[280px] leading-relaxed">
              No messages have been logged between your nodes in this specific sandbox workspace. Start Typing securely inside the gateway below.
            </p>
          </div>
        )}
      </div>

      {/* Message input sending footer tray */}
      <div className="p-4 bg-black border-t border-zinc-900/80 backdrop-blur-md relative">
        
        {/* Delicate golden accent detail */}
        <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-amber-400/10 to-transparent" />

        <form onSubmit={handleSendMessage} className="flex gap-2.5 max-w-5xl mx-auto">
          <input
            type="text"
            value={inputText}
            onChange={(e) => handleInputChange(e.target.value)}
            placeholder="Secure terminal communication pathway..."
            className="flex-1 bg-zinc-905 border border-zinc-900 focus:border-amber-400/40 text-xs text-white rounded-xl py-3.5 px-4 outline-none placeholder-zinc-600 focus:ring-1 focus:ring-amber-500/15 focus:bg-zinc-950 font-mono"
          />
          <button
            type="submit"
            disabled={!inputText.trim()}
            className="p-3.5 bg-gradient-to-r from-amber-400 to-yellow-300 hover:brightness-110 text-black rounded-xl transition-all duration-200 cursor-pointer disabled:bg-zinc-900 disabled:text-zinc-600 disabled:cursor-not-allowed shrink-0 flex items-center justify-center font-bold"
          >
            <Send className="h-4.5 w-4.5 text-black font-extrabold" />
          </button>
        </form>
      </div>
    </div>
  );
}
