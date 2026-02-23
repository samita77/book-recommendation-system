"use client";

import React, { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/navigation';
import { UserPreferenceTracker } from '@/lib/algorithms';
import { fetchBookDetails } from '@/lib/api';
import BookCard from '@/components/BookCard';
import { Book } from '@/types';

export default function ProfilePage() {
    const { user, updateProfile, changePassword, uploadImage, deleteAccount, logout, loading: authLoading } = useAuth();
    const router = useRouter();
    const [activeTab, setActiveTab] = useState<'shelves' | 'ratings' | 'settings'>('shelves');
    const [shelvedBooks, setShelvedBooks] = useState<{ book: Book, shelf: string }[]>([]);
    const [loading, setLoading] = useState(true);

    // Form states
    const [username, setUsername] = useState(user?.username || "");
    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmNewPassword, setConfirmNewPassword] = useState("");
    const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
    const [selectedAvatar, setSelectedAvatar] = useState<File | null>(null);
    const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
    const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

    useEffect(() => {
        if (!authLoading && !user) {
            router.push('/login');
        }
        if (user) {
            setUsername(user.username || "");
        }
    }, [user, authLoading, router]);

    useEffect(() => {
        if (user) {
            const loadData = async () => {
                const tracker = new UserPreferenceTracker(user.id);
                const allShelved = tracker.getAllShelvedBooks();

                const booksWithDetails = await Promise.all(
                    allShelved.map(async (item) => {
                        try {
                            const book = await fetchBookDetails(item.id.toString());
                            if (book) return { book, shelf: item.shelf };
                            return null;
                        } catch (e) {
                            return null;
                        }
                    })
                );

                setShelvedBooks(booksWithDetails.filter((b): b is { book: Book, shelf: string } => b !== null));
                setLoading(false);
            };
            loadData();
        }
    }, [user]);

    const handleUpdateProfile = async (e: React.FormEvent) => {
        e.preventDefault();
        setMessage(null);
        try {
            const result = await updateProfile({ username: username });
            if (result.success) {
                setMessage({ type: 'success', text: "Profile updated successfully." });
            } else {
                setMessage({ type: 'error', text: result.message || "Failed to update profile." });
            }
        } catch (error) {
            setMessage({ type: 'error', text: "An error occurred." });
        }
    };

    const handleChangePassword = async (e: React.FormEvent) => {
        e.preventDefault();
        setMessage(null);
        if (newPassword !== confirmNewPassword) {
            setMessage({ type: 'error', text: "New passwords do not match." });
            return;
        }
        try {
            const result = await changePassword(currentPassword, newPassword);
            if (result.success) {
                setMessage({ type: 'success', text: "Password changed successfully." });
                setCurrentPassword("");
                setNewPassword("");
                setConfirmNewPassword("");
            } else {
                setMessage({ type: 'error', text: result.message || "Failed to change password." });
            }
        } catch (error) {
            setMessage({ type: 'error', text: "An error occurred." });
        }
    };

    const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const file = e.target.files[0];
            setSelectedAvatar(file);
            setAvatarPreview(URL.createObjectURL(file));
        }
    };

    const handleAvatarSubmit = async () => {
        if (!selectedAvatar) return;
        setIsUploadingAvatar(true);
        try {
            await uploadImage(selectedAvatar);
            // Wait for context to update, then show success
            await new Promise(resolve => setTimeout(resolve, 1500));
            setMessage({ type: 'success', text: "Profile picture updated successfully!" });
            // Keep preview visible - don't clear it
        } catch (error) {
            console.error('Upload error:', error);
            setMessage({ type: 'error', text: "Failed to upload image. Please try again." });
        } finally {
            setIsUploadingAvatar(false);
        }
    };

    const handleDeleteAccount = async () => {
        if (confirm("Are you sure you want to delete your account? This action cannot be undone.")) {
            await deleteAccount();
        }
    }

    if (authLoading || !user) return <div className="text-center py-20">Loading...</div>;

    const shelves = {
        'currently-reading': shelvedBooks.filter(b => b.shelf === 'currently-reading'),
        'want-to-read': shelvedBooks.filter(b => b.shelf === 'want-to-read'),
        'read': shelvedBooks.filter(b => b.shelf === 'read'),
    };

    return (
        <div className="max-w-6xl mx-auto px-4 py-8">
            <div className="bg-[#402218] text-[#D7B59D] rounded-lg p-6 mb-8 flex flex-col md:flex-row items-center gap-6 shadow-lg">
                <div className="relative group">
                    <div className="w-24 h-24 rounded-full overflow-hidden border-4 border-[#D7B59D] bg-[#2a1610] flex items-center justify-center">
                        {user.image ? (
                            <img src={user.image} alt={user.username} className="w-full h-full object-cover" />
                        ) : (
                            <span className="text-4xl font-bold text-[#D7B59D]">{(user.username || "U").charAt(0).toUpperCase()}</span>
                        )}
                    </div>
                </div>

                <div className="text-center md:text-left">
                    <h1
                        className="text-2xl font-bold drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]"
                        style={{ color: "#f5f2f7" }}
                    >
                        {user.username || "User"}
                    </h1>
                    {user.email && <p className="opacity-80">{user.email}</p>}
                    <div className="flex gap-2 justify-center md:justify-start mt-2">
                        {user.role && <span className="text-xs bg-[#C68B59] text-[#402218] px-2 py-0.5 rounded-full font-bold uppercase">{user.role}</span>}
                        {user.joinedDate && <span className="text-xs bg-black/20 px-2 py-0.5 rounded-full">Member since {new Date(user.joinedDate).toLocaleDateString()}</span>}
                    </div>
                </div>
            </div>

            <div className="border-b border-[#C68B59] mb-8">
                <nav className="flex gap-8">
                    {['shelves', 'ratings', 'settings'].map((tab) => (
                        <button
                            key={tab}
                            onClick={() => setActiveTab(tab as any)}
                            className={`pb-4 px-2 font-medium capitalize transition-colors ${activeTab === tab
                                ? 'text-[#C68B59] border-b-2 border-[#C68B59]'
                                : 'text-[#402218] hover:text-[#C68B59]'
                                }`}
                        >
                            {tab === 'shelves' ? 'My Shelves' : tab}
                        </button>
                    ))}
                </nav>
            </div>

            {message && (
                <div className={`p-4 mb-6 rounded ${message.type === 'success' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                    {message.text}
                </div>
            )}

            {activeTab === 'shelves' && (
                <div className="space-y-12">
                    {loading ? (
                        <p>Loading your library...</p>
                    ) : (
                        <>
                            {Object.entries(shelves).map(([shelfName, books]) => (
                                <div key={shelfName}>
                                    <h2 className="text-2xl font-bold text-[#402218] mb-6 capitalize border-b border-[#D7B59D] pb-2">
                                        {shelfName.replace(/-/g, ' ')}
                                        <span className="text-sm font-normal ml-2 opacity-60">({books.length})</span>
                                    </h2>
                                    {books.length > 0 ? (
                                        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-6">
                                            {books.map(({ book }) => (
                                                <BookCard key={book.id} book={book} />
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="text-gray-500 italic">No books in this shelf yet.</p>
                                    )}
                                </div>
                            ))}
                        </>
                    )}
                </div>
            )}

            {activeTab === 'ratings' && (
                <div className="text-center py-10 text-gray-500">
                    <p>Ratings history coming soon!</p>
                </div>
            )}

            {activeTab === 'settings' && (
                <div className="max-w-2xl mx-auto space-y-10">
                    {/* Profile Picture Section */}
                    <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
                        <h3 className="text-lg font-bold text-[#402218] mb-6 pb-2 border-b">Profile Picture</h3>
                        <div className="flex flex-col items-start gap-4">
                            <div className="w-32 h-40 bg-[#f0f0f0] rounded flex items-center justify-center overflow-hidden border">
                                {avatarPreview ? (
                                    <img src={avatarPreview} alt="Selected preview" className="w-full h-full object-cover" />
                                ) : user.image ? (
                                    <img src={user.image} alt="Preview" className="w-full h-full object-cover" />
                                ) : (
                                    <svg className="w-16 h-16 text-gray-300" fill="currentColor" viewBox="0 0 24 24"><path d="M24 20.993V24H0v-2.996A14.977 14.977 0 0112.004 15c4.904 0 9.26 2.354 11.996 5.993zM16.002 8.999a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
                                )}
                            </div>

                            <div className="flex flex-col gap-2">
                                <div className="flex items-center gap-2">
                                    <input
                                        type="file"
                                        accept="image/*"
                                        id="avatar-upload"
                                        className="hidden"
                                        onChange={handleImageUpload}
                                    />
                                    <label htmlFor="avatar-upload" className="px-3 py-1 border border-gray-300 rounded text-sm cursor-pointer hover:bg-gray-50">
                                        Choose File
                                    </label>
                                    <span className="text-sm text-gray-500">
                                        {selectedAvatar ? selectedAvatar.name : "No file chosen"}
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    onClick={handleAvatarSubmit}
                                    disabled={!selectedAvatar || isUploadingAvatar}
                                    className="px-4 py-1.5 bg-[#f0f0f0] border border-gray-300 rounded text-sm font-medium hover:bg-gray-100 text-left w-max disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {isUploadingAvatar ? "Uploading..." : "Upload Photo"}
                                </button>

                                <button onClick={handleDeleteAccount} className="text-red-500 text-sm hover:underline mt-2 text-left">
                                    Delete my account
                                </button>
                            </div>
                        </div>
                        {user.image && (
                            <div className="mt-2 text-center sm:text-left">
                                <button
                                    type="button"
                                    onClick={async () => {
                                        if (confirm('Are you sure you want to remove your profile picture?')) {
                                            const result = await updateProfile({ image: "" });
                                            if (result.success) {
                                                setMessage({ type: 'success', text: "Profile picture removed." });
                                                setAvatarPreview(null);
                                                setSelectedAvatar(null);
                                            } else {
                                                setMessage({ type: 'error', text: "Failed to remove profile picture." });
                                            }
                                        }
                                    }}
                                    className="text-sm text-red-600 hover:text-red-800 hover:underline"
                                >
                                    Remove current photo
                                </button>
                            </div>
                        )}
                    </div>


                    {/* Basic Info Section */}
                    <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
                        <h3 className="text-lg font-bold text-[#402218] mb-4 pb-2 border-b">Basic Information</h3>
                        <form onSubmit={handleUpdateProfile} className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Username</label>
                                <input
                                    type="text"
                                    value={username}
                                    onChange={(e) => setUsername(e.target.value)}
                                    className="mt-1 block w-full rounded-md border-gray-300 border p-2 shadow-sm focus:border-[#C68B59] focus:ring-[#C68B59] sm:text-sm"
                                />
                            </div>

                            {user.email && (
                                <div>
                                    <label className="block text-sm font-medium text-gray-700">Email</label>
                                    <input
                                        type="email"
                                        defaultValue={user.email}
                                        className="mt-1 block w-full rounded-md border-gray-300 bg-gray-100 p-2 text-gray-500 sm:text-sm cursor-not-allowed"
                                        disabled
                                        title="Email cannot be changed"
                                    />
                                    <p className="text-xs text-gray-500 mt-1">Email cannot be changed.</p>
                                </div>
                            )}

                            {user.role && (
                                <div>
                                    <label className="block text-sm font-medium text-gray-700">Role</label>
                                    <input
                                        type="text"
                                        defaultValue={user.role}
                                        className="mt-1 block w-full rounded-md border-gray-300 bg-gray-100 p-2 text-gray-500 sm:text-sm cursor-not-allowed uppercase"
                                        disabled
                                    />
                                </div>
                            )}

                            <div className="pt-2">
                                <button type="submit" className="px-4 py-2 bg-indigo-600 text-white rounded hover:bg-indigo-700 text-sm font-medium">
                                    Save Profile
                                </button>
                            </div>
                        </form>
                    </div>

                    {/* Change Password Section */}
                    <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
                        <h3 className="text-lg font-bold text-[#402218] mb-4 pb-2 border-b">Change Password</h3>
                        <form onSubmit={handleChangePassword} className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Current Password</label>
                                <input
                                    type="password"
                                    value={currentPassword}
                                    onChange={(e) => setCurrentPassword(e.target.value)}
                                    className="mt-1 block w-full rounded-md border-gray-300 border p-2 shadow-sm focus:border-[#C68B59] focus:ring-[#C68B59] sm:text-sm"
                                    required
                                />
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700">New Password</label>
                                    <input
                                        type="password"
                                        value={newPassword}
                                        onChange={(e) => setNewPassword(e.target.value)}
                                        className="mt-1 block w-full rounded-md border-gray-300 border p-2 shadow-sm focus:border-[#C68B59] focus:ring-[#C68B59] sm:text-sm"
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700">Confirm New Password</label>
                                    <input
                                        type="password"
                                        value={confirmNewPassword}
                                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                                        className="mt-1 block w-full rounded-md border-gray-300 border p-2 shadow-sm focus:border-[#C68B59] focus:ring-[#C68B59] sm:text-sm"
                                        required
                                    />
                                </div>
                            </div>
                            <div className="pt-2">
                                <button type="submit" className="px-4 py-2 bg-gray-800 text-white rounded hover:bg-gray-900 text-sm font-medium">
                                    Update Password
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )
            }
        </div >
    );
}
