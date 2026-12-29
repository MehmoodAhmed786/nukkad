"use client";

import { useCustomerTheme } from "@/components/customer-theme-provider";

export default function SettingsAppearanceSection() {
  const { theme, setTheme } = useCustomerTheme();

  return (
    <section className="customer-section" aria-labelledby="settings-appearance-title">
      <div className="customer-section-heading">
        <div>
          <span className="customer-eyebrow">
            <span /> APPEARANCE &amp; THEME
          </span>
          <h2 id="settings-appearance-title">Appearance &amp; theme</h2>
        </div>
        <p>Choose how KaamHub looks on this device. Your choice is saved in this browser.</p>
      </div>
      <fieldset className="account-choice">
        <legend>Choose a theme</legend>
        <label className={theme === "light" ? "choice-card choice-active" : "choice-card"}>
          <input type="radio" name="kaamhub-theme" value="light" checked={theme === "light"} onChange={() => setTheme("light")} />
          <span className="choice-radio" />
          <span><b>Light</b><small>The default look, matching the current KaamHub design.</small></span>
        </label>
        <label className={theme === "dark" ? "choice-card choice-active" : "choice-card"}>
          <input type="radio" name="kaamhub-theme" value="dark" checked={theme === "dark"} onChange={() => setTheme("dark")} />
          <span className="choice-radio" />
          <span><b>Dark</b><small>A charcoal dark look with light text.</small></span>
        </label>
      </fieldset>
    </section>
  );
}
