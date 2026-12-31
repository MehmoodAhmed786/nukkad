"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Eye, EyeOff, House, LockKeyhole, Mail, Sparkles, UserRound } from "lucide-react";
import { getCurrentUser, loginUser, registerUser } from "@/lib/actions/auth";
import { getMyRoles, setAccountType } from "@/lib/actions/roles";

type AccountChoice = "hirer" | "worker";
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function destinationForRoles(roles: string[]) {
  if (roles.includes("admin")) return "/admin";
  if (roles.includes("hirer") || roles.includes("both")) return "/customer";
  if (roles.includes("worker")) return "/worker/dashboard";
  return null;
}

function AuthBrand() {
  return <Link href="/" className="auth-brand"><span className="auth-brand-mark"><House size={19} /></span><span>kaam<span>hub</span><i>.</i></span></Link>;
}

function PasswordField({ label, value, onChange, autoComplete, id }: { label: string; value: string; onChange: (value: string) => void; autoComplete: string; id: string }) {
  const [visible, setVisible] = useState(false);
  return <div className="auth-field"><label htmlFor={id}>{label}</label><div className="auth-input-wrap"><LockKeyhole className="auth-input-icon" size={17} /><input id={id} type={visible ? "text" : "password"} value={value} onChange={(event) => onChange(event.target.value)} autoComplete={autoComplete} required /><button className="password-toggle" type="button" onClick={() => setVisible((current) => !current)} aria-label={visible ? "Hide password" : "Show password"}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></div>;
}

function AuthFrame({ mode, children }: { mode: "login" | "register"; children: ReactNode }) {
  const register = mode === "register";
  return <main className="auth-page"><div className="auth-topbar"><AuthBrand /><Link className="auth-back" href="/"><ArrowLeft size={15} /> Back to KaamHub</Link></div><div className={`auth-layout${register ? " auth-layout-register" : ""}`}><section className="auth-story"><div className="auth-story-photo" role="img" aria-label="A warm, welcoming home interior" /><div className="auth-story-shade" /><div className="auth-story-copy"><span className="auth-story-kicker"><Sparkles size={14} /> A little more peace of mind</span><h1>{register ? <>Make room<br />for <em>good help.</em></> : <>Home feels better<br />with the <em>right help.</em></>}</h1><p>{register ? "One simple place to find the people who help make your place feel like yours." : "Welcome back. Pick up where you left off and take care of what matters at home."}</p><span className="auth-story-signature">KAAMHUB · GOOD HELP, CLOSER TO HOME</span></div></section><section className="auth-card"><div className="auth-form-heading"><span className="auth-form-kicker">{register ? "YOUR NEXT CHAPTER STARTS HERE" : "GOOD TO HAVE YOU BACK"}</span><h2>{register ? "Create your account" : "Welcome back"}</h2><p>{register ? "A few details and you’re on your way." : "Log in to continue to your KaamHub account."}</p></div>{children}</section></div><footer className="auth-footer"><span>© 2026 KaamHub</span><span>Thoughtful help, closer to home.</span></footer></main>;
}

