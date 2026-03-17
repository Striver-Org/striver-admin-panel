import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { db, auth } from './firebase';
import { doc, setDoc, serverTimestamp, getDoc } from 'firebase/firestore';
import { UserPlus, Mail, Lock, User, AlertCircle, CheckCircle2 } from 'lucide-react';

const UserCreation = () => {
    const [formData, setFormData] = useState({
        email: '',
        password: '',
        username: '',
        displayName: '',
        accountType: 'individual'
    });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        setSuccess('');

        try {
            if (!auth.currentUser) {
                throw new Error('Not authenticated');
            }

            // Generate user ID
            const userId = `user_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

            // Check if username already exists
            const usernameCheck = await getDoc(doc(db, 'users', userId));
            if (usernameCheck.exists()) {
                throw new Error('User ID collision, please try again');
            }

            // Create user document directly in Firestore
            const userData = {
                email: formData.email.toLowerCase().trim(),
                username: formData.username.toLowerCase().trim(),
                displayName: formData.displayName.trim() || formData.username,
                accountType: formData.accountType,
                role: 'user',
                forcePasswordChange: true,
                ageVerificationStatus: 'unverified',
                interestsSelected: false,
                onboardingComplete: false,
                followersCount: 0,
                followingCount: 0,
                isOfficial: false,
                isSquadOwner: false,
                usernameModerationStatus: 'approved',
                bioModerationStatus: 'approved',
                avatarModerationStatus: 'approved',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
                createdBy: auth.currentUser.uid,
                createdByEmail: auth.currentUser.email,
                bio: '',
                avatarUrl: `https://tokpmytiqvkejlrsfncs.supabase.co/storage/v1/object/public/default-avatars/avatar_${Math.floor(Math.random() * 10) + 1}.png`,
                profileStatus: {
                    steps_completed: {
                        basic_info: false,
                        age_verification: false,
                        interests_selected: false
                    },
                    age_verification: {
                        method: null,
                        status: 'unverified',
                        verified_at: null,
                        ondato_session_id: null,
                        parent_consent_token: null
                    },
                    last_calculated_at: null,
                    next_required_step: 'basic_info',
                    completion_percentage: 0
                }
            };

            await setDoc(doc(db, 'users', userId), userData);

            setSuccess(`User created successfully! Email: ${formData.email}, Username: ${formData.username}. User must reset password via "Forgot Password" to set their password.`);
            
            // Reset form
            setFormData({
                email: '',
                password: '',
                username: '',
                displayName: '',
                accountType: 'individual'
            });
        } catch (err: any) {
            console.error('Create user error:', err);
            setError(err.message || 'Failed to create user');
        } finally {
            setLoading(false);
        }
    };

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-10 max-w-[800px] mx-auto pb-40"
        >
            <div>
                <h3 className="text-4xl font-black italic uppercase tracking-tighter text-[#8FFBB9]">
                    Create User
                </h3>
                <p className="text-[10px] font-black text-white/20 uppercase tracking-[0.4em] mt-2">
                    Admin user creation - Force password change on first login
                </p>
            </div>

            {error && (
                <div className="glass-card p-6 bg-red-500/10 border-red-500/20 flex items-start gap-4">
                    <AlertCircle className="text-red-400 shrink-0" size={20} />
                    <p className="text-sm text-red-400">{error}</p>
                </div>
            )}

            {success && (
                <div className="glass-card p-6 bg-[#8FFBB9]/10 border-[#8FFBB9]/20 flex items-start gap-4">
                    <CheckCircle2 className="text-[#8FFBB9] shrink-0" size={20} />
                    <p className="text-sm text-[#8FFBB9]">{success}</p>
                </div>
            )}

            <form onSubmit={handleSubmit} className="glass-card p-10 space-y-8">
                <div className="space-y-3">
                    <label className="text-[10px] font-black uppercase tracking-widest text-white/40 flex items-center gap-2">
                        <Mail size={14} /> Email Address
                    </label>
                    <input
                        type="email"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        required
                        className="w-full bg-white/5 border border-white/10 rounded-xl px-6 py-4 text-sm focus:outline-none focus:border-[#8FFBB9]/40 focus:bg-white/[0.06] transition-all"
                        placeholder="user@example.com"
                    />
                </div>

                <div className="space-y-3">
                    <label className="text-[10px] font-black uppercase tracking-widest text-white/40 flex items-center gap-2">
                        <User size={14} /> Username
                    </label>
                    <input
                        type="text"
                        value={formData.username}
                        onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                        required
                        className="w-full bg-white/5 border border-white/10 rounded-xl px-6 py-4 text-sm focus:outline-none focus:border-[#8FFBB9]/40 focus:bg-white/[0.06] transition-all"
                        placeholder="username"
                    />
                </div>

                <div className="space-y-3">
                    <label className="text-[10px] font-black uppercase tracking-widest text-white/40 flex items-center gap-2">
                        <User size={14} /> Display Name
                    </label>
                    <input
                        type="text"
                        value={formData.displayName}
                        onChange={(e) => setFormData({ ...formData, displayName: e.target.value })}
                        className="w-full bg-white/5 border border-white/10 rounded-xl px-6 py-4 text-sm focus:outline-none focus:border-[#8FFBB9]/40 focus:bg-white/[0.06] transition-all"
                        placeholder="John Doe (optional)"
                    />
                </div>

                <div className="space-y-3">
                    <label className="text-[10px] font-black uppercase tracking-widest text-white/40 flex items-center gap-2">
                        <Lock size={14} /> Temporary Password
                    </label>
                    <input
                        type="password"
                        value={formData.password}
                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                        required
                        minLength={6}
                        className="w-full bg-white/5 border border-white/10 rounded-xl px-6 py-4 text-sm focus:outline-none focus:border-[#8FFBB9]/40 focus:bg-white/[0.06] transition-all"
                        placeholder="Minimum 6 characters"
                    />
                    <p className="text-[9px] text-white/20 font-bold">User will be forced to change this password on first login</p>
                </div>

                <div className="space-y-3">
                    <label className="text-[10px] font-black uppercase tracking-widest text-white/40">
                        Account Type
                    </label>
                    <select
                        value={formData.accountType}
                        onChange={(e) => setFormData({ ...formData, accountType: e.target.value })}
                        className="w-full bg-white/5 border border-white/10 rounded-xl px-6 py-4 text-sm focus:outline-none focus:border-[#8FFBB9]/40 focus:bg-white/[0.06] transition-all"
                    >
                        <option value="individual">Individual</option>
                        <option value="parent">Parent</option>
                        <option value="coach">Coach</option>
                    </select>
                </div>

                <button
                    type="submit"
                    disabled={loading}
                    className="w-full flex items-center justify-center gap-3 px-8 py-5 bg-[#8FFBB9] text-[#050811] rounded-xl font-black text-sm uppercase tracking-widest hover:bg-[#7FEB9F] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    {loading ? (
                        <>Creating User...</>
                    ) : (
                        <>
                            <UserPlus size={18} />
                            Create User
                        </>
                    )}
                </button>
            </form>
        </motion.div>
    );
};

export default UserCreation;
