"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export default function LandingMobileMenu() {
  const detailsRef = useRef<HTMLDetailsElement | null>(null);

  function closeMenu() {
    if (detailsRef.current) detailsRef.current.open = false;
  }

  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      const details = detailsRef.current;
      if (!details || !details.open) return;
      if (event.target instanceof Node && !details.contains(event.target)) {
        details.open = false;
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      const details = detailsRef.current;
      if (!details || !details.open || event.key !== "Escape") return;
      details.open = false;
      details.querySelector("summary")?.focus();
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  return (
    <details className="mobile-menu" ref={detailsRef}>
      <summary aria-label="Open navigation" aria-controls="mobile-site-nav">
        <span />
        <span />
        <span />
      </summary>
      <nav id="mobile-site-nav" aria-label="Mobile navigation">
        <a href="#home" className="mobile-nav-active" onClick={closeMenu}>Home</a>
        <a href="#services" onClick={closeMenu}>Services</a>
        <a href="#how-it-works" onClick={closeMenu}>How it works</a>
        <a href="#about" onClick={closeMenu}>About us</a>
        <Link href="/login" onClick={closeMenu}>Log in</Link>
        <Link href="/register" onClick={closeMenu}>
          Sign up <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
      </nav>
    </details>
  );
}
