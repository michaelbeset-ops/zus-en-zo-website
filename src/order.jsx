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


// ---------- Menukaart om aan te klikken ----------
// Gebruikt de bezorgkaart en vergaderpakketten uit menus.jsx. Broodkeuze komt
// uit `breads` van de sectie; "(met X + €1,95)" wordt een vinkje, "(oosterse
// variant €13,95)" een keuze.
const orderPrice = (p) => Number(String(p || "0").replace(",", ".")) || 0;
const orderEuro = (n) => "€ " + n.toFixed(2).replace(".", ",");

function orderOptions(section, item) {
  const breads = !item.noBread && section.breads ? section.breads : null;
  let addon = null, variant = null;
  const m1 = /^\(met (.+?) \+ €([\d,]+)\)$/.exec(item.extra || "");
  const m2 = /^\((.+?) variant €([\d,]+)\)$/.exec(item.extra || "");
  if (m1) addon = { label: "met " + m1[1], price: orderPrice(m1[2]) };
  if (m2) variant = { label: m2[1] + " variant", price: orderPrice(m2[2]) };
  return { breads, addon, variant, any: !!(breads || addon || variant) };
}

function orderMenu() {
  return [
    ...(window.BEZORGKAART || []),
    ...(window.VERGADERPAKKETTEN || []),
  ].map((sec, si) => ({
    ...sec,
    items: sec.items.map((it, ii) => ({ ...it, key: si + "-" + ii, opts: orderOptions(sec, it) })),
  }));
}

function orderLineName(l) {
  const extras = [l.bread && l.bread.toLowerCase(), l.variant && l.variant, l.addon && l.addon].filter(Boolean);
  return l.name + (extras.length ? " (" + extras.join(", ") + ")" : "");
}

