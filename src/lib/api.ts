const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3005";

const DEFAULT_BOOKS_CACHE_MS = 2 * 60 * 1000;
const booksCache = new Map<string, { timestamp: number; data: any }>();

// Shared function to normalize book data
const normalizeGenres = (value: any): string[] => {
    if (Array.isArray(value)) {
        return value.filter(Boolean).map((g) => String(g).trim()).filter(Boolean);
    }

    if (typeof value === 'string') {
        return value
            .split(/[,|]/)
            .map((g) => g.trim())
            .filter(Boolean);
    }

    return [];
};

const normalizeBook = (item: any) => {
    const editions = Array.isArray(item.editions)
        ? item.editions.map((ed: any, idx: number) => ({
            ...ed,
            id: ed.id || ed.isbn || ed.asin || `${item.id || item._id || 'book'}-ed-${idx}`,
            format: ed.format || ed.binding || 'Hardcover',
            publishedYear: ed.publishedYear || ed.year || ed.publicationYear,
            image: ed.image || ed.coverImage || item.image || item.coverImage || "",
        }))
        : undefined;

    return {
        ...item,
        id: item.id || item._id,
        authorid: item.authorid || item.authorId,
        title: item.title || item.bookName || 'Unknown Title',
        author: typeof item.author === 'string' ? item.author : (item.authorName || item.author?.name || 'Unknown Author'),
        image: item.image || item.coverImage || "",
        genre: normalizeGenres(item.genre ?? item.genres),
        averageRating: Number(item.averageRating ?? item.ratings ?? item.rating ?? 0),
        ratingsCount: Number(item.ratingsCount ?? item.reviewCount ?? 0),
        editions,
    };
};

// Helper to handle API responses and auth errors
const handleResponse = async (response: Response) => {
    if (response.status === 401 || response.status === 403) {
        if (typeof window !== 'undefined') {
            localStorage.removeItem('token');
            localStorage.removeItem('currentUser');
        }
        throw new Error('Your session has expired. Please log in again.');
    }

    const data = await response.json();

    if (!response.ok) {
        // Check for specific backend error messages that imply auth failure
        if (data.message === 'Token is not valid' || data.message === 'No token, authorization denied') {
            if (typeof window !== 'undefined') {
                localStorage.removeItem('token');
                localStorage.removeItem('currentUser');
            }
            throw new Error('Your session has expired. Please log in again.');
        }

        const errorMessage = data.message || (Array.isArray(data.errors) ? data.errors.join(', ') : 'Request failed');
        throw new Error(errorMessage);
    }

    return data;
};

// fetching all books
export const fetchBooks = async (
    params?: Record<string, string | number>,
    options?: { forceRefresh?: boolean; cacheMs?: number }
) => {
    try {
        let url = `${API_URL}/books`;
        if (params) {
            const query = new URLSearchParams(params as Record<string, string>).toString();
            url += `?${query}`;
        }

        const cacheKey = url;
        const cacheMs = options?.cacheMs ?? DEFAULT_BOOKS_CACHE_MS;
        if (!options?.forceRefresh) {
            const cached = booksCache.get(cacheKey);
            if (cached && Date.now() - cached.timestamp < cacheMs) {
                return cached.data;
            }
        }

        // Disable cache to ensure fresh data (ratings, etc.)
        const response = await fetch(url, { cache: 'no-store' });

        // Check status directly here or use handleResponse? 
        // Using handleResponse keeps consistent error throwing
        const data = await handleResponse(response);
        const normalized = Array.isArray(data) ? data.map(normalizeBook) : data;
        booksCache.set(cacheKey, { timestamp: Date.now(), data: normalized });
        return normalized;
    } catch (error) {
        console.error('Error fetching books:', error);
        throw error;
    }
};

// fetching single book with editions
export const fetchBookDetails = async (bookId: number | string, forceRefresh: boolean = false) => {
    try {
        const url = `${API_URL}/books/${bookId}`;
        const headers: HeadersInit = forceRefresh
            ? { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' }
            : {};

        // Append timestamp for cache busting if forced
        const fetchUrl = forceRefresh ? `${url}?_t=${Date.now()}` : url;

        const response = await fetch(fetchUrl, {
            cache: 'no-store',
            headers
        });

        const data = await handleResponse(response);
        return normalizeBook(data);
    } catch (error) {
        console.error(`Error fetching book ${bookId}:`, error);
        throw error;
    }
};

// submit rating
export const submitRating = async (bookId: number | string, score: number) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;

    try {
        console.log(`📤 Submitting rating ${score} for book ${bookId}...`);

        const response = await fetch(`${API_URL}/ratings`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...(token && { 'Authorization': `Bearer ${token}` })
            },
            body: JSON.stringify({ bookId, score })
        });

        const result = await handleResponse(response);
        console.log('✅ Rating submitted successfully:', result);

        // If backend returns the updated book, normalize and return it
        if (result.updatedBook) {
            return { ...result, updatedBook: normalizeBook(result.updatedBook) };
        }

        // Fallback: wait and refetch
        await new Promise(resolve => setTimeout(resolve, 500));
        try {
            const updatedBook = await fetchBookDetails(bookId, true);
            return { ...result, updatedBook };
        } catch (refetchError) {
            console.warn('Could not refetch book after rating:', refetchError);
            return result;
        }

    } catch (error) {
        console.error('Error submitting rating:', error);
        throw error;
    }
}

