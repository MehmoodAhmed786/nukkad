import Image from "next/image";
import Link from "next/link";
import { Menu, MessageCircle } from "lucide-react";
import styles from "./worker-dashboard.module.css";

export default function WorkerNavbarFallback() {
  return (
    <header className={styles.navbar} aria-label="Loading worker navigation" aria-busy="true">
      <div className={styles.navInner}>
        <Link href="/worker/dashboard" className={styles.brand} aria-label="KaamHub worker dashboard">
          <Image
            src="/kaamhub-logo.webp"
            alt="KaamHub"
            width={289}
            height={135}
            priority
            className={styles.brandLogoLight}
          />
          <Image
            src="/kaamhub-logo-dark.webp"
            alt="KaamHub"
            width={289}
            height={135}
            priority
            className={styles.brandLogoDark}
          />
          <span className={styles.brandDivider} aria-hidden="true" />
          <span className={styles.brandRole}>Worker</span>
        </Link>
        <nav className={styles.desktopNav} aria-hidden="true">
          <span className={`${styles.navItem} ${styles.navItemActive}`}>Home</span>
          <span className={styles.navItem}>Browse Jobs</span>
          <span className={styles.navItem}>My Applications</span>
          <span className={styles.navItem}>
            <MessageCircle size={15} aria-hidden="true" />
            <span>Chat</span>
          </span>
          <span className={styles.navItem}>Payments</span>
          <span className={styles.navItem}>Reviews</span>
          <span className={styles.navItem}>My Skills</span>
        </nav>
        <span className={styles.sessionFallback} aria-hidden="true">
          <span className={styles.avatarFallback} />
          <span className={styles.sessionFallbackText} />
        </span>
        <span className={styles.mobileToggle} aria-hidden="true"><Menu size={22} /></span>
      </div>
    </header>
  );
}
