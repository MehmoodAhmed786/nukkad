import Image from "next/image";
import Link from "next/link";
import { Menu } from "lucide-react";
import styles from "./worker-dashboard.module.css";

export default function WorkerNavbarFallback() {
  return (
    <header className={styles.navbar} aria-label="Loading worker navigation" aria-busy="true">
      <div className={styles.navInner}>
        <Link href="/worker/dashboard" className={styles.brand} aria-label="KaamHub worker dashboard">
          <Image src="/kaamhub-logo.webp" alt="KaamHub" width={289} height={135} priority />
          <span className={styles.brandDivider} aria-hidden="true" />
          <span className={styles.brandRole}>Worker</span>
        </Link>
        <nav className={styles.desktopNav} aria-hidden="true">
          <span className={`${styles.navItem} ${styles.navItemActive}`}>Overview</span>
          <span className={styles.navItem}>Browse Jobs</span>
          <span className={`${styles.navItem} ${styles.navItemUnavailable}`}>My Applications</span>
          <span className={`${styles.navItem} ${styles.navItemUnavailable}`}>My Skills</span>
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
