"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { searchService } from "@/services/searchService";
import SearchSuggestions from "./SearchSuggestions";
import TrendingBooks from "./TrendingBooks";

interface SearchBarProps {
  onSearch: (query: string) => void;
  onSelectBook?: (bookId: string) => void;
  placeholder?: string;
}

export default function SearchBar({
  onSearch,
  onSelectBook,
  placeholder = "Search books, authors, genres...",
}: SearchBarProps) {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [trendingBooks, setTrendingBooks] = useState<any[]>([]);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const [isLoadingTrending, setIsLoadingTrending] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const debounceTimer = useRef<NodeJS.Timeout | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Debounced search suggestions
  const fetchSuggestions = useCallback(async (searchQuery: string) => {
    if (!searchQuery.trim()) {
      setSuggestions([]);
      return;
    }

    setIsLoadingSuggestions(true);
    const results = await searchService.getSearchSuggestions(searchQuery);
    setSuggestions(results);
    setIsLoadingSuggestions(false);
    setHighlightedIndex(-1);
  }, []);

  const handleQueryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setQuery(value);

    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }

    if (value.trim()) {
      debounceTimer.current = setTimeout(() => {
        fetchSuggestions(value);
      }, 300);
      setShowDropdown(true);
    } else {
      setSuggestions([]);
      if (trendingBooks.length === 0) {
        fetchTrendingBooks();
      }
    }
  };

  const fetchTrendingBooks = useCallback(async () => {
    setIsLoadingTrending(true);
    const trending = await searchService.getTrendingBooks();
    setTrendingBooks(trending);
    setIsLoadingTrending(false);
  }, []);

  const handleFocus = () => {
    setShowDropdown(true);
    if (!query.trim() && trendingBooks.length === 0) {
      fetchTrendingBooks();
    }
  };

  const handleSelectSuggestion = (suggestion: any) => {
    if (suggestion.type === 'book' && onSelectBook) {
      onSelectBook(suggestion.id);
    } else {
      setQuery(suggestion.title);
      onSearch(suggestion.title);
    }
    setShowDropdown(false);
    setSuggestions([]);
  };

  const handleSelectBook = (book: any) => {
    if (onSelectBook) {
      onSelectBook(book.id);
    }
    setShowDropdown(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const allItems = [...suggestions, ...trendingBooks];

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setHighlightedIndex((prev) =>
          prev < allItems.length - 1 ? prev + 1 : 0
        );
        break;
      case 'ArrowUp':
        e.preventDefault();
        setHighlightedIndex((prev) =>
          prev > 0 ? prev - 1 : allItems.length - 1
        );
        break;
      case 'Enter':
        e.preventDefault();
        if (highlightedIndex >= 0 && suggestions[highlightedIndex]) {
          handleSelectSuggestion(suggestions[highlightedIndex]);
        } else if (query.trim()) {
          onSearch(query);
          setShowDropdown(false);
        }
        break;
      case 'Escape':
        setShowDropdown(false);
        break;
      default:
        break;
    }
  };

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setShowDropdown(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="relative w-full" ref={dropdownRef}>
      <div className="relative flex items-center">
        <input
          type="text"
          value={query}
          onChange={handleQueryChange}
          onFocus={handleFocus}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full rounded-full border border-[#c3acce] py-2 px-4 bg-[#dfd9e2]/60 text-primaryText placeholder:text-[#7c617e] focus:border-[#c3acce] focus:ring-2 focus:ring-[#c3acce]/40 sm:text-sm transition-all outline-none"
        />
        <button
          type="button"
          onClick={() => {
            if (query.trim()) {
              onSearch(query);
              setShowDropdown(false);
            }
          }}
          className="absolute right-2 text-primaryText/70 hover:text-primaryText transition-colors cursor-pointer"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.5}
            stroke="currentColor"
            className="w-5 h-5"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.5 5.5a7.5 7.5 0 0 0 10.5 10.5Z"
            />
          </svg>
        </button>
      </div>

      {showDropdown && (
        <>
          <SearchSuggestions
            suggestions={suggestions}
            isLoading={isLoadingSuggestions}
            onSelectSuggestion={handleSelectSuggestion}
            highlightedIndex={highlightedIndex}
          />
          {!query.trim() && (
            <TrendingBooks
              books={trendingBooks}
              isLoading={isLoadingTrending}
              onSelectBook={handleSelectBook}
            />
          )}
        </>
      )}
    </div>
  );
}
