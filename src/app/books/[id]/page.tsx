'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter, useSearchParams, usePathname } from 'next/navigation';
import Link from 'next/link';
import { Book, Author, Edition } from '@/types';
import { fetchBookDetails, fetchAuthor, fetchBooks, submitRating, fetchReviews, submitReview, fetchRatingDistribution, replyToReview, markReviewHelpful, editReview, deleteReview, editReply, deleteReply, reportReview } from '@/lib/api';
import { UserPreferenceTracker, getContentBasedRecommendations } from '@/lib/algorithms';
import { useAuth } from '../../../contexts/AuthContext';
import { getSeriesLink, parseSeriesString, splitSeries } from '@/lib/series';
import BookCard from '@/components/BookCard';
import HorizontalScrollSection from '@/components/HorizontalScrollSection';
import { parseIdFromSlug, slugify } from '@/lib/utils';

export default function BookDetailPage() {
    const params = useParams();
    const router = useRouter();
    const searchParams = useSearchParams();
    const pathname = usePathname();
    const { user } = useAuth();
    const bookId = parseIdFromSlug(params.id as string);
    const editionParam = searchParams.get('edition');

    const [book, setBook] = useState<Book | null>(null);
    const [currentEdition, setCurrentEdition] = useState<Edition | null>(null);
    const [author, setAuthor] = useState<Author | null>(null);
    const [similarBooks, setSimilarBooks] = useState<Book[]>([]);
    const [authorBooks, setAuthorBooks] = useState<Book[]>([]);
    const [seriesBooks, setSeriesBooks] = useState<Book[]>([]);
    const [comments, setComments] = useState<any[]>([]);
    const [distribution, setDistribution] = useState<Record<number, number>>({ 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 });
    const [newComment, setNewComment] = useState("");
    const [shelf, setShelf] = useState<string | null>(null);
    const [userRating, setUserRating] = useState<number>(0);
    const [isFollowing, setIsFollowing] = useState(false);
    const [loading, setLoading] = useState(true);
    const [isSubmittingRating, setIsSubmittingRating] = useState(false);

    // CRUD State
    const [editingRequest, setEditingRequest] = useState<{ type: 'review' | 'reply', id: string, parentId?: string, text: string } | null>(null);
    const [replyingTo, setReplyingTo] = useState<string | null>(null);
    const [replyText, setReplyText] = useState("");
    const [reportedReviews, setReportedReviews] = useState<Set<string>>(new Set());
    const [expandedReviews, setExpandedReviews] = useState<Set<string>>(new Set());
    const [expandedReplies, setExpandedReplies] = useState<Set<string>>(new Set());
    const [visibleReplies, setVisibleReplies] = useState<Set<string>>(new Set());
    const [descExpanded, setDescExpanded] = useState(false);
    const [charsExpanded, setCharsExpanded] = useState(false);
    const [awardsExpanded, setAwardsExpanded] = useState(false);
    const replyInputRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});

    const REVIEW_PREVIEW_LIMIT = 280;
    const REPLY_PREVIEW_LIMIT = 200;

    const toggleSetValue = (setter: React.Dispatch<React.SetStateAction<Set<string>>>, key: string) => {
        setter(prev => {
            const next = new Set(prev);
            if (next.has(key)) {
                next.delete(key);
            } else {
                next.add(key);
            }
            return next;
        });
    };

    const getPreviewText = (text: string, limit: number, expanded: boolean) => {
        if (expanded || text.length <= limit) return text;
        return `${text.slice(0, limit).trimEnd()}...`;
    };

    // Helper to check ownership with loose type comparison
    const isOwner = (resourceUserId: string | number | undefined, resourceUsername: string | undefined) => {
        if (!user) return false;

        // Convert to strings for comparison to handle number vs string issues
        const currentUserId = String(user.id);
        const currentUsername = user.username;
        const resUserId = resourceUserId ? String(resourceUserId) : undefined;

        // Check ID match
        if (resUserId && resUserId === currentUserId) return true;

        // Check Username match
        if (resourceUsername && resourceUsername === currentUsername) return true;

        // Handle case where backend might return username as userId or vice versa
        if (resUserId && resUserId === currentUsername) return true;

        return false;
    };

    // Helper to derive a stable key for an edition for URL/state
    const getEditionKey = (edition: Edition, idx?: number) => {
        if (!edition) return null;
        return edition.isbn || edition.asin || (edition.id ? String(edition.id) : idx !== undefined ? `idx-${idx}` : null);
    };

    // Sync state with URL parameter for deep linking specific editions
    useEffect(() => {
        if (book && book.editions) {
            if (editionParam) {
                const selected = book.editions.find((e, idx) => getEditionKey(e, idx) === editionParam);
                if (selected) {
                    setCurrentEdition(selected);
                    return;
                }
            }
            if (!editionParam) {
                setCurrentEdition(null);
            }
        }
    }, [editionParam, book]);

    useEffect(() => {
        if (bookId) {
            loadBookData();
        }
    }, [bookId, user?.id]);

    const loadBookData = async () => {
        try {
            const tracker = new UserPreferenceTracker(user?.id);
            const [bookData, reviewsData, distData] = await Promise.all([
                fetchBookDetails(bookId),
                fetchReviews(bookId),
                fetchRatingDistribution(bookId)
            ]);

            setBook(bookData);
            setComments(reviewsData);
            setDistribution(distData);

            // Set initial shelf state
            setShelf(tracker.getBookShelf(parseInt(bookId)));

            // Load user rating
            const shelfDetails = tracker.getBookShelfDetails(parseInt(bookId));
            if (shelfDetails?.rating) {
                setUserRating(shelfDetails.rating);
            }

            // Fetch Author
            const candidateMap = new Map<number, Book>();
            if (bookData.authorid) {
                const authorData = await fetchAuthor(bookData.authorid);
                setAuthor(authorData);
                const followed = tracker.getFollowedAuthors();
                setIsFollowing(followed.includes(bookData.authorid));

                // Fetch Other books by this author
                const authorCatalog = await fetchBooks({ authorid: bookData.authorid });
                if (Array.isArray(authorCatalog)) {
                    const filteredByAuthor = authorCatalog.filter(b =>
                        b.id !== bookData.id &&
                        (
                            (typeof b.authorid === 'number' && b.authorid === bookData.authorid) ||
                            (typeof b.author === 'string' && b.author === bookData.author)
                        )
                    );
                    setAuthorBooks(filteredByAuthor);
                    filteredByAuthor.forEach(b => candidateMap.set(b.id, b));
                }
            }

            // Fetch series candidates only when needed
            let allBooks: Book[] = [];
            if (bookData.series) {
                const data = await fetchBooks();
                allBooks = Array.isArray(data) ? data : [];

                const currentSeriesParsed = parseSeriesString(bookData.series);
                const seriesMatch = allBooks.filter(b => {
                    if (!b.series || String(b.id) === String(bookData.id)) return false;
                    const otherSeriesParsed = parseSeriesString(b.series);
                    return currentSeriesParsed.name?.toLowerCase() === otherSeriesParsed.name?.toLowerCase();
                }).sort((a, b) => {
                    const idxA = parseSeriesString(a.series!).index ?? 999;
                    const idxB = parseSeriesString(b.series!).index ?? 999;
                    return idxA - idxB;
                });
                setSeriesBooks(seriesMatch);
                seriesMatch.forEach(b => candidateMap.set(b.id, b));
            }

            // If candidate pool is small, fetch full list as a fallback
            if (candidateMap.size < 20 && allBooks.length === 0) {
                const data = await fetchBooks();
                allBooks = Array.isArray(data) ? data : [];
                allBooks.forEach(b => candidateMap.set(b.id, b));
            }

            const candidatePool = candidateMap.size > 0
                ? Array.from(candidateMap.values())
                : allBooks;

            // Similar books
            if (candidatePool.length > 0) {
                const recommended = getContentBasedRecommendations(bookData, candidatePool, 10);
                setSimilarBooks(recommended);
            }

            // Track view
            tracker.trackInteraction({
                bookId: typeof bookData.id === 'number' ? bookData.id : parseInt(bookData.id),
                type: 'view',
                timestamp: Date.now()
            });

            setLoading(false);
        } catch (error) {
            console.error('Failed to load book data:', error);
            setLoading(false);
        }
    };

    const handleShelfChange = (newShelf: string | null) => {
        if (!user) { router.push('/login'); return; }
        const tracker = new UserPreferenceTracker(user?.id);
        tracker.setBookShelf(parseInt(bookId), newShelf);
        setShelf(newShelf);
    };

    const handleFollowToggle = () => {
        if (!book?.authorid) return;
        const tracker = new UserPreferenceTracker(user?.id);
        const following = tracker.toggleFollowAuthor(book.authorid);
        setIsFollowing(following);
    };

    const handleAddComment = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!user) { router.push('/login'); return; }
        if (!newComment.trim()) return;

        try {
            await submitReview(bookId, newComment);
            const freshReviews = await fetchReviews(bookId);
            setComments(freshReviews);
            setNewComment("");
        } catch (error: any) {
            console.error('Failed to post review:', error);
            alert(error.message || 'Failed to post review. Please try again.');
        }
    };

    const handleRate = async (rating: number) => {
        if (!user) { router.push('/login'); return; }
        if (isSubmittingRating) return; // Prevent double submission

        setIsSubmittingRating(true);

        try {
            const tracker = new UserPreferenceTracker(user?.id);
            tracker.setBookRating(parseInt(bookId), rating);
            setUserRating(rating);

            // Submit to backend and refetch book data to update averageRating
            const result = await submitRating(parseInt(bookId), rating);

            // Update book data and distribution with new rating information
            const [freshDist, freshReviews] = await Promise.all([
                fetchRatingDistribution(bookId),
                fetchReviews(bookId)
            ]);
            setDistribution(freshDist);
            setComments(freshReviews);

            if (result.updatedBook) {
                setBook(result.updatedBook);
                console.log('✅ Rating updated! New average:', result.updatedBook.averageRating, 'Total ratings:', result.updatedBook.ratingsCount);
            } else {
                // Fallback: refetch book details if updatedBook not in response
                const updatedBook = await fetchBookDetails(bookId, true);
                setBook(updatedBook);
                console.log('✅ Rating updated! New average:', updatedBook.averageRating, 'Total ratings:', updatedBook.ratingsCount);
            }
        } catch (error: any) {
            console.error('❌ Error submitting rating:', error);
            alert(error.message || 'Failed to submit rating. Please try again.');
        } finally {
            setIsSubmittingRating(false);
        }
    };

    const handleUpdateReview = async () => {
        if (!editingRequest || !editingRequest.text.trim()) return;
        try {
            await editReview(editingRequest.id, editingRequest.text);
            const freshReviews = await fetchReviews(bookId);
            setComments(freshReviews);
            setEditingRequest(null);
        } catch (error: any) {
            console.error('Failed to update review:', error);
            alert(error.message || 'Failed to update review');
        }
    };

    const handleDeleteReview = async (reviewId: string) => {
        if (!confirm('Are you sure you want to delete this review?')) return;
        try {
            await deleteReview(reviewId);
            const freshReviews = await fetchReviews(bookId);
            setComments(freshReviews);
            const freshDist = await fetchRatingDistribution(bookId);
            setDistribution(freshDist);
        } catch (error: any) {
            console.error('Failed to delete review:', error);
            alert(error.message || 'Failed to delete review');
        }
    };

    const handleUpdateReply = async () => {
        if (!editingRequest || !editingRequest.text.trim() || !editingRequest.parentId) return;
        try {
            await editReply(editingRequest.parentId, editingRequest.id, editingRequest.text);
            const freshReviews = await fetchReviews(bookId);
            setComments(freshReviews);
            setEditingRequest(null);
        } catch (error: any) {
            console.error('Failed to update reply:', error);
            alert(error.message || 'Failed to update reply');
        }
    };

    const handleDeleteReply = async (reviewId: string, replyId: string) => {
        if (!confirm('Are you sure you want to delete this reply?')) return;
        try {
            await deleteReply(reviewId, replyId);
            const freshReviews = await fetchReviews(bookId);
            setComments(freshReviews);
        } catch (error: any) {
            console.error('Failed to delete reply:', error);
            alert(error.message || 'Failed to delete reply');
        }
    };

    const handleSubmitReply = async (reviewId: string) => {
        if (!user) { router.push('/login'); return; }
        if (!replyText.trim()) return;

        try {
            await replyToReview(reviewId, replyText);
            const freshReviews = await fetchReviews(bookId);
            setComments(freshReviews);
            setReplyingTo(null);
            setReplyText("");
        } catch (error: any) {
            console.error('Failed to reply:', error);
            alert(error.message || 'Failed to post reply.');
        }
    };


    const handleHelpful = async (reviewId: string) => {
        try {
            await markReviewHelpful(reviewId);
            const freshReviews = await fetchReviews(bookId);
            setComments(freshReviews);
        } catch (error: any) {
            console.error('Failed to mark helpful:', error);
            alert(error.message || 'Failed to mark as helpful.');
        }
    };

    const handleReport = async (reviewId: string) => {
        if (!confirm('Are you sure you want to report this review?')) return;
        try {
            await reportReview(reviewId);
            setReportedReviews(prev => new Set(prev).add(reviewId));
            const freshReviews = await fetchReviews(bookId);
            setComments(freshReviews);
            alert('Review reported. Thank you for helping keep our community safe.');
        } catch (error: any) {
            console.error('Failed to report review:', error);
            if (error.message.includes('already reported')) {
                setReportedReviews(prev => new Set(prev).add(reviewId));
            }
            alert(error.message || 'Failed to report review.');
        }
    };

    const renderStars = (rating: number = 0, interactive = false) => {
        return (
            <div className="flex gap-1 justify-center my-2">
                {[1, 2, 3, 4, 5].map((star) => (
                    <button
                        key={star}
                        onClick={interactive ? () => handleRate(star) : undefined}
                        className={`text-2xl ${star <= rating ? 'text-amber-400' : 'text-gray-200'} ${interactive ? 'hover:scale-110 cursor-pointer' : ''} transition-transform`}
                    >
                        ★
                    </button>
                ))}
            </div>
        );
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
                <div className="w-12 h-12 border-4 border-gray-200 border-t-indigo-600 rounded-full animate-spin"></div>
                <p className="text-gray-600 font-medium">Opening the library...</p>
            </div>
        );
    }

    if (!book) {
        return (
            <div className="text-center py-20">
                <h1 className="text-3xl font-bold text-gray-900">Book Not Found</h1>
                <p className="text-gray-600 mt-2">The book you're looking for doesn't exist.</p>
                <Link href="/" className="text-indigo-600 hover:underline mt-4 inline-block font-medium">Return to Home</Link>
            </div>
        );
    }

    return (
        <div className="book-detail-light bg-[#f7f8ff]">
            <main className="max-w-6xl mx-auto px-4 py-12">
                {/* Top Navigation */}
                <div className="flex justify-between items-center mb-10">
                    <div className="flex items-center gap-2 text-sm text-[#39415a]">
                        <Link href="/" className="hover:text-[#6c7aa6]">Home</Link>
                        <span>/</span>
                        <span className="text-[#1b1f2a] font-medium line-clamp-1">{book.title}</span>
                    </div>
                    <button
                        onClick={() => router.back()}
                        className="flex items-center gap-2 text-[#39415a] hover:text-[#6c7aa6] font-medium transition-colors"
                    >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
                        Back to results
                    </button>
                </div>

                <div className="flex flex-col lg:flex-row gap-12 mb-16">
                    {/* Left Column: Cover & Shelf */}
                    <div className="w-full lg:w-1/3 space-y-8">
                        <div className="bg-white p-2 rounded-2xl shadow-lg border border-[#6c7aa6]/20 sticky top-24">
                            <div className="aspect-[3/4] overflow-hidden rounded-xl bg-white mb-6 relative border border-[#6c7aa6]/10">
                                {(book.image || currentEdition?.image) ? (
                                    <img
                                        src={currentEdition?.image || book.image}
                                        alt={book.title}
                                        className="w-full h-full object-cover transition-opacity duration-300"
                                    />
                                ) : (
                                    <div className="w-full h-full flex items-center justify-center text-gray-300 font-bold text-2xl">No Image</div>
                                )}
                            </div>

                            {/* Shelf Selector */}
                            <div className="mt-6 space-y-3 px-4 pb-4">
                                <div className="relative group">
                                    <button className={`w-full py-3.5 px-4 rounded-full flex items-center justify-between font-bold border-2 transition-all shadow-sm ${shelf ? 'bg-white text-[#1b1f2a] border-[#6c7aa6]/30 hover:bg-[#f0f2ff]' : 'bg-[#6c7aa6] text-[#f0f2ff] border-[#6c7aa6] hover:bg-[#b0b9e6] hover:text-[#1b1f2a]'}`}>
                                        <span className="flex items-center gap-2">
                                            {shelf ? (
                                                <><svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg> {shelf === 'want-to-read' ? 'Want to read' : (shelf === 'currently-reading' || shelf === 'reading') ? 'Currently reading' : 'Read'}</>
                                            ) : 'Want to read'}
                                        </span>
                                        <svg className="w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M19 9l-7 7-7-7" /></svg>
                                    </button>

                                    <div className="absolute top-full left-0 w-full mt-2 bg-white rounded-xl shadow-lg border border-[#6c7aa6]/30 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50 overflow-hidden">
                                        <button onClick={() => handleShelfChange('want-to-read')} className="w-full text-left px-4 py-3 hover:bg-[#b0b9e6]/20 text-sm font-semibold border-b border-[#6c7aa6]/20">Want to read</button>
                                        <button onClick={() => handleShelfChange('currently-reading')} className="w-full text-left px-4 py-3 hover:bg-[#b0b9e6]/20 text-sm font-semibold border-b border-[#6c7aa6]/20">Currently reading</button>
                                        <button onClick={() => handleShelfChange('read')} className="w-full text-left px-4 py-3 hover:bg-[#b0b9e6]/20 text-sm font-semibold">Read</button>
                                        {shelf && <button onClick={() => handleShelfChange(null)} className="w-full text-left px-4 py-3 hover:bg-red-50 text-red-600 text-sm font-semibold border-t border-[#6c7aa6]/20">Remove from shelf</button>}
                                    </div>
                                </div>

                                <div className="text-center pt-4 border-t border-[#6c7aa6]/20">
                                    {renderStars(userRating, true)}
                                    <p className="text-xs text-[#6c7aa6] font-medium">
                                        {isSubmittingRating ? 'Submitting rating...' : 'Rate this book'}
                                    </p>
                                    {isSubmittingRating && (
                                        <div className="mt-2 flex items-center justify-center gap-2 text-xs text-[#6c7aa6]">
                                            <div className="w-3 h-3 border-2 border-[#6c7aa6] border-t-transparent rounded-full animate-spin"></div>
                                            <span>Updating...</span>
                                        </div>
                                    )}
                                    <button className="mt-4 flex items-center gap-2 mx-auto text-sm text-[#6c7aa6] font-bold hover:text-[#39415a] transition-colors" disabled={isSubmittingRating}>
                                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
                                        Edit my activity
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Right Column: Book Info */}
                    <div className="flex-1">
                        <div className="rounded-3xl bg-white border border-[#6c7aa6]/20 shadow-sm p-8 space-y-8">
                            <div className="space-y-4">
                                {book.series && (
                                    <div className="flex flex-wrap gap-2">
                                        {splitSeries(book.series).map((s, idx) => (
                                            <Link
                                                key={idx}
                                                href={getSeriesLink(s)}
                                                className="text-[#6c7aa6] font-bold tracking-wide uppercase text-xs hover:underline hover:text-[#39415a] transition-colors"
                                            >
                                                {s}
                                            </Link>
                                        ))}
                                    </div>
                                )}
                                <h1 className="text-4xl lg:text-5xl font-extrabold text-[#1b1f2a] leading-tight">{book.title}</h1>
                                <p className="text-2xl text-[#39415a]">
                                    by <Link href={`/author/${book.authorid}-${slugify(book.author)}`} className="font-bold text-[#6c7aa6] hover:underline">{book.author}</Link>
                                </p>

                                <div className="flex flex-wrap items-center gap-6 py-4 border-b border-[#6c7aa6]/20">
                                    <div className="flex items-center gap-2">
                                        <span className="text-amber-500 text-xl font-bold">★ {book.averageRating?.toFixed(2) || 'N/A'}</span>
                                    </div>
                                    <div className="text-[#6c7aa6] font-medium border-l border-[#6c7aa6]/20 pl-6">
                                        <span className="text-[#1b1f2a] font-bold">{book.ratingsCount?.toLocaleString()}</span> Ratings
                                    </div>
                                    <div className="text-[#6c7aa6] font-medium border-l border-[#6c7aa6]/20 pl-6">
                                        <span className="text-[#1b1f2a] font-bold">{comments.length}</span> Reviews
                                    </div>
                                </div>
                            </div>

                            <div className="prose max-w-none">
                                <h2 className="text-xl font-bold text-[#1b1f2a] mb-4">Description</h2>
                                <div className={`${!descExpanded ? 'line-clamp-3' : ''}`}>
                                    <p className="text-[#39415a] text-lg leading-relaxed whitespace-pre-wrap font-medium">
                                        {book.description || "No description available for this specific edition."}
                                    </p>
                                </div>
                                {book.description && book.description.length > 200 && (
                                    <button
                                        onClick={() => setDescExpanded(!descExpanded)}
                                        className="mt-3 text-[#1b1f2a] font-bold text-sm flex items-center gap-1 hover:text-[#6c7aa6] transition-colors"
                                    >
                                        {descExpanded ? 'Show less' : 'Show more'}
                                        <svg className={`w-4 h-4 transition-transform duration-200 ${descExpanded ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" /></svg>
                                    </button>
                                )}
                            </div>

                            {book.originalTitle && (
                                <div>
                                    <span className="block text-xs font-bold text-[#6c7aa6] uppercase tracking-widest mb-1">Original Title</span>
                                    <p className="text-[#1b1f2a] font-bold">{book.originalTitle}</p>
                                </div>
                            )}

                            {book.year && (
                                <div>
                                    <span className="block text-xs font-bold text-[#6c7aa6] uppercase tracking-widest mb-1">First Published</span>
                                    <p className="text-[#1b1f2a] font-bold">{book.year}</p>
                                </div>
                            )}

                            {book.series && (
                                <div>
                                    <span className="block text-xs font-bold text-[#6c7aa6] uppercase tracking-widest mb-1">Series</span>
                                    <div className="flex flex-col gap-1">
                                        {splitSeries(book.series).map((s, idx) => (
                                            <Link key={idx} href={getSeriesLink(s)} className="text-[#6c7aa6] font-bold hover:underline">
                                                {s}
                                            </Link>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {book.setting && (
                                <div>
                                    <span className="block text-xs font-bold text-[#6c7aa6] uppercase tracking-widest mb-1">Setting</span>
                                    <p className="text-[#1b1f2a] font-bold">
                                        {Array.isArray(book.setting) ? book.setting.join(', ') : book.setting}
                                    </p>
                                </div>
                            )}

                            {book.characters && (
                                <div>
                                    <span className="block text-xs font-bold text-[#6c7aa6] uppercase tracking-widest mb-1">Characters</span>
                                    <p className={`text-[#1b1f2a] font-bold ${!charsExpanded ? 'line-clamp-2' : ''}`}>
                                        {Array.isArray(book.characters) ? book.characters.join(', ') : book.characters}
                                    </p>
                                    {(Array.isArray(book.characters) ? book.characters.join(', ') : (book.characters || '')).length > 80 && (
                                        <button
                                            onClick={() => setCharsExpanded(!charsExpanded)}
                                            className="mt-1 text-[#1b1f2a] font-bold text-xs flex items-center gap-0.5 hover:text-[#6c7aa6] transition-colors"
                                        >
                                            {charsExpanded ? 'Show less' : 'Show more'}
                                            <svg className={`w-3 h-3 transition-transform duration-200 ${charsExpanded ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" /></svg>
                                        </button>
                                    )}
                                </div>
                            )}

                            {book.literaryAwards && (
                                <div>
                                    <span className="block text-xs font-bold text-[#6c7aa6] uppercase tracking-widest mb-1">Literary Awards</span>
                                    <p className={`text-[#1b1f2a] font-bold italic ${!awardsExpanded ? 'line-clamp-2' : ''}`}>
                                        {Array.isArray(book.literaryAwards) ? book.literaryAwards.join(', ') : book.literaryAwards}
                                    </p>
                                    {(Array.isArray(book.literaryAwards) ? book.literaryAwards.join(', ') : (book.literaryAwards || '')).length > 80 && (
                                        <button
                                            onClick={() => setAwardsExpanded(!awardsExpanded)}
                                            className="mt-1 text-[#1b1f2a] font-bold text-xs flex items-center gap-0.5 hover:text-[#6c7aa6] transition-colors"
                                        >
                                            {awardsExpanded ? 'Show less' : 'Show more'}
                                            <svg className={`w-3 h-3 transition-transform duration-200 ${awardsExpanded ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" /></svg>
                                        </button>
                                    )}
                                </div>
                            )}

                            <div className="space-y-6">
                                <div>
                                    <h3 className="text-sm font-bold text-[#1b1f2a] mb-4">This edition</h3>
                                    <div className="grid grid-cols-2 gap-y-4 gap-x-8 text-sm">
                                        <div>
                                            <span className="block font-bold text-[#6c7aa6] mb-1">Format</span>
                                            <span className="text-[#1b1f2a] font-semibold">{currentEdition?.format || "Hardcover"}</span>
                                        </div>
                                        <div>
                                            <span className="block font-bold text-[#6c7aa6] mb-1">Published</span>
                                            <span className="text-[#1b1f2a] font-semibold">
                                                {currentEdition?.publishedYear || (currentEdition as any)?.publicationDate || book.editions?.[0]?.publishedYear || (book.editions?.[0] as any)?.publicationDate || book.year || "Catalog Date N/A"}
                                            </span>
                                        </div>
                                        <div>
                                            <span className="block font-bold text-[#6c7aa6] mb-1">Language</span>
                                            <span className="text-[#1b1f2a] font-semibold">{currentEdition?.language || "English"}</span>
                                        </div>
                                        <div>
                                            <span className="block font-bold text-[#6c7aa6] mb-1">Pages</span>
                                            <span className="text-[#1b1f2a] font-semibold">{currentEdition?.pages || book.editions?.[0]?.pages || book.pages || "N/A"}</span>
                                        </div>
                                        <div>
                                            <span className="block font-bold text-[#6c7aa6] mb-1">Publisher</span>
                                            <span className="text-[#1b1f2a] font-semibold">{currentEdition?.publisher || book.editions?.[0]?.publisher || book.publisher || "N/A"}</span>
                                        </div>
                                        {(currentEdition?.isbn || (!currentEdition && book.editions?.[0]?.isbn)) && (
                                            <div>
                                                <span className="block font-bold text-[#6c7aa6] mb-1">ISBN</span>
                                                <span className="text-[#1b1f2a] font-semibold">{currentEdition?.isbn || book.editions?.[0]?.isbn || "N/A"}</span>
                                            </div>
                                        )}
                                        {(currentEdition?.asin || (!currentEdition && book.editions?.[0]?.asin)) && (
                                            <div>
                                                <span className="block font-bold text-[#6c7aa6] mb-1">ASIN</span>
                                                <span className="text-[#1b1f2a] font-semibold">{currentEdition?.asin || book.editions?.[0]?.asin || "N/A"}</span>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {book.genre && (
                                    <div className="space-y-3">
                                        <h3 className="text-xs font-bold text-[#6c7aa6] uppercase tracking-widest">Genres</h3>
                                        <div className="flex flex-wrap gap-2">
                                            {(Array.isArray(book.genre) ? book.genre : [book.genre]).map((g, i) => (
                                                <Link key={i} href={`/browse?genre=${g}`} className="bg-[#6c7aa6]/15 hover:bg-[#b0b9e6]/30 text-[#1b1f2a] px-4 py-2 rounded-lg text-sm font-semibold transition-colors border border-[#6c7aa6]/30">
                                                    {g}
                                                </Link>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* More Editions Section */}
                {book.editions && book.editions.length > 0 && (
                    <section className="mb-20">
                        <div className="flex justify-between items-end mb-8 border-b border-primaryText/10 pb-4">
                            <h2 className="text-2xl font-bold text-primaryText">More editions</h2>
                        </div>
                        <HorizontalScrollSection title="More editions">
                            {book.editions.map((edition, idx) => {
                                const editionKey = getEditionKey(edition, idx);
                                const isSelected = currentEdition ? getEditionKey(currentEdition) === editionKey : (!editionParam && idx === 0);

                                const handleEditionClick = () => {
                                    if (editionKey) {
                                        const params = new URLSearchParams(searchParams.toString());
                                        params.set('edition', editionKey);
                                        setCurrentEdition(edition); // immediate UI update to avoid perceived reload
                                        router.replace(`${pathname}?${params.toString()}`, { scroll: false });
                                    } else {
                                        setCurrentEdition(edition);
                                    }
                                };

                                return (
                                    <article
                                        key={idx}
                                        onClick={handleEditionClick}
                                        className={`w-[180px] flex-shrink-0 group cursor-pointer p-2 rounded-xl transition-all bg-surface ${isSelected ? 'bg-accent/20 ring-2 ring-accent scale-95' : 'hover:bg-accent/10'}`}
                                    >
                                        <div className="aspect-[3/4] rounded-xl overflow-hidden shadow-md mb-4 bg-surface border border-accent/30">
                                            <img
                                                src={edition.image || book.image || ""}
                                                alt={edition.format || "Edition"}
                                                className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                                            />
                                        </div>
                                        <h4 className={`font-bold text-sm line-clamp-1 ${isSelected ? 'text-accent' : 'text-primaryText'}`}>{edition.format || "Hardcover"}</h4>
                                        <p className="text-xs text-primaryText/60 font-medium mt-1">{edition.publishedYear || edition.publisher || book.year}</p>
                                        {/* Show more edition details for clarity */}
                                        <div className="mt-1 text-xs text-primaryText/70">
                                            {edition.pages && <div>Pages: {edition.pages}</div>}
                                            {edition.publisher && <div>Publisher: {edition.publisher}</div>}
                                            {edition.language && <div>Lang: {edition.language}</div>}
                                        </div>
                                    </article>
                                );
                            })}
                        </HorizontalScrollSection>
                    </section>
                )}

                {/* Author Spotlight */}
                {author && (
                    <section className="mb-20 bg-gray-50 rounded-3xl p-10 flex flex-col md:flex-row gap-10 items-start">
                        <Link href={`/author/${author.id}`} className="w-32 h-32 rounded-full overflow-hidden shadow-lg flex-shrink-0 bg-white border-4 border-white">
                            {author.image ? <img src={author.image} alt={author.name} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center font-bold text-2xl text-gray-300">{author.name[0]}</div>}
                        </Link>
                        <div className="flex-1 space-y-4">
                            <div className="flex justify-between items-start">
                                <div className="space-y-1">
                                    <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest">About the Author</h3>
                                    <Link href={`/author/${author.id}`} className="text-3xl font-bold text-gray-900 hover:text-indigo-600 transition-colors">{author.name}</Link>
                                </div>
                            </div>
                            <p className="text-gray-600 leading-relaxed line-clamp-4">{author.description}</p>
                            <Link href={`/author/${author.id}`} className="inline-block text-indigo-600 font-bold hover:underline">Full biography & more books →</Link>
                        </div>
                    </section>
                )}

                {/* Books in this series */}
                {seriesBooks.length > 0 && (
                    <section className="mb-20">
                        <HorizontalScrollSection title="Books in this series">
                            {seriesBooks.map(b => (
                                <BookCard key={b.id} book={b} />
                            ))}
                        </HorizontalScrollSection>
                    </section>
                )}

                {/* Other books by author */}
                {authorBooks.length > 0 && (
                    <section className="mb-20">
                        <HorizontalScrollSection title={`Other books by ${book.author}`}>
                            {authorBooks.map(b => (
                                <BookCard key={b.id} book={b} />
                            ))}
                        </HorizontalScrollSection>
                    </section>
                )}

                {/* Readers Also Enjoyed */}
                {similarBooks.length > 0 && (
                    <section className="mb-20">
                        <HorizontalScrollSection title="Readers also enjoyed">
                            {similarBooks.map(b => (
                                <BookCard key={b.id} book={b} />
                            ))}
                        </HorizontalScrollSection>
                    </section>
                )}

                {/* Community Reviews Section */}
                <section id="reviews" className="border-t border-[#6c7aa6]/20 bg-[#f0f2ff] py-16 scroll-mt-20">
                    <div className="max-w-4xl mx-auto px-4">
                        <h2 className="text-3xl font-bold text-[#1b1f2a] mb-8 font-serif">Community Reviews</h2>

                        {/* Rating Distribution & Summary */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-12 mb-12 bg-white p-8 rounded-3xl border border-[#6c7aa6]/20 shadow-sm">
                            {/* Left Column: Big Average */}
                            <div className="flex flex-col items-center justify-center text-center space-y-2 py-4">
                                <h3 className="text-sm font-bold text-gray-400 uppercase tracking-widest">Average Rating</h3>
                                <div className="flex items-baseline gap-2">
                                    <span className="text-6xl font-black text-gray-900">{book.averageRating?.toFixed(2)}</span>
                                </div>
                                <div className="flex gap-1 text-amber-400 text-2xl">
                                    {[...Array(5)].map((_, i) => (
                                        <span key={i}>{i < Math.round(book.averageRating || 0) ? '★' : '☆'}</span>
                                    ))}
                                </div>
                                <p className="text-gray-500 font-medium">
                                    <span className="text-gray-900 font-bold">{book.ratingsCount?.toLocaleString()}</span> ratings
                                </p>
                            </div>

                            {/* Right Column: Bars */}
                            <div className="space-y-3 flex flex-col justify-center">
                                {[5, 4, 3, 2, 1].map((star) => {
                                    const count = distribution[star] || 0;
                                    const percentage = (book.ratingsCount && book.ratingsCount > 0) ? (count / book.ratingsCount * 100) : 0;
                                    return (
                                        <div key={star} className="flex items-center gap-4 text-sm group">
                                            <button className="w-14 text-left text-[#6c7aa6] font-bold group-hover:text-[#6c7aa6] transition-colors whitespace-nowrap">{star} stars</button>
                                            <div className="flex-1 h-2.5 bg-[#e2e6f3] rounded-full overflow-hidden shadow-inner">
                                                <div
                                                    className="h-full bg-[#6c7aa6] rounded-full transition-all duration-700 ease-out"
                                                    style={{ width: `${percentage}%` }}
                                                ></div>
                                            </div>
                                            <div className="min-w-[80px] text-right">
                                                <span className="text-[#1b1f2a] font-bold text-xs">{count.toLocaleString()}</span>
                                                <span className="text-[#6c7aa6] font-medium ml-1 text-[10px]">({Math.round(percentage)}%)</span>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Add Review Form */}
                        <div className="bg-white p-8 rounded-3xl shadow-sm border border-[#6c7aa6]/20 mb-12">
                            <div className="flex items-center justify-between mb-6">
                                <h3 className="text-lg font-bold text-[#1b1f2a]">Write a review</h3>
                                {user && <span className="text-sm text-[#39415a] font-semibold">Posting as <span className="text-[#6c7aa6]">@{user.username}</span></span>}
                            </div>
                            <form onSubmit={handleAddComment} className="space-y-6">
                                <div>
                                    <label className="block text-xs font-bold text-[#6c7aa6] uppercase mb-2">Your Review</label>
                                    <textarea
                                        rows={4}
                                        value={newComment}
                                        onChange={(e) => setNewComment(e.target.value)}
                                        className="w-full bg-[#f0f2ff] border border-[#6c7aa6]/30 rounded-xl py-4 px-4 text-sm font-semibold text-[#1b1f2a] focus:ring-2 focus:ring-[#b0b9e6]/40"
                                        placeholder="What did you think about the characters? The plot? The writing?"
                                    />
                                </div>
                                <button
                                    type="submit"
                                    disabled={!user || !newComment.trim()}
                                    className="bg-[#6c7aa6] text-[#f0f2ff] px-10 py-4 rounded-2xl font-bold hover:bg-[#b0b9e6] hover:text-[#1b1f2a] transition-all shadow-sm active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {user ? 'Post Review' : 'Log in to Review'}
                                </button>
                            </form>
                        </div>

                        {/* Reviews List */}
                        <div className="space-y-8">
                            {comments.length > 0 ? comments.map((comment, i) => {
                                const reviewKey = comment._id || `idx-${i}`;
                                const hasReplies = comment.replies && comment.replies.length > 0;
                                const isReviewExpanded = expandedReviews.has(reviewKey);
                                const isHidden = Boolean(comment.hidden || (typeof comment.reportCount === 'number' && comment.reportCount >= 5) || comment.text === '[Hidden due to reports]');
                                if (isHidden) {
                                    return null;
                                }
                                const reviewText = getPreviewText(comment.text || '', REVIEW_PREVIEW_LIMIT, isReviewExpanded);
                                return (
                                    <div key={reviewKey} className="flex gap-6 items-start animate-in fade-in slide-in-from-bottom-4 duration-500 bg-white border border-[#6c7aa6]/20 rounded-3xl p-6 shadow-sm">
                                        <div className="w-14 h-14 rounded-full bg-[#f0f2ff] text-[#1b1f2a] flex items-center justify-center font-bold shadow-sm text-xl flex-shrink-0 border border-[#6c7aa6]/20">
                                            {comment.username ? comment.username[0].toUpperCase() : comment.user?.[0]?.toUpperCase() || 'U'}
                                        </div>
                                        <div className="flex-1 space-y-3">
                                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                                <div className="flex items-center gap-3">
                                                    <h4 className="font-bold text-[#1b1f2a] text-lg">{comment.username || comment.user}</h4>
                                                    {comment.rating && (
                                                        <div className="flex gap-0.5 text-amber-400 text-sm">
                                                            {[...Array(5)].map((_, starIdx) => (
                                                                <span key={starIdx}>{starIdx < comment.rating ? '★' : '☆'}</span>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                                <span className="text-xs text-[#6c7aa6] font-semibold uppercase tracking-wider">{new Date(comment.date).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}</span>
                                            </div>
                                            <div>
                                                <div className="leading-relaxed text-lg whitespace-pre-wrap text-[#39415a]">
                                                    {reviewText}
                                                </div>
                                                {comment.text && comment.text.length > REVIEW_PREVIEW_LIMIT && (
                                                    <button
                                                        onClick={() => toggleSetValue(setExpandedReviews, reviewKey)}
                                                        className="mt-1 text-xs font-bold text-[#6c7aa6] hover:text-[#39415a] uppercase tracking-widest"
                                                    >
                                                        {isReviewExpanded ? 'Show less' : 'Show more'}
                                                    </button>
                                                )}
                                            </div>

                                            {/* Replies Loop */}
                                            {hasReplies && visibleReplies.has(reviewKey) && (
                                                <div className="ml-8 mt-6 space-y-4 border-l-2 border-[#6c7aa6]/20 pl-6">
                                                    {comment.replies.map((reply: any, rIdx: number) => (
                                                        <div key={reply.id || `${reviewKey}-reply-${rIdx}`} className="space-y-1 group/reply">
                                                            <div className="flex items-center gap-2 justify-between">
                                                                <div className="flex items-center gap-2">
                                                                    <span className="font-bold text-[#1b1f2a] text-sm">{reply.username}</span>
                                                                    <span className="text-[10px] text-[#6c7aa6] font-bold uppercase">{new Date(reply.date).toLocaleDateString()}</span>
                                                                </div>
                                                                {isOwner(reply.userId, reply.username) && (
                                                                    <div className="flex gap-2">
                                                                        <button
                                                                            onClick={() => setEditingRequest({ type: 'reply', id: reply.id, parentId: comment._id, text: reply.text })}
                                                                            className="text-[10px] font-bold text-[#6c7aa6] hover:text-[#39415a] uppercase"
                                                                        >
                                                                            Edit
                                                                        </button>
                                                                        <button
                                                                            onClick={() => handleDeleteReply(comment._id, reply.id)}
                                                                            className="text-[10px] font-bold text-[#6c7aa6] hover:text-red-600 uppercase"
                                                                        >
                                                                            Delete
                                                                        </button>
                                                                    </div>
                                                                )}
                                                            </div>

                                                            {editingRequest?.type === 'reply' && editingRequest.id === reply.id ? (
                                                                <div className="mt-2">
                                                                    <textarea
                                                                        value={editingRequest.text}
                                                                        onChange={(e) => setEditingRequest({ ...editingRequest, text: e.target.value })}
                                                                        className="w-full bg-[#f0f2ff] border border-[#6c7aa6]/30 rounded-lg p-2 text-sm focus:ring-1 focus:ring-[#b0b9e6]/40 text-[#1b1f2a]"
                                                                    />
                                                                    <div className="flex justify-end gap-2 mt-2">
                                                                        <button onClick={() => setEditingRequest(null)} className="text-xs font-bold text-[#6c7aa6]">Cancel</button>
                                                                        <button onClick={handleUpdateReply} className="text-xs font-bold text-[#6c7aa6]">Save</button>
                                                                    </div>
                                                                </div>
                                                            ) : (
                                                                <div>
                                                                    <p className="text-[#39415a] text-sm whitespace-pre-wrap">
                                                                        {getPreviewText(reply.text || '', REPLY_PREVIEW_LIMIT, expandedReplies.has(reply.id || `${reviewKey}-reply-${rIdx}`))}
                                                                    </p>
                                                                    {reply.text && reply.text.length > REPLY_PREVIEW_LIMIT && (
                                                                        <button
                                                                            onClick={() => toggleSetValue(setExpandedReplies, reply.id || `${reviewKey}-reply-${rIdx}`)}
                                                                            className="mt-1 text-[10px] font-bold text-[#6c7aa6] hover:text-[#39415a] uppercase tracking-widest"
                                                                        >
                                                                            {expandedReplies.has(reply.id || `${reviewKey}-reply-${rIdx}`) ? 'Show less' : 'Show more'}
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            )}
                                                        </div>
                                                    ))}
                                                </div>
                                            )}

                                            {/* Action Buttons */}
                                            <div className="flex items-center gap-6 pt-2">
                                                <button
                                                    onClick={() => {
                                                        const isOpen = visibleReplies.has(reviewKey) || replyingTo === comment._id;
                                                        if (isOpen) {
                                                            setVisibleReplies(prev => {
                                                                const next = new Set(prev);
                                                                next.delete(reviewKey);
                                                                return next;
                                                            });
                                                            if (replyingTo === comment._id) setReplyingTo(null);
                                                            return;
                                                        }

                                                        if (hasReplies) {
                                                            setVisibleReplies(prev => new Set(prev).add(reviewKey));
                                                        }
                                                        setReplyingTo(comment._id);
                                                        setReplyText("");

                                                        setTimeout(() => {
                                                            const el = replyInputRefs.current[reviewKey];
                                                            if (el) {
                                                                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                                                el.focus();
                                                            }
                                                        }, 0);
                                                    }}
                                                    className="text-xs font-bold text-[#6c7aa6] hover:text-[#39415a] transition-colors uppercase tracking-widest flex items-center gap-1.5"
                                                >
                                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 0 1-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg>
                                                    {hasReplies ? `Reply (${comment.replies.length})` : 'Reply'}
                                                </button>
                                                <button
                                                    onClick={() => handleHelpful(comment._id)}
                                                    className={`text-xs font-bold transition-colors uppercase tracking-widest flex items-center gap-1.5 Group ${comment.helpfulVoters?.includes(user?.id)
                                                        ? 'text-[#6c7aa6]'
                                                        : 'text-[#6c7aa6] hover:text-[#39415a]'
                                                        }`}
                                                >
                                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14 10h4.757c1.27 0 2.105 1.306 1.583 2.454l-4.423 9.73C15.54 23.33 14.382 24 13.123 24H3a1 1 0 0 1-1-1v-12a1 1 0 0 1 .447-.894l6-4l3-3V10z" /></svg>
                                                    Helpful ({comment.helpful || 0})
                                                </button>

                                                <button
                                                    onClick={() => handleReport(comment._id)}
                                                    disabled={reportedReviews.has(comment._id)}
                                                    className={`text-xs font-bold transition-colors uppercase tracking-widest flex items-center gap-1.5 ${reportedReviews.has(comment._id)
                                                        ? 'text-red-300 cursor-not-allowed'
                                                        : 'text-[#6c7aa6] hover:text-red-500'
                                                        }`}
                                                >
                                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
                                                    {reportedReviews.has(comment._id) ? 'Reported ✓' : '⚠️ Report'}
                                                </button>

                                                {/* Edit/Delete for Review Owner */}
                                                {isOwner(comment.userId, comment.username || comment.user) && (
                                                    <>
                                                        <button
                                                            onClick={() => setEditingRequest({ type: 'review', id: comment._id, text: comment.text })}
                                                            className="text-xs font-bold text-[#6c7aa6] hover:text-[#39415a] transition-colors uppercase tracking-widest"
                                                        >
                                                            Edit
                                                        </button>
                                                        <button
                                                            onClick={() => handleDeleteReview(comment._id)}
                                                            className="text-xs font-bold text-[#6c7aa6] hover:text-red-600 transition-colors uppercase tracking-widest"
                                                        >
                                                            Delete
                                                        </button>
                                                    </>
                                                )}
                                            </div>

                                            {/* Inline Reply Form */}
                                            {replyingTo === comment._id && (
                                                <div className="mt-4 animate-in slide-in-from-top-2">
                                                    <textarea
                                                        value={replyText}
                                                        onChange={(e) => setReplyText(e.target.value)}
                                                        ref={(el) => { replyInputRefs.current[reviewKey] = el; }}
                                                        className="w-full bg-[#f0f2ff] border border-[#6c7aa6]/30 rounded-xl p-3 text-sm focus:ring-2 focus:ring-[#b0b9e6]/40 focus:border-[#6c7aa6] min-h-[80px] text-[#1b1f2a]"
                                                        placeholder={`Reply to ${comment.username}...`}
                                                    />
                                                    <div className="flex justify-end gap-2 mt-2">
                                                        <button
                                                            onClick={() => setReplyingTo(null)}
                                                            className="px-3 py-1.5 text-xs font-bold text-[#6c7aa6] hover:text-[#39415a]"
                                                        >
                                                            Cancel
                                                        </button>
                                                        <button
                                                            onClick={() => handleSubmitReply(comment._id)}
                                                            className="px-4 py-1.5 bg-[#6c7aa6] text-[#f0f2ff] text-xs font-bold rounded-lg hover:bg-[#b0b9e6] hover:text-[#1b1f2a]"
                                                        >
                                                            Post Reply
                                                        </button>
                                                    </div>
                                                </div>
                                            )}

                                            {/* Inline Edit Form */}
                                            {editingRequest?.type === 'review' && editingRequest.id === comment._id && (
                                                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                                                    <div className="bg-white rounded-2xl p-6 w-full max-w-lg shadow-xl animate-in zoom-in-95 border border-[#6c7aa6]/30">
                                                        <h3 className="font-bold text-lg mb-4 text-[#1b1f2a]">Edit Review</h3>
                                                        <textarea
                                                            value={editingRequest.text}
                                                            onChange={(e) => setEditingRequest({ ...editingRequest, text: e.target.value })}
                                                            className="w-full bg-[#f0f2ff] border border-[#6c7aa6]/30 rounded-xl p-4 text-sm font-medium focus:ring-2 focus:ring-[#b0b9e6]/40 min-h-[120px] mb-4 text-[#1b1f2a]"
                                                        />
                                                        <div className="flex justify-end gap-3">
                                                            <button
                                                                onClick={() => setEditingRequest(null)}
                                                                className="px-4 py-2 font-bold text-[#6c7aa6] hover:bg-[#b0b9e6]/20 rounded-xl"
                                                            >
                                                                Cancel
                                                            </button>
                                                            <button
                                                                onClick={handleUpdateReview}
                                                                className="px-6 py-2 bg-[#6c7aa6] text-[#f0f2ff] font-bold rounded-xl hover:bg-[#b0b9e6] hover:text-[#1b1f2a]"
                                                            >
                                                                Save Changes
                                                            </button>
                                                        </div>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            }) : (
                                <div className="text-center py-20 bg-white rounded-3xl border-2 border-dashed border-[#6c7aa6]/30">
                                    <p className="text-[#6c7aa6] text-lg font-medium">No reviews yet. Be the first to share your thoughts!</p>
                                </div>
                            )}
                        </div>
                    </div>
                </section>
            </main>
        </div>
    );
}
