"use client";

import React from "react";

interface TrendingBook {
  id: string;
  title: string;
  author: string;
  rating: number;
  reviewCount: number;
}

interface TrendingBooksProps {
  books: TrendingBook[];
  isLoading: boolean;
  onSelectBook: (book: TrendingBook) => void;
}

export default function TrendingBooks({
  books,
  isLoading,
  onSelectBook,
}: TrendingBooksProps) {
  if (!books.length && !isLoading) return null;

  return (
    <div className="absolute top-full left-0 right-0 mt-1 bg-surface rounded-lg shadow-lg border border-primaryText/10 z-50">
      <div className="p-4">
        <h3 className="text-sm font-semibold text-primaryText mb-3">
          🔥 Trending Now
        </h3>

        {isLoading && (
          <div className="text-center text-primaryText/60 py-4">
            <div className="inline-block animate-spin rounded-full h-5 w-5 border-b-2 border-accent"></div>
          </div>
        )}

        {!isLoading && (
          <ul className="space-y-2">
            {books.map((book) => (
              <li key={book.id}>
                <button
                  type="button"
                  onClick={() => onSelectBook(book)}
                  className="w-full text-left p-2 rounded hover:bg-accent/20 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-primaryText text-sm truncate">
                        {book.title}
                      </p>
                      <p className="text-xs text-primaryText/60 truncate">
                        {book.author}
                      </p>
                    </div>
                    <div className="ml-2 text-xs font-semibold text-accent flex-shrink-0">
                      ⭐ {book.rating.toFixed(1)}
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
