"use client";

import { FormEvent, useEffect, useState } from "react";
import { localeNames, locales, Locale, translate } from "./i18n";

const API_URL = process.env.NEXT_PUBLIC_API_URL;

type User = {
  id: string;
  full_name: string;
  email: string;
  company_name?: string;
};

type Verification = {
  id: number;
  provider_job_id: string;
  country_code: string;
  identity_type: string;
  status: string;
  result_text?: string;
  created_at: string;
};

type Session = {
  provider: "metamap";
  client_id: string;
  flow_id: string;
  metadata: Record<string, string>;
  job_id: string;
};

type MetaMapEvent = {
  detail: { identityId?: string; verificationId?: string } | null;
};

type MetaMapVerificationInstance = {
  on: (eventName: string, handler: (event: MetaMapEvent) => void) => void;
  start: () => void;
};

type ApiValidationIssue = {
  loc?: Array<string | number>;
  msg?: string;
};

declare global {
  interface Window {
    MetamapVerification?: new (options: {
      clientId: string;
      flowId: string;
      metadata: Record<string, string>;
    }) => MetaMapVerificationInstance;
  }
}

const identityTypes = [
  { id: "BVN", label: "bvn" as const, countries: ["NG"] },
  { id: "DRIVERS_LICENSE", label: "driversLicence" as const, countries: ["NG", "ET"] },
];

function apiErrorMessage(body: unknown): string {
  if (!body || typeof body !== "object" || !("detail" in body)) {
    return "Request failed";
  }

  const detail = (body as { detail?: unknown }).detail;
  if (typeof detail === "string") return detail;
  if (!Array.isArray(detail)) return "Request failed";

  const messages = detail
    .map((issue: ApiValidationIssue) => {
      if (!issue || typeof issue.msg !== "string") return null;
      const field = issue.loc?.at(-1);
      if (typeof field !== "string") return issue.msg;
      const label = field.replaceAll("_", " ");
      return `${label.charAt(0).toUpperCase()}${label.slice(1)}: ${issue.msg}`;
    })
    .filter((message): message is string => Boolean(message));

  return messages.join(". ") || "Request failed";
}

function verificationErrorMessage(caught: unknown): string {
  if (caught instanceof Error && caught.message) return caught.message;
  if (typeof caught === "string" && caught.trim()) return caught;
  if (caught && typeof caught === "object") {
    const candidate = caught as Record<string, unknown>;
    for (const key of ["message", "error", "detail"]) {
      if (typeof candidate[key] === "string" && candidate[key].trim()) {
        return candidate[key];
      }
    }
  }
  return "MetaMap could not start this verification. Check that the flow is published and enabled for this domain.";
}