export function RegisterForm() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [accountType, setAccountChoice] = useState<AccountChoice>("hirer");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError("");
    setNotice("");
    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanName || !cleanEmail || !password || !confirmPassword) { setError("Please complete every field."); return; }
    if (!emailPattern.test(cleanEmail)) { setError("Enter a valid email address."); return; }
    if (password.length < 8 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password)) { setError("Use at least 8 characters, including an uppercase letter, a lowercase letter, and a number."); return; }
    if (password !== confirmPassword) { setError("Your passwords don’t match yet."); return; }

    setLoading(true);
    let stage: "registration" | "role_setup" | "navigation" = "registration";
    try {
      const result = await registerUser(cleanName, cleanEmail, password, accountType);
      if (!result.success) { setError(result.error); return; }
      stage = "role_setup";
      if (result.needsEmailVerification) {
        setNotice("Your account was created. Check your inbox for the Supabase verification email, verify your address, then log in to finish setting up your account.");
        return;
      }
      const roleResult = await setAccountType(accountType);
      if (!roleResult.success) {
        setError(`Your account was created, but account setup needs one more step: ${roleResult.error} You can log in again to retry role setup.`);
        return;
      }
      stage = "navigation";
      router.replace(accountType === "hirer" ? "/customer" : "/worker/dashboard");
      router.refresh();
    } catch {
      if (stage === "role_setup") {
        setError("Supabase confirmed your account, but the role setup request did not complete. Log in to retry account setup.");
      } else if (stage === "navigation") {
        setError("Your account and role are set up, but KaamHub could not open the next page. Please log in.");
      } else {
        setError("We could not confirm whether Supabase created your account. Check your email or try logging in before submitting again.");
      }
    } finally {
      setLoading(false);
    }
  }

  return <AuthFrame mode="register"><form className="auth-form" onSubmit={submit} noValidate>
    <div className="auth-field"><label htmlFor="register-name">Full name</label><div className="auth-input-wrap"><UserRound className="auth-input-icon" size={17} /><input id="register-name" type="text" value={fullName} onChange={(event) => setFullName(event.target.value)} autoComplete="name" placeholder="Your name" required /></div></div>
    <div className="auth-field"><label htmlFor="register-email">Email address</label><div className="auth-input-wrap"><Mail className="auth-input-icon" size={17} /><input id="register-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" placeholder="you@example.com" required /></div></div>
    <PasswordField id="register-password" label="Password" value={password} onChange={setPassword} autoComplete="new-password" /><p className="auth-hint">8+ characters, with upper and lowercase letters and a number.</p>
    <PasswordField id="register-confirm-password" label="Confirm password" value={confirmPassword} onChange={setConfirmPassword} autoComplete="new-password" />
    <fieldset className="account-choice"><legend>I’m here as a</legend><label className={accountType === "hirer" ? "choice-card choice-active" : "choice-card"}><input type="radio" name="account-type" value="hirer" checked={accountType === "hirer"} onChange={() => setAccountChoice("hirer")} /><span className="choice-radio" /><span><b>Customer</b><small>I need help at home</small></span></label><label className={accountType === "worker" ? "choice-card choice-active" : "choice-card"}><input type="radio" name="account-type" value="worker" checked={accountType === "worker"} onChange={() => setAccountChoice("worker")} /><span className="choice-radio" /><span><b>Expert</b><small>I offer home services</small></span></label></fieldset>
    {error && <p className="auth-feedback auth-error" role="alert">{error}</p>}{notice && <p className="auth-feedback auth-success" role="status">{notice}</p>}
    <button className="auth-submit" type="submit" disabled={loading}>{loading ? "Creating your account…" : "Create account"}<ArrowRight size={17} /></button>
    <p className="auth-switch">Already have an account? <Link href="/login">Log in</Link></p>
  </form></AuthFrame>;
}

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError("");
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) { setError("Enter your email address and password."); return; }
    if (!emailPattern.test(cleanEmail)) { setError("Enter a valid email address."); return; }
    setLoading(true);
    try {
      const result = await loginUser(cleanEmail, password);
      if (!result.success) { setError(result.error); return; }
      const roleResult = await getMyRoles();
      if (!roleResult.success) { setError(roleResult.error ?? "We couldn’t load your account roles. Please try again."); return; }
      let roles = roleResult.roles;
      if (roles.length === 0) {
        const user = await getCurrentUser();
        const savedChoice = user?.user_metadata?.account_type;
        if (savedChoice === "hirer" || savedChoice === "worker") {
          const assignment = await setAccountType(savedChoice);
          if (!assignment.success) { setError(`You’re signed in, but account setup couldn’t finish: ${assignment.error}`); return; }
          const refreshedRoles = await getMyRoles();
          if (!refreshedRoles.success) { setError(refreshedRoles.error ?? "Your account was set up, but roles could not be reloaded."); return; }
          roles = refreshedRoles.roles;
        }
      }
      const destination = destinationForRoles(roles);
      if (!destination) { setError("Your account has no Customer, Expert, or Admin role yet. Please contact KaamHub support."); return; }
      router.replace(destination);
      router.refresh();
    } catch {
      setError("We couldn’t sign you in right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return <AuthFrame mode="login"><form className="auth-form login-form" onSubmit={submit} noValidate>
    <div className="auth-field"><label htmlFor="login-email">Email address</label><div className="auth-input-wrap"><Mail className="auth-input-icon" size={17} /><input id="login-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" placeholder="you@example.com" required /></div></div>
    <PasswordField id="login-password" label="Password" value={password} onChange={setPassword} autoComplete="current-password" />
    {error && <p className="auth-feedback auth-error" role="alert">{error}</p>}
    <button className="auth-submit" type="submit" disabled={loading}>{loading ? "Logging you in…" : "Log in"}<ArrowRight size={17} /></button>
    <p className="auth-switch">Don’t have an account? <Link href="/register">Sign up</Link></p>
    <p className="auth-secure-note"><LockKeyhole size={14} /> Your sign-in is handled securely by Supabase.</p>
  </form></AuthFrame>;
}


