'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Book } from '@/types';
import { fetchBooks } from '@/lib/api';
import BookCard from '@/components/BookCard';
import { parseSeriesString, splitSeries } from '@/lib/series';
import { slugify } from '@/lib/utils';

export default function SeriesPage() {
    const params = useParams();
    const router = useRouter();
    // name is encoded in URL
    const seriesNameEncoded = params.name as string;
    const seriesName = decodeURIComponent(seriesNameEncoded);

    const [books, setBooks] = useState<Book[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (seriesName) {
            loadSeriesBooks();
        }
    }, [seriesName]);

    const loadSeriesBooks = async () => {
        try {
            // Fetch all books and filter client-side for flexibility
            // Since we don't have a guaranteed backend search for partial series
            const allBooks = await fetchBooks();

            if (Array.isArray(allBooks)) {
                const filteredBooks = allBooks.filter(book => {
                    if (!book.series) return false;
                    const seriesList = splitSeries(book.series);
                    return seriesList.some(s => {
                        const parsed = parseSeriesString(s);
                        return parsed.name?.toLowerCase() === seriesName.toLowerCase();
                    });
                });

                // Sort by index for the current series
                const sortedBooks = filteredBooks.sort((a, b) => {
                    const getIdx = (sStr: string | undefined) => {
                        if (!sStr) return 999;
                        const match = splitSeries(sStr).find(s =>
                            parseSeriesString(s).name?.toLowerCase() === seriesName.toLowerCase()
                        );
                        return parseSeriesString(match).index ?? 999;
                    };
                    return getIdx(a.series) - getIdx(b.series);
                });

                setBooks(sortedBooks);
            }
            setLoading(false);
        } catch (error) {
            console.error('Failed to load series books:', error);
            setLoading(false);
        }
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
                <div className="w-12 h-12 border-4 border-gray-200 border-t-indigo-600 rounded-full animate-spin"></div>
                <p className="text-gray-600 font-medium">Loading series...</p>
            </div>
        );
    }

    if (books.length === 0) {
        return (
            <div className="container mx-auto px-4 py-12 text-center">
                <h1 className="text-3xl font-bold text-gray-900 mb-4">{seriesName} Series</h1>
                <p className="text-gray-600 mb-8">No books found in this series.</p>
                <Link href="/" className="text-indigo-600 hover:underline font-medium">Return to Home</Link>
            </div>
        );
    }

    return (
        <div className="container mx-auto px-4 py-12 pt-24 min-h-screen">
            <div className="flex justify-between items-center mb-10">
                <div className="flex items-center gap-2 text-sm text-gray-500">
                    <Link href="/" className="hover:text-indigo-600">Home</Link>
                    <span>/</span>
                    <Link href="/browse" className="hover:text-indigo-600">Browse</Link>
                    <span>/</span>
                    <span className="text-gray-900 font-medium line-clamp-1">{seriesName} Series</span>
                </div>
                <button
                    onClick={() => router.back()}
                    className="flex items-center gap-2 text-gray-600 hover:text-indigo-600 font-medium transition-colors"
                >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
                    Back
                </button>
            </div>

            <div className="mb-10 border-b pb-6">
                <h1 className="text-3xl lg:text-4xl font-extrabold text-gray-900 mb-2">
                    {seriesName} Series
                </h1>
                <p className="text-gray-600">
                    {books.length} {books.length === 1 ? 'work' : 'works'}
                </p>
            </div>

            <div className="space-y-6">
                {books.map((book) => {
                    const parsed = parseSeriesString(book.series);
                    return (
                        <div key={book.id} className="bg-white rounded-lg shadow-sm border p-4 hover:shadow-md transition-shadow">
                            <div className="flex flex-col sm:flex-row gap-6">
                                <Link href={`/books/${book.id}-${slugify(book.title)}`} className="shrink-0 w-32 mx-auto sm:mx-0">
                                    <div className="aspect-[2/3] overflow-hidden rounded shadow-sm bg-gray-100">
                                        {book.image ? (
                                            <img
                                                src={book.image}
                                                alt={book.title}
                                                className="w-full h-full object-cover transition-transform hover:scale-105"
                                            />
                                        ) : (
                                            <div className="w-full h-full flex items-center justify-center text-xs text-gray-400">No Cover</div>
                                        )}
                                    </div>
                                </Link>

                                <div className="flex-1">
                                    <div className="flex items-start justify-between">
                                        <div>
                                            {(() => {
                                                const currentSeries = splitSeries(book.series).find(s =>
                                                    parseSeriesString(s).name?.toLowerCase() === seriesName.toLowerCase()
                                                );
                                                const parsed = parseSeriesString(currentSeries);
                                                return parsed.index !== null && (
                                                    <div className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-1">
                                                        Book {parsed.index}
                                                    </div>
                                                );
                                            })()}
                                            <Link href={`/books/${book.id}-${slugify(book.title)}`}>
                                                <h2 className="text-xl font-bold text-gray-900 hover:text-indigo-600 hover:underline mb-1">
                                                    {book.title}
                                                </h2>
                                            </Link>
                                            <p className="text-sm text-gray-600 mb-3">
                                                by <Link href={`/author/${book.authorid}`} className="font-medium hover:text-indigo-600">{book.author}</Link>
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-1 text-amber-500 font-bold bg-amber-50 px-2 py-1 rounded text-sm">
                                            <span>★</span>
                                            <span>{book.averageRating?.toFixed(2) || '-'}</span>
                                        </div>
                                    </div>

                                    <p className="text-gray-600 text-sm line-clamp-3 mb-4">
                                        {book.description || "No description available."}
                                    </p>

                                    <div className="flex items-center gap-4 text-xs text-gray-500 font-medium">
                                        {book.year && <span>Published {book.year}</span>}
                                        {book.pages && <span>• {book.pages} pages</span>}
                                        <Link href={`/books/${book.id}-${slugify(book.title)}`} className="ml-auto text-indigo-600 hover:underline font-bold text-sm">
                                            View Details →
                                        </Link>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )
                })}
            </div>
        </div>
    );
}
