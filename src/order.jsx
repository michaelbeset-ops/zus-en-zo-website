/* global window, React, ReactDOM */
// =============================================================
// Bestelformulier voor bedrijven (bezorgpagina). Verstuurt via de Edge
// Function "reservering" (actie "order"): het café krijgt een mail op
// bestellen@, de klant een ontvangstbevestiging.
// =============================================================
const { useState: useStateO, useEffect: useEffectO } = React;

const ORDER_EMPTY = {
  company: "", name: "", email: "", phone: "", date: "", time: "",
  address: "", guests: "", items: "", website: "",
};

// Bezorgen: maandag t/m vrijdag rond 12:00. Op de dag zelf bestellen (bezorgen
// en afhalen) kan online tot 11:00, daarna bellen.
// De Edge Function controleert hetzelfde.
const ORDER_SAME_DAY_UNTIL = "11:00";
const ORDER_SAME_DAY_TEXT = "11.00";
const ORDER_DELIVERY_TIME = "rond 12.00";

const ORDER_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const orderPhoneOk = (v) => {
  const digits = v.replace(/\D/g, "");
  return digits.length >= 9 && digits.length <= 15 && /^[\d\s+()\-./]+$/.test(v.trim());
};

// mode "bezorgen": bedrijven, altijd bezorgd. mode "afhalen": particulieren, altijd afhalen.
function OrderModal({ open, onClose, mode }) {
  const B = window.BRAND;
  const api = window.ReserveApi;
  const [f, setF] = useStateO(ORDER_EMPTY);
  const [touched, setTouched] = useStateO(false);
  const [sending, setSending] = useStateO(false);
  const [error, setError] = useStateO("");
  const [done, setDone] = useStateO(null); // { mailed }

  useEffectO(() => {
    if (open) { setF(ORDER_EMPTY); setTouched(false); setSending(false); setError(""); setDone(null); }
    document.body.classList.toggle("no-scroll", open);
  }, [open]);

  useEffectO(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const delivery = mode !== "afhalen";

  const now = new Date();
  const today = api.localDate(now);
  const nowHHMM = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
  const PHONE = window.BRAND.phone;
  // Meteen tonen (niet pas na versturen): dit wil je weten zodra je de datum kiest.
  const dateMsg = !f.date || f.date < today ? ""
    : delivery && api.isoDow(f.date) >= 6 ? "In het weekend bezorgen we niet. Kies een werkdag."
    : f.date === today && nowHHMM >= ORDER_SAME_DAY_UNTIL
      ? `Voor vandaag kun je online bestellen tot ${ORDER_SAME_DAY_TEXT} uur. Bel ons op ${PHONE}, dan kijken we wat er nog kan.`
      : "";
  const upd = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const errors = {
    company: delivery && !f.company.trim() ? "Vul de naam van het bedrijf in." : "",
    name: !f.name.trim() ? "Vul je naam in." : "",
    email: !ORDER_EMAIL_RE.test(f.email.trim()) ? "Vul een geldig e-mailadres in." : "",
    phone: !orderPhoneOk(f.phone) ? "Vul een geldig telefoonnummer in." : "",
    date: !f.date || f.date < today ? "Kies een datum." : dateMsg,
    address: delivery && !f.address.trim() ? "Vul het afleveradres in." : "",
    items: !f.items.trim() ? "Laat weten wat je wilt bestellen." : "",
  };
  const shown = touched ? errors : (dateMsg ? { date: dateMsg } : {});
  const valid = !Object.values(errors).some(Boolean);
  const err = (k) => shown[k] ? <p className="field-error" id={`o-${k}-err`}>{shown[k]}</p> : null;
  const inv = (k) => ({ "aria-invalid": !!shown[k], "aria-describedby": shown[k] ? `o-${k}-err` : undefined });

  const submit = async () => {
    setTouched(true);
    if (!valid || sending) return;
    setSending(true);
    setError("");
    const r = await api.call("order", {
      company: f.company.trim(), name: f.name.trim(), email: f.email.trim(), phone: f.phone.trim(),
      date: f.date, time: delivery ? "" : f.time.trim(), delivery, address: delivery ? f.address.trim() : "",
      guests: f.guests ? Number(f.guests) : null, items: f.items.trim(), website: f.website,
    });
    setSending(false);
    if (r && r.ok) { setDone({ mailed: r.mailed !== false }); return; }
    setError(api.message((r && r.code) || "fout"));
  };

  // Via een portal in <body>: de pagina zelf zit in een geanimeerde laag,
  // waardoor position: fixed anders niet over het hele scherm valt.
  return ReactDOM.createPortal(
    <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="order-title">
        <div className="modal-head">
          <div className="modal-head-row">
            <h2 id="order-title" className="modal-title">{done ? "Bedankt!" : delivery ? "Bestellen voor bedrijven" : "Bestellen om af te halen"}</h2>
            <button className="modal-close" onClick={onClose} aria-label="Sluiten"><IconClose /></button>
          </div>
        </div>

        <div className="modal-body">
          {done ? (
            <div className="confirmation">
              <div className="mark">✓</div>
              <h3>Je bestelling is binnen.</h3>
              <p>
                {done.mailed
                  ? <React.Fragment>Je krijgt een bevestiging van ontvangst op <strong>{f.email}</strong>. </React.Fragment>
                  : null}
                We nemen zo snel mogelijk contact met je op om de bestelling te bevestigen.
              </p>
              <p style={{ fontSize: 13 }}>
                Vragen of iets wijzigen? Bel <a href={B.phoneHref} style={{ color: "var(--aubergine)" }}>{B.phone}</a>.
              </p>
            </div>
          ) : (
            <React.Fragment>
              <p className="sub">
                {delivery
                  ? `We bezorgen bij bedrijven in Etten-Leur en omgeving, maandag t/m vrijdag ${ORDER_DELIVERY_TIME} uur. Vanaf € 35,- gratis. Voor dezelfde dag bestellen kan tot ${ORDER_SAME_DAY_TEXT} uur.`
                  : `Je haalt je bestelling zelf op bij Lunchcafé Zus & Zo. Voor dezelfde dag kan dat online tot ${ORDER_SAME_DAY_TEXT} uur, daarna even bellen.`}
                {" "}Kijk voor de mogelijkheden op de kaart op deze pagina. We nemen contact met je op om de bestelling te bevestigen.
              </p>
              {error && <div className="callout callout-error" role="alert" style={{ marginTop: 0, marginBottom: 16 }}>{error}</div>}

              {delivery && (
                <div className="field">
                  <label className="field-label" htmlFor="o-company">Bedrijf</label>
                  <input id="o-company" className="text-input" value={f.company} onChange={upd("company")} autoComplete="organization" maxLength={100} {...inv("company")} />
                  {err("company")}
                </div>
              )}
              <div className="field-row">
                <div className="field">
                  <label className="field-label" htmlFor="o-name">Naam</label>
                  <input id="o-name" className="text-input" value={f.name} onChange={upd("name")} autoComplete="name" maxLength={100} {...inv("name")} />
                  {err("name")}
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="o-phone">Telefoon</label>
                  <input id="o-phone" className="text-input" type="tel" value={f.phone} onChange={upd("phone")} autoComplete="tel" maxLength={40} {...inv("phone")} />
                  {err("phone")}
                </div>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="o-email">E-mail</label>
                <input id="o-email" className="text-input" type="email" value={f.email} onChange={upd("email")} autoComplete="email" maxLength={254} {...inv("email")} />
                {err("email")}
              </div>

              <div className="field-row">
                <div className="field">
                  <label className="field-label" htmlFor="o-date">{delivery ? "Bezorgdatum" : "Afhaaldatum"}</label>
                  <input id="o-date" className="date-input" type="date" min={today} value={f.date} onChange={upd("date")} {...inv("date")} />
                  {err("date")}
                </div>
                {!delivery && (
                  <div className="field">
                    <label className="field-label" htmlFor="o-time">Afhaaltijd (niet verplicht)</label>
                    <input id="o-time" className="text-input" value={f.time} onChange={upd("time")} maxLength={40} placeholder="Bijv. 12:00" />
                  </div>
                )}
              </div>
              {delivery && (
                <div className="field">
                  <label className="field-label" htmlFor="o-address">Afleveradres</label>
                  <textarea id="o-address" className="textarea-input" rows="2" maxLength={300} value={f.address} onChange={upd("address")} autoComplete="street-address" placeholder="Straat, huisnummer, plaats" {...inv("address")} />
                  {err("address")}
                </div>
              )}

              <div className="field">
                <label className="field-label" htmlFor="o-guests">Aantal personen (niet verplicht)</label>
                <input id="o-guests" className="text-input" type="number" min="1" max="1000" value={f.guests} onChange={upd("guests")} style={{ maxWidth: 160 }} />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="o-items">Bestelling</label>
                <textarea id="o-items" className="textarea-input" rows="5" maxLength={3000} value={f.items} onChange={upd("items")}
                  placeholder={delivery
                    ? "Bijv. 12 belegde broodjes, 1 vergaderpakket, 2 kannen verse jus. Dieetwensen of allergieën ook graag hier."
                    : "Bijv. 2 broodjes gezond, 1 salade geitenkaas. Dieetwensen of allergieën ook graag hier."} {...inv("items")} />
                {err("items")}
              </div>

              <div className="hp-field" aria-hidden="true">
                <label htmlFor="o-website">Website</label>
                <input id="o-website" tabIndex={-1} autoComplete="off" value={f.website} onChange={upd("website")} />
              </div>
              <p className="form-note">
                We gebruiken je gegevens alleen voor deze bestelling. Lees meer in ons{" "}
                <a href="#privacybeleid" target="_blank" rel="noopener">privacybeleid</a>.
              </p>
            </React.Fragment>
          )}
        </div>

        <div className="modal-foot" style={done ? { justifyContent: "flex-end" } : undefined}>
          {done ? (
            <button className="btn btn-primary" onClick={onClose}>Sluiten</button>
          ) : (
            <React.Fragment>
              <button className="btn-ghost btn" style={{ borderColor: "transparent" }} onClick={onClose} disabled={sending}>Annuleren</button>
              <button className="btn btn-primary" onClick={submit} disabled={sending || (touched && !valid)}>
                {sending ? "Versturen…" : "Bestelling versturen"}
              </button>
            </React.Fragment>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

Object.assign(window, { OrderModal });
