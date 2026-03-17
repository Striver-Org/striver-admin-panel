import React, { useState } from 'react';
import { getFirestore, collection, doc, setDoc, getDoc } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';

interface VulgarWord {
  word: string;
  originalWord: string;
  severity: 'low' | 'medium' | 'high';
  category: string;
  enabled: boolean;
}

export default function BulkVulgarWordsImport() {
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [results, setResults] = useState({ success: 0, failed: 0, skipped: 0 });
  const [logs, setLogs] = useState<string[]>([]);

  const addLog = (message: string) => {
    setLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] ${message}`]);
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const words: VulgarWord[] = JSON.parse(e.target?.result as string);
        await importWords(words);
      } catch (error) {
        addLog(`❌ Error parsing JSON: ${error}`);
      }
    };
    reader.readAsText(file);
  };

  const importWords = async (words: VulgarWord[]) => {
    setImporting(true);
    setProgress({ current: 0, total: words.length });
    setResults({ success: 0, failed: 0, skipped: 0 });
    setLogs([]);

    const db = getFirestore();
    const auth = getAuth();

    if (!auth.currentUser) {
      addLog('❌ Not authenticated');
      setImporting(false);
      return;
    }

    addLog(`📄 Starting import of ${words.length} vulgar words...`);

    for (let i = 0; i < words.length; i++) {
      const word = words[i];
      
      try {
        // Create document ID from word
        const wordId = word.word.toLowerCase().replace(/[^a-z0-9]/g, '_');
        
        // Check if word exists
        const wordDoc = await getDoc(doc(db, 'vulgar_words', wordId));
        
        if (wordDoc.exists()) {
          addLog(`⚠️  Skipped: "${word.word}" (already exists)`);
          setResults(prev => ({ ...prev, skipped: prev.skipped + 1 }));
          setProgress({ current: i + 1, total: words.length });
          continue;
        }

        // Import word
        await setDoc(doc(db, 'vulgar_words', wordId), {
          ...word,
          addedAt: new Date(),
          addedBy: auth.currentUser.uid
        });
        
        addLog(`✓ Imported: "${word.word}" (${word.severity} - ${word.category})`);
        setResults(prev => ({ ...prev, success: prev.success + 1 }));
      } catch (error: any) {
        addLog(`❌ Failed: "${word.word}" - ${error.message}`);
        setResults(prev => ({ ...prev, failed: prev.failed + 1 }));
      }

      setProgress({ current: i + 1, total: words.length });

      // Small delay every 50 words to avoid rate limits
      if (i % 50 === 49) {
        await new Promise(resolve => setTimeout(resolve, 500));
      }
    }

    addLog('✅ Import complete!');
    setImporting(false);
  };

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-6">Bulk Vulgar Words Import</h1>

      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <h2 className="text-lg font-semibold mb-4">Upload JSON File</h2>
        <p className="text-gray-600 mb-4">
          Upload a JSON file containing vulgar words with the following format:
        </p>
        <pre className="bg-gray-100 p-4 rounded text-sm mb-4 overflow-x-auto">
{`[
  {
    "word": "example",
    "originalWord": "Example",
    "severity": "high",
    "category": "profanity",
    "enabled": true
  }
]`}
        </pre>
        
        <input
          type="file"
          accept=".json"
          onChange={handleFileUpload}
          disabled={importing}
          className="block w-full text-sm text-gray-500
            file:mr-4 file:py-2 file:px-4
            file:rounded-full file:border-0
            file:text-sm file:font-semibold
            file:bg-blue-50 file:text-blue-700
            hover:file:bg-blue-100
            disabled:opacity-50"
        />
      </div>

      {importing && (
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-lg font-semibold mb-4">Import Progress</h2>
          
          <div className="mb-4">
            <div className="flex justify-between text-sm mb-2">
              <span>Progress</span>
              <span>{progress.current} / {progress.total}</span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-2">
              <div
                className="bg-blue-600 h-2 rounded-full transition-all"
                style={{ width: `${(progress.current / progress.total) * 100}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 text-center">
            <div className="bg-green-50 p-3 rounded">
              <div className="text-2xl font-bold text-green-600">{results.success}</div>
              <div className="text-sm text-gray-600">Success</div>
            </div>
            <div className="bg-yellow-50 p-3 rounded">
              <div className="text-2xl font-bold text-yellow-600">{results.skipped}</div>
              <div className="text-sm text-gray-600">Skipped</div>
            </div>
            <div className="bg-red-50 p-3 rounded">
              <div className="text-2xl font-bold text-red-600">{results.failed}</div>
              <div className="text-sm text-gray-600">Failed</div>
            </div>
          </div>
        </div>
      )}

      {logs.length > 0 && (
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-lg font-semibold mb-4">Import Log</h2>
          <div className="bg-gray-900 text-gray-100 p-4 rounded font-mono text-sm h-96 overflow-y-auto">
            {logs.map((log, index) => (
              <div key={index} className="mb-1">{log}</div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
