"use client"

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { Eye, Edit, Trash2, X, Star, Save } from 'lucide-react'
import { UserPreferenceTracker } from '@/lib/algorithms'
import { fetchBookDetails, submitRating, submitReview } from '@/lib/api'
import { Book as ApiBook } from '@/types'
import { useAuth } from '@/contexts/AuthContext'

// Extended interface matching the logical requirements + API data
interface MergedBook extends ApiBook {
  userShelf: string;
  dateAdded: number;
  userRating?: number;
  userReview?: string;
  dateRead?: number;
}

// Helper to format timestamps
const formatDate = (timestamp?: number) => {
  if (!timestamp) return '-'
  return new Date(timestamp).toLocaleDateString()
}

// Helper for shelf display names
const formatShelfName = (shelf: string) => {
  switch (shelf) {
    case 'want-to-read': return 'Want to Read'
    case 'currently-reading': return 'Currently Reading'
    case 'read': return 'Read'
    default: return shelf.charAt(0).toUpperCase() + shelf.slice(1)
  }
}

const ModalOverlay = ({ children, onClose }: { children: React.ReactNode, onClose: () => void }) => (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
        <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto relative" onClick={e => e.stopPropagation()}>
             {children}
        </div>
    </div>
)

const ViewModal = ({ isOpen, onClose, book, onEdit }: { isOpen: boolean, onClose: () => void, book: MergedBook | null, onEdit: () => void }) => {
    if (!isOpen || !book) return null;
    return (
        <ModalOverlay onClose={onClose}>
             <div className="p-6">
                <button onClick={onClose} className="absolute top-4 right-4 text-gray-500 hover:text-gray-700">
                    <X size={24} />
                </button>
                <div className="mb-4 pb-4 border-b">
                    <h2 className="text-xl font-serif text-teal-800">My Review &gt; {book.title}</h2>
                </div>
                <div className="flex flex-col md:flex-row gap-6">
                    <div className="w-32 flex-shrink-0">
                         {book.image ? <Image src={book.image} alt={book.title} width={120} height={180} className="shadow-md rounded" unoptimized /> : <div className="w-32 h-48 bg-gray-200" />}
                    </div>
                    <div className="flex-grow">
                        <h3 className="text-lg font-bold text-gray-800">{book.title}</h3>
                        <p className="text-gray-600 mb-2">by {book.author}</p>
                        
                        <div className="bg-orange-50 p-4 rounded mb-4 border border-orange-100">
                             <div className="flex items-center gap-2 mb-2">
                                <span className="font-semibold text-gray-700">My Review</span>
                                <div className="flex text-orange-500">
                                    {[1,2,3,4,5].map(star => (
                                        <Star key={star} size={16} fill={book.userRating && book.userRating >= star ? "currentColor" : "none"} className={book.userRating && book.userRating >= star ? "text-orange-500" : "text-gray-300"} />
                                    ))}
                                </div>
                             </div>
                             <p className="text-gray-700 whitespace-pre-wrap">{book.userReview || "No written review."}</p>
                             <div className="mt-2 text-sm text-gray-500">
                                Shelves: <span className="text-teal-600 font-medium">{formatShelfName(book.userShelf)}</span>
                             </div>
                        </div>

                        <div className="border-t pt-4">
                            <h4 className="font-semibold text-sm text-gray-700 mb-2">READING PROGRESS</h4>
                            <div className="text-sm text-gray-600">
                                {book.userShelf === 'read' ? (
                                    <div className="flex items-center gap-2">
                                         <div className="w-2 h-2 rounded-full bg-green-500"></div>
                                         <span>Finished Reading {book.dateRead ? formatDate(book.dateRead) : ''}</span>
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-2">
                                         <div className="w-2 h-2 rounded-full bg-blue-500"></div>
                                         <span>Status: {formatShelfName(book.userShelf)}</span>
                                    </div>
                                )}
                            </div>
                        </div>
                        
                        <div className="mt-6 flex justify-end">
                             <button onClick={onEdit} className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 flex items-center gap-2">
                                <Edit size={16} /> Edit My Review
                             </button>
                        </div>
                    </div>
                </div>
             </div>
        </ModalOverlay>
    )
}

