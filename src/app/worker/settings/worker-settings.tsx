"use client";

import { useSyncExternalStore, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  LockKeyhole,
  LogOut,
  Mail,
  MapPin,
  Moon,
  Palette,
  Settings2,
  ShieldCheck,
  Sun,
  UserRound,
} from "lucide-react";
import { logoutUser } from "@/lib/actions/auth";
import { THEME_STORAGE_KEY, type AppTheme } from "@/app/theme";
import { changeWorkerPassword } from "./actions";
import styles from "./settings.module.css";
import type { WorkerSettingsData } from "./data";
import type { WorkerProfileRecord } from "../profile/profile-types";

const PASSWORD_POLICY_ERROR =
  "Use at least 8 characters, including an uppercase letter, a lowercase letter, and a number.";
const THEME_CHANGE_EVENT = "kaamhub-theme-change";

function satisfiesPasswordPolicy(password: string) {
  return password.length >= 8 && /[A-Z]/.test(password) && /[a-z]/.test(password) && /\d/.test(password);
}

function subscribeTheme(onStoreChange: () => void) {
  function handleStorage(event: StorageEvent) {
    if (event.key !== THEME_STORAGE_KEY) return;
    const next: AppTheme = event.newValue === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", next);
    onStoreChange();
  }

  function handleThemeChange() {
    onStoreChange();
  }

  window.addEventListener("storage", handleStorage);
  window.addEventListener(THEME_CHANGE_EVENT, handleThemeChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(THEME_CHANGE_EVENT, handleThemeChange);
  };
}

