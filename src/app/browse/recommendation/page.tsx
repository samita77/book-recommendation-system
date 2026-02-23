'use client';

import { useEffect, useState } from 'react';
import { Book } from '@/types';
import { fetchBooks } from '@/lib/api';
import { generateRecommendations, UserPreferenceTracker, paginate } from '@/lib/algorithms';
import BookCard from '@/components/BookCard';
import PaginationControls from '@/components/PaginationControls';
import { useAuth } from '@/contexts/AuthContext';
import Link from 'next/link';

export default function Page() {
    const { user } = useAuth();
    const [books, setBooks] = useState<Book[]>([]);
    const [contextualIndicators, setContextualIndicators] = useState<Map<number, string>>(new Map());
    const [reason, setReason] = useState('');
    const [loading, setLoading] = useState(true);
    const [page, setPage] = useState(1);
    const itemsPerPage = 20;

    useEffect(() => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }, [page]);

    useEffect(() => {
        const loadPageData = async () => {
            try {
                const allBooks = await fetchBooks();

                // Use our personalized recommendation engine
                const tracker = new UserPreferenceTracker(user?.id);
                const recentlyViewed = tracker.getRecentlyViewed();

                // Get personalized recommendations with review-aware scoring
                const { books: recommended, reason: recommendationReason, indicators } = generateRecommendations(
                    allBooks,
                    recentlyViewed,
                    100, // Show up to 100 recommendations
                    user?.id ? String(user.id) : undefined
                );

                setBooks(recommended);
                setReason(recommendationReason);
                if (indicators) {
                    setContextualIndicators(indicators);
                }
                setLoading(false);
            } catch (error) {
                console.error('Failed to fetch recommendations:', error);
                setLoading(false);
            }
        };
        loadPageData();
    }, [user?.id]);

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
                <div className="w-12 h-12 border-4 border-gray-100 border-t-indigo-600 rounded-full animate-spin"></div>
                <p className="text-gray-600 font-medium">Loading your recommendations...</p>
            </div>
        );
    }

    const { items: pagedBooks, pagination } = paginate(books, page, itemsPerPage);

    return (
        <div className="py-6 px-4 md:px-10 min-h-screen">
            <header className="mb-6">
                <h1 className="text-2xl font-bold mb-4 text-gray-900">Recommended for you</h1>
                <p className="text-sm text-gray-600 mb-6 font-medium">
                    {reason}. Personalized using review-aware recommendation engine.
                </p>
            </header>

            {books.length === 0 ? (
                <div className="text-center py-16 bg-gray-50 rounded-xl border border-gray-100">
                    <p className="text-gray-600 mb-4">No recommendations found yet.</p>
                    <Link href="/browse/all" className="inline-block px-6 py-2 bg-indigo-600 text-white rounded-md font-medium hover:bg-indigo-700 transition">
                        Explore catalog
                    </Link>
                </div>
            ) : (
                <>
                    <section className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-6">
                        {pagedBooks.map((book) => (
                            <BookCard key={book.id} book={book} />
                        ))}
                    </section>

                    <PaginationControls
                        currentPage={page}
                        totalPages={pagination.totalPages}
                        onPageChange={setPage}
                    />
                </>
            )}
        </div>
    );
}
