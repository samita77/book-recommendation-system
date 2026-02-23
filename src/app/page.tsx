'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Book } from '@/types';
import { fetchBooks } from '@/lib/api';
import {
  sortByPopularity,
  sortByRating,
  generateRecommendations,
  UserPreferenceTracker
} from '@/lib/algorithms';
import BookCard from '@/components/BookCard';
import { useAuth } from '@/contexts/AuthContext';

export default function HomePage() {
  const { user } = useAuth();
  const [allBooks, setAllBooks] = useState<Book[]>([]);
  const [popularBooks, setPopularBooks] = useState<Book[]>([]);
  const [topRatedBooks, setTopRatedBooks] = useState<Book[]>([]);
  const [recommendedBooks, setRecommendedBooks] = useState<Book[]>([]);
  const [recommendedReason, setRecommendedReason] = useState<string>("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadBooks();
  }, [user?.id]);

  const loadBooks = async () => {
    try {
      const books = await fetchBooks();

      if (!Array.isArray(books)) {
        console.error('Books data is not an array:', books);
        setLoading(false);
        return;
      }

      const validBooks = books.filter(book =>
        book && typeof book === 'object' && book.id && (book.title || book.bookName)
      );

      setAllBooks(validBooks);

      // Increase limit to allow scrolling through more books
      const popular = sortByPopularity(validBooks).slice(0, 30);
      setPopularBooks(popular);

      const topRated = sortByRating(validBooks).slice(0, 30);
      setTopRatedBooks(topRated);

      setTopRatedBooks(topRated);

      // Only generate personalized recommendations if user is logged in
      if (user) {
        const tracker = new UserPreferenceTracker(user.id);
        const recentlyViewed = tracker.getRecentlyViewed();
        const { books: recommended, reason } = generateRecommendations(validBooks, recentlyViewed, 20, String(user.id));
        setRecommendedBooks(recommended);
        setRecommendedReason(reason);
      } else {
        setRecommendedBooks([]);
        setRecommendedReason("");
      }

      setLoading(false);
    } catch (error) {
      console.error('Failed to load books:', error);
      setLoading(false);
    }
  };

  const renderBookSection = (title: string, books: Book[], link: string, accentTitle?: string) => (
    <div className="mb-12">
      <div className="flex justify-between items-center mb-6 px-4 md:px-8">
        <h2 className="text-2xl font-bold text-gray-900">
          {title} {accentTitle && <span className="text-indigo-600">{accentTitle}</span>}
        </h2>
        <Link href={link} className="!text-[#1b1f2a] cursor-pointer hover:!text-[#6c7aa6] hover:underline font-semibold transition-all flex items-center gap-1">
          View all
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
            <path fillRule="evenodd" d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z" clipRule="evenodd" />
          </svg>
        </Link>
      </div>

      <section className="px-4 md:px-8 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
        {books.slice(0, 4).map(book => (
          <BookCard key={book.id} book={book} />
        ))}
      </section>
    </div>
  );

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <div className="w-12 h-12 border-4 border-gray-100 border-t-indigo-600 rounded-full animate-spin"></div>
        <p className="text-gray-600 font-medium">Curating your recommendations...</p>
      </div>
    );
  }

  return (
    <main className="py-6 px-4 md:px-10 min-h-screen">
      {user && recommendedBooks.length > 0 &&
        renderBookSection(recommendedReason || "Recommended for you", recommendedBooks, "/browse/recommendation", "")
      }

      {popularBooks.length > 0 &&
        renderBookSection("Popular Books", popularBooks, "/browse/popular")
      }

      {topRatedBooks.length > 0 &&
        renderBookSection("Top Rated Collections", topRatedBooks, "/browse/top-rated")
      }

      {allBooks.length > 0 &&
        renderBookSection("Discover Your Library", allBooks.length > 10 ? allBooks.slice(10, 20) : allBooks.slice(0, 10), "/browse/discover")
      }
    </main>
  );
}
