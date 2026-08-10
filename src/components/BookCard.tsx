'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Book } from '@/types';
import { slugify } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { getReviewIndicator, UserPreferenceTracker } from '@/lib/algorithms';

interface BookCardProps {
  book: Book;
}

export default function BookCard({ book }: BookCardProps) {
  const { user } = useAuth();
  const router = useRouter();
  const reviewIndicator = getReviewIndicator(book);

  const handleCardClick = (e: React.MouseEvent) => {
    if (!user) {
      e.preventDefault();
      // Track intent before redirecting
      const tracker = new UserPreferenceTracker();
      tracker.trackInteraction({
        bookId: book.id,
        type: 'click',
        timestamp: Date.now()
      });
      router.push('/login');
    }
  };

  const handleCardKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!user) {
        // Track intent before redirecting
        const tracker = new UserPreferenceTracker();
        tracker.trackInteraction({
          bookId: book.id,
          type: 'click',
          timestamp: Date.now()
        });
        router.push('/login');
        return;
      }
      router.push(`/books/${book.id}-${slugify(book.title)}`);
    }
  };

  return (
    <div
      role="link"
      tabIndex={0}
      className="block h-full w-full group cursor-pointer"
      onClick={(e) => {
        handleCardClick(e);
        if (user) {
          router.push(`/books/${book.id}-${slugify(book.title)}`);
        }
      }}
      onKeyDown={handleCardKeyDown}
    >
      <article className="flex flex-col h-full bg-transparent relative">
        {reviewIndicator && (
          <div className="absolute top-2 right-2 z-20 bg-accent text-primaryText text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm">
            {reviewIndicator}
          </div>
        )}
        <div className="aspect-[2/3] overflow-hidden rounded-md shadow-sm mb-3 w-full bg-surface">
          {book.image ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={book.image}
                alt={`${book.title} cover`}
                loading="lazy"
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
            </>
          ) : (
            <div className="w-full h-full flex items-center justify-center text-bgPrimary font-bold bg-surface/50">
              No Cover
            </div>
          )}
        </div>

        <h3 className="text-lg font-bold leading-tight text-primaryText group-hover:underline decoration-2 underline-offset-2">
          {book.title}
        </h3>

        <div onClick={(e) => e.stopPropagation()} className="z-10 relative mt-1">
          <Link
            href={`/author/${book.authorid}-${slugify(book.author || '')}`}
            className="text-sm !text-[#1b1f2a] hover:!text-[#6c7aa6] hover:underline"
          >
            {book.author || 'Unknown Author'}
          </Link>
        </div>

        <div className="mt-1 flex items-center gap-2 text-xs font-medium text-primaryText/60">
          <div className="flex items-center text-amber-500">
            <span className="text-sm mr-1">★</span>
            <span className="text-[#39415a]">{book.averageRating?.toFixed(2) || '0.0'}</span>
          </div>
        </div>
      </article>
    </div>
  );
}
