import Link from "next/link";
import { ArrowLeft, House } from "lucide-react";
import styles from "../admin.module.css";

export default function AdminAccessRequired() {
  return (
    <main className={styles.accessPage}>
      <div className={styles.accessCard}>
        <span className="auth-brand-mark">
          <House size={20} />
        </span>
        <span className="auth-form-kicker">KAAMHUB · ADMIN</span>
        <h1>Admin access required.</h1>
        <p>
          This area is only available to signed-in accounts with the admin
          role. Sign in with an administrator account and try again.
        </p>
        <Link className="button" href="/login">
          <ArrowLeft size={16} /> Back to login
        </Link>
      </div>
    </main>
  );
}