'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { fetchBooks } from '@/lib/api';
import { Book } from '@/types';
import BookCard from '@/components/BookCard';
import Link from 'next/link';
import { paginate, sortByPopularity, sortByRating, generateRecommendations, UserPreferenceTracker } from '@/lib/algorithms';
import PaginationControls from '@/components/PaginationControls';
import HorizontalScrollSection from '@/components/HorizontalScrollSection';
import { useAuth } from '@/contexts/AuthContext';

function BrowseContent() {
    const { user } = useAuth();
    const searchParams = useSearchParams();
    const genreParam = searchParams.get('genre');
    const searchParam = searchParams.get('search');

    const [books, setBooks] = useState<Book[]>([]);
    const [trending, setTrending] = useState<Book[]>([]);
    const [newest, setNewest] = useState<Book[]>([]);
    const [topRated, setTopRated] = useState<Book[]>([]);
    const [recommended, setRecommended] = useState<Book[]>([]);

    const [loading, setLoading] = useState(true);
    const [page, setPage] = useState(1);
    const itemsPerPage = 20;

    useEffect(() => {
        if (genreParam) {
            const tracker = new UserPreferenceTracker(user?.id);
            tracker.trackInteraction({
                type: 'genre_filter',
                genre: genreParam,
                timestamp: Date.now()
            });
        }
        if (searchParam) {
            const tracker = new UserPreferenceTracker(user?.id);
            tracker.trackInteraction({
                type: 'search',
                query: searchParam,
                timestamp: Date.now()
            });
        }
        loadBooks();
        setPage(1); // Reset page on filter change
    }, [genreParam, searchParam, user?.id]);

    useEffect(() => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }, [page]);

    const loadBooks = async () => {
        setLoading(true);
        try {
            const allBooks = await fetchBooks(undefined, { cacheMs: 2 * 60 * 1000 }) as Book[];

            // Always prepare discovery data if we're not searching or filtering by genre
            if (!genreParam && !searchParam) {
                const popular = sortByPopularity(allBooks).slice(0, 15);
                const arrivals = [...allBooks].reverse().slice(0, 15);
                const rated = sortByRating(allBooks).slice(0, 15);

                setTrending(popular);
                setNewest(arrivals);
                setTopRated(rated);

                // Featured Recommendations
                const tracker = new UserPreferenceTracker(user?.id);
                const recs = generateRecommendations(allBooks, tracker.getRecentlyViewed(), 15, user?.id ? String(user.id) : undefined);
                setRecommended(recs.books);
            }

            if (genreParam) {
                const normalizedGenre = genreParam.toLowerCase().trim();
                const filtered = allBooks.filter((book) => {
                    const genres = Array.isArray(book.genre)
                        ? book.genre
                        : (book.genre ? [book.genre as string] : []);

                    return genres.some((g: string) => {
                        const normalized = g.toLowerCase().trim();
                        return normalized === normalizedGenre || normalized.includes(normalizedGenre);
                    });
                });
                setBooks(filtered);
            } else if (searchParam) {
                const query = searchParam.toLowerCase();
                const filtered = allBooks.filter((book) =>
                    book.title.toLowerCase().includes(query) ||
                    book.author.toLowerCase().includes(query) ||
                    (book.series && book.series.toLowerCase().includes(query)) ||
                    (book.genre && (Array.isArray(book.genre)
                        ? book.genre.some(g => g.toLowerCase().includes(query))
                        : (book.genre as string).toLowerCase().includes(query)
                    )) ||
                    (book.editions && book.editions.some(e =>
                        (e.isbn && e.isbn.toLowerCase().includes(query)) ||
                        (e.asin && e.asin.toLowerCase().includes(query))
                    ))
                );
                setBooks(filtered);
            } else {
                setBooks(allBooks);
            }
        } catch (error) {
            console.error('Failed to fetch books', error);
        } finally {
            setLoading(false);
        }
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[50vh]">
                <div className="w-12 h-12 border-4 border-gray-200 border-t-indigo-600 rounded-full animate-spin"></div>
                <p className="mt-4 text-gray-500 font-medium">Finding books...</p>
            </div>
        );
    }

    // Determine if we show the Discovery Hub or the Search Results grid
    const isDiscoveryHub = !genreParam && !searchParam;
    const { items: pagedBooks, pagination } = paginate(books, page, itemsPerPage);

    return (
        <main className="py-6 px-4 md:px-10 min-h-screen">
            <header className="mb-6">
                <h1 className="text-2xl font-bold mb-4 text-gray-900">
                    {genreParam ? `${genreParam}` : searchParam ? `Search Results` : 'Discover'}
                </h1>
                <p className="text-sm text-gray-600 mb-6 font-medium">
                    {genreParam
                        ? `Explore our collection of ${genreParam.toLowerCase()} books.`
                        : searchParam
                            ? `Found ${books.length} matches for "${searchParam}".`
                            : `Discover your next favorite read from our curated collections.`
                    }
                </p>
            </header>

            {isDiscoveryHub ? (
                <div className="space-y-4">
                    {recommended.length > 0 && (
                        <HorizontalScrollSection title="For You" accentTitle="Personalized" viewAllLink="/browse/recommendation">
                            {recommended.map(book => <BookCard key={book.id} book={book} />)}
                        </HorizontalScrollSection>
                    )}

                    <HorizontalScrollSection title="Trending" accentTitle="Popular now" viewAllLink="/browse/popular">
                        {trending.map(book => <BookCard key={book.id} book={book} />)}
                    </HorizontalScrollSection>

                    <HorizontalScrollSection title="New Arrivals" accentTitle="Just added" viewAllLink="/browse/new">
                        {newest.map(book => <BookCard key={book.id} book={book} />)}
                    </HorizontalScrollSection>

                    <HorizontalScrollSection title="Top Rated" accentTitle="Readers' favorites" viewAllLink="/browse/top-rated">
                        {topRated.map(book => <BookCard key={book.id} book={book} />)}
                    </HorizontalScrollSection>

                    <div className="pt-10 border-t border-gray-100 flex flex-col items-center">
                        <p className="text-gray-500 text-sm mb-4">Want to see everything we have?</p>
                        <Link href="/browse/all" className="px-8 py-3 bg-indigo-600 text-white rounded-full font-bold hover:bg-indigo-700 transition shadow-lg shadow-indigo-200">
                            Explore All Books
                        </Link>
                    </div>
                </div>
            ) : pagedBooks.length > 0 ? (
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
            ) : (
                <div className="text-center py-20 bg-gray-50 rounded-xl border border-gray-100">
                    <h3 className="text-xl font-bold text-gray-900">No books found</h3>
                    <p className="text-gray-500 mt-2">
                        {searchParam
                            ? `We couldn't find any books matching "${searchParam}"`
                            : `We couldn't find any books matching "${genreParam}"`
                        }
                    </p>
                    <Link
                        href="/browse/all"
                        className="inline-block mt-6 px-6 py-2 bg-indigo-600 text-white rounded-md font-medium hover:bg-indigo-700 transition"
                    >
                        Browse all books
                    </Link>
                </div>
            )}
        </main>
    );
}

export default function BrowsePage() {
    return (
        <Suspense fallback={
            <div className="flex items-center justify-center min-h-[50vh]">
                <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
            </div>
        }>
            <BrowseContent />
        </Suspense>
    )
}