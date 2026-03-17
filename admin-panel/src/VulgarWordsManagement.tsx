import React, { useState, useEffect } from 'react';
import { collection, addDoc, deleteDoc, doc, onSnapshot, serverTimestamp, query, orderBy } from 'firebase/firestore';
import { db } from './firebase';
import { Plus, Trash2, AlertTriangle, Shield } from 'lucide-react';

interface VulgarWord {
  id: string;
  word: string;
  severity: 'mild' | 'moderate' | 'severe';
  addedBy: string;
  addedAt: any;
}

const VulgarWordsManagement = () => {
  const [words, setWords] = useState<VulgarWord[]>([]);
  const [newWord, setNewWord] = useState('');
  const [severity, setSeverity] = useState<'mild' | 'moderate' | 'severe'>('moderate');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const q = query(collection(db, 'vulgar_words'), orderBy('addedAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const wordsData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as VulgarWord[];
      setWords(wordsData);
    });
    return () => unsubscribe();
  }, []);

  const handleAddWord = async () => {
    if (!newWord.trim()) return;

    setLoading(true);
    try {
      await addDoc(collection(db, 'vulgar_words'), {
        word: newWord.toLowerCase().trim(),
        severity,
        addedBy: 'admin',
        addedAt: serverTimestamp()
      });
      setNewWord('');
      setSeverity('moderate');
    } catch (error) {
      console.error('Error adding word:', error);
      alert('Failed to add word');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteWord = async (wordId: string) => {
    if (!confirm('Remove this word from the filter list?')) return;

    try {
      await deleteDoc(doc(db, 'vulgar_words', wordId));
    } catch (error) {
      console.error('Error deleting word:', error);
      alert('Failed to delete word');
    }
  };

  const getSeverityColor = (sev: string) => {
    switch (sev) {
      case 'mild': return 'text-yellow-400 bg-yellow-400/10 border-yellow-400/20';
      case 'moderate': return 'text-orange-400 bg-orange-400/10 border-orange-400/20';
      case 'severe': return 'text-red-500 bg-red-500/10 border-red-500/20';
      default: return 'text-white/40';
    }
  };

  return (
    <div className="space-y-8 max-w-[1400px] mx-auto pb-20">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-4xl font-black italic uppercase tracking-tighter text-[#8FFBB9]">
            Vulgar Words Filter
          </h2>
          <p className="text-sm text-white/40 mt-2">
            Manage prohibited words. Comments containing these will be auto-hidden and flagged for review.
          </p>
        </div>
        <div className="flex items-center gap-3 px-4 py-2 bg-[#8FFBB9]/10 border border-[#8FFBB9]/20 rounded-xl">
          <Shield className="text-[#8FFBB9]" size={20} />
          <span className="text-sm font-bold text-white/60">
            {words.length} words filtered
          </span>
        </div>
      </div>

      {/* Add New Word */}
      <div className="glass-card p-8">
        <h3 className="text-xl font-black uppercase tracking-tight mb-6">Add New Word</h3>
        <div className="flex gap-4">
          <input
            type="text"
            value={newWord}
            onChange={(e) => setNewWord(e.target.value)}
            placeholder="Enter word to filter..."
            className="flex-1 px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-white/30 focus:outline-none focus:border-[#8FFBB9]/50"
            onKeyPress={(e) => e.key === 'Enter' && handleAddWord()}
          />
          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value as any)}
            className="px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white focus:outline-none focus:border-[#8FFBB9]/50"
          >
            <option value="mild">Mild</option>
            <option value="moderate">Moderate</option>
            <option value="severe">Severe</option>
          </select>
          <button
            onClick={handleAddWord}
            disabled={loading || !newWord.trim()}
            className="px-6 py-3 bg-[#8FFBB9] text-[#050811] font-black text-sm uppercase rounded-xl hover:bg-[#7FE5A9] transition-all disabled:opacity-50 flex items-center gap-2"
          >
            <Plus size={18} />
            Add Word
          </button>
        </div>
        <div className="mt-4 flex items-start gap-2 text-xs text-white/40">
          <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" />
          <p>Words are case-insensitive. Variations and partial matches will also be detected.</p>
        </div>
      </div>

      {/* Words List */}
      <div className="glass-card p-8">
        <h3 className="text-xl font-black uppercase tracking-tight mb-6">
          Filtered Words ({words.length})
        </h3>
        {words.length === 0 ? (
          <div className="text-center py-12 text-white/40">
            <Shield size={48} className="mx-auto mb-4 opacity-20" />
            <p>No words added yet. Add words to start filtering comments.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {words.map((word) => (
              <div
                key={word.id}
                className="flex items-center justify-between p-4 bg-white/5 border border-white/10 rounded-xl hover:border-white/20 transition-all"
              >
                <div className="flex-1">
                  <p className="font-bold text-white">{word.word}</p>
                  <span className={`inline-block mt-2 px-2 py-1 text-xs font-bold uppercase rounded border ${getSeverityColor(word.severity)}`}>
                    {word.severity}
                  </span>
                </div>
                <button
                  onClick={() => handleDeleteWord(word.id)}
                  className="p-2 text-red-500 hover:bg-red-500/20 rounded-lg transition-all"
                  title="Remove word"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default VulgarWordsManagement;
