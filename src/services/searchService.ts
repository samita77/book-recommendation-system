interface SearchSuggestion {
  id: string;
  title: string;
  type: 'book' | 'author' | 'genre' | 'series';
  metadata?: {
    author?: string;
    rating?: number;
    reviewCount?: number;
  };
}

interface TrendingBook {
  id: string;
  title: string;
  author: string;
  rating: number;
  reviewCount: number;
  isTrending: boolean;
}

const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes
const suggestionsCache = new Map<string, { data: SearchSuggestion[]; timestamp: number }>();
let allBooksCache: any[] = [];

import { splitSeries, parseSeriesString } from '@/lib/series';

/**
 * Client-side fallback search for case-insensitive, partial matching
 */
function clientSideSearch(query: string, books: any[]): SearchSuggestion[] {
  const lowerQuery = query.toLowerCase().trim();
  if (!lowerQuery || books.length === 0) return [];

  const suggestions: SearchSuggestion[] = [];
  const seen = new Set<string>();

  books.forEach(book => {
    // Book title match
    if (book.title?.toLowerCase().includes(lowerQuery)) {
      const bookId = `book-${book.id}`;
      if (!seen.has(bookId)) {
        suggestions.push({
          id: bookId,
          title: book.title,
          type: 'book',
          metadata: {
            author: book.author,
            rating: book.averageRating,
            reviewCount: book.ratingsCount
          }
        });
        seen.add(bookId);
      }
    }

    // Author match
    if (book.author?.toLowerCase().includes(lowerQuery)) {
      const authorId = `author-${book.author}`;
      if (!seen.has(authorId)) {
        suggestions.push({
          id: authorId,
          title: book.author,
          type: 'author'
        });
        seen.add(authorId);
      }
    }

    // Genre match
    if (book.genre) {
      const genres = Array.isArray(book.genre) ? book.genre : [book.genre];
      genres.forEach((genre: string) => {
        if (genre?.toLowerCase().includes(lowerQuery)) {
          const genreId = `genre-${genre}`;
          if (!seen.has(genreId)) {
            suggestions.push({
              id: genreId,
              title: genre,
              type: 'genre'
            });
            seen.add(genreId);
          }
        }
      });
    }

    // Series match - handles multiple series
    if (book.series) {
      const seriesList = splitSeries(book.series);
      seriesList.forEach(s => {
        const { name } = parseSeriesString(s);
        if (name && name.toLowerCase().includes(lowerQuery)) {
          const seriesId = `series-${name}`;
          if (!seen.has(seriesId)) {
            suggestions.push({
              id: seriesId,
              title: name,
              type: 'series'
            });
            seen.add(seriesId);
          }
        }
      });
    }
  });

  return suggestions.slice(0, 10);
}

export const searchService = {
  async getSearchSuggestions(query: string): Promise<SearchSuggestion[]> {
    if (!query.trim()) return [];

    const cacheKey = query.toLowerCase();
    const cached = suggestionsCache.get(cacheKey);

    if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
      return cached.data;
    }

    try {
      const response = await fetch(
        `http://localhost:3005/search/suggestions?q=${encodeURIComponent(query)}`,
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem('token')}`,
          },
        }
      );

      if (!response.ok) throw new Error('Failed to fetch suggestions');

      const data: SearchSuggestion[] = await response.json();
      suggestionsCache.set(cacheKey, { data, timestamp: Date.now() });

      return data;
    } catch (error) {
      console.error('Search suggestions error:', error);
      // Fallback to client-side search if backend is unavailable
      return clientSideSearch(query, allBooksCache);
    }
  },

  async getTrendingBooks(): Promise<TrendingBook[]> {
    try {
      const response = await fetch('http://localhost:3005/books/trending', {
        headers: {
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
      });

      if (!response.ok) throw new Error('Failed to fetch trending books');

      return await response.json();
    } catch (error) {
      console.error('Trending books error:', error);
      return [];
    }
  },

  clearCache() {
    suggestionsCache.clear();
  },
};
