'use client';

import Link from 'next/link';

export default function Footer() {
    return (
        <footer className="bg-bgPrimary border-t border-muted/30 mt-16 py-12 text-muted">
            <div className="max-w-[1200px] mx-auto px-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8">
                <div className="flex flex-col gap-4">
                    <h3 className="text-sm font-semibold uppercase tracking-wide text-muted">Company</h3>
                    <ul className="flex flex-col gap-2">
                        <li><Link href="/about" className="text-muted/80 hover:text-accent hover:underline text-sm transition-colors">About Us</Link></li>
                        <li><Link href="/careers" className="text-muted/80 hover:text-accent hover:underline text-sm transition-colors">Careers</Link></li>
                        <li><Link href="/terms" className="text-muted/80 hover:text-accent hover:underline text-sm transition-colors">Terms</Link></li>
                        <li><Link href="/privacy" className="text-muted/80 hover:text-accent hover:underline text-sm transition-colors">Privacy</Link></li>
                    </ul>
                </div>

                <div className="flex flex-col gap-4">
                    <h3 className="text-sm font-semibold uppercase tracking-wide text-muted">Work With Us</h3>
                    <ul className="flex flex-col gap-2">
                        <li><Link href="/authors" className="text-muted/80 hover:text-accent hover:underline text-sm transition-colors">Authors</Link></li>
                        <li><Link href="/advertise" className="text-muted/80 hover:text-accent hover:underline text-sm transition-colors">Advertise</Link></li>
                        <li><Link href="/api" className="text-muted/80 hover:text-accent hover:underline text-sm transition-colors">API</Link></li>
                    </ul>
                </div>

                <div className="flex flex-col gap-4">
                    <h3 className="text-sm font-semibold uppercase tracking-wide text-muted">Connect</h3>
                    <ul className="flex flex-col gap-2">
                        <li><Link href="/blog" className="text-muted/80 hover:text-accent hover:underline text-sm transition-colors">Blog</Link></li>
                        <li><Link href="/community" className="text-muted/80 hover:text-accent hover:underline text-sm transition-colors">Community</Link></li>
                        <li><Link href="/help" className="text-muted/80 hover:text-accent hover:underline text-sm transition-colors">Help</Link></li>
                    </ul>
                </div>

                <div className="flex flex-col gap-4">
                    <h3 className="text-sm font-semibold uppercase tracking-wide text-muted">hamro kitab</h3>
                    <p className="text-muted/80 text-sm leading-relaxed">
                        Discover your next favorite book. Read reviews, get recommendations,
                        and connect with readers worldwide.
                    </p>
                </div>
            </div>

            <div className="max-w-[1200px] mx-auto mt-8 pt-6 px-4 border-t border-muted/30 text-center">
                <p className="text-muted/60 text-xs">&copy; {new Date().getFullYear()} hamro kitab. All rights reserved.</p>
            </div>
        </footer>
    );
}
