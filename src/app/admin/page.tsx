import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, House } from "lucide-react";
import { requireAdmin } from "@/lib/admin/require-admin";

export default function AdminPlaceholderPage() {
  return <Suspense fallback={<main className="destination-page"><p>Checking Admin access…</p></main>}><AdminPlaceholderContent /></Suspense>;
}

async function AdminPlaceholderContent() {
  try {
    await requireAdmin();
  } catch {
    return <main className="destination-page"><div className="destination-card"><span className="auth-brand-mark"><House size={20} /></span><span className="auth-form-kicker">KAAMHUB · ADMIN</span><h1>Admin access required.</h1><p>This temporary page checks your signed-in account and the server-side admin role before showing anything.</p><Link className="button" href="/login"><ArrowLeft size={16} /> Back to login</Link></div></main>;
  }
  return <main className="destination-page"><div className="destination-card"><span className="auth-brand-mark"><House size={20} /></span><span className="auth-form-kicker">KAAMHUB · ADMIN SPACE</span><h1>Admin account verified.</h1><p>Your account passed the server-side admin check. Review pending worker skill requests here.</p><div><Link className="button" href="/admin/skills">Review skill requests <ArrowRight size={16} /></Link> <Link className="button" href="/"><ArrowLeft size={16} /> Back to KaamHub</Link></div></div></main>;
}
