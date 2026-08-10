'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Book } from '@/types';
import { fetchBooks } from '@/lib/api';
import {
  sortByPopularity,
  sortByBayesianRating,
  generateRecommendations,
  UserPreferenceTracker
} from '@/lib/algorithms';
import BookCard from '@/components/BookCard';
import { useAuth } from '@/contexts/AuthContext';

export default function HomePage() {
  const { user } = useAuth();
  const [popularBooks, setPopularBooks] = useState<Book[]>([]);
  const [topRatedBooks, setTopRatedBooks] = useState<Book[]>([]);
  const [recommendedBooks, setRecommendedBooks] = useState<Book[]>([]);
  const [discoverBooks, setDiscoverBooks] = useState<Book[]>([]);
  const [recommendedReason, setRecommendedReason] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const lastFetchRef = useRef<number>(0);
  const REFRESH_INTERVAL_MS = 2 * 60 * 1000;

  useEffect(() => {
    loadBooks();
  }, [user?.id]);

  useEffect(() => {
    const shouldRefresh = () => Date.now() - lastFetchRef.current > REFRESH_INTERVAL_MS;

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && shouldRefresh()) {
        loadBooks();
      }
    };

    const handleFocus = () => {
      if (shouldRefresh()) {
        loadBooks();
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [user?.id]);

  const loadBooks = async () => {
    try {
      lastFetchRef.current = Date.now();
      const books = await fetchBooks();

      if (!Array.isArray(books)) {
        console.error('Books data is not an array:', books);
        setLoading(false);
        return;
      }

      const validBooks = books.filter(book =>
        book && typeof book === 'object' && book.id && (book.title || book.bookName)
      );

      // Increase limit to allow scrolling through more books
      const popular = sortByPopularity(validBooks).slice(0, 30);
      setPopularBooks(popular);

      const topRated = sortByBayesianRating(validBooks, 50, 5).slice(0, 30);
      setTopRatedBooks(topRated);

      setTopRatedBooks(topRated);

      const getDiscoverBooks = (tracker?: UserPreferenceTracker) => {
        const recentIds = tracker ? new Set(tracker.getRecentlyViewed(50)) : new Set<number>();
        const candidates = validBooks.filter(book => !recentIds.has(book.id));
        const pool = candidates.length > 0 ? candidates : validBooks;
        const seedBase = user?.id ? String(user.id) : 'guest';
        const dayKey = new Date().toISOString().slice(0, 10);
        const seed = `${seedBase}-${dayKey}`;

        const seededRandom = (input: string) => {
          let hash = 0;
          for (let i = 0; i < input.length; i += 1) {
            hash = (hash << 5) - hash + input.charCodeAt(i);
            hash |= 0;
          }
          const x = Math.sin(hash) * 10000;
          return x - Math.floor(x);
        };

        const top: Array<{ book: Book; score: number }> = [];
        const limit = 10;

        pool.forEach((book) => {
          const score = seededRandom(`${seed}-${book.id}`);
          if (top.length < limit) {
            top.push({ book, score });
            return;
          }

          let minIndex = 0;
          for (let i = 1; i < top.length; i += 1) {
            if (top[i].score < top[minIndex].score) minIndex = i;
          }

          if (score > top[minIndex].score) {
            top[minIndex] = { book, score };
          }
        });

        return top
          .sort((a, b) => b.score - a.score)
          .map(entry => entry.book);
      };

      // Only generate personalized recommendations if user is logged in
      if (user) {
        const tracker = new UserPreferenceTracker(user.id);
        const recentlyViewed = tracker.getRecentlyViewed();
        const { books: recommended, reason } = generateRecommendations(validBooks, recentlyViewed, 20, String(user.id));
        setRecommendedBooks(recommended);
        setRecommendedReason(reason);
        setDiscoverBooks(getDiscoverBooks(tracker));
      } else {
        setRecommendedBooks([]);
        setRecommendedReason("");
        setDiscoverBooks(getDiscoverBooks());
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

      {discoverBooks.length > 0 &&
        renderBookSection("Discover Your Library", discoverBooks, "/browse/discover")
      }
    </main>
  );
}