function OrderMenuPicker({ cart, setCart }) {
  const menu = React.useMemo(orderMenu, []);
  const [openSec, setOpenSec] = useStateO(0);
  const [openItem, setOpenItem] = useStateO(null);
  const [choice, setChoice] = useStateO({ bread: "", addon: false, variant: false, qty: 1 });

  const add = (sec, it, c) => {
    const o = it.opts;
    const unit = (c.variant && o.variant ? o.variant.price : orderPrice(it.price)) + (c.addon && o.addon ? o.addon.price : 0);
    const line = {
      name: (sec.title.indexOf("Salades") === 0 ? "Salade " : "") + it.name,
      bread: o.breads ? c.bread : "",
      addon: c.addon && o.addon ? o.addon.label : "",
      variant: c.variant && o.variant ? o.variant.label : "",
      unit,
    };
    line.id = [it.key, line.bread, line.addon, line.variant].join("|");
    setCart((prev) => {
      const i = prev.findIndex((x) => x.id === line.id);
      if (i === -1) return [...prev, { ...line, qty: c.qty }];
      return prev.map((x, j) => (j === i ? { ...x, qty: x.qty + c.qty } : x));
    });
    setOpenItem(null);
  };

  const clickItem = (sec, it) => {
    if (!it.opts.any) { add(sec, it, { qty: 1 }); return; }
    setChoice({ bread: it.opts.breads ? it.opts.breads[0] : "", addon: false, variant: false, qty: 1 });
    setOpenItem(openItem === it.key ? null : it.key);
  };

  return (
    <div className="om">
      {menu.map((sec, si) => (
        <div key={si} className={"om-sec" + (openSec === si ? " open" : "")}>
          <button type="button" className="om-sec-head" aria-expanded={openSec === si}
            onClick={() => setOpenSec(openSec === si ? -1 : si)}>
            <span>{sec.title}</span><span className="om-chev" aria-hidden="true">{openSec === si ? "−" : "+"}</span>
          </button>
          {openSec === si && (
            <div className="om-items">
              {sec.intro && <p className="om-intro">{sec.intro}</p>}
              {sec.items.map((it) => (
                <div key={it.key} className={"om-item" + (openItem === it.key ? " open" : "")}>
                  <button type="button" className="om-row" onClick={() => clickItem(sec, it)}
                    aria-expanded={it.opts.any ? openItem === it.key : undefined}>
                    <span className="om-name">{it.name}{it.desc && <small>{it.desc}</small>}</span>
                    <span className="om-price">{orderEuro(orderPrice(it.price))}</span>
                    <span className="om-add" aria-hidden="true">+</span>
                  </button>
                  {openItem === it.key && (
                    <div className="om-opts">
                      {it.opts.breads && (
                        <div className="om-chips" role="radiogroup" aria-label="Brood">
                          {it.opts.breads.map((b) => (
                            <button key={b} type="button" role="radio" aria-checked={choice.bread === b}
                              className={"om-chip" + (choice.bread === b ? " selected" : "")}
                              onClick={() => setChoice({ ...choice, bread: b })}>{b}</button>
                          ))}
                        </div>
                      )}
                      {it.opts.variant && (
                        <label className="om-check">
                          <input type="checkbox" checked={choice.variant} onChange={(e) => setChoice({ ...choice, variant: e.target.checked })} />
                          {it.opts.variant.label} ({orderEuro(it.opts.variant.price)})
                        </label>
                      )}
                      {it.opts.addon && (
                        <label className="om-check">
                          <input type="checkbox" checked={choice.addon} onChange={(e) => setChoice({ ...choice, addon: e.target.checked })} />
                          {it.opts.addon.label} (+ {orderEuro(it.opts.addon.price)})
                        </label>
                      )}
                      <div className="om-opts-foot">
                        <div className="om-qty">
                          <button type="button" aria-label="Minder" onClick={() => setChoice({ ...choice, qty: Math.max(1, choice.qty - 1) })}>−</button>
                          <span aria-live="polite">{choice.qty}</span>
                          <button type="button" aria-label="Meer" onClick={() => setChoice({ ...choice, qty: Math.min(500, choice.qty + 1) })}>+</button>
                        </div>
                        <button type="button" className="btn btn-primary om-confirm" onClick={() => add(sec, it, choice)}>Toevoegen</button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function OrderCart({ cart, setCart }) {
  if (!cart.length) return null;
  const total = cart.reduce((n, l) => n + l.unit * l.qty, 0);
  const change = (id, d) => setCart((prev) => prev.map((l) => (l.id === id ? { ...l, qty: l.qty + d } : l)).filter((l) => l.qty > 0));
  return (
    <div className="om-cart">
      <span className="field-label">Je bestelling</span>
      {cart.map((l) => (
        <div key={l.id} className="om-line">
          <div className="om-qty small">
            <button type="button" aria-label={"Minder " + l.name} onClick={() => change(l.id, -1)}>−</button>
            <span>{l.qty}</span>
            <button type="button" aria-label={"Meer " + l.name} onClick={() => change(l.id, 1)}>+</button>
          </div>
          <span className="om-line-name">{orderLineName(l)}</span>
          <span className="om-price">{orderEuro(l.unit * l.qty)}</span>
        </div>
      ))}
      <div className="om-total"><span>Totaal (indicatie)</span><span>{orderEuro(total)}</span></div>
    </div>
  );
}

function orderCartText(cart) {
  if (!cart.length) return "";
  const total = cart.reduce((n, l) => n + l.unit * l.qty, 0);
  return cart.map((l) => `${l.qty}x ${orderLineName(l)}  ${orderEuro(l.unit * l.qty)}`).join("\n") +
    `\nTotaal (indicatie): ${orderEuro(total)}`;
}

// mode "bezorgen": bedrijven, altijd bezorgd. mode "afhalen": particulieren, altijd afhalen.
function OrderModal({ open, onClose, mode }) {
  const B = window.BRAND;
  const api = window.ReserveApi;
  const [f, setF] = useStateO(ORDER_EMPTY);
  const [touched, setTouched] = useStateO(false);
  const [sending, setSending] = useStateO(false);
  const [error, setError] = useStateO("");
  const [done, setDone] = useStateO(null); // { mailed }
  const [cart, setCart] = useStateO([]);

  useEffectO(() => {
    if (open) { setF(ORDER_EMPTY); setTouched(false); setSending(false); setError(""); setDone(null); setCart([]); }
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

  const itemsText = [orderCartText(cart), f.items.trim() && (cart.length ? "Opmerkingen:\n" : "") + f.items.trim()]
    .filter(Boolean).join("\n\n");
  const errors = {
    company: delivery && !f.company.trim() ? "Vul de naam van het bedrijf in." : "",
    name: !f.name.trim() ? "Vul je naam in." : "",
    email: !ORDER_EMAIL_RE.test(f.email.trim()) ? "Vul een geldig e-mailadres in." : "",
    phone: !orderPhoneOk(f.phone) ? "Vul een geldig telefoonnummer in." : "",
    date: !f.date || f.date < today ? "Kies een datum." : dateMsg,
    address: delivery && !f.address.trim() ? "Vul het afleveradres in." : "",
    items: !cart.length && !f.items.trim() ? "Kies iets van de kaart of schrijf op wat je wilt bestellen."
      : itemsText.length > 3000 ? "Je bestelling is te lang voor het formulier. Mail of bel ons even." : "",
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
      guests: f.guests ? Number(f.guests) : null, items: itemsText, website: f.website,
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
                <span className="field-label">Kies van de kaart</span>
                <p className="sub" style={{ margin: "0 0 10px" }}>Tik op een gerecht om het toe te voegen.</p>
                <OrderMenuPicker cart={cart} setCart={setCart} />
                <OrderCart cart={cart} setCart={setCart} />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="o-items">{cart.length ? "Opmerkingen (niet verplicht)" : "Opmerkingen of iets anders"}</label>
                <textarea id="o-items" className="textarea-input" rows="3" maxLength={1500} value={f.items} onChange={upd("items")}
                  placeholder="Dieetwensen, allergieën of iets wat niet op de kaart staat." {...inv("items")} />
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
