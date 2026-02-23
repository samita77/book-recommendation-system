"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { browseOptions } from "../../data/browseOptions";
import { links } from "../../data/navLinks";
import { useAuth } from "../../../contexts/AuthContext";
import { User, LogOut } from "lucide-react";
import SearchBar from "../../../components/SearchBar";

const Topbar = () => {
    const { user, logout } = useAuth();
    const [query, setQuery] = useState("");
    const [isBrowseOpen, setIsBrowseOpen] = useState(false);
    const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
    const pathname = usePathname() || "/";
    const router = useRouter();

    const handleSearch = (q: string) => {
        if (!user) {
            router.push("/login");
            return;
        }
        router.push(`/browse?search=${encodeURIComponent(q)}`);
    };

    const handleSelectBook = (id: string) => {
        if (!user) {
            router.push("/login");
            return;
        }
        router.push(`/books/${id}`);
    };

    const [visible, setVisible] = useState(true);
    const [atTop, setAtTop] = useState(true);
    const lastScrollY = useRef(0);

    useEffect(() => {
        const navController = () => {
            const currentScrollY = window.scrollY
            setAtTop(currentScrollY < 10)
            if (currentScrollY > lastScrollY.current && currentScrollY > 100) {
                setVisible(false);
            } else {
                setVisible(true)
            }
            lastScrollY.current = currentScrollY
        }
        window.addEventListener('scroll', navController, { passive: true })
        return () => {
            window.removeEventListener('scroll', navController)
        }
    }, [])
    const navbarClasses = `w-full border-b fixed top-0 left-0 right-0 z-50 transition-transform duration-300 shadow-sm ${atTop
        ? "bg-[#7c617e] border-[#c3acce]"
        : "bg-[#7c617e]/95 backdrop-blur-md border-[#c3acce] shadow-md"
        } ${visible ? "translate-y-0" : "-translate-y-full"}`;
    return (
        <header className={navbarClasses} >
            <div className="max-w-6xl mx-auto flex items-center justify-between gap-4 p-4">
                <div className="flex items-center gap-4">
                    <Link href="/" className="text-2xl font-semibold text-[#b88b4a] hover:text-[#dfd9e2]">
                        hamro kitab
                    </Link>
                </div>

                <div className="flex-1 max-w-md">
                    <SearchBar
                        onSearch={handleSearch}
                        onSelectBook={handleSelectBook}
                        placeholder="Search books, authors, or genres"
                    />
                </div>

                <div className="flex items-center gap-4">
                    <ul className="flex gap-4">
                        {links.map((link) => {

                            if (link.label === "Browse") {
                                return (
                                    <li key="browse" className="relative">
                                        <button
                                            onClick={() => {
                                                if (!user) {
                                                    router.push("/login");
                                                    return;
                                                }
                                                setIsBrowseOpen(!isBrowseOpen);
                                            }}
                                            className="text-sm font-medium text-[#dfd9e2] hover:text-[#b88b4a]"
                                        >
                                            Browse
                                        </button>

                                        {isBrowseOpen && (
                                            <>
                                                <div className="fixed inset-0 z-40" onClick={() => setIsBrowseOpen(false)} />

                                                <div className="absolute right-0 mt-2 w-48 bg-surface border border-primaryText/10 rounded-md shadow-lg z-50">
                                                    <ul className="py-1">
                                                        {browseOptions.map((option) => {
                                                            const isActive = option.href ? pathname.startsWith(option.href) : false;
                                                            return (
                                                                <li key={option.href}>
                                                                    <Link
                                                                        href={option.href!}
                                                                        onClick={() => setIsBrowseOpen(false)}
                                                                            className={`block px-4 py-2 text-sm ${isActive ? "bg-accent text-primaryText" : "text-bgPrimary hover:bg-accent/80 hover:text-primaryText"
                                                                            }`}
                                                                    >
                                                                        {option.label}
                                                                    </Link>
                                                                </li>
                                                            );
                                                        })}
                                                    </ul>
                                                </div>
                                            </>
                                        )}
                                    </li>
                                );
                            }


                            const isActive = link.href === "/" ? pathname === "/" : (link.href ? pathname.startsWith(link.href) : false);

                            return (
                                <li key={link.href ?? link.label}>
                                    <Link
                                        href={link.href ?? "#"}
                                        onClick={(e) => {
                                            if (!user && link.href !== "/") {
                                                e.preventDefault();
                                                router.push("/login");
                                            }
                                        }}
                                        aria-current={isActive ? "page" : undefined}
                                        className="text-sm font-medium text-[#dfd9e2] hover:text-[#b88b4a]"
                                    >
                                        {link.label}
                                    </Link>
                                </li>
                            );
                        })}
                    </ul>
                </div>

                <div className="flex items-center gap-4 pl-4 border-l border-bgPrimary/30">
                    {user ? (
                        <div className="flex items-center gap-4">
                            <Link href="/profile" className="flex items-center gap-2 text-[#dfd9e2] hover:text-[#b88b4a]">
                                <div className="w-8 h-8 rounded-full bg-accent flex items-center justify-center text-primaryText font-bold overflow-hidden">
                                    {user.image ? (
                                        <img src={user.image} alt={user.username || user.name} className="w-full h-full object-cover" />
                                    ) : (
                                        (user.username || user.name || "U").charAt(0).toUpperCase()
                                    )}
                                </div>
                                <span className="text-sm font-medium text-[#dfd9e2] hidden sm:block">{(user.username || user.name || "User").split(' ')[0]}</span>
                            </Link>
                            <button
                                onClick={() => setShowLogoutConfirm(true)}
                                className="text-[#dfd9e2] hover:text-[#b88b4a] transition-colors"
                                title="Logout"
                            >
                                <LogOut size={20} />
                            </button>
                        </div>
                    ) : (
                        <div className="flex items-center gap-3">
                            <Link href="/login" className="text-sm font-medium text-[#dfd9e2] hover:text-[#b88b4a]">
                                Login
                            </Link>
                            <Link
                                href="/register"
                                className="px-4 py-2 bg-accent text-primaryText rounded-full text-sm font-medium hover:bg-accent/90 transition-colors"
                            >
                                Register
                            </Link>
                        </div>
                    )}
                </div>
            </div>

            {/* Logout Confirmation Modal */}
            {showLogoutConfirm && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50">
                    <div className="bg-bgPrimary rounded-lg shadow-xl p-6 w-full max-w-sm border border-primaryText/10">
                        <h3 className="text-lg font-bold text-primaryText mb-2">Confirm Logout</h3>
                        <p className="text-primaryText/80 text-sm mb-6">
                            Are you sure you want to log out of your account?
                        </p>
                        <div className="flex justify-end gap-3">
                            <button
                                onClick={() => setShowLogoutConfirm(false)}
                                className="px-4 py-2 text-sm font-medium text-primaryText bg-gray-200 hover:bg-gray-300 rounded-md transition-colors"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={() => {
                                    logout();
                                    setShowLogoutConfirm(false);
                                }}
                                className="px-4 py-2 text-sm font-medium text-bgPrimary bg-red-500 hover:bg-red-600 rounded-md transition-colors"
                            >
                                Logout
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </header >
    );
};

export default Topbar;