function getThemeSnapshot(): AppTheme {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

function getServerThemeSnapshot(): AppTheme {
  return "light";
}

export default function WorkerSettings({ data }: { data: WorkerSettingsData }) {
  if (data.state !== "loaded") {
    return <SettingsState data={data} />;
  }

  return <LoadedWorkerSettings account={data.account} initialProfile={data.profile} />;
}

function SettingsState({ data }: { data: Exclude<WorkerSettingsData, { state: "loaded" }> }) {
  const copy =
    data.state === "signed-out"
      ? {
          title: "Sign in to manage your settings",
          message: "Sign in with your Worker account to update your profile, password, and appearance.",
          href: "/login",
          action: "Go to sign in",
        }
      : data.state === "forbidden"
        ? {
            title: "Worker access required",
            message: "This settings page is available to Worker accounts.",
            href: "/worker/dashboard",
            action: "Back to dashboard",
          }
        : {
            title: "Settings couldn’t be loaded",
            message: data.message,
            href: "/worker/dashboard",
            action: "Back to dashboard",
          };

  return (
    <div className={styles.page}>
      <PageHeader />
      <section className={styles.statePanel} role="status">
        <span className={styles.stateIcon} aria-hidden="true">
          <Settings2 size={20} />
        </span>
        <h2>{copy.title}</h2>
        <p>{copy.message}</p>
        <Link className={styles.stateLink} href={copy.href}>
          {copy.action}
        </Link>
      </section>
    </div>
  );
}

function LoadedWorkerSettings({
  account,
  initialProfile,
}: {
  account: Extract<WorkerSettingsData, { state: "loaded" }>["account"];
  initialProfile: WorkerProfileRecord;
}) {
  const router = useRouter();
  const profile = initialProfile;

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState<{ success: boolean; message: string } | null>(null);

  const theme = useSyncExternalStore(subscribeTheme, getThemeSnapshot, getServerThemeSnapshot);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  function chooseTheme(next: AppTheme) {
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // The theme still applies for this session when storage is unavailable.
    }
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (passwordSaving) return;

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordNotice({
        success: false,
        message: "Fill in your current password and your new password twice.",
      });
      return;
    }
    if (!satisfiesPasswordPolicy(newPassword)) {
      setPasswordNotice({ success: false, message: PASSWORD_POLICY_ERROR });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordNotice({ success: false, message: "Your new passwords do not match yet." });
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordNotice({
        success: false,
        message: "Choose a new password that is different from your current password.",
      });
      return;
    }

    setPasswordSaving(true);
    setPasswordNotice(null);
    try {
      const result = await changeWorkerPassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });

      if (!result.success) {
        setPasswordNotice({ success: false, message: result.error });
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordNotice({ success: true, message: result.message });
    } catch {
      setPasswordNotice({
        success: false,
        message: "Your password could not be updated right now. Please try again.",
      });
    } finally {
      setPasswordSaving(false);
    }
  }

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    setLogoutError("");
    try {
      const result = await logoutUser();
      if (!result.success) {
        setLogoutError(result.error ?? "You could not be logged out right now. Please try again.");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setLogoutError("You could not be logged out right now. Please try again.");
    } finally {
      setLoggingOut(false);
    }
  }

  const displayName = profile.full_name?.trim() || account.profileName;
  const initials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "W";

  return (
    <div className={styles.page}>
      <PageHeader />

      <div className={styles.layout}>
        <div className={styles.mainColumn}>
          <section className={styles.card} aria-labelledby="account-information-heading">
            <SectionHeading
              id="account-information-heading"
              eyebrow="Account"
              title="Account information"
              description="Your sign-in identity and the role connected to this Worker workspace."
              icon={<UserRound size={18} aria-hidden="true" />}
              aside={<span className={styles.readOnlyBadge}><LockKeyhole size={11} aria-hidden="true" /> Read only</span>}
            />

            <div className={styles.identitySummary}>
              {profile.avatar_url ? (
                // Profile avatars may live outside the configured Next image hosts.
                // eslint-disable-next-line @next/next/no-img-element
                <img className={styles.identityAvatar} src={profile.avatar_url} alt="" />
              ) : (
                <span className={styles.identityAvatarFallback} aria-hidden="true">{initials}</span>
              )}
              <div>
                <strong>{displayName}</strong>
                <span>{account.accountTypeLabel} account</span>
              </div>
            </div>

            <dl className={styles.accountGrid}>
              <div className={styles.accountItem}>
                <dt><Mail size={14} aria-hidden="true" /> Email address</dt>
                <dd>{account.email ?? "Email unavailable"}</dd>
              </div>
              <div className={styles.accountItem}>
                <dt><ShieldCheck size={14} aria-hidden="true" /> Account type &amp; Worker role</dt>
                <dd>{account.accountTypeLabel}</dd>
              </div>
              <div className={styles.accountItem}>
                <dt><UserRound size={14} aria-hidden="true" /> Profile name</dt>
                <dd>{displayName}</dd>
              </div>
            </dl>
          </section>

          <section className={styles.card} aria-labelledby="profile-settings-heading">
            <SectionHeading
              id="profile-settings-heading"
              eyebrow="Profile"
              title="Profile summary"
              description="These are the details customers see on your Worker profile."
              icon={<UserRound size={18} aria-hidden="true" />}
              aside={
                <span className={styles.readOnlyBadge}>
                  <LockKeyhole size={11} aria-hidden="true" /> Read only
                </span>
              }
            />

            <dl className={styles.accountGrid}>
              <div className={styles.accountItem}>
                <dt><UserRound size={14} aria-hidden="true" /> Full name</dt>
                <dd>{profile.full_name?.trim() || "Not provided"}</dd>
              </div>
              <div className={styles.accountItem}>
                <dt><MapPin size={14} aria-hidden="true" /> Location</dt>
                <dd>
                  {[profile.area?.trim(), profile.city?.trim()].filter(Boolean).join(", ") || "Not provided"}
                </dd>
              </div>
              <div className={styles.accountItem}>
                <dt><FileText size={14} aria-hidden="true" /> Bio</dt>
                <dd>{profile.bio?.trim() || "Not provided"}</dd>
              </div>
            </dl>

            <div className={styles.formActions}>
              <Link className={styles.primaryButton} href="/worker/profile?edit=true">
                Edit Profile
              </Link>
            </div>
          </section>

          <section className={styles.card} aria-labelledby="security-heading">
            <SectionHeading
              id="security-heading"
              eyebrow="Security"
              title="Change password"
              description="Confirm your current password, then choose a new one. Passwords are handled securely by Supabase Auth."
              icon={<KeyRound size={18} aria-hidden="true" />}
            />

            {passwordNotice && (
              <p
                className={passwordNotice.success ? styles.successNotice : styles.errorNotice}
                role={passwordNotice.success ? "status" : "alert"}
              >
                {passwordNotice.message}
              </p>
            )}

            <form className={styles.form} onSubmit={handlePasswordSubmit} noValidate>
              <PasswordField
                id="settings-current-password"
                label="Current password"
                value={currentPassword}
                onChange={setCurrentPassword}
                autoComplete="current-password"
                disabled={passwordSaving}
              />
              <div className={styles.fieldGridTwo}>
                <PasswordField
                  id="settings-new-password"
                  label="New password"
                  value={newPassword}
                  onChange={setNewPassword}
                  autoComplete="new-password"
                  disabled={passwordSaving}
                />
                <PasswordField
                  id="settings-confirm-password"
                  label="Confirm new password"
                  value={confirmPassword}
                  onChange={setConfirmPassword}
                  autoComplete="new-password"
                  disabled={passwordSaving}
                />
              </div>
              <p className={styles.hint}>{PASSWORD_POLICY_ERROR}</p>
              <div className={styles.formActions}>
                <button className={styles.primaryButton} type="submit" disabled={passwordSaving}>
                  {passwordSaving ? "Updating password…" : "Update password"}
                </button>
              </div>
            </form>
          </section>
        </div>

        <aside className={styles.sideColumn}>
          <section className={styles.card} aria-labelledby="appearance-heading">
            <SectionHeading
              id="appearance-heading"
              eyebrow="Appearance"
              title="Theme"
              description="Choose how KaamHub looks on this device."
              icon={<Palette size={18} aria-hidden="true" />}
            />

            <div className={styles.themeOptions} role="group" aria-label="Theme preference">
              <button
                type="button"
                className={`${styles.themeOption} ${theme === "light" ? styles.themeOptionActive : ""}`}
                aria-pressed={theme === "light"}
                onClick={() => chooseTheme("light")}
              >
                <span className={styles.themeIcon}><Sun size={18} aria-hidden="true" /></span>
                <span className={styles.themeCopy}>
                  <strong>Light</strong>
                  <small>Warm cream surfaces with dark text.</small>
                </span>
                {theme === "light" && <Check className={styles.themeCheck} size={16} aria-hidden="true" />}
              </button>

              <button
                type="button"
                className={`${styles.themeOption} ${theme === "dark" ? styles.themeOptionActive : ""}`}
                aria-pressed={theme === "dark"}
                onClick={() => chooseTheme("dark")}
              >
                <span className={styles.themeIcon}><Moon size={18} aria-hidden="true" /></span>
                <span className={styles.themeCopy}>
                  <strong>Dark</strong>
                  <small>Deep espresso surfaces with soft light text.</small>
                </span>
                {theme === "dark" && <Check className={styles.themeCheck} size={16} aria-hidden="true" />}
              </button>
            </div>

            <p className={styles.smallNote}>Your theme preference is saved in this browser only.</p>
          </section>

          <section className={styles.card} aria-labelledby="account-actions-heading">
            <SectionHeading
              id="account-actions-heading"
              eyebrow="Session"
              title="Account actions"
              description="End your session on this device."
              icon={<LogOut size={18} aria-hidden="true" />}
            />

            {logoutError && <p className={styles.errorNotice} role="alert">{logoutError}</p>}

            <button
              type="button"
              className={styles.logoutButton}
              onClick={handleLogout}
              disabled={loggingOut}
            >
              <LogOut size={15} aria-hidden="true" />
              {loggingOut ? "Logging out…" : "Log out"}
            </button>
          </section>
        </aside>
      </div>
    </div>
  );
}

