"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";

export type DashboardMobileLink = {
  href: string;
  label: string;
  active?: boolean;
  emphasis?: boolean;
};

type DashboardMobileMenuProps = {
  label: string;
  links: DashboardMobileLink[];
};

export default function DashboardMobileMenu({
  label,
  links,
}: DashboardMobileMenuProps) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        wrapperRef.current &&
        !wrapperRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    }

    function handleResize() {
      if (window.innerWidth > 980) setOpen(false);
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);
    };
  }, [open]);

  return (
    <div className="mobile-nav" ref={wrapperRef}>
      <button
        ref={buttonRef}
        type="button"
        className="mobile-nav-toggle"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? "Close navigation menu" : "Open navigation menu"}
        onClick={() => setOpen((current) => !current)}
      >
        {open ? (
          <X size={19} aria-hidden="true" />
        ) : (
          <Menu size={19} aria-hidden="true" />
        )}
      </button>
      <nav
        id={panelId}
        className={open ? "mobile-nav-panel mobile-nav-panel-open" : "mobile-nav-panel"}
        aria-label={label}
      >
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={[
              "mobile-nav-link",
              link.active ? "mobile-nav-active" : "",
              link.emphasis ? "mobile-nav-emphasis" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            aria-current={link.active ? "page" : undefined}
            onClick={() => setOpen(false)}
          >
            {link.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
