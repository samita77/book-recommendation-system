'use client';

import { useEffect, useState } from 'react';
import { Book } from '@/types';
import { fetchBooks } from '@/lib/api';
import { filterByGenre, paginate } from '@/lib/algorithms';
import BookCard from '@/components/BookCard';
import PaginationControls from '@/components/PaginationControls';

export default function Page() {
    const [books, setBooks] = useState<Book[]>([]);
    const [loading, setLoading] = useState(true);
    const [page, setPage] = useState(1);
    const itemsPerPage = 20;

    useEffect(() => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }, [page]);

    useEffect(() => {
        const loadPageData = async () => {
            try {
                const data = await fetchBooks();
                // Filter specifically for 'Non-fiction' genre
                const nonfictionBooks = filterByGenre(data, 'Non-fiction');

                // If there are no non-fiction books, show the catalog as requested in your note
                setBooks(nonfictionBooks.length > 0 ? nonfictionBooks : data);
                setLoading(false);
            } catch (error) {
                console.error('Failed to fetch non-fiction books:', error);
                setLoading(false);
            }
        };
        loadPageData();
    }, []);

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
                <div className="w-12 h-12 border-4 border-gray-100 border-t-indigo-600 rounded-full animate-spin"></div>
                <p className="text-gray-600 font-medium">Loading non-fiction books...</p>
            </div>
        );
    }

    const { items: pagedBooks, pagination } = paginate(books, page, itemsPerPage);

    return (
        <div className="py-6 px-4 md:px-10 min-h-screen">
            <h1 className="text-2xl font-bold mb-4 text-gray-900">Non-Fiction</h1>
            <p className="text-sm text-gray-600 mb-6">Explore our collection of non-fiction books.</p>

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
        </div>
    );
}