const EditModal = ({ isOpen, onClose, book, onSave, isSaving }: { isOpen: boolean, onClose: () => void, book: MergedBook | null, onSave: (data: any) => void, isSaving: boolean }) => {
    const [rating, setRating] = useState(0);
    const [shelf, setShelf] = useState('');
    const [review, setReview] = useState('');
    const [dateRead, setDateRead] = useState('');

    useEffect(() => {
        if(book) {
            setRating(book.userRating || 0);
            setShelf(book.userShelf || 'want-to-read');
            setReview(book.userReview || '');
            if (book.dateRead) {
                const d = new Date(book.dateRead);
                setDateRead(d.toISOString().split('T')[0]);
            } else {
                setDateRead('');
            }
        }
    }, [book]);

    if (!isOpen || !book) return null;

    return (
        <ModalOverlay onClose={onClose}>
             <div className="p-6">
                <button onClick={onClose} className="absolute top-4 right-4 text-gray-500 hover:text-gray-700">
                    <X size={24} />
                </button>
                <div className="flex gap-4 mb-6">
                    <div className="w-16 flex-shrink-0">
                         {book.image ? <Image src={book.image} alt={book.title} width={60} height={90} className="shadow-sm" unoptimized /> : <div className="w-16 h-24 bg-gray-200" />}
                    </div>
                    <div>
                        <h2 className="text-xl font-bold text-gray-800">{book.title}</h2>
                        <p className="text-gray-600">by {book.author}</p>
                    </div>
                </div>

                <div className="space-y-4">
                    <div className="flex items-center gap-4">
                        <label className="font-semibold w-24">My Rating:</label>
                        <div className="flex gap-1 cursor-pointer">
                            {[1, 2, 3, 4, 5].map((star) => (
                                <Star 
                                    key={star} 
                                    size={24} 
                                    fill={rating >= star ? "gold" : "none"} 
                                    className={rating >= star ? "text-yellow-500" : "text-gray-300"}
                                    onClick={() => setRating(star)}
                                />
                            ))}
                        </div>
                        <button onClick={() => setRating(0)} className="text-xs text-gray-400 hover:text-gray-600">Clear</button>
                    </div>

                    <div className="flex items-center gap-4">
                        <label className="font-semibold w-24">Bookshelves:</label>
                        <select 
                            value={shelf} 
                            onChange={(e) => setShelf(e.target.value)}
                            className="border rounded px-3 py-1.5 flex-grow max-w-xs"
                        >
                            <option value="want-to-read">Want to Read</option>
                            <option value="currently-reading">Currently Reading</option>
                            <option value="read">Read</option>
                        </select>
                    </div>

                    <div>
                        <label className="block font-semibold mb-2">What did you think?</label>
                        <textarea 
                            value={review}
                            onChange={(e) => setReview(e.target.value)}
                            className="w-full h-32 border rounded p-3 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                            placeholder="Enter your review (optional)..."
                        />
                    </div>

                    <div className="flex items-center gap-4">
                        <label className="font-semibold w-24">Date Read:</label>
                        <input 
                            type="date" 
                            value={dateRead}
                            onChange={(e) => setDateRead(e.target.value)}
                            className="border rounded px-3 py-1.5"
                        />
                    </div>
                </div>

                <div className="mt-8 flex justify-end gap-3 pt-4 border-t">
                    <button onClick={onClose} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded">Cancel</button>
                    <button 
                        onClick={() => onSave({ rating, shelf, review, dateRead: dateRead ? new Date(dateRead).getTime() : undefined })}
                        disabled={isSaving}
                        className={`px-6 py-2 rounded text-white font-medium transition-all ${isSaving ? 'bg-gray-400 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700'}`}
                    >
                        {isSaving ? 'Saving...' : 'Save'}
                    </button>
                </div>
             </div>
        </ModalOverlay>
    )
}

