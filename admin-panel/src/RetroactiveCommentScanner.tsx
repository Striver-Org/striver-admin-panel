import React, { useState } from 'react';
import { collection, getDocs, doc, updateDoc, setDoc, addDoc, serverTimestamp, query, where } from 'firebase/firestore';
import { db } from './firebase';
import { AlertTriangle, Play, CheckCircle, XCircle, Loader } from 'lucide-react';

interface ScanResult {
  totalScanned: number;
  alreadyFlagged: number;
  newlyFlagged: number;
  cleanComments: number;
  flaggedComments: Array<{
    id: string;
    text: string;
    words: string[];
    severity: string;
  }>;
}

const RetroactiveCommentScanner = () => {
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentComment, setCurrentComment] = useState('');
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState('');

  const scanComments = async () => {
    setScanning(true);
    setProgress(0);
    setError('');
    setResult(null);

    try {
      // Step 1: Load vulgar words
      setCurrentComment('Loading vulgar words...');
      const vulgarWordsSnapshot = await getDocs(
        query(collection(db, 'vulgar_words'), where('enabled', '==', true))
      );
      
      const vulgarWords = vulgarWordsSnapshot.docs.map(doc => ({
        word: doc.data().word,
        severity: doc.data().severity
      }));

      if (vulgarWords.length === 0) {
        setError('No vulgar words found in database. Please import vulgar words first.');
        setScanning(false);
        return;
      }

      console.log(`Loaded ${vulgarWords.length} vulgar words`);

      // Step 2: Get all comments
      setCurrentComment('Fetching all comments...');
      const commentsSnapshot = await getDocs(collection(db, 'comments'));
      const totalComments = commentsSnapshot.size;

      console.log(`Found ${totalComments} total comments`);

      // Step 3: Scan each comment
      let scannedCount = 0;
      let flaggedCount = 0;
      let alreadyFlaggedCount = 0;
      let cleanCount = 0;
      const flaggedCommentsList: ScanResult['flaggedComments'] = [];

      for (const commentDoc of commentsSnapshot.docs) {
        const commentData = commentDoc.data();
        const commentId = commentDoc.id;
        const commentText = commentData.text?.toLowerCase() || '';
        
        scannedCount++;
        setProgress(Math.round((scannedCount / totalComments) * 100));
        setCurrentComment(`Scanning comment ${scannedCount}/${totalComments}...`);

        // Skip if already flagged
        if (commentData.hidden === true || commentData.moderationStatus === 'flagged') {
          alreadyFlaggedCount++;
          continue;
        }

        // Check for vulgar words
        const flaggedWords: Array<{ word: string; severity: string }> = [];
        
        for (const { word, severity } of vulgarWords) {
          const regex = new RegExp(`\\b${escapeRegex(word)}\\b`, 'i');
          if (regex.test(commentText)) {
            flaggedWords.push({ word, severity });
          }
        }

        if (flaggedWords.length > 0) {
          // Found vulgar words - flag this comment
          flaggedCount++;
          
          // Determine highest severity
          const severities = flaggedWords.map(fw => fw.severity);
          const highestSeverity = severities.includes('high') ? 'high' :
                                 severities.includes('medium') ? 'medium' : 'low';

          console.log(`Flagging comment ${commentId} with ${flaggedWords.length} vulgar words`);

          // Get post owner
          let postOwnerId = null;
          if (commentData.postId) {
            try {
              const postDoc = await getDocs(
                query(collection(db, 'posts'), where('__name__', '==', commentData.postId))
              );
              if (!postDoc.empty) {
                postOwnerId = postDoc.docs[0].data().userId;
              }
            } catch (e) {
              console.error('Error getting post owner:', e);
            }
          }

          // Update comment to hide it
          await updateDoc(doc(db, 'comments', commentId), {
            hidden: true,
            moderationStatus: 'flagged',
            flaggedAt: serverTimestamp(),
            retroactivelyFlagged: true
          });

          // Create flagged comment record
          await setDoc(doc(db, 'flagged_comments', commentId), {
            commentId,
            postId: commentData.postId || null,
            userId: commentData.userId,
            username: commentData.username || 'Unknown',
            text: commentData.text,
            flaggedWords: flaggedWords.map(fw => fw.word),
            severity: highestSeverity,
            status: 'hidden',
            flaggedAt: serverTimestamp(),
            postOwnerId,
            postOwnerNotified: false,
            retroactivelyFlagged: true
          });

          // Notify post owner
          if (postOwnerId && postOwnerId !== commentData.userId) {
            await addDoc(collection(db, 'users', postOwnerId, 'notifications'), {
              type: 'comment_flagged',
              title: 'Comment Flagged for Review',
              message: 'A comment on your post contains potentially inappropriate content and has been hidden pending review.',
              commentId,
              postId: commentData.postId,
              read: false,
              timestamp: serverTimestamp(),
              actionable: true
            });

            // Update notification status
            await updateDoc(doc(db, 'flagged_comments', commentId), {
              postOwnerNotified: true
            });
          }

          // Notify commenter
          if (commentData.userId) {
            await addDoc(collection(db, 'users', commentData.userId, 'notifications'), {
              type: 'comment_under_review',
              title: 'Comment Under Review',
              message: 'Your comment is being reviewed for community guidelines compliance. It will be visible once approved.',
              commentId,
              postId: commentData.postId,
              read: false,
              timestamp: serverTimestamp()
            });
          }

          flaggedCommentsList.push({
            id: commentId,
            text: commentData.text?.substring(0, 100) || '',
            words: flaggedWords.map(fw => fw.word),
            severity: highestSeverity
          });
        } else {
          cleanCount++;
        }
      }

      // Set final result
      setResult({
        totalScanned: scannedCount,
        alreadyFlagged: alreadyFlaggedCount,
        newlyFlagged: flaggedCount,
        cleanComments: cleanCount,
        flaggedComments: flaggedCommentsList
      });

      setCurrentComment('Scan complete!');
      setProgress(100);
    } catch (err: any) {
      console.error('Error scanning comments:', err);
      setError(err.message || 'An error occurred during scanning');
    } finally {
      setScanning(false);
    }
  };

  const escapeRegex = (str: string) => {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  };

  return (
    <div className="space-y-8 max-w-[1600px] mx-auto pb-20">
      <div>
        <h2 className="text-4xl font-black italic uppercase tracking-tighter text-[#8FFBB9]">
          Retroactive Comment Scanner
        </h2>
        <p className="text-sm text-white/40 mt-2">
          Scan all existing comments for vulgar words and flag them automatically
        </p>
      </div>

      {!result && !scanning && (
        <div className="glass-card p-8">
          <div className="flex items-start gap-4 mb-6">
            <AlertTriangle className="text-yellow-400 flex-shrink-0" size={24} />
            <div>
              <h3 className="text-lg font-bold text-white mb-2">What This Does</h3>
              <ul className="text-white/60 space-y-2 text-sm">
                <li>• Scans ALL existing comments in the database</li>
                <li>• Checks each comment against the vulgar words list</li>
                <li>• Automatically hides comments with vulgar words</li>
                <li>• Creates flagged_comments records</li>
                <li>• Sends notifications to post owners and commenters</li>
                <li>• Skips comments that are already flagged</li>
              </ul>
            </div>
          </div>

          <div className="bg-yellow-400/10 border border-yellow-400/20 rounded-xl p-4 mb-6">
            <p className="text-yellow-400 text-sm font-bold mb-2">⚠️ Important Notes:</p>
            <ul className="text-yellow-400/80 text-sm space-y-1">
              <li>• This may take several minutes for large databases</li>
              <li>• Users will receive notifications about flagged comments</li>
              <li>• You can review and approve/reject flagged comments after scanning</li>
              <li>• Safe to run multiple times (skips already flagged comments)</li>
            </ul>
          </div>

          <button
            onClick={scanComments}
            disabled={scanning}
            className="w-full px-6 py-4 bg-[#8FFBB9] text-[#050811] font-bold text-lg rounded-xl hover:bg-[#7FEB9F] transition-all flex items-center justify-center gap-3"
          >
            <Play size={20} />
            Start Scanning Comments
          </button>
        </div>
      )}

      {scanning && (
        <div className="glass-card p-8">
          <div className="flex items-center justify-center gap-3 mb-6">
            <Loader className="animate-spin text-[#8FFBB9]" size={24} />
            <span className="text-xl font-bold text-white">Scanning in progress...</span>
          </div>

          <div className="mb-4">
            <div className="flex justify-between text-sm text-white/60 mb-2">
              <span>{currentComment}</span>
              <span>{progress}%</span>
            </div>
            <div className="w-full bg-white/10 rounded-full h-3 overflow-hidden">
              <div
                className="bg-[#8FFBB9] h-full transition-all duration-300 rounded-full"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          <p className="text-center text-white/40 text-sm">
            Please wait... This may take a few minutes.
          </p>
        </div>
      )}

      {error && (
        <div className="glass-card p-8 border-red-500/20">
          <div className="flex items-start gap-4">
            <XCircle className="text-red-500 flex-shrink-0" size={24} />
            <div>
              <h3 className="text-lg font-bold text-red-500 mb-2">Error</h3>
              <p className="text-white/60">{error}</p>
            </div>
          </div>
        </div>
      )}

      {result && (
        <div className="space-y-6">
          <div className="glass-card p-8">
            <div className="flex items-center gap-3 mb-6">
              <CheckCircle className="text-[#8FFBB9]" size={32} />
              <h3 className="text-2xl font-bold text-white">Scan Complete!</h3>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              <div className="bg-white/5 rounded-xl p-4">
                <div className="text-3xl font-black text-white mb-1">{result.totalScanned}</div>
                <div className="text-sm text-white/40">Total Scanned</div>
              </div>
              <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4">
                <div className="text-3xl font-black text-red-500 mb-1">{result.newlyFlagged}</div>
                <div className="text-sm text-red-400">Newly Flagged</div>
              </div>
              <div className="bg-yellow-400/10 border border-yellow-400/20 rounded-xl p-4">
                <div className="text-3xl font-black text-yellow-400 mb-1">{result.alreadyFlagged}</div>
                <div className="text-sm text-yellow-400/80">Already Flagged</div>
              </div>
              <div className="bg-green-500/10 border border-green-500/20 rounded-xl p-4">
                <div className="text-3xl font-black text-green-500 mb-1">{result.cleanComments}</div>
                <div className="text-sm text-green-400">Clean Comments</div>
              </div>
            </div>

            {result.newlyFlagged > 0 && (
              <div className="bg-[#8FFBB9]/10 border border-[#8FFBB9]/20 rounded-xl p-4">
                <p className="text-[#8FFBB9] font-bold mb-2">✅ Next Steps:</p>
                <ul className="text-white/80 text-sm space-y-1">
                  <li>• All flagged comments have been hidden</li>
                  <li>• Post owners and commenters have been notified</li>
                  <li>• Review flagged comments in the "Comment Moderation" tab</li>
                  <li>• Approve false positives or reject inappropriate content</li>
                </ul>
              </div>
            )}

            <button
              onClick={() => setResult(null)}
              className="mt-6 px-6 py-3 bg-white/10 text-white font-bold rounded-xl hover:bg-white/20 transition-all"
            >
              Scan Again
            </button>
          </div>

          {result.flaggedComments.length > 0 && (
            <div className="glass-card p-8">
              <h3 className="text-xl font-bold text-white mb-4">
                Newly Flagged Comments ({result.flaggedComments.length})
              </h3>
              <div className="space-y-3 max-h-96 overflow-y-auto">
                {result.flaggedComments.map((comment, idx) => (
                  <div key={idx} className="bg-white/5 rounded-xl p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <span className={`px-2 py-1 text-xs font-bold uppercase rounded border ${
                        comment.severity === 'high' ? 'text-red-500 bg-red-500/10 border-red-500/20' :
                        comment.severity === 'medium' ? 'text-orange-400 bg-orange-400/10 border-orange-400/20' :
                        'text-yellow-400 bg-yellow-400/10 border-yellow-400/20'
                      }`}>
                        {comment.severity}
                      </span>
                      <span className="text-xs text-white/40">ID: {comment.id}</span>
                    </div>
                    <p className="text-white/80 text-sm mb-2">{comment.text}...</p>
                    <div className="flex gap-2 flex-wrap">
                      {comment.words.map((word, widx) => (
                        <span key={widx} className="px-2 py-1 bg-red-500/20 text-red-400 text-xs font-bold rounded">
                          {word}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default RetroactiveCommentScanner;
