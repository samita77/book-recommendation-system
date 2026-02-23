'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';

export default function Header() {
  const [searchQuery, setSearchQuery] = useState('');
  const [showBrowseDropdown, setShowBrowseDropdown] = useState(false);
  const router = useRouter();
  const { user } = useAuth();

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/browse?search=${encodeURIComponent(searchQuery)}`);
    }
  };

  return (
    <header className="site-header">
      <div className="header-container">
        <div className="header-left">
          <Link href="/" className="logo">
            hamro kitab
          </Link>
        </div>

        <nav className="header-nav">
          <div
            className="nav-dropdown"
            onMouseEnter={() => setShowBrowseDropdown(true)}
            onMouseLeave={() => setShowBrowseDropdown(false)}
          >
            <Link href="/browse" className="nav-link dropdown-trigger">
              Browse
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" style={{ marginLeft: '4px' }}>
                <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
              </svg>
            </Link>

            {showBrowseDropdown && (
              <div className="dropdown-menu">
                <Link href="/browse" className="dropdown-item">
                  Discovery Hub
                </Link>
                <Link href="/browse/all" className="dropdown-item font-bold border-b border-gray-100 mb-1">
                  All Books
                </Link>
                <Link href="/browse/recommendation" className="dropdown-item">
                  Recommendations
                </Link>
                <Link href="/browse/best-sellers" className="dropdown-item">
                  Best Sellers
                </Link>
                <Link href="/browse/new" className="dropdown-item">
                  New Arrivals
                </Link>
                <Link href="/browse/popular" className="dropdown-item">
                  Popular
                </Link>
                <Link href="/browse/top-rated" className="dropdown-item">
                  Top Rated
                </Link>
                <Link href="/browse/fiction" className="dropdown-item">
                  Fiction
                </Link>
                <Link href="/browse/non-fiction" className="dropdown-item">
                  Non-Fiction
                </Link>
              </div>
            )}
          </div>

          <Link href="/my-books" className="nav-link">
            My Books
          </Link>
        </nav>

        <div className="header-center">
          <form onSubmit={handleSearch} className="search-form">
            <input
              type="text"
              placeholder="Search books"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="search-input"
            />
            <button type="submit" className="search-button" aria-label="Search">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <circle cx="11" cy="11" r="8" stroke="currentColor" strokeWidth="2.5" />
                <path d="M21 21l-4.35-4.35" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
              </svg>
            </button>
          </form>
        </div>

        <div className="header-right">
          <div className="icon-link">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
              <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
            </svg>
            <span className="badge">0</span>
          </div>

          {user ? (
            <div className="profile-icon">
              <Link href="/profile">
                {user.image ? (
                  <div
                    className="avatar"
                    style={{ backgroundImage: `url(${user.image})` }}
                    title={user.username}
                  />
                ) : (
                  <div className="avatar-placeholder" title={user.username}>
                    {user.username.charAt(0).toUpperCase()}
                  </div>
                )}
              </Link>
            </div>
          ) : (
            <Link href="/login" className="login-link">
              Sign In
            </Link>
          )}
        </div>
      </div>

      <style jsx>{`
        .site-header {
          background: #7c617e;
          border-bottom: 1px solid #c3acce;
          padding: 0.5rem 0;
          position: sticky;
          top: 0;
          z-index: 1000;
          font-family: 'Merriweather', 'Georgia', serif;
        }

        .header-container {
          max-width: 960px;
          margin: 0 auto;
          padding: 0 1rem;
          display: flex;
          align-items: center;
          height: 50px;
          gap: 1.5rem;
        }

        .header-left {
          flex-shrink: 0;
        }

        .logo {
          font-size: 1.6rem;
          font-weight: 700;
          color: #dfd9e2;
          text-decoration: none;
          letter-spacing: -0.5px;
          font-family: inherit;
        }

        .header-nav {
          display: flex;
          align-items: center;
          gap: 1.25rem;
        }

        .nav-link {
          color: #dfd9e2;
          text-decoration: none;
          font-size: 0.95rem;
          font-weight: 500;
          white-space: nowrap;
          background: none;
          border: none;
          cursor: pointer;
          display: flex;
          align-items: center;
          font-family: 'Lato', 'Helvetica Neue', Helvetica, Arial, sans-serif;
        }

        .nav-link:hover {
          color: #b88b4a;
        }

        .nav-dropdown {
          position: relative;
          height: 100%;
          display: flex;
          align-items: center;
        }

        .dropdown-trigger {
          padding: 0;
        }

        .dropdown-menu {
          position: absolute;
          top: 100%;
          left: -10px;
          background: #ffffff;
          border: 1px solid #c3acce;
          border-radius: 4px;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
          min-width: 180px;
          padding: 0.5rem 0;
          z-index: 2000;
        }

        .dropdown-item {
          display: block;
          padding: 0.5rem 1rem;
          color: #362417;
          text-decoration: none;
          font-size: 0.85rem;
          font-family: 'Lato', sans-serif;
        }

        .dropdown-item:hover {
          background: #dfd9e2;
          color: #553a49;
        }

        .header-center {
          flex: 1;
        }

        .search-form {
          position: relative;
          width: 100%;
        }

        .search-input {
          width: 100%;
          padding: 0.4rem 2.5rem 0.4rem 0.75rem;
          border: 1px solid #c3acce;
          border-radius: 3px;
          font-size: 0.9rem;
          background: #ffffff;
          color: #362417;
        }

        .search-input:focus {
          outline: none;
          border-color: #a27035;
        }

        .search-button {
          position: absolute;
          right: 0.4rem;
          top: 50%;
          transform: translateY(-50%);
          background: none;
          border: none;
          color: #553a49;
          cursor: pointer;
          display: flex;
          align-items: center;
        }

        .header-right {
          display: flex;
          align-items: center;
          gap: 1rem;
          flex-shrink: 0;
        }

        .icon-link {
          position: relative;
          color: #dfd9e2;
          cursor: pointer;
          display: flex;
          align-items: center;
        }

        .badge {
          position: absolute;
          top: -5px;
          right: -8px;
          background: #b88b4a;
          color: #362417;
          font-size: 0.7rem;
          font-weight: 700;
          padding: 1px 5px;
          border-radius: 10px;
          border: 1px solid #dfd9e2;
        }

        .profile-icon {
          width: 30px;
          height: 30px;
          border-radius: 50%;
          background: #c3acce;
          overflow: hidden;
          cursor: pointer;
        }

        .avatar {
          width: 100%;
          height: 100%;
          background-image: url('https://s.gr-assets.com/assets/nophoto/user/u_50x66-632230dc9882b4352d753eedf1039bb8.png');
          background-size: cover;
        }

        .avatar-placeholder {
          width: 100%;
          height: 100%;
          background: #c3acce;
          color: #553a49;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 700;
          font-size: 0.9rem;
        }

        @media (max-width: 768px) {
          .header-container {
            height: auto;
            flex-wrap: wrap;
            padding: 0.5rem 1rem;
          }
          
          .header-center {
            order: 3;
            flex-basis: 100%;
            margin-top: 0.5rem;
          }
        }
      `}</style>
    </header>
  );
}
