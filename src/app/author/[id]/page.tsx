'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../../../contexts/AuthContext';
import { Author, Book } from '@/types';
import { fetchAuthor, fetchBooks } from '@/lib/api';
import { UserPreferenceTracker } from '@/lib/algorithms';
import BookCard from '@/components/BookCard';
import { parseIdFromSlug } from '@/lib/utils';

export default function AuthorPage() {
  const params = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const rawId = params.id as string;
  const authorId = parseIdFromSlug(rawId);

  const [author, setAuthor] = useState<Author | null>(null);
  const [authorBooks, setAuthorBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);
  const [isFollowing, setIsFollowing] = useState(false);

  useEffect(() => {
    if (authorId) {
      loadAuthorData();
      const tracker = new UserPreferenceTracker(user?.id);
      const followed = tracker.getFollowedAuthors();
      setIsFollowing(followed.includes(parseInt(authorId)));
    }
  }, [authorId, user?.id]);

  const handleFollowToggle = () => {
    if (!user) { router.push('/login'); return; }
    const tracker = new UserPreferenceTracker(user.id);
    const following = tracker.toggleFollowAuthor(parseInt(authorId));
    setIsFollowing(following);
  };

  const loadAuthorData = async () => {
    try {
      // 1. Fetch author details using centralized API
      const authorData = await fetchAuthor(authorId);
      setAuthor(authorData);

      // 2. Fetch all books and filter client-side to ensure strict author matching
      // (Backend filtering might be loose or returning all books if param doesn't match exactly)
      const allBooks = await fetchBooks(); 
      if (Array.isArray(allBooks)) {
          const filteredBooks = allBooks.filter(book => String(book.authorid) === String(authorId));
          setAuthorBooks(filteredBooks);
      } else {
          setAuthorBooks([]);
      }

      setLoading(false);
    } catch (error) {
      console.error('Failed to load author:', error);
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <div className="w-12 h-12 border-4 border-gray-200 border-t-indigo-600 rounded-full animate-spin"></div>
        <p className="text-gray-600 font-medium">Loading author details...</p>
      </div>
    );
  }

  if (!author) {
    return (
      <div className="text-center py-20">
        <h1 className="text-3xl font-bold text-gray-900">Author Not Found</h1>
        <p className="text-gray-600 mt-2">The author you're looking for doesn't exist.</p>
        <Link href="/" className="text-indigo-600 hover:underline mt-4 inline-block font-medium">Return to Home</Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#dfd9e2]">
      <div className="bg-white py-12 px-4">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row gap-12 items-start">
          <div className="w-48 h-48 rounded-full overflow-hidden shadow-sm flex-shrink-0 bg-gray-100">
            {author.image ? (
              <img src={author.image} alt={author.name} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-gray-300 font-bold text-4xl">
                {author.name[0]}
              </div>
            )}
          </div>

          <div className="flex-1">
            <h1 className="text-4xl font-bold text-[#362417] mb-5">{author.name}</h1>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-12 gap-y-5 mb-10">
              {(author.born || author.placeOfBirth) && (
                <div className="text-sm">
                  <span className="font-semibold block text-[#553a49] uppercase tracking-wider text-xs mb-1">Born</span>
                  <span className="text-[#553a49] font-medium">{author.born} {author.placeOfBirth && `in ${author.placeOfBirth}`}</span>
                </div>
              )}
              {author.genre && (
                <div className="text-sm">
                  <span className="font-semibold block text-[#553a49] uppercase tracking-wider text-xs mb-1">Primary Genres</span>
                  <span className="text-[#553a49] font-medium">
                    {Array.isArray(author.genre) ? author.genre.join(', ') : author.genre}
                  </span>
                </div>
              )}
            </div>
            <button
              onClick={handleFollowToggle}
              className="bg-[#b88b4a] text-[#362417] px-8 py-2.5 rounded-lg transition-all shadow-sm active:scale-95 font-semibold flex items-center gap-2"
            >
              {isFollowing ? (
                <>
                  <span>✓ Following</span>
                </>
              ) : (
                <>
                  <span>Follow Author</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-16">
        {author.description && (
          <div className="bg-white p-8 rounded-xl shadow-sm mb-16">
            <h2 className="text-2xl font-bold text-[#362417] mb-6">Biography</h2>
            <div className="prose prose-indigo max-w-none text-[#362417] leading-relaxed text-lg">
              <p>{author.description}</p>
            </div>
          </div>
        )}

        <div className="space-y-10">
          <div className="flex flex-wrap justify-between items-end gap-4">
            <h2 className="text-2xl font-bold text-[#362417]">Books by {author.name}</h2>
            <span className="text-[#553a49] text-sm font-semibold">{authorBooks.length} titles found</span>
          </div>

          {authorBooks.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-8">
              {authorBooks.map(book => (
                <BookCard key={book.id} book={book} />
              ))}
            </div>
          ) : (
            <div className="text-center py-20 bg-white rounded-xl shadow-sm">
              <p className="text-[#553a49] text-lg">We couldn't find any books for this author in our database yet.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
