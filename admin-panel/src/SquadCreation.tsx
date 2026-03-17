import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { db, auth } from './firebase';
import { collection, query, getDocs, doc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { Users, Search, AlertCircle, CheckCircle2, Link as LinkIcon, Copy, Crown, DollarSign } from 'lucide-react';

interface User {
    id: string;
    username: string;
    displayName: string;
    email: string;
}

interface Squad {
    id: string;
    name: string;
    description: string;
    memberCount: number;
    isPremium?: boolean;
    price?: number;
    currency?: string;
}

const SquadCreation = () => {
    const [users, setUsers] = useState<User[]>([]);
    const [squads, setSquads] = useState<Squad[]>([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [squadSearchTerm, setSquadSearchTerm] = useState('');
    const [formData, setFormData] = useState({
        name: '',
        description: '',
        creatorId: '',
        category: 'general',
        isPrivate: false
    });
    const [premiumData, setPremiumData] = useState({
        squadId: '',
        price: '9.99',
        currency: 'usd',
        splitPercentage: '10'
    });
    const [loading, setLoading] = useState(false);
    const [loadingUsers, setLoadingUsers] = useState(true);
    const [loadingSquads, setLoadingSquads] = useState(true);
    const [upgradingSquad, setUpgradingSquad] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState<any>(null);
    const [upgradeSuccess, setUpgradeSuccess] = useState('');

    useEffect(() => {
        loadUsers();
        loadSquads();
    }, []);

    const loadUsers = async () => {
        setLoadingUsers(true);
        try {
            const usersSnapshot = await getDocs(collection(db, 'users'));
            const usersList = usersSnapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            })) as User[];
            setUsers(usersList);
        } catch (error) {
            console.error('Failed to load users:', error);
        } finally {
            setLoadingUsers(false);
        }
    };

    const loadSquads = async () => {
        setLoadingSquads(true);
        try {
            const squadsSnapshot = await getDocs(collection(db, 'squads'));
            const squadsList = squadsSnapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            })) as Squad[];
            setSquads(squadsList);
        } catch (error) {
            console.error('Failed to load squads:', error);
        } finally {
            setLoadingSquads(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        setSuccess(null);

        try {
            if (!auth.currentUser) {
                throw new Error('Not authenticated');
            }

            // Generate squad ID
            const squadId = `squad_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

            // Create squad document directly in Firestore
            const squadData = {
                name: formData.name.trim(),
                description: formData.description.trim(),
                creatorId: formData.creatorId,
                category: formData.category,
                isPrivate: formData.isPrivate,
                memberCount: 1,
                members: [formData.creatorId],
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
                createdBy: auth.currentUser.uid,
                createdByEmail: auth.currentUser.email,
                status: 'active',
                maxMembers: 100,
                settings: {
                    allowInvites: true,
                    requireApproval: formData.isPrivate,
                    allowMemberPosts: true
                }
            };

            await setDoc(doc(db, 'squads', squadId), squadData);

            // Generate waitlist deep link
            const waitlistLink = `striver://squad-waitlist/${squadId}`;

            setSuccess({
                message: 'Squad created successfully!',
                squadName: formData.name,
                squadId: squadId,
                waitlistLink: waitlistLink
            });

            // Reset form
            setFormData({
                name: '',
                description: '',
                creatorId: '',
                category: 'general',
                isPrivate: false
            });
        } catch (err: any) {
            console.error('Create squad error:', err);
            setError(err.message || 'Failed to create squad');
        } finally {
            setLoading(false);
        }
    };

    const copyToClipboard = (text: string) => {
        navigator.clipboard.writeText(text);
        alert('Copied to clipboard!');
    };

    const handleUpgradeToPremium = async (e: React.FormEvent) => {
        e.preventDefault();
        setUpgradingSquad(true);
        setError('');
        setUpgradeSuccess('');

        try {
            const price = parseFloat(premiumData.price);
            if (isNaN(price) || price <= 0) {
                throw new Error('Invalid price');
            }

            await updateDoc(doc(db, 'squads', premiumData.squadId), {
                isPremium: true,
                price: price,
                currency: premiumData.currency,
                splitPercentage: parseFloat(premiumData.splitPercentage) || 0,
                updatedAt: serverTimestamp()
            });

            setUpgradeSuccess(`Squad upgraded to premium successfully! Price: $${price}`);
            setPremiumData({ squadId: '', price: '9.99', currency: 'usd', splitPercentage: '10' });
            
            // Reload squads
            await loadSquads();
        } catch (err: any) {
            console.error('Upgrade error:', err);
            setError(err.message || 'Failed to upgrade squad');
        } finally {
            setUpgradingSquad(false);
        }
    };

    const filteredUsers = users.filter(u =>
        !searchTerm ||
        u.username?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        u.displayName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        u.email?.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const filteredSquads = squads.filter(s =>
        !squadSearchTerm ||
        s.name?.toLowerCase().includes(squadSearchTerm.toLowerCase()) ||
        s.id?.toLowerCase().includes(squadSearchTerm.toLowerCase())
    );

    const selectedUser = users.find(u => u.id === formData.creatorId);
    const selectedSquad = squads.find(s => s.id === premiumData.squadId);

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-10 max-w-[1200px] mx-auto pb-40"
        >
            <div>
                <h3 className="text-4xl font-black italic uppercase tracking-tighter text-[#8FFBB9]">
                    Squad Management
                </h3>
                <p className="text-[10px] font-black text-white/20 uppercase tracking-[0.4em] mt-2">
                    Create squads and manage premium upgrades
                </p>
            </div>

            {error && (
                <div className="glass-card p-6 bg-red-500/10 border-red-500/20 flex items-start gap-4">
                    <AlertCircle className="text-red-400 shrink-0" size={20} />
                    <p className="text-sm text-red-400">{error}</p>
                </div>
            )}

            {success && (
                <div className="glass-card p-8 bg-[#8FFBB9]/10 border-[#8FFBB9]/20 space-y-6">
                    <div className="flex items-start gap-4">
                        <CheckCircle2 className="text-[#8FFBB9] shrink-0" size={20} />
                        <div className="flex-1">
                            <p className="text-sm text-[#8FFBB9] font-bold mb-4">{success.message}</p>
                            <div className="space-y-3">
                                <div>
                                    <p className="text-[10px] text-white/40 uppercase tracking-widest mb-1">Squad Name</p>
                                    <p className="text-white font-bold">{success.squadName}</p>
                                </div>
                                <div>
                                    <p className="text-[10px] text-white/40 uppercase tracking-widest mb-1">Squad ID</p>
                                    <p className="text-white/60 text-sm font-mono">{success.squadId}</p>
                                </div>
                                <div>
                                    <p className="text-[10px] text-white/40 uppercase tracking-widest mb-2">Waitlist Deep Link</p>
                                    <div className="flex items-center gap-3 bg-white/5 p-4 rounded-xl border border-white/10">
                                        <LinkIcon size={16} className="text-[#8FFBB9] shrink-0" />
                                        <code className="text-sm text-white/80 flex-1 break-all">{success.waitlistLink}</code>
                                        <button
                                            onClick={() => copyToClipboard(success.waitlistLink)}
                                            className="p-2 bg-[#8FFBB9]/20 rounded-lg hover:bg-[#8FFBB9]/30 transition-all"
                                        >
                                            <Copy size={16} className="text-[#8FFBB9]" />
                                        </button>
                                    </div>
                                    <p className="text-[9px] text-white/20 mt-2">Creator can share this link for users to join the waitlist</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {upgradeSuccess && (
                <div className="glass-card p-6 bg-yellow-500/10 border-yellow-500/20 flex items-start gap-4">
                    <Crown className="text-yellow-400 shrink-0" size={20} />
                    <p className="text-sm text-yellow-400 font-bold">{upgradeSuccess}</p>
                </div>
            )}

            {/* Premium Upgrade Section */}
            <div className="glass-card p-10 space-y-8">
                <div className="flex items-center gap-3">
                    <Crown className="text-yellow-400" size={24} />
                    <h4 className="text-2xl font-black italic uppercase tracking-tighter text-yellow-400">
                        Upgrade Squad to Premium
                    </h4>
                </div>

                <form onSubmit={handleUpgradeToPremium} className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    <div className="space-y-6">
                        <div className="space-y-3">
                            <label className="text-[10px] font-black uppercase tracking-widest text-white/40">
                                Search Squad
                            </label>
                            <div className="relative">
                                <Search className="absolute left-6 top-1/2 -translate-y-1/2 text-white/20" size={20} />
                                <input
                                    type="text"
                                    value={squadSearchTerm}
                                    onChange={(e) => setSquadSearchTerm(e.target.value)}
                                    placeholder="Search squads..."
                                    className="w-full bg-white/5 border border-white/10 rounded-xl pl-16 pr-6 py-4 text-sm focus:outline-none focus:border-yellow-400/40 focus:bg-white/[0.06] transition-all"
                                />
                            </div>
                        </div>

                        <div className="space-y-2 max-h-[300px] overflow-y-auto custom-scrollbar">
                            {loadingSquads ? (
                                <p className="text-center text-white/40 py-10">Loading squads...</p>
                            ) : filteredSquads.length === 0 ? (
                                <p className="text-center text-white/40 py-10">No squads found</p>
                            ) : (
                                filteredSquads.map(squad => (
                                    <button
                                        key={squad.id}
                                        type="button"
                                        onClick={() => setPremiumData({ ...premiumData, squadId: squad.id })}
                                        className={`w-full p-4 rounded-xl border transition-all text-left ${premiumData.squadId === squad.id
                                                ? 'bg-yellow-400/10 border-yellow-400/40'
                                                : 'bg-white/[0.02] border-white/5 hover:bg-white/[0.04]'
                                            }`}
                                    >
                                        <div className="flex items-start justify-between">
                                            <div>
                                                <p className="text-sm font-bold text-white">{squad.name}</p>
                                                <p className="text-[10px] text-white/40">{squad.memberCount} members</p>
                                            </div>
                                            {squad.isPremium && (
                                                <div className="flex items-center gap-1 px-2 py-1 bg-yellow-400/20 rounded-lg">
                                                    <Crown size={12} className="text-yellow-400" />
                                                    <span className="text-[9px] text-yellow-400 font-bold">${squad.price}</span>
                                                </div>
                                            )}
                                        </div>
                                    </button>
                                ))
                            )}
                        </div>
                    </div>

                    <div className="space-y-6">
                        <div className="space-y-3">
                            <label className="text-[10px] font-black uppercase tracking-widest text-white/40">
                                Price (USD)
                            </label>
                            <div className="relative">
                                <DollarSign className="absolute left-6 top-1/2 -translate-y-1/2 text-white/20" size={20} />
                                <input
                                    type="number"
                                    step="0.01"
                                    min="0.01"
                                    value={premiumData.price}
                                    onChange={(e) => setPremiumData({ ...premiumData, price: e.target.value })}
                                    required
                                    className="w-full bg-white/5 border border-white/10 rounded-xl pl-16 pr-6 py-4 text-sm focus:outline-none focus:border-yellow-400/40 focus:bg-white/[0.06] transition-all"
                                    placeholder="9.99"
                                />
                            </div>
                        </div>

                        <div className="space-y-3">
                            <label className="text-[10px] font-black uppercase tracking-widest text-white/40">
                                Platform Split (%)
                            </label>
                            <div className="relative">
                                <input
                                    type="number"
                                    step="1"
                                    min="0"
                                    max="100"
                                    value={premiumData.splitPercentage}
                                    onChange={(e) => setPremiumData({ ...premiumData, splitPercentage: e.target.value })}
                                    required
                                    className="w-full bg-white/5 border border-white/10 rounded-xl px-6 py-4 text-sm focus:outline-none focus:border-yellow-400/40 focus:bg-white/[0.06] transition-all"
                                    placeholder="10"
                                />
                            </div>
                        </div>


                        {selectedSquad && (
                            <div className="p-4 bg-yellow-400/10 border border-yellow-400/20 rounded-xl">
                                <p className="text-[10px] text-yellow-400 uppercase tracking-widest mb-2">Selected Squad</p>
                                <p className="text-white font-bold">{selectedSquad.name}</p>
                                <p className="text-white/40 text-sm">{selectedSquad.memberCount} members</p>
                                {selectedSquad.isPremium && (
                                    <p className="text-yellow-400 text-xs mt-2">Currently Premium: ${selectedSquad.price}</p>
                                )}
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={upgradingSquad || !premiumData.squadId}
                            className="w-full flex items-center justify-center gap-3 px-8 py-5 bg-yellow-400 text-[#050811] rounded-xl font-black text-sm uppercase tracking-widest hover:bg-yellow-300 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {upgradingSquad ? (
                                <>Upgrading...</>
                            ) : (
                                <>
                                    <Crown size={18} />
                                    Upgrade to Premium
                                </>
                            )}
                        </button>
                    </div>
                </form>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
                {/* Squad Form */}
                <form onSubmit={handleSubmit} className="glass-card p-10 space-y-8">
                    <h4 className="text-xl font-black italic uppercase tracking-tighter text-white">Squad Details</h4>

                    <div className="space-y-3">
                        <label className="text-[10px] font-black uppercase tracking-widest text-white/40">
                            Squad Name
                        </label>
                        <input
                            type="text"
                            value={formData.name}
                            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                            required
                            className="w-full bg-white/5 border border-white/10 rounded-xl px-6 py-4 text-sm focus:outline-none focus:border-[#8FFBB9]/40 focus:bg-white/[0.06] transition-all"
                            placeholder="Elite Athletes"
                        />
                    </div>

                    <div className="space-y-3">
                        <label className="text-[10px] font-black uppercase tracking-widest text-white/40">
                            Description
                        </label>
                        <textarea
                            value={formData.description}
                            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                            rows={4}
                            className="w-full bg-white/5 border border-white/10 rounded-xl px-6 py-4 text-sm focus:outline-none focus:border-[#8FFBB9]/40 focus:bg-white/[0.06] transition-all resize-none"
                            placeholder="Squad description..."
                        />
                    </div>

                    <div className="space-y-3">
                        <label className="text-[10px] font-black uppercase tracking-widest text-white/40">
                            Category
                        </label>
                        <select
                            value={formData.category}
                            onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                            className="w-full bg-white/5 border border-white/10 rounded-xl px-6 py-4 text-sm focus:outline-none focus:border-[#8FFBB9]/40 focus:bg-white/[0.06] transition-all"
                        >
                            <option value="general">General</option>
                            <option value="fitness">Fitness</option>
                            <option value="sports">Sports</option>
                            <option value="training">Training</option>
                            <option value="nutrition">Nutrition</option>
                        </select>
                    </div>

                    <div className="flex items-center gap-3">
                        <input
                            type="checkbox"
                            id="isPrivate"
                            checked={formData.isPrivate}
                            onChange={(e) => setFormData({ ...formData, isPrivate: e.target.checked })}
                            className="w-5 h-5 rounded border-white/10 bg-white/5"
                        />
                        <label htmlFor="isPrivate" className="text-sm text-white/60">
                            Private Squad (invite only)
                        </label>
                    </div>

                    {selectedUser && (
                        <div className="p-4 bg-[#8FFBB9]/10 border border-[#8FFBB9]/20 rounded-xl">
                            <p className="text-[10px] text-[#8FFBB9] uppercase tracking-widest mb-2">Selected Creator</p>
                            <p className="text-white font-bold">{selectedUser.displayName || selectedUser.username}</p>
                            <p className="text-white/40 text-sm">@{selectedUser.username}</p>
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={loading || !formData.creatorId}
                        className="w-full flex items-center justify-center gap-3 px-8 py-5 bg-[#8FFBB9] text-[#050811] rounded-xl font-black text-sm uppercase tracking-widest hover:bg-[#7FEB9F] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {loading ? (
                            <>Creating Squad...</>
                        ) : (
                            <>
                                <Users size={18} />
                                Create Squad
                            </>
                        )}
                    </button>
                </form>

                {/* User Selection */}
                <div className="glass-card p-10 space-y-6">
                    <div className="flex justify-between items-center">
                        <h4 className="text-xl font-black italic uppercase tracking-tighter text-white">Select Creator</h4>
                        <p className="text-[9px] text-white/40 uppercase font-bold tracking-widest">
                            Need a new user? <span className="text-[#8FFBB9] cursor-pointer hover:underline">Go to Create User</span>
                        </p>
                    </div>

                    <div className="relative">
                        <Search className="absolute left-6 top-1/2 -translate-y-1/2 text-white/20" size={20} />
                        <input
                            type="text"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder="Search users..."
                            className="w-full bg-white/5 border border-white/10 rounded-xl pl-16 pr-6 py-4 text-sm focus:outline-none focus:border-[#8FFBB9]/40 focus:bg-white/[0.06] transition-all"
                        />
                    </div>

                    <div className="space-y-2 max-h-[500px] overflow-y-auto custom-scrollbar">
                        {loadingUsers ? (
                            <p className="text-center text-white/40 py-10">Loading users...</p>
                        ) : filteredUsers.length === 0 ? (
                            <p className="text-center text-white/40 py-10">No users found</p>
                        ) : (
                            filteredUsers.map(user => (
                                <button
                                    key={user.id}
                                    type="button"
                                    onClick={() => setFormData({ ...formData, creatorId: user.id })}
                                    className={`w-full p-4 rounded-xl border transition-all text-left ${formData.creatorId === user.id
                                            ? 'bg-[#8FFBB9]/10 border-[#8FFBB9]/40'
                                            : 'bg-white/[0.02] border-white/5 hover:bg-white/[0.04]'
                                        }`}
                                >
                                    <p className="text-sm font-bold text-white">{user.displayName || user.username}</p>
                                    <p className="text-[10px] text-white/40">@{user.username}</p>
                                    <p className="text-[10px] text-white/20">{user.email}</p>
                                </button>
                            ))
                        )}
                    </div>
                </div>
            </div>
        </motion.div>
    );
};

export default SquadCreation;
