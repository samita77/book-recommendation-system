# Rating Synchronization Fix

## Problem
When User A rates a book, the updated `averageRating` does not appear for User B. The rating is submitted to the backend but not reflected globally across users.

## Root Cause
1. **Backend Aggregation Delay**: The backend needs time to recalculate the average rating across all user ratings
2. **Cache Issues**: Browser and backend may cache the old book data
3. **No Refetch Mechanism**: The UI wasn't refetching book data after rating submission

## Solution Implemented

### 1. Enhanced `submitRating()` in `src/lib/api.ts`
```typescript
- Added 500ms delay after submission to allow backend processing
- Added cache-busting with timestamp parameter
- Added detailed console logging for debugging
- Refetches book details with `Cache-Control: no-cache` headers
```

### 2. Updated `fetchBookDetails()` in `src/lib/api.ts`
```typescript
- Added optional `bustCache` parameter
- When true, adds timestamp query param and no-cache headers
- Forces fresh data from backend instead of cached response
```

### 3. Enhanced Rating UI in `src/app/books/[id]/page.tsx`
```typescript
- Added `isSubmittingRating` loading state
- Prevents double-clicking during submission
- Shows "Submitting rating..." feedback
- Displays spinner during update
- Logs success/failure with rating details
- Shows alert on error
```

## Testing Instructions

### Test 1: Rating Update Cross-User
1. **User A Account**:
   - Login as User A
   - Navigate to a book (e.g., Divergent)
   - Rate it 5 stars
   - Watch console for logs: `✅ Rating submitted!` and `📊 Updated book data`
   - Note the new `averageRating` and `ratingsCount` in console

2. **User B Account** (different browser/incognito):
   - Login as User B
   - Navigate to the same book
   - The `averageRating` should now reflect User A's rating
   - If you see old data, hard refresh (Ctrl+F5)

3. **Verify in "My Books"**:
   - User B navigates to "My Books"
   - The book should show updated average rating

### Test 2: Multiple Ratings
1. Rate the same book with different users
2. Each rating should update the average
3. Formula: `averageRating = sum(all ratings) / count(ratings)`

## Debugging

### Check Console Logs
When you rate a book, you should see:
```
📤 Submitting rating 5 for book 2...
✅ Rating submitted successfully: { ... }
📊 Updated book data: {
  id: 2,
  title: "Divergent",
  averageRating: 4.5,  ← Should change after rating
  ratingsCount: 2       ← Should increment
}
✅ Rating updated! New average: 4.5 Total ratings: 2
```

### If Ratings Don't Update

**Backend Issue - Check:**
1. Is the backend `/ratings` POST endpoint working?
   ```bash
   # Test manually
   curl -X POST http://localhost:3005/ratings \
     -H "Content-Type: application/json" \
     -H "Authorization: Bearer YOUR_TOKEN" \
     -d '{"bookId": 2, "score": 5}'
   ```

2. Does the backend recalculate `averageRating` automatically?
   - Check backend database for `ratings` table
   - Check if there's a trigger/function to update `books.averageRating`
   - Backend might need to implement aggregation:
     ```sql
     UPDATE books 
     SET averageRating = (
       SELECT AVG(score) FROM ratings WHERE bookId = ?
     ),
     ratingsCount = (
       SELECT COUNT(*) FROM ratings WHERE bookId = ?
     )
     WHERE id = ?
     ```

**Frontend Issue - Check:**
1. Open browser DevTools → Network tab
2. Rate a book
3. Look for:
   - `POST /ratings` request (should return 200)
   - `GET /books/{id}?_t=...` request (cache-busting)
4. Check response body for updated `averageRating`

**Cache Issue:**
1. Hard refresh: `Ctrl + F5` (Windows) or `Cmd + Shift + R` (Mac)
2. Clear browser cache
3. Try incognito/private window

## Backend Requirements

For this to work properly, the backend **MUST**:

1. **Store ratings in database** with:
   - `bookId` (foreign key to books table)
   - `userId` (foreign key to users table)
   - `score` (1-5 integer)
   - `createdAt` timestamp

2. **Update book aggregates** after each rating:
   ```javascript
   // Example backend logic
   app.post('/ratings', async (req, res) => {
     const { bookId, score } = req.body;
     const userId = req.user.id; // From JWT token
     
     // Insert/update rating
     await db.query(
       'INSERT INTO ratings (bookId, userId, score) VALUES (?, ?, ?) ' +
       'ON DUPLICATE KEY UPDATE score = ?',
       [bookId, userId, score, score]
     );
     
     // Recalculate averageRating and ratingsCount
     const [stats] = await db.query(
       'SELECT AVG(score) as avgRating, COUNT(*) as count FROM ratings WHERE bookId = ?',
       [bookId]
     );
     
     // Update book table
     await db.query(
       'UPDATE books SET averageRating = ?, ratingsCount = ? WHERE id = ?',
       [stats.avgRating, stats.count, bookId]
     );
     
     res.json({ success: true, bookId, score });
   });
   ```

3. **Return updated book data** (optional but better):
   ```javascript
   // After updating, return the full book object
   const [book] = await db.query('SELECT * FROM books WHERE id = ?', [bookId]);
   res.json({ success: true, bookId, score, updatedBook: book });
   ```

## Files Modified

1. `src/lib/api.ts`
   - `fetchBookDetails()` - Added cache-busting
   - `submitRating()` - Added refetch logic

2. `src/app/books/[id]/page.tsx`
   - `handleRate()` - Enhanced with loading state and error handling
   - Added `isSubmittingRating` state
   - Added visual feedback UI

## Expected Behavior

✅ **User A rates a book** → Rating submits to backend → Backend recalculates average → Frontend refetches book → UI shows new average

✅ **User B views the book** → Sees updated average rating from all users

✅ **Multiple users rate** → Average reflects all ratings: `(5+4+3)/3 = 4.0`

✅ **Ratings display as decimals** → `4.5 ★` not `4 ★`

## Next Steps

1. **Test the implementation** with 2-3 different user accounts
2. **Monitor console logs** to see if data is updating
3. **Check backend logs** to confirm rating aggregation
4. **If still not working**, the backend needs to implement the aggregation logic above
