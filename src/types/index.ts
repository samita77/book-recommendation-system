// Core type definitions for the book recommendation system
// Updated based on backend Joi schemas

export interface Book {
    id: number;
    title: string;
    description?: string;
    authorid: number; // Required foreign key to Author
    author: string; // Author's name
    averageRating?: number;
    ratingsCount?: number;
    genre?: string[] | string;
    image?: string;
    year?: string;
    literaryAwards?: string[] | string;
    originalTitle?: string;
    series?: string;
    setting?: string[] | string;
    characters?: string[] | string;
    pages?: number;
    publisher?: string;
    slug?: string;
    editions?: Edition[];
}

export interface Edition {
    id?: string | number;
    isbn?: string;
    format?: string;
    publishedYear?: string;
    language?: string;
    pages?: number;
    publisher?: string;
    asin?: string;
    slug?: string;
    image?: string;
}

export interface Author {
    id: number;
    name: string;
    born?: string;
    death?: string;
    placeOfBirth?: string;
    genre?: string[] | string;
    books?: string[] | string;
    description?: string;
    image?: string;
    slug?: string;
    website?: string;
}

// Frontend and Interaction Types
export interface MockReview {
    id: number;
    user: string;
    comment: string;
}

export interface Rating {
    id: number;
    bookId: number;
    userId?: number;
    score: number; // 1-5
    createdAt: string;
}

export interface UserInteraction {
    bookId?: number;
    type: 'view' | 'rating' | 'search' | 'click' | 'genre_filter';
    timestamp: number;
    value?: number; // For ratings
    genre?: string; // For genre_filter
    query?: string; // For search
}

export interface SearchResult {
    book: Book;
    score: number;
    matchedFields: string[];
}

export interface RecommendationSection {
    title: string;
    books: Book[];
    reason?: string;
}

export interface PaginationState {
    currentPage: number;
    itemsPerPage: number;
    totalItems: number;
    totalPages: number;
}
