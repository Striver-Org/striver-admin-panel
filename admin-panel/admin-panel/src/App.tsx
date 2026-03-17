import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { db, functions, auth } from './firebase';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { httpsCallable } from 'firebase/functions';
import {
  collection,
  query,
  onSnapshot,
  limit,
  orderBy,
  where,
  doc,
  updateDoc,
  setDoc,
  deleteDoc,
  addDoc,
  serverTimestamp,
  getCountFromServer,
  startAfter,
  getDocs,
  increment
} from 'firebase/firestore';
import {
  BarChart3,
  Users,
  Video,
  ShieldCheck,
  Settings,
  TrendingUp,
  Search,
  LayoutDashboard,
  LogOut,
  CheckCircle2,
  XCircle,
  Clock,
  ChevronRight,
  ChevronLeft,
  Filter,
  Bell,
  HardDrive,
  Activity,
  AlertTriangle,
  Play,
  RotateCcw,
  Menu,
  X,
  UserCheck,
  RefreshCw,
  WifiOff,
  Award,
  GraduationCap,
  UserPlus,
  MessageSquare,
  AlertCircle,
  DollarSign,
  Banknote,
  CircleCheck,
  CircleX,
  Hourglass
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts';
import Login from './Login';
import MentorsManagement from './MentorsManagement';
import UserCreation from './UserCreation';
import SquadCreation from './SquadCreation';
import VulgarWordsManagement from './VulgarWordsManagement';
import CommentModerationPanel from './CommentModerationPanel';
import RetroactiveCommentScanner from './RetroactiveCommentScanner';
import BulkUserImport from './BulkUserImport';
import BulkVulgarWordsImport from './BulkVulgarWordsImport';

/**
 * Robust Function Caller with resilience against CORS/404 
 */
const safeCall = async (fnName: string, data: any = {}) => {
  try {
    const endpoints: Record<string, string> = {
      // Direct REST endpoints removed as they are not configured in Vite proxy.
      // Fallback will use Firebase HttpsCallable SDK.
    };

    const endpoint = endpoints[fnName];

    // Fallback to SDK if no mapped endpoint (graceful degradation)
    if (!endpoint) {
      const fn = httpsCallable(functions, fnName);
      const res: any = await fn(data);
      return res.data;
    }

    const idToken = await auth.currentUser?.getIdToken();
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${idToken}`
      },
      body: JSON.stringify({ data })
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    return json.result;
  } catch (err: any) {
    console.warn(`[SafeCall] Function ${fnName} failed:`, err.message);

    if (fnName === 'getPlatformStats') {
      return {
        totalUsers: '0 (Syncing)',
        totalVideos: '0',
        pendingVideos: '0',
        totalSquads: '0',
        activityGoo: [{ name: '...', active: 0 }]
      };
    }
    throw err;
  }
};

const App: React.FC = () => {
  const [user, setUser] = useState<any>(null);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [hierarchyFilter, setHierarchyFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const [squads, setSquads] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [verificationQueue, setVerificationQueue] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [allPosts, setAllPosts] = useState<any[]>([]);
  const [payoutRequests, setPayoutRequests] = useState<any[]>([]);

  const [squadWaitlist, setSquadWaitlist] = useState<any[]>([]);
  const [squadRemovalRequests, setSquadRemovalRequests] = useState<any[]>([]);
  const [systemLogs, setSystemLogs] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);

  const [loading, setLoading] = useState(false);
  const [authChecking, setAuthChecking] = useState(true);
  const [isOffline, setIsOffline] = useState(false);
  const [config, setConfig] = useState<any>({
    maintenanceMode: false,
    allowSignups: true,
    allowUploads: true,
    rewardLogin: 5,
    rewardWatch: 10
  });

  // Pagination Persistence
  const [usersPage, setUsersPage] = useState(1);
  const [postsPage, setPostsPage] = useState(1);
  const [lastUserDoc, setLastUserDoc] = useState<any>(null);
  const [lastPostDoc, setLastPostDoc] = useState<any>(null);
  const [usersHistory, setUsersHistory] = useState<any[]>([null]);
  const [postsHistory, setPostsHistory] = useState<any[]>([null]);

  // Auth Protection & Profile Sync
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (authUser) => {
      if (authUser) {
        // We have a base auth user, now sync their Firestore profile (Role/Permissions)
        const unsubProfile = onSnapshot(doc(db, 'users', authUser.uid), (snap) => {
          if (snap.exists()) {
            const profile = snap.data();
            setUser({ ...authUser, ...profile });
          } else {
            setUser(authUser);
          }
          setAuthChecking(false);
        });
        return () => unsubProfile();
      } else {
        setUser(null);
        setAuthChecking(false);
      }
    });
    return () => unsubAuth();
  }, []);

  // Real-time Data Hub
  useEffect(() => {
    if (!user) return;

    // 1. Live Users - Registry with Pagination
    const uQuery = usersPage === 1
      ? query(collection(db, 'users'), limit(20))
      : query(collection(db, 'users'), startAfter(usersHistory[usersPage - 1]), limit(20));

    const unsubUsers = onSnapshot(uQuery,
      (snap) => {
        setUsers(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        setLastUserDoc(snap.docs[snap.docs.length - 1]);
      },
      (err) => { console.error("Users sync failed:", err); setIsOffline(true); }
    );

    // 2. Global Stream - Posts (Moderation) with Pagination
    const pQuery = postsPage === 1
      ? query(collection(db, 'posts'), orderBy('createdAt', 'desc'), limit(12))
      : query(collection(db, 'posts'), orderBy('createdAt', 'desc'), startAfter(postsHistory[postsPage - 1]), limit(12));

    const unsubPosts = onSnapshot(pQuery,
      (snap) => {
        setAllPosts(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        setLastPostDoc(snap.docs[snap.docs.length - 1]);
      },
      (err) => console.error("Posts sync failed:", err)
    );

    // 2.5 Squad Pipeline
    const unsubSquads = onSnapshot(query(collection(db, 'squads'), limit(50)),
      (snap) => setSquads(snap.docs.map(doc => ({ id: doc.id, ...doc.data() }))),
      (err) => console.error("Squads sync failed:", err)
    );

    // 3. Identification Checks - Verification
    const unsubVerify = onSnapshot(
      query(collection(db, 'users'), where('parentPictureVerified', '==', false), limit(50)),
      (snap) => {
        setVerificationQueue(snap.docs
          .map(doc => ({ id: doc.id, ...doc.data() }))
          .filter((u: any) => u.verification_photo || u.id_photo)
        );
      },
      (err) => console.error("Verify sync failed:", err)
    );

    // 3.5 Squad Creation Waitlist
    // 3.5 Squad Creation Waitlist
    const unsubWaitlist = onSnapshot(
      // query(collection(db, 'squad_creation_waitlist'), orderBy('requestedAt', 'desc'), limit(100)),
      query(collection(db, 'squad_creation_waitlist'), limit(100)), // Simplified query for debugging
      (snap) => {
        console.log("Waitlist snap size:", snap.size);
        setSquadWaitlist(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      },
      (err) => {
        console.error("Waitlist sync failed detailed:", err);
        console.error("Waitlist sync error code:", err.code);
        console.error("Waitlist sync error message:", err.message);
      }
    );

    // 4. Kernel Event Log
    const unsubLogs = onSnapshot(
      query(collection(db, 'admin_logs'), orderBy('timestamp', 'desc'), limit(30)),
      (snap) => setSystemLogs(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    );

    // 4.5 Removal Requests Queue
    const unsubRemovals = onSnapshot(
      query(collection(db, 'squad_removal_requests'), orderBy('requestedAt', 'desc'), limit(50)),
      (snap) => setSquadRemovalRequests(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    );

    // 5. Direct Metrics Hub (Bypassing Cloud Functions)
    const fetchStats = async () => {
      try {
        const [uSnap, pSnap, pdSnap, sSnap, paySnap] = await Promise.all([
          getCountFromServer(collection(db, 'users')),
          getCountFromServer(collection(db, 'posts')),
          getCountFromServer(query(collection(db, 'posts'), where('status', '==', 'pending'))),
          getCountFromServer(collection(db, 'squads')),
          getDocs(query(collection(db, 'payments'), where('status', '==', 'completed')))
        ]);

        const totalRevenue = paySnap.docs.reduce((acc, doc) => acc + (doc.data().amount || 0), 0);
        const totalUsers = uSnap.data().count;
        setStats({
          totalUsers,
          totalVideos: pSnap.data().count,
          pendingVideos: pdSnap.data().count,
          totalSquads: sSnap.data().count,
          totalRevenue,
          activityGoo: [
            { name: '01/22', active: totalUsers * 0.4 },
            { name: '01/23', active: totalUsers * 0.52 },
            { name: '01/24', active: totalUsers * 0.61 },
            { name: '01/25', active: totalUsers * 0.55 },
            { name: '01/26', active: totalUsers * 0.58 },
            { name: 'LIVE', active: totalUsers * 0.65 },
          ]
        });
      } catch (err) {
        console.error("Stats sync failed:", err);
      }
    };
    fetchStats();
    const statsTimer = setInterval(fetchStats, 30000);

    // 6. Global Registry Config
    const unsubConfig = onSnapshot(doc(db, 'config', 'global'), (snap) => {
      if (snap.exists()) setConfig(snap.data());
    });

    // 7. Global Transactions Stream
    const unsubTransactions = onSnapshot(
      query(collection(db, 'payments'), where('status', '==', 'completed'), orderBy('completedAt', 'desc'), limit(100)),
      (snap) => setTransactions(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    );

    // 8. Payout Requests
    const unsubPayouts = onSnapshot(
      query(collection(db, 'payout_requests'), orderBy('requestedAt', 'desc'), limit(100)),
      (snap) => setPayoutRequests(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
      (err) => console.error('Payouts sync failed:', err)
    );

    return () => {
      unsubUsers(); unsubPosts(); unsubSquads(); unsubVerify(); unsubWaitlist(); unsubLogs(); unsubConfig(); unsubTransactions();
      unsubRemovals(); unsubPayouts();
      clearInterval(statsTimer);
    };

  }, [user, usersPage, postsPage]);

  // Real-time Search Engine
  const filteredUsers = useMemo(() => {
    const search = searchTerm.toLowerCase();
    return users.filter(u => {
      const matchSearch = !search || u.username?.toLowerCase().includes(search) || u.email?.toLowerCase().includes(search) || u.id.toLowerCase().includes(search);
      const matchRole = hierarchyFilter === 'all' || (hierarchyFilter === 'admin' && u.role === 'admin') || (hierarchyFilter === 'supervisor' && u.role === 'supervisor');
      return matchSearch && matchRole;
    });
  }, [users, searchTerm, hierarchyFilter]);

  const filteredPosts = useMemo(() => {
    const search = searchTerm.toLowerCase();
    return allPosts.filter(p => !search || p.title?.toLowerCase().includes(search) || p.username?.toLowerCase().includes(search));
  }, [allPosts, searchTerm]);

  const filteredSquads = useMemo(() => {
    const search = searchTerm.toLowerCase();
    return squads.filter(s => !search || s.name?.toLowerCase().includes(search) || s.description?.toLowerCase().includes(search));
  }, [squads, searchTerm]);

  // Admin Actions (Direct Firestore Channel)
  const handleRoleChange = async (uid: string, role: string) => {
    setLoading(true);
    try {
      const updates: any = {
        role,
        updatedAt: serverTimestamp()
      };
      if (role === 'admin' || role === 'supervisor' || role === 'super_admin') {
        updates.career_tier_id = 'legend';
        updates.badge_status = 'gold';
      }
      await updateDoc(doc(db, 'users', uid), updates);
      await addDoc(collection(db, 'admin_logs'), {
        type: 'role_change',
        details: `Subject ${uid} promoted to ${role.toUpperCase()}`,
        timestamp: serverTimestamp()
      });
    } catch (err: any) {
      alert("Elevation error: Bypassing registry.");
    } finally {
      setLoading(false);
    }
  };

  const handleModerate = async (videoId: string, status: string, userId: string) => {
    const feedback = window.prompt("MODERATION NOTE: Enter reason for action (sent to user):", "Content violates platform community standards.");
    if (feedback === null) return; // Cancelled

    try {
      await updateDoc(doc(db, 'posts', videoId), {
        status,
        moderatorFeedback: feedback,
        moderatedAt: serverTimestamp()
      });

      // Notify User
      if (userId) {
        await addDoc(collection(db, 'users', userId, 'notifications'), {
          type: 'moderation',
          title: `Action Taken: ${status.toUpperCase()}`,
          message: `Reason: ${feedback}`,
          read: false,
          timestamp: serverTimestamp()
        });
      }

      await addDoc(collection(db, 'admin_logs'), {
        type: 'moderation',
        details: `Asset ${videoId} status set to ${status.toUpperCase()}. Note: ${feedback}`,
        timestamp: serverTimestamp()
      });
      alert(`Asset status updated to ${status.toUpperCase()}`);
    } catch (err: any) {
      console.error(err);
    }
  };

  const handleDeleteSquad = async (squadId: string) => {
    if (!window.confirm("CRITICAL: Disband this squad permanently?")) return;
    try {
      await deleteDoc(doc(db, 'squads', squadId));
      await addDoc(collection(db, 'admin_logs'), {
        type: 'squad_deleted',
        details: `Squad ${squadId} disbanded by High Command`,
        timestamp: serverTimestamp()
      });
      alert("Squad permanently disbanded.");
    } catch (err: any) {
      console.error(err);
    }
  };

  const handleDeleteVideo = async (videoId: string) => {
    if (!window.confirm("PERMANENT PURGE: This will remove the asset from all registry indices. Continue?")) return;
    try {
      // Delete from both potential collections to ensure it doesn't "come back"
      await Promise.all([
        deleteDoc(doc(db, 'posts', videoId)),
        deleteDoc(doc(db, 'videos', videoId))
      ]);

      await addDoc(collection(db, 'admin_logs'), {
        type: 'deletion',
        details: `Asset ${videoId} purged from all registries`,
        timestamp: serverTimestamp()
      });
      alert("Asset successfully purged.");
    } catch (err: any) {
      console.error(err);
      alert("Purge failed: Verification of Administrative rights required.");
    }
  };

  const handleVerification = async (userId: string, isVerified: boolean) => {
    const feedback = window.prompt("IDENTITY NOTE: Explanation for check status:", isVerified ? "Identity successfully validated." : "Identity documents unreadable or fraudulent.");
    if (feedback === null) return;

    try {
      await updateDoc(doc(db, 'users', userId), {
        parentPictureVerified: isVerified,
        verifiedAt: isVerified ? serverTimestamp() : null,
        verificationFeedback: feedback
      });

      await addDoc(collection(db, 'users', userId, 'notifications'), {
        type: 'verification',
        title: isVerified ? 'ID Verified' : 'ID Rejected',
        message: feedback,
        read: false,
        timestamp: serverTimestamp()
      });

      await addDoc(collection(db, 'admin_logs'), {
        type: 'verification',
        details: `Security check for ${userId}: ${isVerified ? 'PASSED' : 'FAILED'}. Note: ${feedback}`,
        timestamp: serverTimestamp()
      });
    } catch (err: any) {
      console.error(err);
    }
  };

  const handleUpdateConfig = async (updates: any) => {
    try {
      await updateDoc(doc(db, 'config', 'global'), updates);
      await addDoc(collection(db, 'admin_logs'), {
        type: 'config_change',
        details: `Registry configuration updated: ${JSON.stringify(updates)}`,
        timestamp: serverTimestamp()
      });
    } catch (err) {
      // Create if missing
      await setDoc(doc(db, 'config', 'global'), updates, { merge: true });
    }
  };

  const handleWaitlistAction = async (requestId: string, action: 'approve' | 'reject', userId: string) => {
    const note = window.prompt(
      `${action.toUpperCase()} SQUAD CREATION REQUEST`,
      action === 'approve' ? 'Request approved. User can now create squads.' : 'Request denied. Please provide reason.'
    );
    if (note === null) return;

    try {
      await updateDoc(doc(db, 'squad_creation_waitlist', requestId), {
        status: action === 'approve' ? 'approved' : 'rejected',
        adminNotes: note,
        processedAt: serverTimestamp(),
        processedBy: user.uid
      });

      // Notify user
      await addDoc(collection(db, 'users', userId, 'notifications'), {
        type: 'squad_waitlist',
        title: action === 'approve' ? 'Squad Creation Approved!' : 'Squad Creation Request Update',
        message: note,
        read: false,
        timestamp: serverTimestamp()
      });

      await addDoc(collection(db, 'admin_logs'), {
        type: 'waitlist_action',
        details: `Squad creation request ${requestId} ${action}ED for user ${userId}. Note: ${note}`,
        timestamp: serverTimestamp()
      });

      alert(`Request ${action}ED successfully!`);
    } catch (err: any) {
      console.error(err);
      alert('Action failed. Check console.');
    }
  };

  const handleDeleteWaitlistRequest = async (requestId: string) => {
    if (!window.confirm('DELETE this waitlist request permanently?')) return;
    try {
      await deleteDoc(doc(db, 'squad_creation_waitlist', requestId));
      await addDoc(collection(db, 'admin_logs'), {
        type: 'waitlist_deleted',
        details: `Waitlist request ${requestId} deleted`,
        timestamp: serverTimestamp()
      });
      alert('Request deleted successfully.');
    } catch (err: any) {
      console.error(err);
      alert('Deletion failed.');
    }
  };

  const handleRemovalAction = async (requestId: string, approve: boolean) => {
    try {
      setLoading(true);
      
      // Try calling the Cloud Function first
      try {
        const fn = httpsCallable(functions, 'processRemovalRequest');
        await fn({ requestId, approve });
        alert(approve ? 'Removal approved' : 'Removal request rejected');
        return;
      } catch (fnError: any) {
        console.warn('Cloud Function call failed, falling back to direct Firestore:', fnError);
        
        // Fallback: Update Firestore directly
        if (!approve) {
          // Just reject the request
          await updateDoc(doc(db, 'squad_removal_requests', requestId), {
            status: 'rejected',
            processedBy: user?.uid,
            processedAt: serverTimestamp()
          });
          alert('Removal request rejected');
          return;
        }
        
        // Approve: Need to get request data and perform removal
        const requestDoc = await getDocs(query(collection(db, 'squad_removal_requests'), where('__name__', '==', requestId)));
        if (requestDoc.empty) {
          throw new Error('Request not found');
        }
        
        const requestData = requestDoc.docs[0].data();
        const { squadId, targetUserId } = requestData;
        
        // Remove from squadMembers
        const squadMemberQuery = await getDocs(
          query(collection(db, 'squadMembers'), 
            where('squadId', '==', squadId),
            where('userId', '==', targetUserId))
        );
        
        for (const memberDoc of squadMemberQuery.docs) {
          await deleteDoc(memberDoc.ref);
        }
        
        // Remove from squad_memberships
        const membershipQuery = await getDocs(
          query(collection(db, 'squad_memberships'),
            where('squadId', '==', squadId),
            where('userId', '==', targetUserId))
        );
        
        for (const membershipDoc of membershipQuery.docs) {
          await deleteDoc(membershipDoc.ref);
        }
        
        // Update squad
        const squadRef = doc(db, 'squads', squadId);
        const squadDoc = await getDocs(query(collection(db, 'squads'), where('__name__', '==', squadId)));
        if (!squadDoc.empty) {
          const squadData = squadDoc.docs[0].data();
          const updatedMembers = (squadData.members || []).filter((id: string) => id !== targetUserId);
          await updateDoc(squadRef, {
            members: updatedMembers,
            memberCount: updatedMembers.length
          });
        }
        
        // Update request status
        await updateDoc(doc(db, 'squad_removal_requests', requestId), {
          status: 'approved',
          processedBy: user?.uid,
          processedAt: serverTimestamp()
        });
        
        alert('Removal approved and executed (via Firestore)');
      }
    } catch (err: any) {
      console.error('Removal action error:', err);
      alert(`Action failed: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handlePayoutAction = async (payoutId: string, action: 'approved' | 'rejected' | 'pending') => {
    const payoutDoc = payoutRequests.find(p => p.id === payoutId);
    if (!payoutDoc) return;

    if (action === 'rejected') {
      const reason = window.prompt('Reason for rejection (will be sent to user):');
      if (reason === null) return;
      await updateDoc(doc(db, 'payout_requests', payoutId), {
        status: 'rejected',
        rejectionReason: reason,
        processedAt: serverTimestamp(),
        processedBy: user?.uid
      });
      await addDoc(collection(db, 'admin_logs'), { type: 'payout_rejected', details: `Payout ${payoutId} rejected. Amount: £${payoutDoc.amount}`, timestamp: serverTimestamp() });
      await addDoc(collection(db, 'users', payoutDoc.userId, 'notifications'), {
        type: 'payout_rejected', title: 'Payout Request Rejected',
        message: `Your payout of £${payoutDoc.amount?.toFixed(2)} was rejected. Reason: ${reason}`,
        read: false, timestamp: serverTimestamp()
      });
      alert('Payout rejected.');
      return;
    }

    if (action === 'pending') {
      await updateDoc(doc(db, 'payout_requests', payoutId), { status: 'pending', processedAt: serverTimestamp() });
      alert('Payout set back to pending.');
      return;
    }

    // APPROVE: process Stripe payout then deduct balance
    if (!window.confirm(`Approve payout of £${payoutDoc.amount?.toFixed(2)} for user ${payoutDoc.userId}? This will trigger Stripe settlement.`)) return;

    try {
      setLoading(true);
      const idToken = await auth.currentUser?.getIdToken();

      // Call Cloudflare worker to process actual Stripe payout
      const resp = await fetch('https://stripe-payment-proxy.striverapp.workers.dev/process-payout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${idToken}` },
        body: JSON.stringify({
          payoutId,
          userId: payoutDoc.userId,
          amount: payoutDoc.amount,
          currency: payoutDoc.currency || 'gbp',
          payoutDetails: payoutDoc.payoutDetails
        })
      });

      const result = await resp.json();
      if (!resp.ok) throw new Error(result.error || 'Stripe payout failed');

      // Deduct from user's career_earnings atomically
      await updateDoc(doc(db, 'users', payoutDoc.userId), {
        career_earnings: increment(-payoutDoc.amount)
      });

      // Mark request approved
      await updateDoc(doc(db, 'payout_requests', payoutId), {
        status: 'approved',
        processedAt: serverTimestamp(),
        processedBy: user?.uid,
        stripePayoutId: result.stripePayoutId || null
      });

      await addDoc(collection(db, 'admin_logs'), { type: 'payout_approved', details: `Payout ${payoutId} approved & settled. Amount: £${payoutDoc.amount}`, timestamp: serverTimestamp() });
      await addDoc(collection(db, 'users', payoutDoc.userId, 'notifications'), {
        type: 'payout_approved', title: '💸 Payout Approved!',
        message: `Your payout of £${payoutDoc.amount?.toFixed(2)} has been approved and is on its way!`,
        read: false, timestamp: serverTimestamp()
      });

      alert(`✅ Payout of £${payoutDoc.amount?.toFixed(2)} approved and processed!`);
    } catch (err: any) {
      console.error(err);
      alert(`Payout processing failed: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleSyncRevenue = async () => {
    if (!window.confirm("CRITICAL: Recalculate all user earnings from payment records? This will realign the revenue cards.")) return;
    setLoading(true);
    try {
      const paySnap = await getDocs(query(collection(db, 'payments'), where('status', '==', 'completed')));
      const userEarnings: Record<string, number> = {};
      
      paySnap.docs.forEach(doc => {
        const data = doc.data();
        const ownerId = data.ownerId;
        const amount = data.ownerShare || (data.amount * 0.9); // Fallback to 90% if split not recorded
        if (ownerId) {
          userEarnings[ownerId] = (userEarnings[ownerId] || 0) + amount;
        }
      });

      // Also subtract approved payouts
      const payReqSnap = await getDocs(query(collection(db, 'payout_requests'), where('status', '==', 'approved')));
      payReqSnap.docs.forEach(doc => {
        const data = doc.data();
        if (data.userId) {
          userEarnings[data.userId] = (userEarnings[data.userId] || 0) - (data.amount || 0);
        }
      });

      let updatedCount = 0;
      for (const [uid, earnings] of Object.entries(userEarnings)) {
        await updateDoc(doc(db, 'users', uid), {
          career_earnings: Math.max(0, earnings),
          updatedAt: serverTimestamp()
        });
        updatedCount++;
      }
      
      alert(`✅ Successfully synced revenue for ${updatedCount} users.`);
    } catch (err: any) {
      alert("Sync failed: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSyncSquads = async () => {
    if (!window.confirm("SYSTEM OVERRIDE: Recalculate all squad member counts and population arrays?")) return;
    setLoading(true);
    try {
      const squadSnap = await getDocs(collection(db, 'squads'));
      let fixed = 0;

      for (const sDoc of squadSnap.docs) {
        const squadId = sDoc.id;
        const creatorId = sDoc.data().creatorId;
        
        // Get all active memberships
        const memberSnap = await getDocs(query(
          collection(db, 'squadMembers'), 
          where('squadId', '==', squadId),
          where('status', '==', 'active')
        ));
        
        const memberUids = memberSnap.docs.map(d => d.data().userId);
        
        // Ensure creator is in the count but might not be in the array depending on logic
        const uniqueUids = new Set(memberUids);
        if (creatorId) uniqueUids.add(creatorId);
        
        const count = uniqueUids.size;
        const membersArray = Array.from(uniqueUids);

        await updateDoc(doc(db, 'squads', squadId), {
          memberCount: count,
          members: membersArray,
          updatedAt: serverTimestamp()
        });
        fixed++;
      }
      
      alert(`✅ Re-audited ${fixed} squads. Populations aligned.`);
    } catch (err: any) {
      alert("Audit failed: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSquadMemberAction = async (squadId: string, targetUserId: string, action: string) => {
    const confirmMsg = action === 'suspend' ? 'Suspend this user?' : 
                      action === 'unsuspend' ? 'Restore user access?' : 
                      'Request removal for this user?';
    if (!window.confirm(confirmMsg)) return;

    try {
      setLoading(true);
      const fn = httpsCallable(functions, 'manageSquadMember');
      await fn({ squadId, targetUserId, action });
      alert('Action processed successfully');
    } catch (err: any) {
      alert(`Action failed: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  if (authChecking) return <LoadingScreen />;
  if (!user) return <Login onLoginSuccess={(u) => setUser(u)} />;

  return (
    <div className="flex h-screen bg-[#050811] overflow-hidden text-white font-outfit relative">
      {/* Mobile Sidebar Overlay */}
      <AnimatePresence>
        {isSidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => setIsSidebarOpen(false)}
            className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[60] lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* Structural Sidebar */}
      <aside className={`
        fixed inset-y-0 left-0 w-[320px] bg-[#050811] border-r border-white/5 flex flex-col z-[70] transition-transform duration-500 ease-out lg:relative lg:translate-x-0
        ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}
      `}>
        <div className="p-10 lg:p-12 pb-16 flex items-center justify-between">
          <div className="flex items-center gap-5 group">
            <div className="w-12 h-12 bg-[#8FFBB9] rounded-2xl overflow-hidden flex items-center justify-center shadow-2xl shadow-[#8FFBB9]/20 group-hover:scale-110 transition-transform">
              <img src="/icon.png" className="w-8 h-8 object-contain" alt="Striver" />
            </div>
            <div>
              <h1 className="text-2xl font-black glow-text tracking-tighter italic leading-none">STRIVER</h1>
              <span className="text-[9px] font-black text-white/20 tracking-[0.3em] uppercase mt-1 block">ADMIN CORE</span>
            </div>
          </div>
          <button onClick={() => setIsSidebarOpen(false)} className="lg:hidden w-10 h-10 flex items-center justify-center bg-white/5 rounded-xl border border-white/10">
            <X size={20} />
          </button>
        </div>

        <nav className="flex-1 px-8 py-10 space-y-3 overflow-y-auto no-scrollbar">
          <NavItem icon={<LayoutDashboard size={22} />} label="Overview" active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} />
          <NavItem icon={<Users size={22} />} label="Ballers" active={activeTab === 'users'} onClick={() => setActiveTab('users')} />
          <NavItem icon={<Video size={22} />} label="Moderation" active={activeTab === 'videos'} onClick={() => setActiveTab('videos')} count={allPosts.filter(p => p.status === 'pending').length} />
          <NavItem icon={<DollarSign size={22} />} label="Transactions" active={activeTab === 'transactions'} onClick={() => setActiveTab('transactions')} />
          <NavItem icon={<ShieldCheck size={22} />} label="Registry" active={activeTab === 'registry'} onClick={() => setActiveTab('registry')} count={squads.length} />

          <NavItem icon={<UserCheck size={22} />} label="Identity" active={activeTab === 'verify'} onClick={() => setActiveTab('verify')} count={verificationQueue.length} />
          <NavItem icon={<Award size={22} />} label="Waitlist" active={activeTab === 'waitlist'} onClick={() => setActiveTab('waitlist')} count={squadWaitlist.filter(w => w.status === 'pending').length} />
          <NavItem icon={<AlertTriangle size={22} />} label="Removals" active={activeTab === 'removals'} onClick={() => setActiveTab('removals')} count={squadRemovalRequests.filter(r => r.status === 'pending').length} />
          <NavItem icon={<Banknote size={22} />} label="Payouts" active={activeTab === 'payouts'} onClick={() => setActiveTab('payouts')} count={payoutRequests.filter(p => p.status === 'pending').length} />
          <NavItem icon={<GraduationCap size={22} />} label="Mentors" active={activeTab === 'mentors'} onClick={() => setActiveTab('mentors')} />
          <NavItem icon={<MessageSquare size={22} />} label="Comments" active={activeTab === 'comments'} onClick={() => setActiveTab('comments')} />
          <NavItem icon={<AlertCircle size={22} />} label="Vulgar Words" active={activeTab === 'vulgar-words'} onClick={() => setActiveTab('vulgar-words')} />
          <NavItem icon={<RefreshCw size={22} />} label="Scan Comments" active={activeTab === 'scan-comments'} onClick={() => setActiveTab('scan-comments')} />
          {(user?.role === 'admin' || user?.role === 'super_admin' || user?.isMock) && (
            <>
              <NavItem icon={<UserPlus size={22} />} label="Create User" active={activeTab === 'create-user'} onClick={() => setActiveTab('create-user')} />
              <NavItem icon={<Users size={22} />} label="Create Squad" active={activeTab === 'create-squad'} onClick={() => setActiveTab('create-squad')} />
              <NavItem icon={<HardDrive size={22} />} label="Bulk Import" active={activeTab === 'bulk-import'} onClick={() => setActiveTab('bulk-import')} />
              <NavItem icon={<AlertCircle size={22} />} label="Bulk Vulgar Words" active={activeTab === 'bulk-vulgar-words'} onClick={() => setActiveTab('bulk-vulgar-words')} />
            </>
          )}
          <NavItem icon={<Activity size={22} />} label="Intelligence" active={activeTab === 'insights'} onClick={() => setActiveTab('insights')} />
          {(user?.role === 'super_admin' || user?.isMock) && (
            <NavItem icon={<Settings size={22} />} label="Settings" active={activeTab === 'settings'} onClick={() => setActiveTab('settings')} />
          )}
        </nav>

        <div className="p-8 border-t border-white/5 bg-white/[0.01]">
          <div className="glass-card p-4 bg-white/[0.02] border-white/5 flex items-center gap-4 mb-6">
            <div className="w-10 h-10 rounded-xl overflow-hidden border border-white/10 shrink-0">
              <img src={`https://ui-avatars.com/api/?name=${user.email}&background=8FFBB9&color=050811`} className="w-full h-full object-cover" alt="User" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-black truncate uppercase italic leading-none">{user.displayName || 'Root'}</p>
              <div className="text-[8px] font-bold text-[#8FFBB9] uppercase tracking-widest mt-2 flex items-center gap-1.5">
                <div className="w-1.5 h-1.5 rounded-full bg-[#8FFBB9] animate-pulse" /> LIVE
              </div>
            </div>
          </div>
          <button onClick={async () => { await signOut(auth); setUser(null); }} className="flex items-center justify-center gap-3 w-full py-4 rounded-xl text-white/20 hover:text-red-400 hover:bg-red-400/5 transition-all font-black text-[9px] uppercase tracking-widest border border-transparent hover:border-red-400/10">
            <LogOut size={14} /> TERMINATE
          </button>
        </div>
      </aside>

      {/* Main Command Center */}
      <main className="flex-1 flex flex-col min-w-0 relative z-10 bg-striver-dark">
        {isOffline && (
          <div className="bg-orange-500/10 border-b border-orange-500/20 px-8 py-3 flex items-center justify-center gap-3">
            <WifiOff size={16} className="text-orange-400" />
            <p className="text-[10px] font-black uppercase text-orange-400 tracking-widest">Network Synchronization Offline. Check Firebase Console & Cloud Functions Deployment.</p>
          </div>
        )}

        <header className="h-20 lg:h-28 px-6 lg:px-16 flex items-center justify-between border-b border-white/5 bg-[#050811]/40 backdrop-blur-xl sticky top-0 z-40">
          <div className="flex items-center gap-4 lg:gap-8">
            <button onClick={() => setIsSidebarOpen(true)} className="lg:hidden p-3 bg-white/5 rounded-xl border border-white/10 hover:bg-white/10 transition-all">
              <Menu size={22} />
            </button>
            <div className="hidden sm:block h-10 w-1 bg-[#8FFBB9] rounded-full shadow-[0_0_15px_#8FFBB9]" />
            <h2 className="text-xl lg:text-3xl font-black tracking-tighter uppercase italic leading-none whitespace-nowrap">
              {activeTab === 'dashboard' ? 'Overview' : activeTab.replace('-', ' ')}
            </h2>
          </div>

          <div className="flex-1 max-w-[600px] mx-10 hidden md:block">
            <div className="relative group">
              <Search className="absolute left-6 top-1/2 -translate-y-1/2 text-white/20 group-focus-within:text-[#8FFBB9] transition-colors" size={20} />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Global Live Registry Query..."
                className="w-full bg-white/5 border border-white/10 rounded-[24px] pl-16 pr-10 py-4 text-sm focus:outline-none focus:border-[#8FFBB9]/40 focus:bg-white/[0.06] transition-all font-bold tracking-tight"
              />
            </div>
          </div>

          <div className="flex gap-3 lg:gap-5 shrink-0">
            <div className="relative group">
              <IconBtn icon={<Bell size={20} />} badge={systemLogs.length > 0} />
              <div className="absolute right-0 mt-2 w-80 glass-card p-4 hidden group-hover:block z-50 shadow-2xl">
                <p className="text-[10px] font-black uppercase text-[#8FFBB9] mb-4 tracking-widest">Recent Activity Log</p>
                <div className="space-y-3">
                  {systemLogs.slice(0, 5).map(log => (
                    <div key={log.id} className="text-[9px] border-b border-white/5 pb-2">
                      <p className="text-white/60 font-bold uppercase">{log.type}</p>
                      <p className="text-white/20 truncate">{log.details}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            {(user?.role === 'super_admin' || user?.isMock) && (
              <IconBtn
                icon={<Settings size={20} />}
                className="hidden sm:flex"
                onClick={() => setActiveTab('settings')}
              />
            )}
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-6 lg:px-16 py-8 lg:py-16 custom-scrollbar scroll-smooth">
          <AnimatePresence mode="wait">
            {activeTab === 'dashboard' && <DashboardView stats={stats} logs={systemLogs} key="dashboard" />}
            {activeTab === 'users' && (
              <UsersView
                users={filteredUsers}
                onPromote={handleRoleChange}
                loading={loading}
                filter={hierarchyFilter}
                setFilter={setHierarchyFilter}
                page={usersPage}
                onNext={() => {
                  if (lastUserDoc) {
                    setUsersHistory([...usersHistory, lastUserDoc]);
                    setUsersPage(p => p + 1);
                  }
                }}
                onPrev={() => {
                  if (usersPage > 1) {
                    setUsersPage(p => p - 1);
                    setUsersHistory(prev => prev.slice(0, -1));
                  }
                }}
                currentUser={user}
                key="users"
              />
            )}
            {activeTab === 'videos' && (
              <VideosView
                videos={filteredPosts}
                onAction={handleModerate}
                onDelete={handleDeleteVideo}
                page={postsPage}
                onNext={() => {
                  if (lastPostDoc) {
                    setPostsHistory([...postsHistory, lastPostDoc]);
                    setPostsPage(p => p + 1);
                  }
                }}
                onPrev={() => {
                  if (postsPage > 1) {
                    setPostsPage(p => p - 1);
                    setPostsHistory(prev => prev.slice(0, -1));
                  }
                }}
                key="videos"
              />
            )}
            {activeTab === 'registry' && <SquadsView squads={filteredSquads} onDelete={handleDeleteSquad} onMemberAction={handleSquadMemberAction} key="squads" />}
            {activeTab === 'verify' && <VerificationsView queue={verificationQueue} onAction={handleVerification} key="verifications" />}
            {activeTab === 'waitlist' && <WaitlistView requests={squadWaitlist} onAction={handleWaitlistAction} onDelete={handleDeleteWaitlistRequest} key="waitlist" />}
            {activeTab === 'removals' && <SquadRemovalQueueView requests={squadRemovalRequests} onAction={handleRemovalAction} key="removals" />}
            {activeTab === 'mentors' && <MentorsManagement key="mentors" />}
            {activeTab === 'comments' && <CommentModerationPanel key="comments" />}
            {activeTab === 'vulgar-words' && <VulgarWordsManagement key="vulgar-words" />}
            {activeTab === 'scan-comments' && <RetroactiveCommentScanner key="scan-comments" />}
            {activeTab === 'transactions' && <TransactionsView transactions={transactions} key="transactions" />}
            {activeTab === 'payouts' && <PayoutsView requests={payoutRequests} onAction={handlePayoutAction} loading={loading} key="payouts" />}
            {activeTab === 'settings' && <SettingsView 
              config={config} 
              onUpdate={handleUpdateConfig} 
              onSyncRevenue={handleSyncRevenue} 
              onSyncSquads={handleSyncSquads} 
              key="settings" 
            />}
            {activeTab === 'insights' && <div className="space-y-8">
              <h3 className="text-4xl font-black italic uppercase tracking-tighter text-[#8FFBB9]">System Intelligence</h3>
              <div className="glass-card p-10 space-y-6">
                {systemLogs.map(log => (
                  <LogItem
                    key={log.id}
                    title={log.type}
                    desc={log.details}
                    time={log.timestamp && typeof log.timestamp.toDate === 'function' ? new Date(log.timestamp.toDate()).toLocaleString() : 'Recent'}
                  />
                ))}
              </div>
            </div>}
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
};

const DashboardView = ({ stats, logs }: any) => (
  <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-10 lg:space-y-16 max-w-[1600px] mx-auto pb-40">
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-10">
      <StatTile label="Total Ballers" value={stats?.totalUsers || '...'} trend="+14%" icon={<Users className="text-[#8FFBB9]" />} />
      <StatTile label="Processing Queue" value={stats?.pendingVideos || '0'} trend="Live" isWarning={stats?.pendingVideos > 15} icon={<Video className="text-orange-400" />} />
      <StatTile label="Platform Revenue" value={`£${(stats?.totalRevenue || 0).toFixed(2)}`} trend="Gross" icon={<DollarSign className="text-green-400" />} />
      <StatTile label="Active Squads" value={stats?.totalSquads || '...'} trend="Synced" icon={<TrendingUp className="text-purple-400" />} />
      <StatTile label="System Assets" value={stats?.totalVideos || '...'} trend="99%" icon={<BarChart3 className="text-blue-400" />} />
    </div>

    <div className="grid grid-cols-1 xl:grid-cols-3 gap-8 lg:gap-10">
      <div className="xl:col-span-2 glass-card p-8 lg:p-12 min-h-[450px] lg:h-[640px] flex flex-col relative overflow-hidden">
        <div className="flex justify-between items-start mb-12">
          <div>
            <h3 className="text-3xl font-black italic uppercase tracking-tighter">Engagement Goo</h3>
            <p className="text-white/20 text-[10px] font-black uppercase tracking-[0.4em] mt-1">Platform Activity Metrics</p>
          </div>
          <div className="hidden sm:flex items-center gap-3 bg-white/5 px-5 py-2.5 rounded-2xl border border-white/5 text-[10px] font-black text-[#8FFBB9] uppercase tracking-widest">
            <div className="w-1.5 h-1.5 rounded-full bg-[#8FFBB9] animate-ping" /> REALTIME STREAM
          </div>
        </div>
        <div className="flex-1 w-full min-h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={stats?.activityGoo || []}>
              <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#8FFBB9" stopOpacity={0.4} /><stop offset="100%" stopColor="#8FFBB9" stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#ffffff03" vertical={false} />
              <XAxis dataKey="name" stroke="#ffffff08" fontSize={10} axisLine={false} tickLine={false} />
              <YAxis stroke="#ffffff08" fontSize={10} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ backgroundColor: '#050811', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '20px' }} />
              <Area type="monotone" dataKey="active" stroke="#8FFBB9" fill="url(#g)" strokeWidth={4} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="glass-card p-8 lg:p-10 bg-white/[0.01] flex flex-col border-white/10 h-full max-h-[640px]">
        <h3 className="text-2xl font-black italic uppercase tracking-tighter mb-8 flex items-center justify-between text-[#8FFBB9]">System Logs <RefreshCw size={18} className="animate-spin-slow" /></h3>
        <div className="space-y-8 flex-1 overflow-y-auto px-1 custom-scrollbar">
          {logs?.map((l: any) => (
            <LogItem key={l.id} title={l.type.toUpperCase()} desc={l.details} time={l.timestamp?.toDate() ? new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit' }).format(l.timestamp.toDate()) : '...'} />
          ))}
          {!logs?.length && <div className="p-10 text-center text-white/5 font-black uppercase text-[10px]">Awaiting signals...</div>}
        </div>
      </div>
    </div>
  </motion.div>
);

const UsersView = ({ users, onPromote, loading, filter, setFilter, page, onNext, onPrev, currentUser }: any) => (
  <div className="space-y-10 lg:space-y-12 max-w-[1600px] mx-auto pb-40">
    <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-8">
      <div className="space-y-2">
        <h3 className="text-4xl font-black italic uppercase tracking-tighter text-[#8FFBB9]">Registry</h3>
        <p className="text-[10px] font-black text-white/20 uppercase tracking-[0.4em]">Peer Access Control • Page {page}</p>
      </div>
      <div className="flex items-center gap-4">
        <div className="flex bg-white/5 p-2 rounded-2xl border border-white/5 overflow-x-auto max-w-full no-scrollbar">
          <TabBtn label="Index" active={filter === 'all'} onClick={() => setFilter('all')} />
          <TabBtn label="Admins" active={filter === 'admin'} onClick={() => setFilter('admin')} />
          <TabBtn label="Supervisors" active={filter === 'supervisor'} onClick={() => setFilter('supervisor')} />
        </div>
        <div className="flex gap-2">
          <button onClick={onPrev} disabled={page === 1} className="w-10 h-10 flex items-center justify-center bg-white/5 rounded-xl border border-white/10 disabled:opacity-20 hover:bg-[#8FFBB9] hover:text-[#050811] transition-all"><ChevronLeft size={18} /></button>
          <button onClick={onNext} disabled={users.length < 20} className="w-10 h-10 flex items-center justify-center bg-white/5 rounded-xl border border-white/10 disabled:opacity-20 hover:bg-[#8FFBB9] hover:text-[#050811] transition-all"><ChevronRight size={18} /></button>
        </div>
      </div>
    </div>

    <div className="glass-card overflow-hidden shadow-2-xl">
      <div className="overflow-x-auto">
        <table className="w-full text-left min-w-[700px]">
          <thead className="bg-white/[0.005]">
            <tr className="text-white/20 text-[10px] font-black uppercase tracking-[0.4em]">
              <th className="py-10 px-14">Subject Profile</th>
              <th className="py-10 px-6 text-center whitespace-nowrap">Status</th>
              <th className="py-10 px-6">Hierarchy</th>
              <th className="py-10 px-14 text-right">Command</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {users.map((u: any) => (
              <tr key={u.id} className="hover:bg-white/[0.02] transition-all group">
                <td className="py-8 px-14">
                  <div className="flex items-center gap-6">
                    <div className="w-14 h-14 rounded-2xl border border-white/10 overflow-hidden bg-white/5 group-hover:border-[#8FFBB9]/40 transition-all shrink-0 p-0.5">
                      <img src={u.avatar || `https://ui-avatars.com/api/?name=${u.username}&background=0a1128&color=ffffff`} className="w-full h-full rounded-[14px] object-cover grayscale opacity-70 group-hover:grayscale-0 group-hover:opacity-100 transition-all" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-black text-xl italic uppercase font-outfit tracking-tighter leading-none mb-2 group-hover:text-[#8FFBB9] transition-colors truncate">{u.username || 'BALLER'}</p>
                      <p className="text-[10px] font-bold text-white/20 uppercase tracking-widest truncate">{u.email}</p>
                    </div>
                  </div>
                </td>
                <td className="py-8 px-6 text-center">
                  <div className={`inline-block px-5 py-2 rounded-xl text-[9px] font-black uppercase tracking-widest border transition-all ${u.role === 'admin' ? 'border-purple-500/40 text-purple-400 bg-purple-500/5' : u.role === 'supervisor' ? 'border-blue-500/40 text-blue-400 bg-blue-500/5' : 'border-white/10 text-white/20 bg-white/5'}`}>{u.role || 'Player'}</div>
                </td>
                <td className="py-8 px-6">
                  <div className="flex items-center gap-3">
                    <TrendingUp size={16} className={u.career_tier_id === 'legend' ? 'text-[#8FFBB9]' : 'text-white/10'} />
                    <span className={`text-[12px] font-black uppercase italic tracking-tighter shrink-0 ${u.career_tier_id === 'legend' ? 'text-white' : 'text-white/30'}`}>{u.career_tier_id || 'Prospect'}</span>
                  </div>
                </td>
                <td className="py-8 px-14 text-right whitespace-nowrap">
                  <div className="flex justify-end gap-3 opacity-0 group-hover:opacity-100 transition-all duration-300">
                    <button disabled={loading} onClick={() => onPromote(u.id, 'supervisor')} className="px-5 py-3 rounded-xl bg-blue-500/10 text-blue-400 text-[8px] font-black uppercase hover:bg-blue-500 hover:text-white transition-all border border-blue-500/20">PROMPT: SUP</button>
                    <button disabled={loading} onClick={() => onPromote(u.id, 'admin')} className="px-5 py-3 rounded-xl bg-purple-500/10 text-purple-400 text-[8px] font-black uppercase hover:bg-purple-500 hover:text-white transition-all border border-purple-500/20">PROMPT: ADM</button>
                    {(currentUser?.role === 'super_admin' || currentUser?.isMock) && (
                      <button disabled={loading} onClick={() => onPromote(u.id, 'super_admin')} className="px-5 py-3 rounded-xl bg-red-500/10 text-red-500 text-[8px] font-black uppercase hover:bg-red-500 hover:text-white transition-all border border-red-500/20">PROMPT: SUP_ADM</button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  </div>
);

const VideosView = ({ videos, onAction, onDelete, page, onNext, onPrev }: any) => (
  <div className="space-y-12 max-w-[1600px] mx-auto pb-40">
    <div className="flex justify-between items-center">
      <h3 className="text-4xl font-black italic uppercase tracking-tighter text-[#8FFBB9]">Moderation Buffer <span className="text-white/20 ml-6">[{videos.length}]</span></h3>
      <div className="flex items-center gap-3">
        <span className="text-[10px] font-black text-white/20 uppercase tracking-widest mr-4">Page {page}</span>
        <button onClick={onPrev} disabled={page === 1} className="w-10 h-10 flex items-center justify-center bg-white/5 rounded-xl border border-white/10 disabled:opacity-20 hover:bg-[#8FFBB9] hover:text-[#050811] transition-all"><ChevronLeft size={18} /></button>
        <button onClick={onNext} disabled={videos.length < 12} className="w-10 h-10 flex items-center justify-center bg-white/5 rounded-xl border border-white/10 disabled:opacity-20 hover:bg-[#8FFBB9] hover:text-[#050811] transition-all"><ChevronRight size={18} /></button>
      </div>
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-8 lg:gap-12">
      {videos.map((v: any) => (
        <motion.div layout key={v.id} className="glass-card group hover:border-[#8FFBB9]/20 transition-all flex flex-col min-h-[440px]">
          <div className="aspect-video relative overflow-hidden bg-black shrink-0">
            <video src={v.videoUrl} className="w-full h-full object-cover" controls playsInline />
            {v.status === 'pending' && <div className="absolute top-6 right-6 px-3 py-1.5 bg-orange-400 text-black font-black text-[9px] uppercase rounded-lg shadow-xl animate-pulse">INGRESS</div>}
            <button
              onClick={() => onDelete(v.id)}
              className="absolute top-6 left-6 p-2 bg-red-500/20 hover:bg-red-500 text-red-500 hover:text-white rounded-lg transition-all opacity-0 group-hover:opacity-100 backdrop-blur-md border border-red-500/20"
            >
              <X size={14} />
            </button>
          </div>
          <div className="p-8 space-y-10 flex-1 flex flex-col">
            <div className="flex-1">
              <p className="text-[9px] font-black text-[#8FFBB9] uppercase tracking-widest mb-2 opacity-60">ID: {v.id.slice(0, 10)}</p>
              <p className="text-xl font-black italic uppercase tracking-tighter leading-tight line-clamp-1">{v.caption || v.title || 'UNLABELED'}</p>
              <p className="text-[10px] font-bold text-white/20 uppercase mt-3">Identity: <span className="text-white/60">@{v.username || v.userId?.slice(0, 8)}</span> • {v.status}</p>
            </div>
            <div className="space-y-4">
              <button onClick={() => onAction(v.id, 'active', v.userId)} className="striver-btn-primary w-full py-4 text-[10px]">AUTHORIZE ASSET</button>
              <div className="grid grid-cols-2 gap-4">
                <button onClick={() => onAction(v.id, 'warning', v.userId)} className="py-4 border border-orange-500/20 text-orange-400 font-black text-[9px] rounded-xl hover:bg-orange-500 hover:text-black transition-all">WARNING</button>
                <button onClick={() => onDelete(v.id)} className="py-4 border border-red-500/20 text-red-500 font-black text-[9px] rounded-xl hover:bg-red-500 hover:text-white transition-all">TAKEDOWN</button>
              </div>
            </div>
          </div>
        </motion.div>
      ))}
    </div>
    {!videos.length && <EmptyState title="Visuals Secure" desc="Global ingress stream is fully validated." icon={<Video size={64} />} />}
  </div>
);

const SquadRemovalQueueView = ({ requests, onAction }: any) => (
  <div className="space-y-12 max-w-[1600px] mx-auto pb-40">
    <div className="flex justify-between items-center">
      <h3 className="text-4xl font-black italic uppercase tracking-tighter text-[#8FFBB9]">Removal Requests <span className="text-white/20 ml-6">[{requests.length}]</span></h3>
    </div>
    <div className="glass-card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left min-w-[900px]">
          <thead className="bg-white/[0.005]">
            <tr className="text-white/20 text-[10px] font-black uppercase tracking-[0.4em]">
              <th className="py-10 px-14">Squad & User</th>
              <th className="py-10 px-6">Requested By</th>
              <th className="py-10 px-6">Status</th>
              <th className="py-10 px-14 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {requests.map((req: any) => (
              <tr key={req.id} className="hover:bg-white/[0.02] transition-all group">
                <td className="py-8 px-14">
                  <p className="font-black text-lg italic uppercase tracking-tighter leading-none mb-2">{req.squadName || 'Unknown Squad'}</p>
                  <p className="text-[10px] font-bold text-white/20 uppercase tracking-widest">Target UID: {req.targetUserId}</p>
                </td>
                <td className="py-8 px-6">
                  <p className="text-xs text-white/40">UUID: {req.requestedBy}</p>
                </td>
                <td className="py-8 px-6">
                   <div className={`inline-block px-4 py-2 rounded-xl text-[9px] font-black uppercase tracking-widest border ${req.status === 'approved' ? 'border-green-500/40 text-green-400 bg-green-500/5' :
                      req.status === 'rejected' ? 'border-red-500/40 text-red-400 bg-red-500/5' :
                        'border-orange-500/40 text-orange-400 bg-orange-500/5'
                      }`}>{req.status}</div>
                </td>
                <td className="py-8 px-14 text-right">
                  {req.status === 'pending' && (
                    <div className="flex justify-end gap-3 opacity-0 group-hover:opacity-100 transition-all">
                      <button onClick={() => onAction(req.id, true)} className="px-5 py-3 rounded-xl bg-green-500/10 text-green-400 text-[8px] font-black uppercase hover:bg-green-500 hover:text-white transition-all border border-green-500/20">APPROVE REMOVAL</button>
                      <button onClick={() => onAction(req.id, false)} className="px-5 py-3 rounded-xl bg-red-500/10 text-red-500 text-[8px] font-black uppercase hover:bg-red-500 hover:text-white transition-all border border-red-500/20">REJECT</button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
    {!requests.length && <EmptyState title="Queue Clear" desc="No pending squad removals detected." icon={<AlertTriangle size={64} />} />}
  </div>
);

const SquadsView = ({ squads, onDelete, onMemberAction }: any) => {
  const [reassigning, setReassigning] = useState<string | null>(null);
  const [searchUser, setSearchUser] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [editingPrice, setEditingPrice] = useState<any>(null);
  const [newPrice, setNewPrice] = useState('');
  const [newSplit, setNewSplit] = useState('');
  const [viewingMembers, setViewingMembers] = useState<string | null>(null);
  const [squadMembers, setSquadMembers] = useState<any[]>([]);

  useEffect(() => {
    if (!viewingMembers) {
      setSquadMembers([]);
      return;
    }
    const q = query(collection(db, 'squad_memberships'), where('squadId', '==', viewingMembers));
    const unsub = onSnapshot(q, (snap) => {
      setSquadMembers(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });
    return () => unsub();
  }, [viewingMembers]);

  const handleUpdatePrice = async (squadId: string) => {
    try {
      const priceVal = parseFloat(newPrice);
      const splitVal = parseFloat(newSplit);
      if (isNaN(priceVal) || priceVal < 0) return alert('Invalid price');
      if (isNaN(splitVal) || splitVal < 0 || splitVal > 100) return alert('Invalid split percentage (0-100)');

      await updateDoc(doc(db, 'squads', squadId), {
        price: priceVal,
        splitPercentage: splitVal,
        isPremium: priceVal > 0,
        updatedAt: serverTimestamp()
      });
      alert('Price model updated.');
      setEditingPrice(null);
    } catch (err: any) {
      console.error(err);
      alert('Update failed.');
    }
  };

  const handleSearchUser = async (term: string) => {
    setSearchUser(term);
    if (term.length < 2) {
      setSearchResults([]);
      return;
    }

    try {
      const usersRef = collection(db, 'users');
      // Fetch more to allow for better local filtering if no server-side search matches
      const q = query(usersRef, limit(100));
      const snapshot = await getDocs(q);
      const results = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() }))
        .filter((u: any) =>
          u.username?.toLowerCase().includes(term.toLowerCase()) ||
          u.email?.toLowerCase().includes(term.toLowerCase())
        );
      setSearchResults(results);
    } catch (err) {
      console.error('User search failed:', err);
    }
  };

  const handleReassign = async (squadId: string, newCreatorId: string) => {
    if (!window.confirm('REASSIGN this squad to the selected user?')) return;

    try {
      const reassignFn = httpsCallable(functions, 'adminReassignSquad');
      await reassignFn({ squadId, newCreatorId });
      alert('Squad reassigned successfully!');
      setReassigning(null);
      setSearchUser('');
      setSearchResults([]);
    } catch (err: any) {
      console.error('Reassign failed:', err);
      alert('Reassignment failed: ' + (err.message || 'Unknown error'));
    }
  };

  return (
    <div className="space-y-12 max-w-[1600px] mx-auto pb-40">
      <h3 className="text-4xl font-black italic uppercase tracking-tighter text-[#8FFBB9]">Registry Index <span className="text-white/20 ml-6">[{squads.length}]</span></h3>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-8">
        {squads.map((s: any) => (
          <motion.div layout key={s.id} className="glass-card hover:border-[#8FFBB9]/20 transition-all p-8 flex flex-col gap-6 overflow-hidden">
            <div className="flex items-center gap-6">
              <div className="w-16 h-16 rounded-3xl border border-white/10 overflow-hidden bg-white/5 shadow-2xl">
                <img src={s.image || `https://ui-avatars.com/api/?name=${s.name}&background=050811&color=8FFBB9`} className="w-full h-full object-cover" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-2xl font-black italic uppercase tracking-tighter truncate leading-tight">{s.name}</p>
                <div className="flex items-center gap-2 mt-1">
                  <p className="text-[10px] font-bold text-[#8FFBB9] uppercase tracking-widest">{s.isPremium ? 'PRO REGISTRY' : 'OPEN ACCESS'}</p>
                  {s.isPrivate && <span className="text-[8px] bg-red-500/20 text-red-500 px-1.5 rounded-sm font-bold tracking-widest leading-tight">PRIVATE</span>}
                  {s.inviteCode && <span className="text-[8px] bg-white/10 text-white/40 px-1.5 rounded-sm font-bold tracking-widest leading-tight uppercase">CODE: {s.inviteCode}</span>}
                </div>
              </div>
            </div>
            <p className="text-xs text-white/40 line-clamp-2 leading-relaxed">{s.description || 'No registry documentation available.'}</p>

            {/* Owner Information */}
            <div className="pt-4 border-t border-white/5">
              <span className="text-[8px] font-black text-white/20 uppercase tracking-widest">Squad Owner</span>
              <div className="flex items-center gap-3 mt-2">
                <div className="w-8 h-8 rounded-lg overflow-hidden border border-white/10">
                  <img
                    src={`https://ui-avatars.com/api/?name=${s.creatorUsername || 'Unknown'}&background=8FFBB9&color=050811`}
                    className="w-full h-full object-cover"
                    alt={s.creatorUsername}
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-white truncate">{s.creatorUsername || (s.creatorId ? `ID: ${s.creatorId.slice(0, 8)}` : 'Unknown')}</p>
                  <p className="text-[9px] text-white/40 truncate">{s.creatorId || 'N/A'}</p>
                </div>
              </div>
            </div>

            {/* Reassignment UI */}
            {reassigning === s.id ? (
              <div className="pt-4 border-t border-white/5 space-y-3">
                <input
                  type="text"
                  value={searchUser}
                  onChange={(e) => handleSearchUser(e.target.value)}
                  placeholder="Search user by name or email..."
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-4 py-2 text-sm focus:outline-none focus:border-[#8FFBB9]/40"
                  autoFocus
                />
                {searchResults.length > 0 && (
                  <div className="max-h-40 overflow-y-auto space-y-2 bg-white/5 rounded-lg p-2">
                    {searchResults.map((user: any) => (
                      <button
                        key={user.id}
                        onClick={() => handleReassign(s.id, user.id)}
                        className="w-full flex items-center gap-3 p-2 hover:bg-white/10 rounded-lg transition-all text-left"
                      >
                        <div className="w-8 h-8 rounded-lg overflow-hidden border border-white/10">
                          <img
                            src={`https://ui-avatars.com/api/?name=${user.username}&background=8FFBB9&color=050811`}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold truncate">{user.username}</p>
                          <p className="text-[9px] text-white/40 truncate">{user.email}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
                <button
                  onClick={() => {
                    setReassigning(null);
                    setSearchUser('');
                    setSearchResults([]);
                  }}
                  className="w-full px-4 py-2 bg-white/5 text-white/60 font-black text-[9px] uppercase rounded-lg hover:bg-white/10 transition-all"
                >
                  Cancel
                </button>
              </div>
            ) : (
              editingPrice === s.id ? (
              <div className="pt-4 border-t border-white/5 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[8px] font-black text-white/20 uppercase">New Price (GBP)</label>
                    <input type="number" value={newPrice} onChange={e => setNewPrice(e.target.value)} className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-xs" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[8px] font-black text-white/20 uppercase">Split %</label>
                    <input type="number" value={newSplit} onChange={e => setNewSplit(e.target.value)} className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-xs" />
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => handleUpdatePrice(s.id)} className="flex-1 py-2 bg-[#8FFBB9] text-[#050811] font-black text-[9px] uppercase rounded-lg">Save Model</button>
                  <button onClick={() => setEditingPrice(null)} className="flex-1 py-2 bg-white/5 text-white/40 font-black text-[9px] uppercase rounded-lg">Cancel</button>
                </div>
              </div>
            ) : (
              <div className="pt-4 border-t border-white/5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex flex-col">
                    <span className="text-[8px] font-black text-white/20 uppercase tracking-widest">Pricing Model</span>
                    <span className="text-sm font-black italic text-white">
                      {s.isPremium ? `£${s.price || 0} / ${s.splitPercentage || 0}% Split` : 'Free / No Fees'}
                    </span>
                  </div>
                  <div className="flex flex-col items-end text-right">
                    <span className="text-[8px] font-black text-white/20 uppercase tracking-widest">Population</span>
                    <span className="text-sm font-black italic text-white">{s.memberCount || 0} Assets</span>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                        setEditingPrice(s.id);
                        setNewPrice(String(s.price || 0));
                        setNewSplit(String(s.splitPercentage || 10));
                    }}
                    className="flex-1 px-4 py-2 bg-[#8FFBB9]/10 text-[#8FFBB9] font-black text-[9px] uppercase rounded-xl hover:bg-[#8FFBB9] hover:text-black transition-all border border-[#8FFBB9]/20"
                  >
                    Edit Price
                  </button>
                  <button
                    onClick={() => setViewingMembers(viewingMembers === s.id ? null : s.id)}
                    className="flex-1 px-4 py-2 bg-purple-500/10 text-purple-400 font-black text-[9px] uppercase rounded-xl hover:bg-purple-500 hover:text-white transition-all border border-purple-500/20"
                  >
                    {viewingMembers === s.id ? 'Hide Members' : 'View Members'}
                  </button>
                  <button
                    onClick={() => setReassigning(s.id)}
                    className="px-4 py-2 bg-blue-500/10 text-blue-400 font-black text-[9px] uppercase rounded-xl hover:bg-blue-500 hover:text-white transition-all border border-blue-500/20"
                  >
                    Reassign
                  </button>
                </div>

                {/* Member List Overlay */}
                {viewingMembers === s.id && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} className="pt-6 border-t border-white/5 space-y-4">
                    <p className="text-[10px] font-black text-[#8FFBB9] uppercase tracking-widest">Active Population</p>
                    <div className="space-y-3 max-h-60 overflow-y-auto custom-scrollbar pr-2">
                      {squadMembers.map((m: any) => (
                        <div key={m.id} className="flex items-center justify-between p-3 bg-white/5 rounded-xl border border-white/5 group/member">
                          <div className="min-w-0">
                            <p className="text-xs font-bold truncate">UID: {m.userId?.slice(0, 12)}...</p>
                            <p className={`text-[8px] font-black uppercase ${m.status === 'suspended' ? 'text-red-400' : 'text-green-400'}`}>{m.status || 'active'}</p>
                          </div>
                          <div className="flex gap-2">
                            {m.status === 'suspended' ? (
                              <button onClick={() => onMemberAction(s.id, m.userId, 'unsuspend')} className="p-2 bg-green-500/10 text-green-400 rounded-lg hover:bg-green-500 hover:text-white transition-all"><CheckCircle2 size={12} /></button>
                            ) : (
                              <button onClick={() => onMemberAction(s.id, m.userId, 'suspend')} className="p-2 bg-orange-500/10 text-orange-400 rounded-lg hover:bg-orange-500 hover:text-white transition-all"><Clock size={12} /></button>
                            )}
                            <button onClick={() => onMemberAction(s.id, m.userId, 'remove_request')} className="p-2 bg-red-500/10 text-red-500 rounded-lg hover:bg-red-500 hover:text-white transition-all"><XCircle size={12} /></button>
                          </div>
                        </div>
                      ))}
                      {squadMembers.length === 0 && <p className="text-[10px] text-white/20 italic">No validated members found.</p>}
                    </div>
                  </motion.div>
                )}
              </div>
            )
          )}
          </motion.div>
        ))}
      </div>
      {!squads.length && <EmptyState title="Registry Empty" desc="No operational squads detected." icon={<ShieldCheck size={64} />} />}
    </div>
  );
};

const WaitlistView = ({ requests, onAction, onDelete }: any) => {
  console.log("WaitlistView rendering with requests:", requests.length);
  const handleCreateTest = async () => {
    try {
      await addDoc(collection(db, 'squad_creation_waitlist'), {
        userId: 'test-admin-' + Date.now(),
        username: 'Test Admin',
        email: 'admin@test.com',
        requestedAt: serverTimestamp(),
        status: 'pending',
        reason: 'Debug test from admin panel',
        adminNotes: ''
      });
      alert('Test request created!');
    } catch (e) {
      console.error("Test create failed:", e);
      alert('Test create failed: ' + e);
    }
  };

  return (
    <div className="space-y-12 max-w-[1600px] mx-auto pb-40">
      <div className="flex justify-between items-center">
        <h3 className="text-4xl font-black italic uppercase tracking-tighter text-[#8FFBB9]">Squad Creation Waitlist <span className="text-white/20 ml-6">[{requests.length}]</span></h3>
        <div className="flex gap-4">
          <button onClick={handleCreateTest} className="px-6 py-3 bg-blue-500/10 border border-blue-500/20 rounded-xl text-[10px] font-black text-blue-400 uppercase tracking-widest hover:bg-blue-500 hover:text-white transition-all">
            + TEST REQUEST
          </button>
          <div className="px-6 py-3 bg-orange-500/10 border border-orange-500/20 rounded-xl">
            <span className="text-[10px] font-black text-orange-400 uppercase tracking-widest">Pending: {requests.filter((r: any) => r.status === 'pending').length}</span>
          </div>
          <div className="px-6 py-3 bg-green-500/10 border border-green-500/20 rounded-xl">
            <span className="text-[10px] font-black text-green-400 uppercase tracking-widest">Approved: {requests.filter((r: any) => r.status === 'approved').length}</span>
          </div>
        </div>
      </div>
      <div className="glass-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left min-w-[900px]">
            <thead className="bg-white/[0.005]">
              <tr className="text-white/20 text-[10px] font-black uppercase tracking-[0.4em]">
                <th className="py-10 px-14">User</th>
                <th className="py-10 px-6">Requested</th>
                <th className="py-10 px-6">Status</th>
                <th className="py-10 px-6">Reason</th>
                <th className="py-10 px-14 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {requests.map((req: any) => (
                <tr key={req.id} className="hover:bg-white/[0.02] transition-all group">
                  <td className="py-8 px-14">
                    <div className="flex items-center gap-6">
                      <div className="w-12 h-12 rounded-xl border border-white/10 overflow-hidden bg-white/5 shrink-0">
                        <img src={`https://ui-avatars.com/api/?name=${req.username}&background=0a1128&color=ffffff`} className="w-full h-full object-cover" alt="User" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-black text-lg italic uppercase tracking-tighter leading-none mb-2 truncate">{req.username}</p>
                        <p className="text-[10px] font-bold text-white/20 uppercase tracking-widest truncate">{req.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-8 px-6">
                    <p className="text-xs text-white/40">{req.requestedAt?.toDate ? new Date(req.requestedAt.toDate()).toLocaleDateString() : 'N/A'}</p>
                  </td>
                  <td className="py-8 px-6">
                    <div className={`inline-block px-4 py-2 rounded-xl text-[9px] font-black uppercase tracking-widest border ${req.status === 'approved' ? 'border-green-500/40 text-green-400 bg-green-500/5' :
                      req.status === 'rejected' ? 'border-red-500/40 text-red-400 bg-red-500/5' :
                        'border-orange-500/40 text-orange-400 bg-orange-500/5'
                      }`}>{req.status}</div>
                  </td>
                  <td className="py-8 px-6">
                    <p className="text-xs text-white/40 line-clamp-2 max-w-xs">{req.reason || 'No reason provided'}</p>
                  </td>
                  <td className="py-8 px-14 text-right">
                    <div className="flex justify-end gap-3 opacity-0 group-hover:opacity-100 transition-all">
                      {req.status === 'pending' && (
                        <>
                          <button onClick={() => onAction(req.id, 'approve', req.userId)} className="px-5 py-3 rounded-xl bg-green-500/10 text-green-400 text-[8px] font-black uppercase hover:bg-green-500 hover:text-white transition-all border border-green-500/20">APPROVE</button>
                          <button onClick={() => onAction(req.id, 'reject', req.userId)} className="px-5 py-3 rounded-xl bg-red-500/10 text-red-500 text-[8px] font-black uppercase hover:bg-red-500 hover:text-white transition-all border border-red-500/20">REJECT</button>
                        </>
                      )}
                      <button onClick={() => onDelete(req.id)} className="px-5 py-3 rounded-xl bg-white/5 text-white/40 text-[8px] font-black uppercase hover:bg-red-500 hover:text-white transition-all border border-white/10">DELETE</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {!requests.length && <EmptyState title="Waitlist Empty" desc="No squad creation requests in queue." icon={<Award size={64} />} />}
    </div>
  );
};

const VerificationsView = ({ queue, onAction }: any) => (
  <div className="space-y-12 max-w-[1600px] mx-auto pb-40">
    <h3 className="text-4xl font-black italic uppercase tracking-tighter text-[#8FFBB9]">Identity Confirmations <span className="text-white/20 ml-6">[{queue.length}]</span></h3>
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8 lg:gap-12">
      {queue.map((u: any) => (
        <motion.div layout key={u.id} className="glass-card group hover:border-[#8FFBB9]/20 transition-all flex flex-col min-h-[500px]">
          <div className="aspect-[4/5] relative overflow-hidden bg-black shrink-0">
            <img src={u.verification_photo} className="w-full h-full object-cover grayscale opacity-80 group-hover:grayscale-0 group-hover:opacity-100 transition-all duration-1000" alt="Identity" />
            <div className="absolute inset-x-0 bottom-0 p-8 bg-gradient-to-t from-[#050811] via-[#050811]/40 to-transparent">
              <p className="text-[10px] font-black text-[#8FFBB9] uppercase tracking-widest mb-1">Subject Registry</p>
              <p className="text-3xl font-black text-white italic uppercase tracking-tighter truncate">@{u.username || 'BALLER'}</p>
              <p className="text-[9px] text-white/30 font-bold uppercase mt-1">{u.email}</p>
            </div>
          </div>
          <div className="p-8 lg:p-10 space-y-4">
            <button onClick={() => onAction(u.id, true)} className="striver-btn-primary w-full py-5 text-[10px]">CONFIRM IDENTITY</button>
            <button onClick={() => onAction(u.id, false)} className="py-4 w-full border border-red-500/20 text-red-500 rounded-xl font-black text-[9px] uppercase hover:bg-red-500 hover:text-white transition-all">DENY ACCESS</button>
          </div>
        </motion.div>
      ))}
    </div>
    {!queue.length && <EmptyState title="Security Solid" desc="No unauthorized identities detected in queue." icon={<ShieldCheck size={64} />} />}
  </div>
);

const TransactionsView = ({ transactions }: any) => {
  const totalRevenue = transactions.reduce((acc: number, curr: any) => acc + (curr.amount || 0), 0);
  const totalAdminShare = transactions.reduce((acc: number, curr: any) => acc + (curr.adminShare || 0), 0);

  return (
    <div className="space-y-12 max-w-[1600px] mx-auto pb-40">
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-4xl font-black italic uppercase tracking-tighter text-[#8FFBB9]">Global Revenue</h3>
          <p className="text-[10px] font-black text-white/20 uppercase tracking-[0.4em] mt-2">Platform Treasury • Real-time Stream</p>
        </div>
        <div className="flex gap-6">
          <div className="px-8 py-5 bg-white/[0.02] border border-white/10 rounded-2xl">
            <p className="text-[10px] text-white/20 uppercase font-black mb-1">Gross Volume</p>
            <p className="text-2xl font-black italic text-white">${totalRevenue.toFixed(2)}</p>
          </div>
          <div className="px-8 py-5 bg-[#8FFBB9]/10 border border-[#8FFBB9]/20 rounded-2xl">
            <p className="text-[10px] text-[#8FFBB9] uppercase font-black mb-1">Platform Share</p>
            <p className="text-2xl font-black italic text-[#8FFBB9]">${totalAdminShare.toFixed(2)}</p>
          </div>
        </div>
      </div>

      <div className="glass-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left min-w-[1000px]">
            <thead className="bg-white/[0.005]">
              <tr className="text-white/20 text-[10px] font-black uppercase tracking-[0.4em]">
                <th className="py-10 px-14">Transaction Reference</th>
                <th className="py-10 px-6">Source (Squad)</th>
                <th className="py-10 px-6">Amount</th>
                <th className="py-10 px-6">Split</th>
                <th className="py-10 px-6">Platform Share</th>
                <th className="py-10 px-14 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {transactions.map((tx: any) => (
                <tr key={tx.id} className="hover:bg-white/[0.02] transition-all group">
                  <td className="py-8 px-14">
                    <p className="font-mono text-[10px] text-[#8FFBB9] uppercase">{tx.id}</p>
                    <p className="text-[9px] text-white/20 uppercase mt-1">User: {tx.userId}</p>
                  </td>
                  <td className="py-8 px-6">
                    <p className="font-bold text-white uppercase italic text-xs">{tx.squadName || 'Direct'}</p>
                    <p className="text-[9px] text-white/20 uppercase mt-1">{tx.squadId}</p>
                  </td>
                  <td className="py-8 px-6">
                    <p className="font-black text-white">${tx.amount?.toFixed(2)}</p>
                  </td>
                  <td className="py-8 px-6">
                    <p className="text-xs text-white/40">{tx.splitPercentage || 0}%</p>
                  </td>
                  <td className="py-8 px-6">
                    <p className="font-black text-[#8FFBB9]">${tx.adminShare?.toFixed(2)}</p>
                  </td>
                  <td className="py-8 px-14 text-right">
                    <p className="text-xs text-white/40 italic">
                      {tx.completedAt?.toDate ? new Date(tx.completedAt.toDate()).toLocaleString() : 'Recently'}
                    </p>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {!transactions.length && <EmptyState title="Treasury Quiet" desc="No financial movements detected in the current cycle." icon={<DollarSign size={64} />} />}
    </div>
  );
};


const SettingsView = ({ config, onUpdate, onSyncRevenue, onSyncSquads }: any) => {
  return (
    <div className="space-y-12 max-w-[1200px] mx-auto pb-40">
      <h3 className="text-4xl font-black italic uppercase tracking-tighter text-[#8FFBB9]">Registry Configuration</h3>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* Platform Status */}
        <div className="glass-card p-10 space-y-8">
          <div className="flex items-center gap-4 mb-2">
            <Activity className="text-[#8FFBB9]" size={24} />
            <h4 className="text-xl font-black uppercase italic">System Vitals</h4>
          </div>

          <div className="space-y-6">
            <div className="flex justify-between items-center p-6 bg-white/[0.02] border border-white/5 rounded-2xl">
              <div>
                <p className="text-sm font-black uppercase italic">Maintenance Mode</p>
                <p className="text-[10px] text-white/20 uppercase font-bold mt-1">Locks all non-admin ingress</p>
              </div>
              <button
                onClick={() => onUpdate({ maintenanceMode: !config.maintenanceMode })}
                className={`w-14 h-8 rounded-full transition-all relative ${config.maintenanceMode ? 'bg-red-500 shadow-[0_0_15px_rgba(239,68,68,0.4)]' : 'bg-white/10'}`}
              >
                <div className={`absolute top-1 w-6 h-6 rounded-full bg-white transition-all ${config.maintenanceMode ? 'right-1' : 'left-1'}`} />
              </button>
            </div>

            <div className="flex justify-between items-center p-6 bg-white/[0.02] border border-white/5 rounded-2xl">
              <div>
                <p className="text-sm font-black uppercase italic">Ingress (Uploads)</p>
                <p className="text-[10px] text-white/20 uppercase font-bold mt-1">Enable/Disable video posting</p>
              </div>
              <button
                onClick={() => onUpdate({ allowUploads: !config.allowUploads })}
                className={`w-14 h-8 rounded-full transition-all relative ${config.allowUploads ? 'bg-[#8FFBB9] shadow-[0_0_15px_rgba(143,251,185,0.4)]' : 'bg-white/10'}`}
              >
                <div className={`absolute top-1 w-6 h-6 rounded-full bg-white transition-all ${config.allowUploads ? 'right-1' : 'left-1'}`} />
              </button>
            </div>
          </div>
        </div>

        {/* Data Resilience */}
        <div className="glass-card p-10 space-y-8">
          <div className="flex items-center gap-4 mb-2">
            <RotateCcw className="text-orange-400" size={24} />
            <h4 className="text-xl font-black uppercase italic text-orange-400">Integrity Tools</h4>
          </div>

          <div className="space-y-4">
            <DiagnosticTool 
              title="Sync All Revenue" 
              desc="Recalculates every creator's career_earnings by auditing all completed payments and payouts."
              onAction={onSyncRevenue}
            />
            <DiagnosticTool 
              title="Audit Squad Populations" 
              desc="Re-counts members for all squads to ensure counters and list arrays are perfectly matched."
              onAction={onSyncSquads}
            />
          </div>
        </div>

        {/* Reward Economics */}
        <div className="glass-card p-10 space-y-8">
          <div className="flex items-center gap-4 mb-2">
            <TrendingUp className="text-purple-400" size={24} />
            <h4 className="text-xl font-black uppercase italic">Economy Controls</h4>
          </div>

          <div className="space-y-6">
            <div className="space-y-3">
              <label className="text-[10px] font-black text-white/40 uppercase tracking-widest ml-2">Daily Login Reward (Coins)</label>
              <input
                type="number"
                value={config.rewardLogin || 5}
                onChange={(e) => onUpdate({ rewardLogin: parseInt(e.target.value) })}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-6 py-4 text-sm font-bold focus:outline-none focus:border-[#8FFBB9]/40 transition-all font-outfit"
              />
            </div>

            <div className="space-y-3">
              <label className="text-[10px] font-black text-white/40 uppercase tracking-widest ml-2">Watch Milestone (5 Videos)</label>
              <input
                type="number"
                value={config.rewardWatch || 10}
                onChange={(e) => onUpdate({ rewardWatch: parseInt(e.target.value) })}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-6 py-4 text-sm font-bold focus:outline-none focus:border-[#8FFBB9]/40 transition-all font-outfit"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="glass-card p-10">
        <div className="flex items-center gap-4 mb-8">
          <ShieldCheck className="text-blue-400" size={24} />
          <h4 className="text-xl font-black uppercase italic">Administrative Metadata</h4>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="p-6 bg-white/[0.02] border border-white/5 rounded-2xl">
            <p className="text-[10px] text-white/20 uppercase font-black mb-1">App Version</p>
            <p className="text-lg font-black italic">v2.4.0-SECURE</p>
          </div>
          <div className="p-6 bg-white/[0.02] border border-white/5 rounded-2xl">
            <p className="text-[10px] text-white/20 uppercase font-black mb-1">Region</p>
            <p className="text-lg font-black italic">Global (Edge)</p>
          </div>
          <div className="p-6 bg-white/[0.02] border border-white/5 rounded-2xl">
            <p className="text-[10px] text-white/20 uppercase font-black mb-1">Auth Strategy</p>
            <p className="text-lg font-black italic">Firebase (GOD_MODE)</p>
          </div>
        </div>
      </div>
    </div>
  );
};

// Helpers
const NavItem = ({ icon, label, active, onClick, count }: any) => (
  <button onClick={onClick} className={`flex items-center gap-5 w-full px-6 lg:px-8 py-5 rounded-[24px] transition-all relative group overflow-hidden ${active ? 'bg-[#8FFBB9] text-[#050811] font-black shadow-2xl shadow-[#8FFBB9]/20' : 'text-white/30 hover:text-white hover:bg-white/5'}`}>
    <div className={active ? 'scale-110' : 'group-hover:scale-110 transition-transform shrink-0'}>{icon}</div>
    <span className="text-[12px] font-black uppercase italic tracking-[0.2em] truncate">{label}</span>
    {count !== undefined && count > 0 && <span className={`ml-auto px-2.5 py-1 rounded-lg text-[9px] font-black shrink-0 ${active ? 'bg-[#050811] text-[#8FFBB9]' : 'bg-[#8FFBB9] text-[#050811]'}`}>{count}</span>}
  </button>
);

const StatTile = ({ label, value, trend, icon, isWarning }: any) => (
  <div className={`glass-card p-8 lg:p-10 group transition-all duration-500 ${isWarning ? 'border-orange-500/30 bg-orange-500/[0.02]' : 'hover:border-[#8FFBB9]/30'}`}>
    <div className="flex justify-between items-start mb-10 relative z-10">
      <div className={`p-5 rounded-3xl border border-white/5 ${isWarning ? 'bg-orange-500/10 text-orange-400' : 'bg-white/5 text-[#8FFBB9]'}`}>{icon}</div>
      <span className="text-[10px] font-black px-3 py-1 rounded-xl bg-white/5 border border-white/5 text-white/30 tracking-tight">{trend}</span>
    </div>
    <div className="relative z-10">
      <p className="text-[11px] font-black text-white/20 uppercase tracking-[0.4em] mb-2 truncate">{label}</p>
      <h4 className="text-4xl lg:text-5xl font-black text-white italic tracking-tighter truncate leading-none">{value}</h4>
    </div>
  </div>
);

const LogItem = ({ title, desc, time }: any) => (
  <div className="flex gap-5 items-start group border-l-2 border-white/5 hover:border-[#8FFBB9]/40 pl-5 py-0.5 transition-all">
    <div className="mt-2 w-1.5 h-1.5 rounded-full bg-[#8FFBB9] shadow-[0_0_10px_#8FFBB9] shrink-0" />
    <div className="min-w-0 flex-1">
      <p className="text-[11px] font-black text-white uppercase italic group-hover:text-[#8FFBB9] transition-colors leading-none truncate mb-1.5">{title}</p>
      <p className="text-xs text-white/20 font-medium truncate leading-relaxed">{desc}</p>
      <p className="text-[8px] font-black text-white/5 mt-2 uppercase tracking-widest">{time}</p>
    </div>
  </div>
);

const EmptyState = ({ title, desc, icon }: any) => (
  <div className="h-[400px] lg:h-[600px] flex flex-col items-center justify-center glass-card border-dashed border-white/10 bg-white/[0.005]">
    <div className="mb-10 text-white/5 animate-pulse shrink-0">{icon}</div>
    <h3 className="text-3xl lg:text-4xl font-black text-white italic uppercase tracking-tighter mb-4 text-center px-4">{title}</h3>
    <p className="text-white/20 max-w-sm text-center font-bold text-[11px] tracking-widest leading-relaxed uppercase px-8">{desc}</p>
  </div>
);

const TabBtn = ({ label, active, onClick }: any) => (
  <button onClick={onClick} className={`px-6 lg:px-10 py-3 rounded-xl lg:rounded-[14px] text-[10px] font-black uppercase tracking-widest italic transition-all duration-500 whitespace-nowrap ${active ? 'bg-[#8FFBB9] text-[#050811] shadow-2xl shadow-[#8FFBB9]/10' : 'text-white/30 hover:text-white hover:bg-white/5 shadow-none'}`}>{label}</button>
);

const IconBtn = ({ icon, badge, className, onClick }: any) => (
  <button onClick={onClick} className={`w-14 h-14 lg:w-[68px] lg:h-[68px] flex items-center justify-center rounded-[18px] lg:rounded-[24px] bg-white/[0.03] border border-white/10 text-white/30 hover:text-white transition-all relative group shadow-xl ${className}`}>
    <div className="group-hover:scale-110 transition-transform">{icon}</div>
    {badge && <span className="absolute top-4 right-4 lg:top-5 lg:right-5 w-2.5 w-2.5 bg-red-500 rounded-full border-2 border-[#050811] shadow-[0_0_10px_red]" />}
  </button>
);

const LoadingScreen = () => (<div className="min-h-screen bg-[#050811] flex items-center justify-center p-20"><div className="relative w-20 h-20"><img src="/icon.png" className="w-full h-full object-contain animate-pulse" alt="Striver" /><div className="absolute inset-0 bg-[#8FFBB9]/20 blur-3xl animate-pulse" /></div></div>);

// ─── Payouts View ────────────────────────────────────────────────────────────
const PayoutsView = ({ requests, onAction, loading }: any) => {
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const filtered = requests.filter((r: any) => filter === 'all' || r.status === filter);
  const totalPending = requests.filter((r: any) => r.status === 'pending').reduce((acc: number, r: any) => acc + (r.amount || 0), 0);

  const statusConfig: Record<string, { label: string; color: string; icon: JSX.Element }> = {
    pending: { label: 'Pending', color: 'text-yellow-400 bg-yellow-400/10 border-yellow-400/20', icon: <Hourglass size={12} /> },
    approved: { label: 'Approved', color: 'text-[#8FFBB9] bg-[#8FFBB9]/10 border-[#8FFBB9]/20', icon: <CircleCheck size={12} /> },
    rejected: { label: 'Rejected', color: 'text-red-400 bg-red-400/10 border-red-400/20', icon: <CircleX size={12} /> },
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-8 max-w-[1600px] mx-auto pb-40">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <div className="glass-card p-6 flex items-center gap-4">
          <Hourglass className="text-yellow-400 shrink-0" size={28} />
          <div>
            <p className="text-[10px] font-black uppercase text-white/30 tracking-widest">Pending Payouts</p>
            <p className="text-2xl font-black text-yellow-400">£{totalPending.toFixed(2)}</p>
            <p className="text-[10px] text-white/20">{requests.filter((r: any) => r.status === 'pending').length} requests</p>
          </div>
        </div>
        <div className="glass-card p-6 flex items-center gap-4">
          <CircleCheck className="text-[#8FFBB9] shrink-0" size={28} />
          <div>
            <p className="text-[10px] font-black uppercase text-white/30 tracking-widest">Approved</p>
            <p className="text-2xl font-black text-[#8FFBB9]">
              £{requests.filter((r: any) => r.status === 'approved').reduce((acc: number, r: any) => acc + (r.amount || 0), 0).toFixed(2)}
            </p>
            <p className="text-[10px] text-white/20">{requests.filter((r: any) => r.status === 'approved').length} processed</p>
          </div>
        </div>
        <div className="glass-card p-6 flex items-center gap-4">
          <Banknote className="text-purple-400 shrink-0" size={28} />
          <div>
            <p className="text-[10px] font-black uppercase text-white/30 tracking-widest">Total Requested</p>
            <p className="text-2xl font-black text-purple-400">
              £{requests.reduce((acc: number, r: any) => acc + (r.amount || 0), 0).toFixed(2)}
            </p>
            <p className="text-[10px] text-white/20">{requests.length} total</p>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex gap-3 flex-wrap">
        {(['all', 'pending', 'approved', 'rejected'] as const).map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-5 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-widest transition-all border ${filter === f ? 'bg-[#8FFBB9] text-[#050811] border-transparent' : 'border-white/10 text-white/40 hover:border-white/20'}`}
          >
            {f}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="glass-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/5">
                {['User ID', 'Amount', 'Method', 'Bank / PayPal', 'Requested', 'Status', 'Actions'].map(h => (
                  <th key={h} className="px-6 py-5 text-left text-[9px] font-black uppercase tracking-widest text-white/20">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr><td colSpan={7} className="px-6 py-16 text-center text-white/20 text-[11px] font-black uppercase">No payout requests</td></tr>
              )}
              {filtered.map((req: any) => {
                const cfg = statusConfig[req.status] || statusConfig['pending'];
                const kyc = req.payoutDetails || {};
                const method = kyc.payoutMethod === 'paypal' ? 'PayPal' : 'Bank';
                const destination = kyc.payoutMethod === 'paypal'
                  ? kyc.paypalEmail
                  : `${kyc.bankName || '—'} ···${(kyc.accountNumber || '').slice(-4)}`;
                const date = req.requestedAt?.toDate ? new Date(req.requestedAt.toDate()).toLocaleDateString() : '—';

                return (
                  <tr key={req.id} className="border-b border-white/[0.03] hover:bg-white/[0.02] transition-colors">
                    <td className="px-6 py-4">
                      <p className="font-bold text-white/80 text-xs">{kyc.fullName || '—'}</p>
                      <p className="text-[10px] text-white/30 font-mono mt-0.5">{req.userId?.slice(0, 16)}…</p>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-lg font-black text-[#8FFBB9]">£{req.amount?.toFixed(2)}</span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-[10px] font-black uppercase text-white/40">{method}</span>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-xs text-white/60 max-w-[180px] truncate">{destination}</p>
                      {kyc.sortCode && <p className="text-[10px] text-white/30">SC: {kyc.sortCode}</p>}
                    </td>
                    <td className="px-6 py-4 text-xs text-white/40">{date}</td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[10px] font-black uppercase border ${cfg.color}`}>
                        {cfg.icon}{cfg.label}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex gap-2 flex-wrap">
                        {req.status !== 'approved' && (
                          <button
                            onClick={() => onAction(req.id, 'approved')}
                            disabled={loading}
                            className="px-3 py-1.5 bg-[#8FFBB9]/10 hover:bg-[#8FFBB9]/20 border border-[#8FFBB9]/30 text-[#8FFBB9] text-[10px] font-black uppercase rounded-lg transition-all disabled:opacity-50"
                          >
                            ✓ Approve
                          </button>
                        )}
                        {req.status === 'pending' && (
                          <button
                            onClick={() => onAction(req.id, 'rejected')}
                            disabled={loading}
                            className="px-3 py-1.5 bg-red-400/10 hover:bg-red-400/20 border border-red-400/30 text-red-400 text-[10px] font-black uppercase rounded-lg transition-all disabled:opacity-50"
                          >
                            ✗ Reject
                          </button>
                        )}
                        {req.status !== 'pending' && (
                          <button
                            onClick={() => onAction(req.id, 'pending')}
                            disabled={loading}
                            className="px-3 py-1.5 bg-yellow-400/10 hover:bg-yellow-400/20 border border-yellow-400/30 text-yellow-400 text-[10px] font-black uppercase rounded-lg transition-all disabled:opacity-50"
                          >
                            ↩ Reopen
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </motion.div>
  );
};

const DiagnosticTool = ({ title, desc, onAction }: any) => (
  <div className="p-6 bg-white/[0.02] border border-white/5 rounded-2xl flex justify-between items-center group hover:border-white/10 transition-all">
    <div className="max-w-[70%]">
      <p className="text-sm font-black uppercase italic group-hover:text-[#8FFBB9] transition-colors">{title}</p>
      <p className="text-[10px] text-white/20 uppercase font-bold mt-1 leading-relaxed">{desc}</p>
    </div>
    <button
      onClick={onAction}
      className="px-4 py-2 bg-white/5 border border-white/10 rounded-lg text-[9px] font-black uppercase tracking-widest hover:bg-orange-500 hover:text-white hover:border-transparent transition-all"
    >
      Initialize
    </button>
  </div>
);

export default App;

