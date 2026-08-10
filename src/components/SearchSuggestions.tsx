"use client";

import React from "react";

interface Suggestion {
  id: string;
  title: string;
  type: 'book' | 'author' | 'genre' | 'series';
  metadata?: {
    author?: string;
    rating?: number;
    reviewCount?: number;
  };
}

interface SearchSuggestionsProps {
  suggestions: Suggestion[];
  isLoading: boolean;
  onSelectSuggestion: (suggestion: Suggestion) => void;
  highlightedIndex?: number;
}

const getSuggestionIcon = (type: string) => {
  const icons = {
    book: '📚',
    author: '✍️',
    genre: '🏷️',
    series: '📖',
  };
  return icons[type as keyof typeof icons] || '🔍';
};

const getSuggestionBgColor = (type: string) => {
  const colors = {
    book: 'bg-blue-50',
    author: 'bg-purple-50',
    genre: 'bg-green-50',
    series: 'bg-orange-50',
  };
  return colors[type as keyof typeof colors] || 'bg-gray-50';
};

const getReviewIndicatorColor = (indicator: string | null) => {
  if (!indicator) return 'text-gray-400';
  if (indicator.includes('Highly')) return 'text-green-600';
  if (indicator.includes('low ratings')) return 'text-amber-600';
  if (indicator.includes('Mixed')) return 'text-amber-500';
  if (indicator.includes('New')) return 'text-blue-500';
  return 'text-gray-500';
};

export default function SearchSuggestions({
  suggestions,
  isLoading,
  onSelectSuggestion,
  highlightedIndex = -1,
}: SearchSuggestionsProps) {
  if (!suggestions.length && !isLoading) return null;

  return (
    <div className="absolute top-full left-0 right-0 mt-1 bg-surface rounded-lg shadow-lg border border-primaryText/10 z-50 max-h-96 overflow-y-auto">
      {isLoading && (
        <div className="p-4 text-center text-primaryText/60">
          <div className="inline-block animate-spin rounded-full h-5 w-5 border-b-2 border-accent"></div>
          <p className="mt-2 text-sm">Loading suggestions...</p>
        </div>
      )}

      {!isLoading && suggestions.length > 0 && (
        <ul className="divide-y divide-primaryText/10">
          {suggestions.map((suggestion, index) => (
            <li key={`${suggestion.type}-${suggestion.id}-${suggestion.title}`}>
              <button
                type="button"
                onClick={() => onSelectSuggestion(suggestion)}
                className={`w-full px-4 py-3 text-left hover:bg-accent/20 transition-colors cursor-pointer ${highlightedIndex === index ? 'bg-accent/20' : ''
                  }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <span className="text-lg flex-shrink-0">
                      {getSuggestionIcon(suggestion.type)}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-primaryText truncate">
                        {suggestion.title}
                      </p>
                      {suggestion.metadata?.author && (
                        <p className="text-xs text-primaryText/60 truncate">
                          by {suggestion.metadata.author}
                        </p>
                      )}
                      <div className="flex gap-2 items-center flex-wrap mt-0.5">
                        {suggestion.metadata?.rating && (
                          <p className="text-[10px] text-amber-600 font-bold flex items-center gap-0.5">
                            ★ {suggestion.metadata.rating.toFixed(1)}
                          </p>
                        )}
                        {suggestion.metadata?.reviewCount && suggestion.metadata.reviewCount < 5 && (
                          <p className={`text-[10px] font-semibold ${getReviewIndicatorColor('New')}`}>
                            🆕 New
                          </p>
                        )}
                        {suggestion.metadata?.rating && suggestion.metadata.rating < 3.5 && suggestion.metadata.reviewCount && suggestion.metadata.reviewCount > 100 && (
                          <p className={`text-[10px] font-semibold ${getReviewIndicatorColor('low ratings')}`}>
                            ⭐ Popular despite low ratings
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                  <span className={`ml-2 px-2 py-1 rounded text-xs font-medium text-primaryText flex-shrink-0 ${getSuggestionBgColor(suggestion.type)}`}>
                    {suggestion.type.charAt(0).toUpperCase() + suggestion.type.slice(1)}
                  </span>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
