"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api, ApiRequestError } from "../../lib/api";
import { localeNames, locales, Locale, translate } from "../i18n";

type User = { full_name: string; email: string; company_name?: string };
type BillingSummary = { balance: number; free_credits: number; purchased_credits: number; consumed_credits: number; billing_configured: boolean };

export default function BillingPage() {
  const [locale, setLocale] = useState<Locale>("en");
  const [user, setUser] = useState<User>();
  const [billing, setBilling] = useState<BillingSummary>();
  const [busyPackage, setBusyPackage] = useState<string>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<"success" | "cancelled" | null>(null);
  const [loading, setLoading] = useState(true);
  const [authChecked, setAuthChecked] = useState(false);
  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  useEffect(() => {
    const stored = localStorage.getItem("tagidentity_locale");
    if (locales.includes(stored as Locale)) setLocale(stored as Locale);
    const billingResult = new URLSearchParams(window.location.search).get("billing");
    if (billingResult === "success" || billingResult === "cancelled") setNotice(billingResult);
    if (!localStorage.getItem("access_token")) {
      window.location.replace("/");
      return;
    }
    setAuthChecked(true);
    api("/api/billing/page")
      .then((page) => {
        setUser(page.user);
        setBilling(page.billing);
        sessionStorage.setItem("tagidentity_profile", JSON.stringify(page.user));
      })
      .catch((caught) => {
        if (caught instanceof ApiRequestError && (caught.status === 401 || caught.status === 403)) {
          localStorage.removeItem("access_token");
          sessionStorage.removeItem("tagidentity_profile");
          window.location.replace("/");
          return;
        }
        setError(caught instanceof Error ? caught.message : t("requestFailed"));
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    localStorage.setItem("tagidentity_locale", locale);
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
  }, [locale]);

  async function buyCredits(packageCode: "starter_20" | "business_100") {
    setBusyPackage(packageCode);
    setError("");
    try {
      const response = await api("/api/billing/checkout", { method: "POST", body: JSON.stringify({ package: packageCode }) });
      window.location.assign(response.checkout_url);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("requestFailed"));
      setBusyPackage(undefined);
    }
  }

  function logOut() {
    localStorage.removeItem("access_token");
    sessionStorage.removeItem("tagidentity_profile");
    window.location.replace("/");
  }

  if (!authChecked) {
    return <main className="session-loading" aria-busy="true"><Brand /><span className="session-loading-indicator" /></main>;
  }

  return (
    <main className="app" aria-busy={loading}>
      <aside className="app-sidebar">
        <Brand />
        <div className={`account-switcher ${user ? "" : "account-loading"}`} aria-busy={!user}>
          <span>{user ? (user.company_name || user.full_name).charAt(0) : ""}</span>
          <div><small>{t("account")}</small><strong>{user ? user.company_name || user.full_name : ""}</strong></div>
        </div>
        <nav aria-label="Application navigation">
          <Link href="/#overview"><span>⌂</span>{t("overview")}</Link>
          <Link href="/#verify"><span>＋</span>{t("newVerification")}</Link>
          <Link href="/kyb"><span>▦</span>Business verification</Link>
          <Link className="active" href="/billing" aria-current="page"><span>¤</span>{t("billingCredits")}</Link>
          <Link href="/#history"><span>✓</span>{t("recentVerifications")}</Link>
        </nav>
        <button className="logout" onClick={logOut} aria-label={t("signOut")}><span>↗</span><div><strong>{t("signOut")}</strong><small>{t("logout")}</small></div></button>
      </aside>
      <section className="console billing-console">
        <header className="console-header">
          <div><span className="eyebrow blue">{t("billingCredits")}</span><h1>{t("buyCredits")}</h1><p>{t("paymentWallDescription")}</p></div>
          <div className="console-tools"><label className="locale-select"><span className="sr-only">Language</span><select value={locale} onChange={(event) => setLocale(event.target.value as Locale)} aria-label="Language">{locales.map((option) => <option key={option} value={option}>{localeNames[option]}</option>)}</select></label>{user && <div className="profile"><span>{user.full_name.charAt(0)}</span><div><strong>{user.full_name}</strong><small>{user.email}</small></div></div>}</div>
        </header>
        <section className="billing-card">
          <div className="billing-heading"><div><span className="eyebrow blue">{t("creditBalance")}</span><h2>{t("availableCredits")}</h2></div><div className="credit-balance"><span>{t("availableCredits")}</span><strong className={loading ? "value-skeleton" : ""}>{loading ? "" : billing?.balance ?? "—"}</strong><small>{t("credits")}</small></div></div>
          {notice && <div className={`billing-notice ${notice}`}>{t(notice === "success" ? "paymentSuccess" : "paymentCancelled")}</div>}
          {error && <div className="error">{error}</div>}
          <div className="credit-breakdown"><div><span>{t("freeAllowance")}</span><strong className={loading ? "value-skeleton" : ""}>{loading ? "" : billing?.free_credits ?? "—"}</strong></div><div><span>{t("purchased")}</span><strong className={loading ? "value-skeleton" : ""}>{loading ? "" : billing?.purchased_credits ?? "—"}</strong></div><div><span>{t("used")}</span><strong className={loading ? "value-skeleton" : ""}>{loading ? "" : billing?.consumed_credits ?? "—"}</strong></div></div>
          <div className="credit-packages">
            <article><div><span className="package-icon">20</span><div><h3>{t("starterCredits")}</h3><p>20 {t("credits")}</p></div></div><button className="primary" disabled={Boolean(busyPackage) || !billing?.billing_configured} onClick={() => buyCredits("starter_20")}>{busyPackage === "starter_20" ? t("pleaseWait") : `${t("checkout")} →`}</button></article>
            <article><div><span className="package-icon">100</span><div><h3>{t("businessCredits")}</h3><p>100 {t("credits")}</p></div></div><button className="primary" disabled={Boolean(busyPackage) || !billing?.billing_configured} onClick={() => buyCredits("business_100")}>{busyPackage === "business_100" ? t("pleaseWait") : `${t("checkout")} →`}</button></article>
          </div>
          {billing && !billing.billing_configured && <p className="billing-unavailable">{t("billingUnavailable")}</p>}
        </section>
      </section>
    </main>
  );
}

function Brand() {
  return <a className="brand inverse" href="/"><span>t</span><b>tagIdentity</b><em>.io</em></a>;
}
