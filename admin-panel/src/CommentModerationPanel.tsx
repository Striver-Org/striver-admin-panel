import React, { useState, useEffect } from 'react';
import { collection, query, where, onSnapshot, updateDoc, doc, addDoc, serverTimestamp, orderBy, limit } from 'firebase/firestore';
import { db } from './firebase';
import { AlertTriangle, Eye, EyeOff, Trash2, CheckCircle, XCircle, MessageSquare } from 'lucide-react';

interface FlaggedComment {
  id: string;
  postId: string;
  userId: string;
  username: string;
  text: string;
  flaggedWords: string[];
  severity: string;
  status: 'hidden' | 'approved' | 'rejected';
  createdAt: any;
  flaggedAt: any;
  postOwnerId?: string;
  postOwnerNotified?: boolean;
}

const CommentModerationPanel = () => {
  const [flaggedComments, setFlaggedComments] = useState<FlaggedComment[]>([]);
  const [filter, setFilter] = useState<'all' | 'hidden' | 'pending'>('pending');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let q;
    if (filter === 'pending' || filter === 'hidden') {
      // Query by status only - no orderBy to avoid index requirement
      q = query(
        collection(db, 'flagged_comments'),
        where('status', '==', 'hidden'),
        limit(200)
      );
    } else {
      // Get all flagged comments
      q = query(
        collection(db, 'flagged_comments'),
        limit(200)
      );
    }

    const unsubscribe = onSnapshot(q, (snapshot) => {
      let comments = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as FlaggedComment[];
      
      // Filter in memory for pending (postOwnerNotified === true)
      if (filter === 'pending') {
        comments = comments.filter(c => c.postOwnerNotified === true);
      }
      
      // Sort by flaggedAt in memory (newest first)
      comments.sort((a, b) => {
        const aTime = a.flaggedAt?.toMillis?.() || 0;
        const bTime = b.flaggedAt?.toMillis?.() || 0;
        return bTime - aTime;
      });
      
      // Limit to 50 results
      comments = comments.slice(0, 50);
      
      setFlaggedComments(comments);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [filter]);

  const handleApprove = async (commentId: string, postOwnerId: string) => {
    try {
      // Update flagged comment status
      await updateDoc(doc(db, 'flagged_comments', commentId), {
        status: 'approved',
        approvedAt: serverTimestamp(),
        approvedBy: 'admin'
      });

      // Update original comment to show it
      await updateDoc(doc(db, 'comments', commentId), {
        hidden: false,
        moderationStatus: 'approved'
      });

      // Notify post owner
      if (postOwnerId) {
        await addDoc(collection(db, 'users', postOwnerId, 'notifications'), {
          type: 'comment_approved',
          title: 'Comment Approved',
          message: 'A flagged comment on your post has been reviewed and approved.',
          commentId,
          read: false,
          timestamp: serverTimestamp()
        });
      }
    } catch (error) {
      console.error('Error approving comment:', error);
      alert('Failed to approve comment');
    }
  };

  const handleReject = async (commentId: string, userId: string, postOwnerId: string) => {
    const reason = window.prompt('Enter rejection reason (sent to commenter):');
    if (!reason) return;

    try {
      // Update flagged comment status
      await updateDoc(doc(db, 'flagged_comments', commentId), {
        status: 'rejected',
        rejectedAt: serverTimestamp(),
        rejectedBy: 'admin',
        rejectionReason: reason
      });

      // Keep comment hidden
      await updateDoc(doc(db, 'comments', commentId), {
        hidden: true,
        moderationStatus: 'rejected',
        rejectionReason: reason
      });

      // Notify commenter
      await addDoc(collection(db, 'users', userId, 'notifications'), {
        type: 'comment_rejected',
        title: 'Comment Removed',
        message: `Your comment was removed. Reason: ${reason}`,
        commentId,
        read: false,
        timestamp: serverTimestamp(),
        appealable: true
      });

      // Notify post owner
      if (postOwnerId) {
        await addDoc(collection(db, 'users', postOwnerId, 'notifications'), {
          type: 'comment_rejected',
          title: 'Comment Removed',
          message: 'A flagged comment on your post has been permanently removed.',
          commentId,
          read: false,
          timestamp: serverTimestamp()
        });
      }
    } catch (error) {
      console.error('Error rejecting comment:', error);
      alert('Failed to reject comment');
    }
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'mild': return 'text-yellow-400 bg-yellow-400/10 border-yellow-400/20';
      case 'moderate': return 'text-orange-400 bg-orange-400/10 border-orange-400/20';
      case 'severe': return 'text-red-500 bg-red-500/10 border-red-500/20';
      default: return 'text-white/40';
    }
  };

  return (
    <div className="space-y-8 max-w-[1600px] mx-auto pb-20">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-4xl font-black italic uppercase tracking-tighter text-[#8FFBB9]">
            Comment Moderation
          </h2>
          <p className="text-sm text-white/40 mt-2">
            Review flagged comments containing vulgar words
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setFilter('pending')}
            className={`px-4 py-2 rounded-xl font-bold text-sm transition-all ${
              filter === 'pending'
                ? 'bg-[#8FFBB9] text-[#050811]'
                : 'bg-white/5 text-white/60 hover:bg-white/10'
            }`}
          >
            Pending Review
          </button>
          <button
            onClick={() => setFilter('hidden')}
            className={`px-4 py-2 rounded-xl font-bold text-sm transition-all ${
              filter === 'hidden'
                ? 'bg-[#8FFBB9] text-[#050811]'
                : 'bg-white/5 text-white/60 hover:bg-white/10'
            }`}
          >
            All Hidden
          </button>
          <button
            onClick={() => setFilter('all')}
            className={`px-4 py-2 rounded-xl font-bold text-sm transition-all ${
              filter === 'all'
                ? 'bg-[#8FFBB9] text-[#050811]'
                : 'bg-white/5 text-white/60 hover:bg-white/10'
            }`}
          >
            All
          </button>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-12 text-white/40">Loading...</div>
      ) : flaggedComments.length === 0 ? (
        <div className="glass-card p-12 text-center">
          <MessageSquare size={48} className="mx-auto mb-4 text-white/20" />
          <p className="text-white/40">No flagged comments to review</p>
        </div>
      ) : (
        <div className="space-y-4">
          {flaggedComments.map((comment) => (
            <div key={comment.id} className="glass-card p-6 hover:border-[#8FFBB9]/20 transition-all">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-3">
                    <span className="font-bold text-white">@{comment.username}</span>
                    <span className={`px-2 py-1 text-xs font-bold uppercase rounded border ${getSeverityColor(comment.severity)}`}>
                      {comment.severity}
                    </span>
                    <span className={`px-2 py-1 text-xs font-bold uppercase rounded border ${
                      comment.status === 'hidden' ? 'text-orange-400 bg-orange-400/10 border-orange-400/20' :
                      comment.status === 'approved' ? 'text-green-400 bg-green-400/10 border-green-400/20' :
                      'text-red-500 bg-red-500/10 border-red-500/20'
                    }`}>
                      {comment.status}
                    </span>
                  </div>
                  <p className="text-white/80 mb-3">{comment.text}</p>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs text-white/40">Flagged words:</span>
                    {comment.flaggedWords?.map((word, idx) => (
                      <span key={idx} className="px-2 py-1 bg-red-500/20 text-red-400 text-xs font-bold rounded border border-red-500/30">
                        {word}
                      </span>
                    ))}
                  </div>
                </div>
                {comment.status === 'hidden' && (
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleApprove(comment.id, comment.postOwnerId || '')}
                      className="px-4 py-2 bg-green-500/20 text-green-400 font-bold text-sm rounded-xl hover:bg-green-500 hover:text-white transition-all flex items-center gap-2"
                      title="Approve and show comment"
                    >
                      <CheckCircle size={16} />
                      Approve
                    </button>
                    <button
                      onClick={() => handleReject(comment.id, comment.userId, comment.postOwnerId || '')}
                      className="px-4 py-2 bg-red-500/20 text-red-500 font-bold text-sm rounded-xl hover:bg-red-500 hover:text-white transition-all flex items-center gap-2"
                      title="Reject and keep hidden"
                    >
                      <XCircle size={16} />
                      Reject
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default CommentModerationPanel;
