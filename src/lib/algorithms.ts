import { Book, Rating, UserInteraction, SearchResult, PaginationState } from '@/types';
import { reviewAwareService, ReviewSentiment } from '@/services/reviewAwareService';
import { syncShelf, syncFollowedAuthor } from '@/lib/api';

const reviewBreakdownCache = new Map<string, { key: string; breakdown: ReviewSentiment }>();

/**
 * RATING AGGREGATION
 * Calculates weighted average rating with confidence intervals
 */
export function aggregateRatings(ratings: Rating[]): {
    average: number;
    count: number;
    confidence: number;
} {
    if (!ratings || ratings.length === 0) {
        return { average: 0, count: 0, confidence: 0 };
    }

    const sum = ratings.reduce((acc, r) => acc + r.score, 0);
    const average = sum / ratings.length;

    // Confidence based on sample size (Wilson score interval approach)
    const confidence = Math.min(ratings.length / 100, 1);

    return {
        average: Math.round(average * 100) / 100,
        count: ratings.length,
        confidence
    };
}

/**
 * POPULARITY RANKING
 * Combines rating count, average score, and recency for popularity score
 */
export function calculatePopularityScore(book: Book): number {
    const ratingsCount = book.ratingsCount || 0;
    const avgRating = book.averageRating || 0;

    // Recency factor (books published in last 2 years get boost)
    let recencyBoost = 1;
    if (book.year) {
        const publishedYear = parseInt(book.year);
        if (!isNaN(publishedYear)) {
            const currentYear = new Date().getFullYear();
            const yearsDiff = currentYear - publishedYear;
            if (yearsDiff <= 2) {
                recencyBoost = 1.2;
            }
        }
    }

    // Weighted formula: (ratings_count^0.5 * avg_rating * recency)
    return Math.sqrt(ratingsCount) * avgRating * recencyBoost;
}

/**
 * POPULARITY-BASED SORTING
 */
export function sortByPopularity(books: Book[]): Book[] {
    return [...books].sort((a, b) => {
        return calculateWeightedScore(b) - calculateWeightedScore(a);
    });
}

/**
 * CONTENT SIMILARITY
 * Rule-based matching on genres, authors, publication year
 */
export function calculateContentSimilarity(book1: Book, book2: Book): number {
    let score = 0;

    // Same author = high similarity
    if (book1.author && book2.author && book1.author === book2.author) {
        score += 50;
    }

    // Genre overlap
    if (book1.genre && book2.genre) {
        const g1 = Array.isArray(book1.genre) ? book1.genre : [book1.genre];
        const g2 = Array.isArray(book2.genre) ? book2.genre : [book2.genre];
        const commonGenres = g1.filter(g => g2.includes(g));
        score += commonGenres.length * 15;
    }

    // Similar publication year (within 3 years)
    if (book1.year && book2.year) {
        const year1 = parseInt(book1.year);
        const year2 = parseInt(book2.year);
        if (!isNaN(year1) && !isNaN(year2)) {
            const yearDiff = Math.abs(year1 - year2);
            if (yearDiff <= 3) {
                score += (3 - yearDiff) * 5;
            }
        }
    }

    // Similar rating range
    if (book1.averageRating !== undefined && book2.averageRating !== undefined) {
        const ratingDiff = Math.abs(book1.averageRating - book2.averageRating);
        if (ratingDiff <= 0.5) {
            score += 10;
        }
    }

    return Math.min(score, 100); // Cap at 100
}

/**
 * CONTENT-BASED RECOMMENDATIONS
 * Find similar books based on content similarity
 */
