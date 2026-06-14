export interface UserProfile {
  uid: string;
  username: string;
  email: string;
  displayName: string;
  photoURL: string;
  status: 'online' | 'offline';
  lastSeen: any; // Firestore Timestamp
  typingInChatId: string;
}

export interface Chat {
  id: string; // Combined sorted sender/receiver ID
  participantIds: string[];
  lastMessage: string;
  lastMessageAt: any; // Firestore Timestamp
  lastSenderId: string;
}

export interface Message {
  id: string;
  senderId: string;
  text: string;
  createdAt: any; // Firestore Timestamp;
}

export interface FriendRequest {
  id: string; // senderId_receiverId
  senderId: string;
  receiverId: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: any; // Firestore Timestamp
  updatedAt: any; // Firestore Timestamp
}