const DeleteModal = ({ isOpen, onClose, bookTitle, onConfirm }: { isOpen: boolean, onClose: () => void, bookTitle: string, onConfirm: () => void }) => {
    if (!isOpen) return null;
    return (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
             <div className="bg-white rounded-lg shadow-2xl w-full max-w-md p-6" onClick={e => e.stopPropagation()}>
                <h3 className="text-lg font-bold text-gray-900 mb-4">Remove from My Books?</h3>
                <p className="text-gray-700 mb-6">
                    Are you sure you want to remove <span className="font-semibold">{bookTitle}</span> from your books? 
                    This will permanently remove this book from your shelves, including any review, rating, tags, or notes you have added.
                </p>
                <div className="flex justify-end gap-3">
                    <button onClick={onClose} className="px-4 py-2 bg-gray-600 text-white rounded hover:bg-gray-700">Cancel</button>
                    <button onClick={onConfirm} className="px-4 py-2 bg-teal-600 text-white rounded hover:bg-teal-700 font-bold border-2 border-transparent hover:border-teal-800">OK</button>
                </div>
             </div>
        </div>
    )
}

const Page = () => {
  const { user } = useAuth()
  const [books, setBooks] = useState<MergedBook[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshKey, setRefreshKey] = useState(0)
  
  // Modal State
  const [selectedBook, setSelectedBook] = useState<MergedBook | null>(null)
  const [isViewOpen, setIsViewOpen] = useState(false)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  const [currentShelf, setCurrentShelf] = useState<string>('all')
  
  // Pagination & Sorting state
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)
  const [sortField, setSortField] = useState<'title' | 'author' | 'averageRating' | 'dateAdded'>('dateAdded')
  const [sortAsc, setSortAsc] = useState(false)

  // 1. Load Data
  useEffect(() => {
    const loadLibrary = async () => {
      setLoading(true)
      try {
        const tracker = new UserPreferenceTracker(user?.id)
        const shelvedParams = tracker.getAllShelvedBooks() // Returns { id, shelf, dateAdded, rating }
        
        // Fetch details for all books in parallel
        const bookPromises = shelvedParams.map(async (param) => {
          try {
            const details = await fetchBookDetails(param.id)
            
            // Normalize shelf names (handle legacy data)
            let normalizedShelf = param.shelf;
            if (normalizedShelf === 'reading') normalizedShelf = 'currently-reading';
            
            return {
              ...details,
              userShelf: normalizedShelf,
              dateAdded: param.dateAdded,
              userRating: param.rating,
              userReview: param.review,
              dateRead: param.dateRead || (param.shelf === 'read' ? param.dateAdded : undefined)
            } as MergedBook
          } catch (err) {
            console.error(`Failed to load book ${param.id}`, err)
            return null
          }
        })

        const results = await Promise.all(bookPromises)
        // Filter out failed fetches
        setBooks(results.filter((b): b is MergedBook => b !== null))
      } catch (error) {
        console.error("Error loading library", error)
      } finally {
        setLoading(false)
      }
    }

    loadLibrary()
  }, [refreshKey, user?.id])

  const handleSaveEdit = async (data: any) => {
      if (!selectedBook || isSaving) return;
      setIsSaving(true);
      const tracker = new UserPreferenceTracker(user?.id);
      
      // Update local storage and user preferences (shelves)
      tracker.updateBookProgress(selectedBook.id, data);
      
      // Sync with global rating/review system
      try {
          const promises = [];
          
          // Submit rating if changed or new
          if (data.rating !== undefined && data.rating !== (selectedBook.userRating || 0)) {
              console.log(`Syncing rating for book ${selectedBook.id}: ${data.rating}`);
              promises.push(submitRating(selectedBook.id, data.rating));
          }
          
          // Submit review if changed or new
          if (data.review !== undefined && data.review !== (selectedBook.userReview || '') && data.review.trim() !== "") {
              console.log(`Syncing review for book ${selectedBook.id}`);
              promises.push(submitReview(selectedBook.id, data.review));
          }
          
          if (promises.length > 0) {
              await Promise.all(promises);
          }
      } catch (error) {
          console.error("Failed to sync global rating/review", error);
      } finally {
          setIsSaving(false);
          setIsEditOpen(false);
          setRefreshKey(prev => prev + 1);
      }
  }

  const handleDelete = () => {
      if (!selectedBook) return;
      const tracker = new UserPreferenceTracker(user?.id);
      tracker.setBookShelf(selectedBook.id, null);
      setIsDeleteOpen(false);
      setRefreshKey(prev => prev + 1);
  }

  // 2. Filter Logic
  const filteredBooks = books.filter(book => {
    if (currentShelf === 'all') return true
    return book.userShelf === currentShelf
  })

  // 3. Sort Logic
  const sortedBooks = [...filteredBooks].sort((a, b) => {
    let valA: any = a[sortField]
    let valB: any = b[sortField]

    if (sortField === 'averageRating') {
       valA = a.averageRating || 0
       valB = b.averageRating || 0
    }
    // Handle strings case insensitive
    if (typeof valA === 'string') valA = valA.toLowerCase()
    if (typeof valB === 'string') valB = valB.toLowerCase()

    if (valA < valB) return sortAsc ? -1 : 1
    if (valA > valB) return sortAsc ? 1 : -1
    return 0
  })

  // 4. Pagination Logic
  const totalPages = Math.ceil(sortedBooks.length / itemsPerPage)
  const paginatedBooks = sortedBooks.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  )

  // Counts for sidebar
  const counts = {
    all: books.length,
    wantToRead: books.filter(b => b.userShelf === 'want-to-read').length,
    currentlyReading: books.filter(b => b.userShelf === 'currently-reading').length,
    read: books.filter(b => b.userShelf === 'read').length
  }

  // Handle Loading
    if (loading) {
        return <div className="p-10 text-center min-h-screen text-[#7c617e]">Loading your library...</div>
    }

    return (
        <div className="container mx-auto px-4 py-8 flex flex-col md:flex-row gap-8 min-h-screen bg-[#dfd9e2]/30 text-[#362417]">
      {/* Sidebar */}
            <aside className="w-full md:w-1/4 space-y-6">
                <h2 className="text-xl font-bold mb-4 text-[#553a49]">My Books</h2>
        
        <div className="bg-white/90 rounded border border-[#c3acce] p-4">
            <h3 className="font-semibold text-[#553a49] mb-3">Bookshelves</h3>
            <ul className="space-y-2 text-sm">
                 <li>
                    <button 
                        onClick={() => { setCurrentShelf('all'); setCurrentPage(1); }}
                        className={`w-full text-left px-3 py-2 rounded transition-all cursor-pointer ${currentShelf === 'all' ? 'font-bold text-[#362417] bg-[#c3acce]' : 'text-[#7c617e] hover:text-[#553a49] hover:underline hover:underline-offset-2'}`}
                    >
                        All ({counts.all})
                    </button>
                 </li>
                 <li>
                    <button 
                        onClick={() => { setCurrentShelf('want-to-read'); setCurrentPage(1); }}
                        className={`w-full text-left px-3 py-2 rounded transition-all cursor-pointer ${currentShelf === 'want-to-read' ? 'font-bold text-[#362417] bg-[#c3acce]' : 'text-[#7c617e] hover:text-[#553a49] hover:underline hover:underline-offset-2'}`}
                    >
                        Want to read ({counts.wantToRead})
                    </button>
                 </li>
                 <li>
                    <button 
                        onClick={() => { setCurrentShelf('currently-reading'); setCurrentPage(1); }}
                        className={`w-full text-left px-3 py-2 rounded transition-all cursor-pointer ${currentShelf === 'currently-reading' ? 'font-bold text-[#362417] bg-[#c3acce]' : 'text-[#7c617e] hover:text-[#553a49] hover:underline hover:underline-offset-2'}`}
                    >
                        Currently reading ({counts.currentlyReading})
                    </button>
                 </li>
                 <li>
                    <button 
                        onClick={() => { setCurrentShelf('read'); setCurrentPage(1); }}
                        className={`w-full text-left px-3 py-2 rounded transition-all cursor-pointer ${currentShelf === 'read' ? 'font-bold text-[#362417] bg-[#c3acce]' : 'text-[#7c617e] hover:text-[#553a49] hover:underline hover:underline-offset-2'}`}
                    >
                        Read ({counts.read})
                    </button>
                 </li>
            </ul>
        </div>
      </aside>

      {/* Main Content */}
            <main className="w-full md:w-3/4">
                <div className="bg-white shadow-sm rounded-lg border border-[#c3acce] overflow-hidden">
             
             {/* Table Controls */}
                 <div className="p-4 border-b border-[#7c617e] bg-white flex justify-between items-center">
                     <span className="font-semibold text-[#553a49]">{formatShelfName(currentShelf)}</span>
                     <div className="text-xs text-[#362417]">
                    {sortedBooks.length} books found
                </div>
             </div>

             <div className="overflow-x-auto">
                 <table className="w-full text-left text-sm">
                    <thead className="bg-[#7c617e] text-white">
                        <tr className="text-xs">
                            <th className="p-3">Cover</th>
                            <th className="p-3 cursor-pointer" onClick={() => { setSortField('title'); setSortAsc(!sortAsc) }}>
                                Title {sortField === 'title' && (sortAsc ? '↑' : '↓')}
                            </th>
                            <th className="p-3 cursor-pointer" onClick={() => { setSortField('author'); setSortAsc(!sortAsc) }}>
                                Author {sortField === 'author' && (sortAsc ? '↑' : '↓')}
                            </th>
                            <th className="p-3 cursor-pointer" onClick={() => { setSortField('averageRating'); setSortAsc(!sortAsc) }}>
                                Avg Rating {sortField === 'averageRating' && (sortAsc ? '↑' : '↓')}
                            </th>
                            <th className="p-3">Rating</th>
                            <th className="p-3">Shelves</th>
                            <th className="p-3">Review</th>
                            <th className="p-3">Date Read</th>
                            <th className="p-3 cursor-pointer" onClick={() => { setSortField('dateAdded'); setSortAsc(!sortAsc) }}>
                                Date Added {sortField === 'dateAdded' && (sortAsc ? '↑' : '↓')}
                            </th>
                            <th className="p-3">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[#7c617e]">
                        {paginatedBooks.length === 0 ? (
                            <tr>
                                <td colSpan={10} className="p-8 text-center text-[#7c617e]">
                                    No books in this shelf. <Link href="/browse" className="text-[#b88b4a] underline hover:text-[#a27035]">Browse books</Link> to add some!
                                </td>
                            </tr>
                        ) : (
                            paginatedBooks.map((book) => (
                                <tr key={book.id} className="odd:bg-white even:bg-[#f5f0f7]">
                                    <td className="p-3">
                                        <div className="relative w-10 h-14">
                                            {book.image ? (
                                                <Image 
                                                    src={book.image} 
                                                    alt={book.title} 
                                                    fill
                                                    unoptimized
                                                    className="object-cover rounded shadow-sm"
                                                    sizes="40px"
                                                />
                                            ) : (
                                                <div className="w-full h-full bg-gray-200 flex items-center justify-center text-[10px] text-gray-400">No Img</div>
                                            )}
                                        </div>
                                    </td>
                                    <td className="p-3 font-medium text-[#553a49] hover:text-[#b88b4a] transition-colors">
                                        <Link href={`/books/${book.id}`} className="hover:underline">
                                            {book.title}
                                        </Link>
                                    </td>
                                    <td className="p-3 text-[#362417] text-xs hover:text-[#b88b4a] transition-colors cursor-pointer">{book.author}</td>
                                    <td className="p-3 text-[#362417] hover:text-[#b88b4a] transition-colors">{book.averageRating?.toFixed(2) || '-'}</td>
                                    <td className="p-3 font-semibold text-[#ffd700] text-xs">
                                        {book.userRating ? `${book.userRating} ★` : '-'}
                                    </td>
                                    <td className="p-3 text-xs">
                                        <span className={`px-2 py-1 rounded whitespace-nowrap ${
                                            book.userShelf === 'read' ? 'bg-[#c3acce] text-[#362417]' :
                                            book.userShelf === 'currently-reading' ? 'bg-[#b88b4a]/30 text-[#362417]' :
                                            'bg-[#7c617e]/30 text-[#362417]'
                                        }`}>
                                            {formatShelfName(book.userShelf)}
                                        </span>
                                    </td>
                                    <td className="p-3 text-xs">
                                        <button
                                            onClick={() => { setSelectedBook(book); setIsEditOpen(true); }}
                                            className="px-2 py-1 rounded bg-[#b88b4a] text-[#362417] hover:bg-[#a27035] transition-colors cursor-pointer"
                                        >
                                            Write
                                        </button>
                                    </td>
                                    <td className="p-3 text-[#362417] whitespace-nowrap text-xs">
                                        {book.userShelf === 'read' ? formatDate(book.dateRead) : '-'}
                                    </td>
                                    <td className="p-3 text-[#362417] whitespace-nowrap text-xs">
                                        {formatDate(book.dateAdded)}
                                    </td>
                                    <td className="p-3 text-xs">
                                        <div className="flex gap-3">
                                            <button 
                                                onClick={() => { setSelectedBook(book); setIsViewOpen(true); }} 
                                                className="text-[#553a49] hover:text-[#b88b4a] transition-colors cursor-pointer" 
                                                title="View Details"
                                            >
                                                <Eye size={18} />
                                            </button>
                                            <button 
                                                onClick={() => { setSelectedBook(book); setIsEditOpen(true); }} 
                                                className="text-[#553a49] hover:text-[#b88b4a] transition-colors cursor-pointer" 
                                                title="Edit Review/Progress"
                                            >
                                                <Edit size={18} />
                                            </button>
                                            <button 
                                                onClick={() => { setSelectedBook(book); setIsDeleteOpen(true); }} 
                                                className="text-[#553a49] hover:text-[#b88b4a] transition-colors cursor-pointer" 
                                                title="Remove from My Books"
                                            >
                                                <Trash2 size={18} />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                 </table>
             </div>

             {/* Footer / Pagination */}
             <div className="p-4 border-t border-[#7c617e] flex items-center justify-between bg-white text-sm">
                <div className="flex items-center gap-2">
                    <span className="text-[#362417]">Per page</span>
                    <select 
                        value={itemsPerPage} 
                        onChange={(e) => setItemsPerPage(Number(e.target.value))}
                        className="border border-[#7c617e] rounded p-1 bg-white text-[#362417] cursor-pointer"
                    >
                        <option value={5}>5</option>
                        <option value={10}>10</option>
                        <option value={20}>20</option>
                    </select>
                </div>
                
                <div className="flex items-center gap-2">
                    <button 
                        disabled={currentPage === 1}
                        onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                        className="px-3 py-1 rounded bg-[#553a49] text-[#faf7f7] hover:bg-[#7c617e] transition-colors disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                    >
                        Prev
                    </button>
                    <span className="text-[#553a49]">{currentPage} of {totalPages || 1}</span>
                    <button 
                        disabled={currentPage === totalPages || totalPages === 0}
                        onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                        className="px-3 py-1 rounded bg-[#553a49] text-[#faf7f7] hover:bg-[#7c617e] transition-colors disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                    >
                        Next
                    </button>
                </div>
             </div>
        </div>
      </main>

      <ViewModal 
        isOpen={isViewOpen} 
        onClose={() => setIsViewOpen(false)} 
        book={selectedBook} 
        onEdit={() => { setIsViewOpen(false); setIsEditOpen(true); }} 
      />

      <EditModal 
        isOpen={isEditOpen} 
        onClose={() => setIsEditOpen(false)} 
        book={selectedBook} 
        onSave={handleSaveEdit} 
        isSaving={isSaving}
      />

      <DeleteModal 
        isOpen={isDeleteOpen} 
        onClose={() => setIsDeleteOpen(false)} 
        bookTitle={selectedBook?.title || ''} 
        onConfirm={handleDelete} 
      />

    </div>
  )
}

export default Page