export function getContentBasedRecommendations(
    targetBook: Book,
    allBooks: Book[],
    limit: number = 10
): Book[] {
    const targetGenres = new Set(
        Array.isArray(targetBook.genre)
            ? targetBook.genre
            : (targetBook.genre ? [targetBook.genre] : [])
    );
    const targetYear = targetBook.year ? parseInt(targetBook.year) : undefined;
    const targetRating = targetBook.averageRating;

    const candidates = allBooks.filter(book => {
        if (book.id === targetBook.id) return false;

        if (targetBook.authorid && book.authorid === targetBook.authorid) return true;
        if (targetBook.author && book.author === targetBook.author) return true;

        if (targetGenres.size > 0 && book.genre) {
            const bookGenres = Array.isArray(book.genre) ? book.genre : [book.genre];
            if (bookGenres.some(g => targetGenres.has(g))) return true;
        }

        if (targetYear && book.year) {
            const year = parseInt(book.year);
            if (!isNaN(year) && Math.abs(year - targetYear) <= 3) return true;
        }

        if (targetRating !== undefined && book.averageRating !== undefined) {
            if (Math.abs(book.averageRating - targetRating) <= 0.5) return true;
        }

        return false;
    });

    const pool = candidates.length > 0
        ? candidates
        : allBooks.filter(b => b.id !== targetBook.id);

    const scored = pool
        .map(book => ({
            book,
            score: calculateContentSimilarity(targetBook, book)
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);

    return scored.map(s => s.book);
}

/**
 * DIVERSITY FILTER
 * Ensures variety in recommendations by limiting books per author/genre
 */
function ensureDiversity(
    books: Book[],
    maxPerAuthor: number = 3,
    maxPerGenre: number = 6
): Book[] {
    const authorCounts = new Map<number, number>();
    const genreCounts = new Map<string, number>();
    const diverseBooks: Book[] = [];

    for (const book of books) {
        const authorCount = authorCounts.get(book.authorid) || 0;
        if (authorCount >= maxPerAuthor) {
            continue;
        }

        const bookGenres = Array.isArray(book.genre)
            ? book.genre.filter((g): g is string => Boolean(g))
            : (book.genre ? [book.genre] : []);

        const genreOk =
            bookGenres.length === 0 ||
            bookGenres.some(genre => {
                const count = genreCounts.get(genre) || 0;
                return count < maxPerGenre;
            });

        if (!genreOk) {
            continue;
        }

        diverseBooks.push(book);

        authorCounts.set(book.authorid, authorCount + 1);
        bookGenres.forEach(genre => {
            genreCounts.set(genre, (genreCounts.get(genre) || 0) + 1);
        });
    }

    return diverseBooks;
}

/**
 * USER PREFERENCE ANALYSIS
 * Track and analyze user interactions
 */
export class UserPreferenceTracker {
    private interactions: UserInteraction[] = [];
    private readonly userId: string | null = null;
    private readonly STORAGE_KEY_INTERACTIONS: string = 'user_interactions';
    private readonly STORAGE_KEY_SHELVES: string = 'bookShelves';
    private readonly STORAGE_KEY_AUTHORS: string = 'followedAuthors';

    constructor(userId?: string | number) {
        if (userId !== undefined && userId !== null) {
            this.userId = String(userId);
            this.STORAGE_KEY_INTERACTIONS = `user_interactions_${this.userId}`;
            this.STORAGE_KEY_SHELVES = `bookShelves_${this.userId}`;
            this.STORAGE_KEY_AUTHORS = `followedAuthors_${this.userId}`;
        }
        if (typeof window !== 'undefined') {
            this.loadFromStorage();
        }
    }

    trackInteraction(interaction: UserInteraction): void {
        this.interactions.push({
            ...interaction,
            timestamp: Date.now()
        });
        this.saveToStorage();
    }

    getPreferredGenres(): string[] {
        const genreCounts: Record<string, number> = {};
        
        this.interactions.forEach(i => {
            if (i.type === 'genre_filter' && i.genre) {
                genreCounts[i.genre] = (genreCounts[i.genre] || 0) + 2; // Higher weight for explicit filters
            } else if (i.type === 'search' && i.query) {
                // Future: extract genres from search query if needed
            } else if (i.type === 'view' && i.bookId) {
                // We don't have book details here easily, but we could analyze viewed book genres if we passed them in
            }
        });

        return Object.entries(genreCounts)
            .sort((a, b) => b[1] - a[1])
            .map(([genre]) => genre);
    }

    getRecentlyViewed(limit: number = 10): number[] {
        return this.interactions
            .filter(i => (i.type === 'view' || i.type === 'click') && i.bookId !== undefined)
            .sort((a, b) => b.timestamp - a.timestamp)
            .slice(0, limit)
            .map(i => i.bookId as number);
    }

    // Following Logic
    getFollowedAuthors(): number[] {
        if (typeof window === 'undefined') return [];
        const saved = localStorage.getItem(this.STORAGE_KEY_AUTHORS);
        return saved ? JSON.parse(saved) : [];
    }

    toggleFollowAuthor(authorId: number): boolean {
        if (typeof window === 'undefined') return false;
        const followed = this.getFollowedAuthors();
        const index = followed.indexOf(authorId);
        let isFollowing = false;

        if (index > -1) {
            followed.splice(index, 1);
        } else {
            followed.push(authorId);
            isFollowing = true;
        }

        localStorage.setItem(this.STORAGE_KEY_AUTHORS, JSON.stringify(followed));
        syncFollowedAuthor(authorId).catch(console.error);
        return isFollowing;
    }

    // Shelf Logic
    getBookShelf(bookId: number): string | null {
        if (typeof window === 'undefined') return null;
        const saved = localStorage.getItem(this.STORAGE_KEY_SHELVES);
        const shelves = saved ? JSON.parse(saved) : {};
        const entry = shelves[bookId];

        // Handle both string (legacy) and object formats
        let shelf = typeof entry === 'string' ? entry : (entry?.shelf || null);
        return shelf === 'reading' ? 'currently-reading' : shelf;
    }

    getBookShelfDetails(bookId: number): { shelf: string; dateAdded: number; rating?: number; review?: string; dateRead?: number } | null {
        if (typeof window === 'undefined') return null;
        const saved = localStorage.getItem(this.STORAGE_KEY_SHELVES);
        const shelves = saved ? JSON.parse(saved) : {};
        const entry = shelves[bookId];

        if (!entry) return null;
        if (typeof entry === 'string') {
            const shelf = entry === 'reading' ? 'currently-reading' : entry;
            return { shelf, dateAdded: Date.now() }; // Fallback for legacy data
        }

        if (entry.shelf === 'reading') {
            return { ...entry, shelf: 'currently-reading' };
        }
        return entry;
    }

    getAllShelvedBooks(): { id: number; shelf: string; dateAdded: number; rating?: number; review?: string; dateRead?: number }[] {
        if (typeof window === 'undefined') return [];
        const saved = localStorage.getItem(this.STORAGE_KEY_SHELVES);
        const shelves = saved ? JSON.parse(saved) : {};

        return Object.keys(shelves).map(key => {
            const id = parseInt(key);
            const entry = shelves[key];
            if (typeof entry === 'string') {
                const shelf = entry === 'reading' ? 'currently-reading' : entry;
                return { id, shelf, dateAdded: 0 };
            }

            const shelf = entry.shelf === 'reading' ? 'currently-reading' : entry.shelf;
            return { id, ...entry, shelf };
        });
    }

    setBookShelf(bookId: number, shelf: string | null) {
        if (typeof window === 'undefined') return;
        const saved = localStorage.getItem(this.STORAGE_KEY_SHELVES);
        const shelves = saved ? JSON.parse(saved) : {};

        if (shelf) {
            const existing = shelves[bookId];
            // Always update dateAdded to now on any edit
            if (typeof existing === 'object' && existing !== null) {
                shelves[bookId] = { ...existing, shelf, dateAdded: Date.now() };
            } else {
                shelves[bookId] = {
                    shelf,
                    dateAdded: Date.now()
                };
            }
            syncShelf(bookId, shelves[bookId]).catch(console.error);
        } else {
            delete shelves[bookId];
            syncShelf(bookId, null).catch(console.error);
        }

        localStorage.setItem(this.STORAGE_KEY_SHELVES, JSON.stringify(shelves));
    }

    updateBookProgress(bookId: number, data: { shelf?: string; rating?: number; review?: string; dateRead?: number }) {
        if (typeof window === 'undefined') return;
        const saved = localStorage.getItem(this.STORAGE_KEY_SHELVES);
        const shelves = saved ? JSON.parse(saved) : {};

        // Minimal validation: only save review if non-empty
        const review = data.review && data.review.trim().length > 0 ? data.review.trim() : undefined;
        // Minimal validation: only save rating if valid (1-5)
        let rating = data.rating;
        if (typeof rating === 'number' && (rating < 1 || rating > 5)) {
            rating = undefined;
        }

        const existing = shelves[bookId];
        const base = (typeof existing === 'object' && existing !== null)
            ? existing
            : { shelf: existing || 'want-to-read', dateAdded: Date.now() };

        shelves[bookId] = {
            ...base,
            ...data,
            ...(review !== undefined ? { review } : {}),
            ...(rating !== undefined ? { rating } : {}),
            dateAdded: Date.now() // Always update dateAdded on edit
        };

        localStorage.setItem(this.STORAGE_KEY_SHELVES, JSON.stringify(shelves));
        syncShelf(bookId, shelves[bookId]).catch(console.error);
    }

    setBookRating(bookId: number, rating: number) {
        if (typeof window === 'undefined') return;
        // Minimal validation: only accept ratings 1-5
        if (typeof rating !== 'number' || rating < 1 || rating > 5) return;
        const saved = localStorage.getItem(this.STORAGE_KEY_SHELVES);
        const shelves = saved ? JSON.parse(saved) : {};

        const existing = shelves[bookId];
        // Always update dateAdded to now on rating
        if (existing) {
            if (typeof existing === 'string') {
                shelves[bookId] = { shelf: existing, dateAdded: Date.now(), rating };
            } else {
                shelves[bookId] = { ...existing, rating, dateAdded: Date.now() };
            }
        } else {
            // Rating a book that isn't shelved - default to 'read'?
            shelves[bookId] = {
                shelf: 'read',
                dateAdded: Date.now(),
                rating
            };
        }
        localStorage.setItem(this.STORAGE_KEY_SHELVES, JSON.stringify(shelves));
        syncShelf(bookId, shelves[bookId]).catch(console.error);
    }

    // Community Reviews (Mocked via LocalStorage)
    getComments(bookId: number): { user: string; text: string; date: number }[] {
        if (typeof window === 'undefined') return [];
        const saved = localStorage.getItem(`comments_${bookId}`);
        return saved ? JSON.parse(saved) : [];
    }

    addComment(bookId: number, user: string, text: string) {
        if (typeof window === 'undefined') return;
        // Minimal validation: ignore empty or whitespace-only comments
        if (!text || text.trim().length === 0) return;
        const comments = this.getComments(bookId);
        comments.unshift({ user, text: text.trim(), date: Date.now() });
        localStorage.setItem(`comments_${bookId}`, JSON.stringify(comments));
    }

    mergeGuestData(userId: string | number): void {
        try {
            const GUEST_KEY = 'user_interactions';
            const guestStored = localStorage.getItem(GUEST_KEY);
            if (!guestStored) return;

            const guestInteractions: UserInteraction[] = JSON.parse(guestStored);
            if (guestInteractions.length === 0) return;

            // Load current user interactions
            const userKey = `user_interactions_${userId}`;
            const userStored = localStorage.getItem(userKey);
            let userInteractions: UserInteraction[] = userStored ? JSON.parse(userStored) : [];

            // Merge and de-duplicate by bookId + type + timestamp (rough)
            const existingKeys = new Set(userInteractions.map(i => `${i.bookId}-${i.type}-${i.timestamp}`));
            
            const newInteractions = guestInteractions.filter(i => !existingKeys.has(`${i.bookId}-${i.type}-${i.timestamp}`));
            
            // Limit merged interactions to last 20
            const recentMerged = newInteractions.slice(-20);
            userInteractions = [...userInteractions, ...recentMerged].slice(-100);

            localStorage.setItem(userKey, JSON.stringify(userInteractions));
            
            // Clear guest interactions after merge
            localStorage.removeItem(GUEST_KEY);
            
            // Reload into memory if this instance is for the user
            if (String(this.userId) === String(userId)) {
                this.interactions = userInteractions;
            }
        } catch (e) {
            console.error('Failed to merge guest data:', e);
        }
    }

    private loadFromStorage(): void {
        try {
            const stored = localStorage.getItem(this.STORAGE_KEY_INTERACTIONS);
            if (stored) {
                this.interactions = JSON.parse(stored);
            }
        } catch (e) {
            console.error('Failed to load interactions:', e);
        }
    }

    private saveToStorage(): void {
        try {
            // Keep only last 100 interactions
            const recent = this.interactions.slice(-100);
            localStorage.setItem(this.STORAGE_KEY_INTERACTIONS, JSON.stringify(recent));
        } catch (e) {
            console.error('Failed to save interactions:', e);
        }
    }
}

/**
 * SEARCH RELEVANCE RANKING
 * Multi-field scoring for search results
 */
export function searchBooks(query: string, books: Book[]): SearchResult[] {
    const lowerQuery = query.toLowerCase().trim();

    if (!lowerQuery) return [];

    const results: SearchResult[] = [];

    for (const book of books) {
        let score = 0;
        const matchedFields: string[] = [];

        // Title match (highest weight)
        const titleLower = book.title.toLowerCase();
        if (titleLower === lowerQuery) {
            score += 100;
            matchedFields.push('title-exact');
        } else if (titleLower.startsWith(lowerQuery)) {
            score += 80;
            matchedFields.push('title-prefix');
        } else if (titleLower.includes(lowerQuery)) {
            score += 50;
            matchedFields.push('title-contains');
        }

        // Author match
        const authorLower = (book.author || '').toLowerCase();
        if (authorLower === lowerQuery) {
            score += 80;
            matchedFields.push('author-exact');
        } else if (authorLower.includes(lowerQuery)) {
            score += 40;
            matchedFields.push('author-contains');
        }

        // Slug or ISBN match
        if (book.slug && book.slug.includes(lowerQuery)) {
            score += 60;
            matchedFields.push('slug');
        }

        // Genre match
        if (book.genre) {
            const genres = Array.isArray(book.genre) ? book.genre : [book.genre];
            for (const genre of genres) {
                if (genre.toLowerCase().includes(lowerQuery)) {
                    score += 30;
                    matchedFields.push('genre');
                    break;
                }
            }
        }

        // Boost by popularity
        if (score > 0) {
            const popularityBoost = Math.min(calculatePopularityScore(book) / 10, 20);
            score += popularityBoost;
        }

        if (score > 0) {
            results.push({ book, score, matchedFields });
        }
    }

    return results.sort((a, b) => b.score - a.score);
}

/**
 * PAGINATION LOGIC
 * Client-side pagination with state management
 */
export function paginate<T>(
    items: T[],
    page: number,
    itemsPerPage: number
): {
    items: T[];
    pagination: PaginationState;
} {
    const totalItems = items.length;
    const totalPages = Math.ceil(totalItems / itemsPerPage);
    const currentPage = Math.max(1, Math.min(page, totalPages));

    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;

    return {
        items: items.slice(startIndex, endIndex),
        pagination: {
            currentPage,
            itemsPerPage,
            totalItems,
            totalPages
        }
    };
}

/**
 * RECOMMENDATION ENGINE
 * Generate personalized recommendations based on user history
 */
export function generateRecommendations(
    allBooks: Book[],
    recentlyViewedIds: number[],
    limit: number = 20,
    userId?: string
): { books: Book[], reason: string, indicators?: Map<number, string> } {
    if (recentlyViewedIds.length === 0) {
        // No history - return popular books with contextual indicators
        const books = sortByPopularity(allBooks).slice(0, limit);
        const indicators = new Map<number, string>();
        
        books.forEach(book => {
            const contextualLabel = getReviewContextualIndicator(book);
            if (contextualLabel) {
                indicators.set(book.id, contextualLabel);
            }
        });

        return {
            books,
            reason: "Popular Suggestions",
            indicators
        };
    }

    const tracker = new UserPreferenceTracker(userId);
    const followedAuthors = tracker.getFollowedAuthors();
    const preferredGenres = tracker.getPreferredGenres();

    const scoredBooks: Map<number, number> = new Map();
    const contextualIndicators: Map<number, string> = new Map();

    // 1. Recommendations based on recently viewed books (content-based)
    const recentlyViewed = allBooks.filter(b => recentlyViewedIds.includes(b.id));
    for (const viewedBook of recentlyViewed) {
        const similar = getContentBasedRecommendations(viewedBook, allBooks, 20);

        similar.forEach((book, index) => {
            const currentScore = scoredBooks.get(book.id) || 0;
            // Higher weight for more relevant similar books (lower index)
            const weight = (20 - index) / 20 * 50;
            scoredBooks.set(book.id, currentScore + weight);
        });
    }

    // 2. Review-aware weighted scoring with sentiment analysis
    for (const book of allBooks) {
        // Calculate user preference match (simplified)
        let userPreferenceMatch = 0.5; // Base score
        
        // If book genre matches preferred genres, increase preference
        if (book.genre) {
            const genres = Array.isArray(book.genre) ? book.genre : [book.genre];
            if (genres.some(g => preferredGenres.includes(g))) {
                userPreferenceMatch = 0.8;
            }
        }

        // Boost for followed authors
        if (followedAuthors.includes(book.authorid)) {
            userPreferenceMatch = Math.min(userPreferenceMatch + 0.3, 1);
        }

        // Get review sentiment breakdown from comment analysis
        const reviewBreakdown = getReviewBreakdownFromComments(book.id);

        // Use review-aware service for weighted scoring
        const avgRating = book.averageRating || 0;
        const reviewCount = book.ratingsCount || 0;
        const reviewAwareScore = reviewAwareService.calculateWeightedScore(
            userPreferenceMatch,
            avgRating,
            reviewAwareService.calculateSentimentScore(reviewBreakdown),
            reviewBreakdown
        );

        // Get contextual indicator
        const contextualLabel = reviewAwareService.getContextualIndicator(
            avgRating,
            reviewBreakdown,
            reviewCount
        );
        contextualIndicators.set(book.id, contextualLabel);

        // Update book score
        const currentBase = scoredBooks.get(book.id) || 0;
        const finalScore = currentBase + (reviewAwareScore * 100); // Scale up for combination
        scoredBooks.set(book.id, finalScore);
    }

    // 3. Multiplier scoring for active library (author following)
    for (const book of allBooks) {
        let boost = 0;

        // Boost books by followed authors
        if (followedAuthors.includes(book.authorid)) {
            boost += 30;
        }

        // Boost books matching preferred genres
        if (book.genre) {
            const genres = Array.isArray(book.genre) ? book.genre : [book.genre];
            if (genres.some(g => preferredGenres.includes(g))) {
                boost += 15;
            }
        }

        if (boost > 0) {
            const finalBase = scoredBooks.get(book.id) || 0;
            scoredBooks.set(book.id, finalBase + boost);
        }
    }

    // Filter out recently viewed and sort
    const bookMap = new Map<number, Book>();
    allBooks.forEach(book => bookMap.set(book.id, book));

    const rankedBooks = Array.from(scoredBooks.entries())
    .map(([bookId, score]) => ({ book: bookMap.get(bookId)!, score }))
    .filter(r => r.book && !recentlyViewedIds.includes(r.book.id))
    .sort((a, b) => b.score - a.score)
    .map(r => r.book);
    // Apply diversity filter before final selection
    const finalBooks = ensureDiversity(rankedBooks, 3, 6).slice(0, limit);

    // Determine primary reason
    let reason = "Recommended for you";
    if (recentlyViewed.length > 0) {
        const bookDetails = tracker.getBookShelfDetails(recentlyViewed[0].id);

        if (bookDetails?.rating && bookDetails.rating >= 4) {
            reason = `Because you rated ${recentlyViewed[0].title} ${bookDetails.rating} stars`;
        } else if (bookDetails?.shelf === 'read') {
            reason = `Because you read ${recentlyViewed[0].title}`;
        } else {
            reason = `Because you viewed ${recentlyViewed[0].title}`;
        }
    } else if (followedAuthors.length > 0) {
        reason = "From authors you follow";
    }

    return {
        books: finalBooks,
        reason,
        indicators: contextualIndicators
    };
}

/**
 * SORT BY RATING
 */
export function sortByRating(books: Book[]): Book[] {
    return [...books].sort((a, b) => {
        const ratingA = a.averageRating || 0;
        const ratingB = b.averageRating || 0;

        if (ratingB !== ratingA) {
            return ratingB - ratingA;
        }

        // Tie-breaker: more ratings wins
        return (b.ratingsCount || 0) - (a.ratingsCount || 0);
    });
}

/**
 * SORT BY BAYESIAN AVERAGE RATING
 * Reduces small-sample bias in top-rated rankings
 */
export function sortByBayesianRating(books: Book[], m: number = 50, minRatings: number = 5): Book[] {
    const { totalScore, totalRatings } = books.reduce(
        (acc, b) => {
            const count = b.ratingsCount || 0;

            
            const avg = b.averageRating || 0;
            acc.totalRatings += count;
            acc.totalScore += avg * count;
            return acc;
        },
        { totalScore: 0, totalRatings: 0 }
    );

    const globalAverage = totalRatings > 0 ? totalScore / totalRatings : 0;

    return [...books].filter(b => (b.ratingsCount || 0) >= minRatings).sort((a, b) => {
        const vA = a.ratingsCount || 0;
        const vB = b.ratingsCount || 0;
        const rA = a.averageRating || 0;
        const rB = b.averageRating || 0;

        const scoreA = (vA / (vA + m)) * rA + (m / (vA + m)) * globalAverage;
        const scoreB = (vB / (vB + m)) * rB + (m / (vB + m)) * globalAverage;

        if (scoreB !== scoreA) {
            return scoreB - scoreA;
        }

        return vB - vA;
    });
}

/**
 * FILTER BY GENRE
 */
export function filterByGenre(books: Book[], genreName: string): Book[] {
    return books.filter(book => {
        if (!book.genre) return false;
        const genres = Array.isArray(book.genre) ? book.genre : [book.genre];
        return genres.some(g => g.toLowerCase() === genreName.toLowerCase());
    });
}

/**
 * GET BOOKS BY AUTHOR
 */
export function getBooksByAuthor(books: Book[], authorName: string): Book[] {
    return books.filter(book => book.author.toLowerCase() === authorName.toLowerCase());
}

/**
 * COUNT SENTIMENT WORDS IN BOOK COMMENTS
 * Helper function for review sentiment analysis with negation handling
 */
function countSentimentWords(bookId: number, words: string[]): number {
    const tracker = new UserPreferenceTracker();
    const comments = tracker.getComments(bookId);
    
    if (comments.length === 0) return 0;

    let count = 0;
    comments.forEach(c => {
        const text = c.text.toLowerCase();
        const hasNegation = /\b(not|never|no|don't|didn't|won't)\s+\w+/.test(text);

        words.forEach(w => {
            const regex = new RegExp(`\\b${w}\\b`, 'gi');
            const matches = text.match(regex);
            if (matches) {
                count += hasNegation ? matches.length * 0.3 : matches.length;
            }
        });
    });
    
    return Math.round(count);
}

/**
 * GET REVIEW BREAKDOWN FROM COMMENTS
 * Uses review-aware service sentiment analysis for consistency
 */
function getReviewBreakdownFromComments(bookId: number): ReviewSentiment {
    const tracker = new UserPreferenceTracker();
    const comments = tracker.getComments(bookId);

    if (comments.length === 0) {
        return { positive: 0, negative: 0, neutral: 0 };
    }

    const latestDate = comments[0]?.date ?? 0;
    const cacheKey = `${bookId}:${comments.length}:${latestDate}`;
    const cached = reviewBreakdownCache.get(String(bookId));
    if (cached && cached.key === cacheKey) {
        return cached.breakdown;
    }

    let positive = 0;
    let negative = 0;
    let neutral = 0;

    comments.forEach(c => {
        const sentiment = reviewAwareService.analyzeSentimentFromText(c.text);
        if (sentiment === 'positive') positive += 1;
        if (sentiment === 'negative') negative += 1;
        if (sentiment === 'neutral') neutral += 1;
        if (sentiment === 'mixed') {
            positive += 1;
            negative += 1;
        }
    });

    const breakdown = { positive, negative, neutral };
    reviewBreakdownCache.set(String(bookId), { key: cacheKey, breakdown });
    return breakdown;
}

/**
 * GET CONTEXTUAL INDICATOR FOR BOOK RECOMMENDATIONS
 * Returns human-readable label indicating review status
 */
export function getReviewContextualIndicator(book: Book): string | null {
    const avgRating = book.averageRating || 0;
    const ratingsCount = book.ratingsCount || 0;

    if (avgRating > 4.5 && ratingsCount > 50) return "Highly Rated";
    if (avgRating < 3.5 && ratingsCount > 100) return "Popular despite low ratings";
    if (avgRating >= 4 && avgRating <= 4.5 && ratingsCount > 30) return "Well-reviewed";
    if (ratingsCount < 5) return "New";

    return null;
}

/**
 * REVIEW SENTIMENT HEURISTIC
 * Analyzes local comments to determine overall sentiment
 */
export function getReviewSentiment(bookId: number): 'positive' | 'mixed' | 'negative' | 'neutral' {
    const breakdown = getReviewBreakdownFromComments(bookId);
    const total = breakdown.positive + breakdown.negative + breakdown.neutral;

    if (total === 0) return 'neutral';

    const score = reviewAwareService.calculateSentimentScore(breakdown);
    if (score > 0.65) return 'positive';
    if (score < 0.35) return 'negative';

    if (breakdown.positive > 0 || breakdown.negative > 0) return 'mixed';
    return 'neutral';
}

/**
 * CONTEXTUAL REVIEW INDICATORS
 * Provides a human-readable label for book reviews
 */
export function getReviewIndicator(book: Book): string | null {
    const sentiment = getReviewSentiment(book.id);
    const avgRating = book.averageRating || 0;
    const ratingsCount = book.ratingsCount || 0;

    if (avgRating > 4.2 && ratingsCount > 100) return "Highly Rated";
    if (avgRating < 3.5 && ratingsCount > 500) return "Popular despite low ratings";
    if (sentiment === 'mixed') return "Mixed Reviews";
    if (sentiment === 'negative') return "Contentious Title";
    if (avgRating > 4.5) return "Critics' Choice";

    return null;
}

/**
 * WEIGHTED POPULARITY SCORE
 * Enhanced version that considers ratings and sentiment
 */
export function calculateWeightedScore(book: Book): number {
    return calculatePopularityScore(book);
}