async function api(path: string, init: RequestInit = {}) {
  if (!API_URL) throw new Error("NEXT_PUBLIC_API_URL is required");
  const accessToken = localStorage.getItem("access_token");
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    signal: init.signal ?? AbortSignal.timeout(20000),
    headers: {
      "Content-Type": "application/json",
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...init.headers,
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(apiErrorMessage(body));
  return body;
}

export default function Home() {
  const [locale, setLocale] = useState<Locale>("en");
  const [mode, setMode] = useState<"register" | "login">("register");
  const [user, setUser] = useState<User>();
  const [verifications, setVerifications] = useState<Verification[]>([]);
  const [country, setCountry] = useState<"NG" | "ET">("NG");
  const [identityType, setIdentityType] = useState("BVN");
  const [confirmationEmail, setConfirmationEmail] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [restoringSession, setRestoringSession] = useState(true);
  const [activeSection, setActiveSection] = useState<"overview" | "verify" | "coverage" | "history">("overview");
  const t = (key: Parameters<typeof translate>[1], variables: Record<string, string> = {}) =>
    translate(locale, key, variables);

  useEffect(() => {
    const stored = localStorage.getItem("tagidentity_locale");
    const browserLocale = navigator.language.split("-")[0];
    const nextLocale = locales.includes(stored as Locale)
      ? (stored as Locale)
      : locales.includes(browserLocale as Locale)
        ? (browserLocale as Locale)
        : "en";
    setLocale(nextLocale);
  }, []);

  useEffect(() => {
    localStorage.setItem("tagidentity_locale", locale);
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
  }, [locale]);

  useEffect(() => {
    if (!localStorage.getItem("access_token")) {
      setRestoringSession(false);
      return;
    }
    api("/api/me")
      .then((profile) => {
        setUser(profile);
        void refreshVerifications().catch(() => setVerifications([]));
      })
      .catch(() => {
        localStorage.removeItem("access_token");
        setUser(undefined);
      })
      .finally(() => setRestoringSession(false));
  }, []);

  useEffect(() => {
    if (!user) return;
    const refresh = () => void refreshVerifications();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [user]);

  async function refreshVerifications() {
    const history = await api("/api/verifications");
    setVerifications(history);
  }

  function navigateTo(section: "overview" | "verify" | "coverage" | "history") {
    setActiveSection(section);
    document.getElementById(section)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const password = String(form.get("password") ?? "");
      if (mode === "register" && password.length < 12) {
        throw new Error(t("passwordMinimum"));
      }
      const credentials = {
        email: form.get("email"),
        password,
      };
      if (mode === "register") {
        const response = await api("/api/auth/register", {
          method: "POST",
          body: JSON.stringify({
            ...credentials,
            full_name: form.get("full_name"),
            company_name: form.get("company_name") || null,
          }),
        });
        setConfirmationEmail(response.email);
      } else {
        const session = await api("/api/auth/login", {
          method: "POST",
          body: JSON.stringify(credentials),
        });
        localStorage.setItem("access_token", session.access_token);
        const [profile, history] = await Promise.all([
          api("/api/me"),
          api("/api/verifications"),
        ]);
        setUser(profile);
        setVerifications(history);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("requestFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function startVerification() {
    setBusy(true);
    setError("");
    try {
      if (!window.MetamapVerification)
        throw new Error(t("captureLoading"));
      const session: Session = await api("/api/verifications/sessions", {
        method: "POST",
        body: JSON.stringify({
          country_code: country,
          identity_type: identityType,
        }),
      });
      const verification = new window.MetamapVerification({
        clientId: session.client_id,
        flowId: session.flow_id,
        metadata: session.metadata,
      });
      verification.on("metamap:userStartedSdk", ({ detail }) => {
        if (!detail?.verificationId) return;
        void api(`/api/verifications/${session.job_id}/provider-reference`, {
          method: "POST",
          body: JSON.stringify({ verification_id: detail.verificationId }),
        }).then(refreshVerifications);
      });
      verification.on("metamap:userFinishedSdk", () => {
        void api(`/api/verifications/${session.job_id}/submitted`, {
          method: "POST",
        })
          .then(refreshVerifications)
          .catch((caught) => setError(verificationErrorMessage(caught)));
      });
      verification.on("metamap:exitedSdk", () => {
        void refreshVerifications();
      });
      verification.start();
    } catch (caught) {
      setError(verificationErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  function logOut() {
    localStorage.removeItem("access_token");
    setUser(undefined);
    setVerifications([]);
    setMode("login");
  }

  if (restoringSession) {
    return (
      <main className="session-loading" aria-busy="true" aria-label={t("pleaseWait")}>
        <Brand />
        <span className="session-loading-indicator" aria-hidden="true" />
      </main>
    );
  }

  if (!user) {
    return (
      <main className="auth-page">
        <section className="auth-brand">
          <header className="auth-brand-header">
            <Brand />
          </header>
          <div className="auth-story">
            <span className="eyebrow">{t("identityInfrastructure")}</span>
            <h1>{t("motto")}</h1>
            <p>{t("authDescription")}</p>
          </div>
          <footer><span>{t("privacyByDesignShort")}</span><span>{t("encryptedTransit")}</span><span>{t("auditReady")}</span></footer>
        </section>
        <section className="auth-form">
          <div className="auth-form-shell">
            <div className="auth-form-tools">
              <LocaleSelect locale={locale} onChange={setLocale} />
              <div className="auth-mode-prompt">
              <span>{mode === "register" ? t("alreadyHaveAccount") : t("newToTagIdentity")}</span>
              <button onClick={() => { setMode(mode === "register" ? "login" : "register"); setError(""); }}>
                {mode === "register" ? t("signIn") : t("createAccount")}
              </button>
              </div>
            </div>
            <div className="auth-card">
            <div className="mobile-brand"><Brand /></div>
            <div className="auth-card-topline"><span className="auth-lock">⌾</span><span>{t("secureAccountAccess")}</span></div>
            <span className="eyebrow blue">
              {mode === "register" ? t("createProfile") : t("welcomeBack")}
            </span>
            <h2>
              {mode === "register"
                ? t("registerTitle")
                : t("loginTitle")}
            </h2>
            <p>{mode === "register" ? t("registerDescription") : t("loginDescription")}</p>
            {confirmationEmail ? (
              <div className="confirmation">
                <span className="confirmation-icon">✉</span>
                <div><small>{t("oneMoreStep")}</small><strong>{t("confirmEmail")}</strong>
                  <p>{t("confirmationSent", { email: confirmationEmail })}</p>
                  <button onClick={() => { setConfirmationEmail(""); setMode("login"); }}>{t("returnToSignIn")} →</button>
                </div>
              </div>
            ) : (
              <>
                <form onSubmit={submitAuth}>
                  {mode === "register" && (
                    <div className="auth-field-row">
                      <label>
                        {t("fullName")}
                        <input name="full_name" placeholder={t("fullNamePlaceholder")} autoComplete="name" required />
                      </label>
                      <label>
                        {t("companyName")}
                        <input name="company_name" placeholder={t("companyPlaceholder")} autoComplete="organization" />
                      </label>
                    </div>
                  )}
                  <label>
                    {t("workEmail")}
                    <input name="email" type="email" placeholder={t("emailPlaceholder")} autoComplete="email" required />
                  </label>
                  <label>
                    <span>{t("password")}</span>
                    <input
                      name="password"
                      type="password"
                      placeholder={mode === "register" ? t("newPasswordPlaceholder") : t("currentPasswordPlaceholder")}
                      autoComplete={mode === "register" ? "new-password" : "current-password"}
                      minLength={mode === "register" ? 12 : undefined}
                      aria-describedby={
                        mode === "register" ? "password-requirements" : undefined
                      }
                      required
                    />
                    {mode === "register" && (
                      <small id="password-requirements" className="field-help">
                        {t("passwordMinimum")}
                      </small>
                    )}
                  </label>
                  {error && <div className="error">{error}</div>}
                  <button className="primary" disabled={busy}>
                    {busy
                      ? t("pleaseWait")
                      : mode === "register"
                        ? t("createAccount")
                        : t("signIn")}
                    {!busy && <span aria-hidden="true">→</span>}
                  </button>
                  <small className="legal">{t("legalNotice")}</small>
                </form>
              </>
            )}
            </div>
          </div>
        </section>
      </main>
    );
  }

  const availableTypes = identityTypes.filter((type) =>
    type.countries.includes(country),
  );
  return (
    <main className="app">
      <aside className="app-sidebar">
        <Brand />
        <div className="account-switcher">
          <span>{(user.company_name || user.full_name).charAt(0)}</span>
          <div><small>{t("account")}</small><strong>{user.company_name || user.full_name}</strong></div>
        </div>
        <nav aria-label="Application navigation">
          <button className={activeSection === "overview" ? "active" : ""} onClick={() => navigateTo("overview")} aria-current={activeSection === "overview" ? "page" : undefined}><span>⌂</span>{t("overview")}</button>
          <button className={activeSection === "verify" ? "active" : ""} onClick={() => navigateTo("verify")} aria-current={activeSection === "verify" ? "page" : undefined}><span>＋</span>{t("newVerification")}</button>
          <button className={activeSection === "coverage" ? "active" : ""} onClick={() => navigateTo("coverage")} aria-current={activeSection === "coverage" ? "page" : undefined}><span>◎</span>{t("coverage")}</button>
          <button className={activeSection === "history" ? "active" : ""} onClick={() => navigateTo("history")} aria-current={activeSection === "history" ? "page" : undefined}><span>✓</span>{t("recentVerifications")}</button>
        </nav>
        <button className="logout" onClick={logOut} aria-label={t("signOut")}><span>↗</span><div><strong>{t("signOut")}</strong><small>{t("logout")}</small></div></button>
      </aside>
      <section className="console" id="overview">
        <header className="console-header">
          <div>
            <span className="eyebrow blue">{t("identityOperations")}</span>
            <h1>{t("welcome", { name: user.full_name.split(" ")[0] })}</h1>
            <p>{t("operationsSubtitle")}</p>
          </div>
          <div className="console-tools"><LocaleSelect locale={locale} onChange={setLocale} /><div className="profile"><span>{user.full_name.charAt(0)}</span><div><strong>{user.full_name}</strong><small>{user.email}</small></div></div></div>
        </header>
        <div className="metrics">
          <article><div className="metric-icon blue-icon">✓</div><div><span>{t("totalChecks")}</span><strong>{verifications.filter((item) => item.status === "approved" || item.status === "rejected").length}</strong><small>{t("verifications")}</small></div></article>
          <article><div className="metric-icon green-icon">↗</div><div><span>{t("approved")}</span><strong>{verifications.filter((item) => item.status === "approved").length}</strong><small className="green">{t("approved")}</small></div></article>
          <article><div className="metric-icon amber-icon">◷</div><div><span>{t("inReview")}</span><strong>{verifications.filter((item) => item.status === "pending").length}</strong><small>{t("inReview")}</small></div></article>
          <article><div className="metric-icon navy-icon">◇</div><div><span>{t("markets")}</span><strong>2</strong><small>{t("nigeria")} · {t("ethiopia")}</small></div></article>
        </div>
        <div className="content-grid">
          <section className="verify-card" id="verify">
            <div className="card-heading"><div><span className="eyebrow blue">{t("newVerification")}</span><h2>{t("selectMarket")}</h2><p>{t("operationsSubtitle")}</p></div><span className="secure-badge">● {t("secureCapture")}</span></div>
            <div className="form-section"><span className="section-number">1</span><div><strong>{t("country")}</strong><small>{t("selectMarket")}</small></div></div>
            <div className="country-grid">
              <button className={country === "NG" ? "selected" : ""} onClick={() => { setCountry("NG"); setIdentityType("BVN"); }}><span>NG</span><div><strong>{t("nigeria")}</strong><small>{t("bvn")} · {t("driversLicence")}</small></div><b>✓</b></button>
              <button className={country === "ET" ? "selected" : ""} onClick={() => { setCountry("ET"); setIdentityType("DRIVERS_LICENSE"); }}><span>ET</span><div><strong>{t("ethiopia")}</strong><small>{t("driversLicence")}</small></div><b>✓</b></button>
            </div>
            <div className="form-section"><span className="section-number">2</span><div><strong>{t("selectCheck")}</strong><small>{t("supportedChecksOnly")}</small></div></div>
            <div className="doc-grid">
              {availableTypes.map((type) => (
                <button
                  key={type.id}
                  className={identityType === type.id ? "selected" : ""}
                  onClick={() => setIdentityType(type.id)}
                >
                  <b>{type.id === "BVN" ? "BVN" : "DL"}</b>
                  <span>{t(type.label)}</span><small>{t("secureCapture")}</small><i>{identityType === type.id ? t("selected") : t("select")}</i>
                </button>
              ))}
            </div>
            {error && <div className="error">{error}</div>}
            <div className="verification-action"><div><span>{t("consentRequired")}</span><small>{t("captureDescription")}</small></div><button className="primary" disabled={busy} onClick={startVerification}>{busy ? t("starting") : `${t("startVerification")} →`}</button></div>
          </section>
          <section className="side-panel">
            <div className="coverage-card" id="coverage">
              <span className="eyebrow blue">{t("coverage")}</span><h3>{t("supportedChecks")}</h3>
              <div className="coverage-list">
                <article><span>NG</span><div><strong>{t("nigeria")}</strong><p>{t("bvn")}<br />{t("driversLicence")}</p></div></article>
                <article><span>ET</span><div><strong>{t("ethiopia")}</strong><p>{t("driversLicence")}</p></div></article>
              </div>
              <div className="provider-row"><span>{t("provider")}</span><strong>MetaMap</strong></div>
            </div>
            <div className="privacy-card"><span>⌾</span><div><strong>{t("dataHandling")}</strong><p>{t("dataHandlingDescription")}</p></div></div>
          </section>
        </div>
        <section className="history" id="history">
          <div className="history-heading"><div><span className="eyebrow blue">{t("identityOperations")}</span><h2>{t("recentVerifications")}</h2></div></div>
          {verifications.length === 0 ? <div className="empty-history"><span>✓</span><div><strong>{t("noActivity")}</strong><p>{t("operationsSubtitle")}</p></div></div> : verifications.map((item) => (
              <article key={item.id}>
                <b>{item.identity_type === "BVN" ? "BVN" : "DL"}</b>
                <div>
                  <strong>{item.country_code === "NG" ? t("nigeria") : t("ethiopia")}</strong>
                  <small>{item.provider_job_id}</small>
                </div>
                <span className={`status ${item.status}`}>{item.status === "approved" ? t("approved") : item.status === "rejected" ? t("verificationFailed") : t("inReview")}</span>
                <time>{new Date(item.created_at).toLocaleDateString(locale)}</time>
              </article>
            ))}
        </section>
      </section>
    </main>
  );
}

function Brand() {
  return (
    <a className="brand inverse" href="/">
      <span>t</span>
      <b>tagIdentity</b>
      <em>.io</em>
    </a>
  );
}

function LocaleSelect({ locale, onChange }: { locale: Locale; onChange: (locale: Locale) => void }) {
  return (
    <label className="locale-select">
      <span className="sr-only">Language</span>
      <select value={locale} onChange={(event) => onChange(event.target.value as Locale)} aria-label="Language">
        {locales.map((option) => <option key={option} value={option}>{localeNames[option]}</option>)}
      </select>
    </label>
  );
}