// fetching author details - NOTE: singular '/author' as per verified backend routes
export const fetchAuthor = async (authorId: number | string) => {
    try {
        const response = await fetch(`${API_URL}/author/${authorId}`);
        const data = await handleResponse(response);
        return {
            ...data,
            id: data.id || data._id
        };
    } catch (error) {
        console.error(`Error fetching author ${authorId}:`, error);
        throw error;
    }
};

// Reviews & Ratings Distribution
export const fetchReviews = async (bookId: number | string) => {
    try {
        const response = await fetch(`${API_URL}/reviews/book/${bookId}`, { cache: 'no-store' });
        if (!response.ok) throw new Error('Failed to fetch reviews');
        return await response.json();
    } catch (error) {
        console.error('Error fetching reviews:', error);
        return [];
    }
};

export const submitReview = async (bookId: number | string, text: string) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    if (!token) throw new Error('Authentication required');

    const response = await fetch(`${API_URL}/reviews`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ bookId, text })
    });

    return await handleResponse(response);
};

export const replyToReview = async (reviewId: string, text: string) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    if (!token) throw new Error('Authentication required');

    const response = await fetch(`${API_URL}/reviews/${reviewId}/reply`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ text })
    });

    return await handleResponse(response);
};

export const editReview = async (reviewId: string, text: string) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    if (!token) throw new Error('Authentication required');

    const response = await fetch(`${API_URL}/reviews/${reviewId}`, {
        method: 'PUT',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ text })
    });

    return await handleResponse(response);
};

export const deleteReview = async (reviewId: string) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    if (!token) throw new Error('Authentication required');

    const response = await fetch(`${API_URL}/reviews/${reviewId}`, {
        method: 'DELETE',
        headers: {
            'Authorization': `Bearer ${token}`
        }
    });

    return await handleResponse(response);
};

export const editReply = async (reviewId: string, replyId: string, text: string) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    if (!token) throw new Error('Authentication required');

    const response = await fetch(`${API_URL}/reviews/${reviewId}/reply/${replyId}`, {
        method: 'PUT',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ text })
    });

    return await handleResponse(response);
};

export const deleteReply = async (reviewId: string, replyId: string) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    if (!token) throw new Error('Authentication required');

    const response = await fetch(`${API_URL}/reviews/${reviewId}/reply/${replyId}`, {
        method: 'DELETE',
        headers: {
            'Authorization': `Bearer ${token}`
        }
    });

    return await handleResponse(response);
};

export const markReviewHelpful = async (reviewId: string) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    if (!token) throw new Error('You must be logged in to vote.');

    const response = await fetch(`${API_URL}/reviews/${reviewId}/helpful`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
        }
    });

    return await handleResponse(response);
};

export const reportReview = async (reviewId: string) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    if (!token) throw new Error('Authentication required');

    const response = await fetch(`${API_URL}/reports`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ reviewId })
    });

    return await handleResponse(response);
};

export const fetchRatingDistribution = async (bookId: number | string) => {
    try {
        const response = await fetch(`${API_URL}/ratings/distribution/${bookId}`, { cache: 'no-store' });
        if (!response.ok) throw new Error('Failed to fetch distribution');
        return await response.json();
    } catch (error) {
        console.error('Error fetching distribution:', error);
        return { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    }
};

// Preferences Sync API
export const fetchPreferences = async () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    if (!token) return { shelves: {}, followedAuthors: [], interactions: [] };
    try {
        const response = await fetch(`${API_URL}/preferences`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        return await handleResponse(response);
    } catch(e) {
        console.error(e);
        return { shelves: {}, followedAuthors: [], interactions: [] };
    }
};

export const syncShelf = async (bookId: number, shelfData: any) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    if (!token) return;
    try {
        const response = await fetch(`${API_URL}/preferences/shelves`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ bookId, shelfData })
        });
        return await handleResponse(response);
    } catch(e) { console.error(e); }
};

export const syncFollowedAuthor = async (authorId: number) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    if (!token) return;
    try {
        const response = await fetch(`${API_URL}/preferences/authors`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ authorId })
        });
        return await handleResponse(response);
    } catch(e) { console.error(e); }
};
