'use client';

import { Children, ReactNode, useMemo, useState } from 'react';

interface HorizontalScrollSectionProps {
    title: string;
    children: ReactNode;
    viewAllLink?: string;
    accentTitle?: string;
}

export default function HorizontalScrollSection({
    title,
    children,
    viewAllLink,
    accentTitle
}: HorizontalScrollSectionProps) {
    const items = useMemo(() => Children.toArray(children), [children]);
    const itemsPerPage = 4;
    const totalPages = Math.max(1, Math.ceil(items.length / itemsPerPage));

    const [currentPage, setCurrentPage] = useState(0);

    const canPrev = currentPage > 0;
    const canNext = currentPage < totalPages - 1;

    const start = currentPage * itemsPerPage;
    const visibleItems = items.slice(start, start + itemsPerPage);

    const handlePrev = () => {
        if (!canPrev) return;
        setCurrentPage((p) => Math.max(0, p - 1));
    };

    const handleNext = () => {
        if (!canNext) return;
        setCurrentPage((p) => Math.min(totalPages - 1, p + 1));
    };

    return (
        <section className="my-12 px-4 md:px-8 relative">
            {/* Header: Title and Progress Indicators */}
            <div className="flex items-center justify-between mb-6">
                <div className="flex items-baseline gap-2">
                    <h2 className="text-3xl font-serif font-bold text-gray-900">{title}</h2>
                    {accentTitle && (
                        <span className="text-lg font-serif italic text-gray-500">{accentTitle}</span>
                    )}
                </div>

                {/* Progress bars aligned with title */}
                {totalPages > 1 && (
                    <div className="flex items-center gap-1.5">
                        {Array.from({ length: totalPages }).map((_, index) => {
                            const isActive = index === currentPage;
                            return (
                                <div
                                    key={index}
                                    className={`h-1 rounded-full transition-all duration-300 ${isActive ? 'w-8 bg-gray-900' : 'w-4 bg-gray-300'}`}
                                />
                            );
                        })}
                    </div>
                )}
            </div>

            <div className="group relative">
                {/* Left Navigation Button */}
                <button
                    type="button"
                    onClick={handlePrev}
                    disabled={!canPrev}
                    className={`absolute -left-5 top-1/2 z-20 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-700 shadow-lg transition-all hover:bg-gray-50 hover:text-gray-900 hover:scale-105 disabled:opacity-0 ${!canPrev && 'hidden'}`}
                    aria-label="Previous books"
                >
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        className="h-6 w-6"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                    >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                    </svg>
                </button>

                {/* Content Container - Grid layout */}
                <div className="overflow-hidden py-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                        {visibleItems.map((item, index) => (
                            <div key={start + index} className="w-full">
                                {item}
                            </div>
                        ))}
                    </div>
                </div>

                {/* Right Navigation Button */}
                <button
                    type="button"
                    onClick={handleNext}
                    disabled={!canNext}
                    className={`absolute -right-5 top-1/2 z-20 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-700 shadow-lg transition-all hover:bg-gray-50 hover:text-gray-900 hover:scale-105 disabled:opacity-0 ${!canNext && 'hidden'}`}
                    aria-label="Next books"
                >
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        className="h-6 w-6"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                    >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                    </svg>
                </button>
            </div>

            {/* Footer Link */}
            {viewAllLink && (
                <div className="mt-8">
                    <a
                        href={viewAllLink}
                        className="text-base font-semibold text-gray-900 hover:underline flex items-center gap-1 w-fit"
                    >
                        View all similar books
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
                          <path fillRule="evenodd" d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z" clipRule="evenodd" />
                        </svg>
                    </a>
                </div>
            )}
        </section>
    );
}
