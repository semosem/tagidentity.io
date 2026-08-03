"use client";

import { FormEvent, useEffect, useState } from "react";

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
  { id: "BVN", label: "Bank Verification Number", countries: ["NG"] },
  { id: "DRIVERS_LICENSE", label: "Driver’s Licence", countries: ["NG", "ET"] },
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
  const [mode, setMode] = useState<"register" | "login">("register");
  const [user, setUser] = useState<User>();
  const [verifications, setVerifications] = useState<Verification[]>([]);
  const [country, setCountry] = useState<"NG" | "ET">("NG");
  const [identityType, setIdentityType] = useState("BVN");
  const [confirmationEmail, setConfirmationEmail] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!localStorage.getItem("access_token")) return;
    Promise.all([api("/api/me"), api("/api/verifications")])
      .then(([profile, history]) => {
        setUser(profile);
        setVerifications(history);
      })
      .catch(() => localStorage.removeItem("access_token"));
  }, []);

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const password = String(form.get("password") ?? "");
      if (mode === "register" && password.length < 12) {
        throw new Error("Password must be at least 12 characters.");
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
      setError(caught instanceof Error ? caught.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }

  async function startVerification() {
    setBusy(true);
    setError("");
    try {
      if (!window.MetamapVerification)
        throw new Error("Identity capture is still loading");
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
        }).then(async () => setVerifications(await api("/api/verifications")));
      });
      verification.on("metamap:userFinishedSdk", () => {
        void api("/api/verifications").then(setVerifications);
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

  if (!user) {
    return (
      <main className="auth-page">
        <section className="auth-brand">
          <header className="auth-brand-header">
            <Brand />
          </header>
          <div className="auth-story">
            <span className="eyebrow">IDENTITY INFRASTRUCTURE FOR AFRICA</span>
            <h1>Built for Africa,<br />trusted everywhere.</h1>
            <p>
              Secure identity verification designed around African markets,
              local documents, and global standards.
            </p>
          </div>
          <footer><span>Privacy by design</span><span>Encrypted in transit</span><span>Audit ready</span></footer>
        </section>
        <section className="auth-form">
          <div className="auth-form-shell">
            <div className="auth-mode-prompt">
              <span>{mode === "register" ? "Already have an account?" : "New to tagIdentity?"}</span>
              <button onClick={() => { setMode(mode === "register" ? "login" : "register"); setError(""); }}>
                {mode === "register" ? "Sign in" : "Create account"}
              </button>
            </div>
            <div className="auth-card">
            <div className="mobile-brand"><Brand /></div>
            <div className="auth-card-topline"><span className="auth-lock">⌾</span><span>Secure account access</span></div>
            <span className="eyebrow blue">
              {mode === "register" ? "CREATE YOUR ACCOUNT" : "WELCOME BACK"}
            </span>
            <h2>
              {mode === "register"
                ? "Build trust into every check."
                : "Good to see you again."}
            </h2>
            <p>{mode === "register" ? "Set up your organisation to start running secure identity checks." : "Sign in to continue to your identity operations console."}</p>
            {confirmationEmail ? (
              <div className="confirmation">
                <span className="confirmation-icon">✉</span>
                <div><small>ONE MORE STEP</small><strong>Check your inbox</strong>
                  <p>We sent a secure confirmation link to <b>{confirmationEmail}</b>.</p>
                  <button onClick={() => { setConfirmationEmail(""); setMode("login"); }}>Return to sign in →</button>
                </div>
              </div>
            ) : (
              <>
                <form onSubmit={submitAuth}>
                  {mode === "register" && (
                    <div className="auth-field-row">
                      <label>
                        Full name
                        <input name="full_name" placeholder="Amina Okafor" autoComplete="name" required />
                      </label>
                      <label>
                        Company name
                        <input name="company_name" placeholder="Your organisation" autoComplete="organization" />
                      </label>
                    </div>
                  )}
                  <label>
                    Work email
                    <input name="email" type="email" placeholder="you@company.com" autoComplete="email" required />
                  </label>
                  <label>
                    <span>Password</span>
                    <input
                      name="password"
                      type="password"
                      placeholder={mode === "register" ? "Create a secure password" : "Enter your password"}
                      autoComplete={mode === "register" ? "new-password" : "current-password"}
                      minLength={mode === "register" ? 12 : undefined}
                      aria-describedby={
                        mode === "register" ? "password-requirements" : undefined
                      }
                      required
                    />
                    {mode === "register" && (
                      <small id="password-requirements" className="field-help">
                        Use at least 12 characters.
                      </small>
                    )}
                  </label>
                  {error && <div className="error">{error}</div>}
                  <button className="primary" disabled={busy}>
                    {busy
                      ? "Please wait…"
                      : mode === "register"
                        ? "Create account"
                        : "Sign in"}
                    {!busy && <span aria-hidden="true">→</span>}
                  </button>
                  <small className="legal">By continuing, you agree to our terms and acknowledge our privacy policy.</small>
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
          <div><small>ACCOUNT</small><strong>{user.company_name || user.full_name}</strong></div>
          <b>⌄</b>
        </div>
        <nav aria-label="Application navigation">
          <button className="active"><span>⌂</span>Overview</button>
          <button><span>✓</span>Verifications</button>
          <button><span>◎</span>Coverage</button>
          <button><span>⚙</span>Settings</button>
        </nav>
        <div className="sidebar-status">
          <span className="status-light" />
          <div><strong>Systems operational</strong><small>Secure connection active</small></div>
        </div>
        <button className="logout" onClick={logOut} aria-label="Sign out of tagIdentity"><span>↗</span><div><strong>Sign out</strong><small>End this secure session</small></div></button>
      </aside>
      <section className="console">
        <header className="console-header">
          <div>
            <span className="eyebrow blue">IDENTITY OPERATIONS</span>
            <h1>Good day, {user.full_name.split(" ")[0]}.</h1>
            <p>Monitor identity checks and start a consent-based verification.</p>
          </div>
          <div className="profile"><span>{user.full_name.charAt(0)}</span><div><strong>{user.full_name}</strong><small>{user.email}</small></div></div>
        </header>
        <div className="metrics">
          <article><div className="metric-icon blue-icon">✓</div><div><span>TOTAL CHECKS</span><strong>{verifications.length}</strong><small>All verification requests</small></div></article>
          <article><div className="metric-icon green-icon">↗</div><div><span>APPROVED</span><strong>{verifications.filter((item) => item.status === "approved").length}</strong><small className="green">Verified identities</small></div></article>
          <article><div className="metric-icon amber-icon">◷</div><div><span>IN REVIEW</span><strong>{verifications.filter((item) => item.status === "pending").length}</strong><small>Awaiting an outcome</small></div></article>
          <article><div className="metric-icon navy-icon">◇</div><div><span>MARKETS</span><strong>2</strong><small>Nigeria · Ethiopia</small></div></article>
        </div>
        <div className="content-grid">
          <section className="verify-card">
            <div className="card-heading"><div><span className="eyebrow blue">NEW VERIFICATION</span><h2>Start an identity check</h2><p>Choose the person’s market and the identity signal you need.</p></div><span className="secure-badge">● SECURE</span></div>
            <div className="form-section"><span className="section-number">1</span><div><strong>Select market</strong><small>Available checks change by country.</small></div></div>
            <div className="country-grid">
              <button className={country === "NG" ? "selected" : ""} onClick={() => { setCountry("NG"); setIdentityType("BVN"); }}><span>NG</span><div><strong>Nigeria</strong><small>BVN · Driver’s licence</small></div><b>✓</b></button>
              <button className={country === "ET" ? "selected" : ""} onClick={() => { setCountry("ET"); setIdentityType("DRIVERS_LICENSE"); }}><span>ET</span><div><strong>Ethiopia</strong><small>Document verification</small></div><b>✓</b></button>
            </div>
            <div className="form-section"><span className="section-number">2</span><div><strong>Select check</strong><small>Only supported checks can be selected.</small></div></div>
            <div className="doc-grid">
              {availableTypes.map((type) => (
                <button
                  key={type.id}
                  className={identityType === type.id ? "selected" : ""}
                  onClick={() => setIdentityType(type.id)}
                >
                  <b>{type.id === "BVN" ? "BVN" : "DL"}</b>
                  <span>{type.label}</span><small>{type.id === "BVN" ? "Government identity lookup" : "Document authenticity check"}</small><i>{identityType === type.id ? "Selected" : "Select"}</i>
                </button>
              ))}
            </div>
            {error && <div className="error">{error}</div>}
            <div className="verification-action"><div><span>CONSENT REQUIRED</span><small>The customer completes capture directly with the verification service.</small></div><button className="primary" disabled={busy} onClick={startVerification}>{busy ? "Starting…" : "Continue to secure capture →"}</button></div>
          </section>
          <section className="side-panel">
            <div className="readiness-card">
              <span className="eyebrow blue">VERIFICATION READINESS</span><h3>What happens next</h3>
              <ol><li className="done"><span>1</span><div><strong>Account confirmed</strong><small>Your email boundary is active.</small></div></li><li className={country ? "done" : ""}><span>2</span><div><strong>Market selected</strong><small>{country === "NG" ? "Nigeria" : "Ethiopia"} capability rules apply.</small></div></li><li><span>3</span><div><strong>Consent and capture</strong><small>The customer provides identity evidence securely.</small></div></li><li><span>4</span><div><strong>Outcome recorded</strong><small>Status and provider reference enter the audit trail.</small></div></li></ol>
            </div>
            <div className="privacy-card"><span>⌾</span><div><strong>Privacy by design</strong><p>Raw identity numbers, document images, and biometric evidence are not stored in the application database.</p></div></div>
          </section>
        </div>
        <section className="history">
          <div className="history-heading"><div><span className="eyebrow blue">ACTIVITY</span><h2>Recent verifications</h2></div><button>View all →</button></div>
          {verifications.length === 0 ? <div className="empty-history"><span>✓</span><div><strong>No verification activity yet</strong><p>Completed and pending checks will appear here with their audit references.</p></div></div> : verifications.map((item) => (
              <article key={item.id}>
                <b>{item.identity_type === "BVN" ? "BVN" : "DL"}</b>
                <div>
                  <strong>{item.country_code === "NG" ? "Nigeria" : "Ethiopia"}</strong>
                  <small>{item.provider_job_id}</small>
                </div>
                <span className={`status ${item.status}`}>{item.status}</span>
                <time>{new Date(item.created_at).toLocaleDateString()}</time>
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
