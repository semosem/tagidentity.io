"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { api, ApiRequestError } from "../../lib/api";

type Case = {
  id: string;
  legal_name: string;
  registration_number: string;
  entity_type: string;
  representative_name: string;
  status: string;
  created_at: string;
};

export default function KybPage() {
  const [cases, setCases] = useState<Case[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!localStorage.getItem("access_token")) {
      window.location.replace("/");
      return;
    }
    api("/api/kyb/cases")
      .then(setCases)
      .catch((caught) => {
        if (caught instanceof ApiRequestError && (caught.status === 401 || caught.status === 403)) {
          localStorage.removeItem("access_token");
          window.location.replace("/");
          return;
        }
        setError(caught instanceof Error ? caught.message : "Unable to load KYB cases");
      })
      .finally(() => setLoading(false));
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setError("");
    setSubmitted(false);
    const form = new FormData(formElement);
    try {
      const created = await api("/api/kyb/cases", {
        method: "POST",
        body: JSON.stringify({
          country_code: "NG",
          legal_name: form.get("legal_name"),
          registration_number: form.get("registration_number"),
          entity_type: form.get("entity_type"),
          representative_name: form.get("representative_name"),
          representative_email: form.get("representative_email"),
        }),
      });
      setCases((current) => [created, ...current]);
      setSubmitted(true);
      formElement.reset();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to submit KYB case");
    }
  }

  return (
    <main className="app">
      <aside className="app-sidebar">
        <a className="brand inverse" href="/"><span>t</span><b>tagIdentity</b><em>.io</em></a>
        <nav aria-label="Application navigation">
          <Link href="/#overview"><span>⌂</span>Overview</Link>
          <Link href="/#verify"><span>＋</span>New verification</Link>
          <Link className="active" href="/kyb" aria-current="page"><span>▦</span>Business verification</Link>
          <Link href="/billing"><span>¤</span>Billing &amp; credits</Link>
          <Link href="/#history"><span>✓</span>Recent verifications</Link>
        </nav>
        <a className="logout" href="/" onClick={() => { localStorage.removeItem("access_token"); sessionStorage.removeItem("tagidentity_profile"); }}><span>↗</span><div><strong>Sign out</strong><small>End session</small></div></a>
      </aside>
      <section className="console billing-console">
        <header className="console-header">
          <div><span className="eyebrow blue">Business verification</span><h1>Prepare a Nigerian business case.</h1><p>Save company details for a future CAC-connected review.</p></div>
        </header>
        <section className="billing-card">
          <div className="billing-heading"><div><span className="eyebrow blue">Nigeria · CAC</span><h2>Record a KYB case</h2><p>These details are saved to your TagIdentity account. No CAC lookup is performed yet.</p></div></div>
          {submitted && <div className="billing-notice success">KYB case saved to your account.</div>}
          {error && <div className="error">{error}</div>}
          <form className="kyb-form" onSubmit={submit}>
            <label>Legal business name<input name="legal_name" required maxLength={200} /></label>
            <label>CAC registration number<input name="registration_number" required maxLength={80} /></label>
            <label>Entity type<select name="entity_type" defaultValue="LIMITED_COMPANY"><option value="LIMITED_COMPANY">Limited company</option><option value="BUSINESS_NAME">Business name</option><option value="INCORPORATED_TRUSTEES">Incorporated trustees</option></select></label>
            <label>Authorised representative<input name="representative_name" required maxLength={120} /></label>
            <label>Representative email<input name="representative_email" type="email" required /></label>
            <button className="primary" type="submit">Save KYB case →</button>
          </form>
        </section>
        <section className="history">
          <div className="history-heading"><div><span className="eyebrow blue">Case history</span><h2>Your KYB cases</h2></div></div>
          {loading ? <div className="empty-history"><strong>Loading cases…</strong></div> : cases.length === 0 ? <div className="empty-history"><strong>No KYB cases yet.</strong></div> : cases.map((item) => <article key={item.id}><b>NG</b><div><strong>{item.legal_name}</strong><small>{item.registration_number} · {item.entity_type.replaceAll("_", " ")}</small></div><span className={`status ${item.status}`}>{item.status === "submitted" ? "Recorded" : item.status.replaceAll("_", " ")}</span><time>{new Date(item.created_at).toLocaleDateString()}</time></article>)}
        </section>
      </section>
    </main>
  );
}