function PageHeader() {
  return (
    <header className={styles.pageHeader}>
      <div>
        <span className={styles.eyebrow}>Worker preferences</span>
        <h1>Settings</h1>
        <p>Manage your account details, profile, password, and appearance from one place.</p>
      </div>
      <span className={styles.headerMark} aria-hidden="true">
        <Settings2 size={22} />
      </span>
    </header>
  );
}

function SectionHeading({
  id,
  eyebrow,
  title,
  description,
  icon,
  aside,
}: {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  icon: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <div className={styles.sectionHeading}>
      <div className={styles.sectionTitleRow}>
        <span className={styles.sectionIcon} aria-hidden="true">{icon}</span>
        <div>
          <span className={styles.sectionEyebrow}>{eyebrow}</span>
          <h2 id={id}>{title}</h2>
        </div>
      </div>
      {aside}
      <p>{description}</p>
    </div>
  );
}

function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  disabled,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  disabled: boolean;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <label className={styles.field} htmlFor={id}>
      <span>{label}</span>
      <span className={styles.passwordWrap}>
        <LockKeyhole className={styles.passwordIcon} size={14} aria-hidden="true" />
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoComplete={autoComplete}
          disabled={disabled}
        />
        <button
          type="button"
          className={styles.passwordToggle}
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          disabled={disabled}
        >
          {visible ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
        </button>
      </span>
    </label>
  );
}
