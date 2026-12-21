/* global window, React */
// =============================================================
// BEZORGINGEN page: bedrijfsbezorging + afhaal-/bezorgkaart
// =============================================================

function scrollToId(id) {
  const el = document.getElementById(id);
  if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 90, behavior: "smooth" });
}

function PageBezorging() {
  const B = window.BRAND;
  const orderMail = `mailto:${B.emailOrder}?subject=Bestelling`;
  // null, "bezorgen" (bedrijven) of "afhalen" (particulieren)
  const [orderMode, setOrderMode] = React.useState(null);
  const closeOrder = React.useCallback(() => setOrderMode(null), []);
  const openOrder = (mode) => (e) => { e.preventDefault(); setOrderMode(mode); };
  return (
    <main className="menu-page">
      <window.PageHero
        image="assets/Schermafbeelding 2026-05-22 162916.png"
        alt="Het team van Zus & Zo met de bezorgfiets"
        titleNode={
          <React.Fragment>
            Zus &amp; Zo<br/>
            <span className="it">op de werkvloer.</span>
          </React.Fragment>
        }
        lede="Voor bedrijven in Etten-Leur bezorgen we lunch, vergaderpakketten en hapjes."
      >
        <div className="page-hero-cta-row">
          <a className="nav-cta" href="#afhaalkaart" onClick={(e) => { e.preventDefault(); scrollToId("afhaalkaart"); }} style={{ padding: "14px 22px", fontSize: 14 }}>
            Bekijk de bezorgkaart <IconArrow />
          </a>
        </div>
        <div className="pickup-badge">
          <strong>Particulier bestellen?</strong>
          <span>Bezorgen doen we alleen bij bedrijven. Bestel via het afhaalformulier of bel ons, dan maken we het klaar en haal je het zelf op.</span>
          <a href={B.phoneHref} className="pickup-badge-phone">{B.phone}</a>
          <a href="#afhaalkaart" className="pickup-badge-link" onClick={(e) => { e.preventDefault(); scrollToId("afhaalkaart"); }}>
            Bekijk de afhaalkaart <IconArrow />
          </a>
        </div>
      </window.PageHero>

      <section className="feesten">
        <div className="container">
          <div className="feesten-cards">
            <div className="f-card dark">
              <span className="f-card-eyebrow">Bedrijfsbezorging</span>
              <h3>Voor bedrijven in Etten-Leur.</h3>
              <p>
                Van maandag t/m zaterdag fietsen we lunch, vergaderpakketten en hapjes naar jullie
                kantoor. Rond 12:00 staan we voor de deur, precies op tijd voor de lunchpauze. Hoe laat
                precies hangt af van de route, want we brengen meer bedrijven een lekkere lunch.
              </p>
              <p>
                Pas om half elf door dat de vergadering uitloopt? Geen probleem: voor bezorging op
                dezelfde dag kun je tot 11:00 bestellen.
              </p>
              <ul>
                <li>Belegde broodjes per persoon</li>
                <li>Vergaderpakketten met soep, fruit en broodjes</li>
                <li>Vanaf € 35,- bezorgen we gratis</li>
              </ul>
              <a className="read-link" href={orderMail} onClick={openOrder("bezorgen")}
                 style={{ marginTop: 8, color: "var(--paper)", borderColor: "rgba(255,255,255,0.4)" }}>
                Bestellen <IconArrow />
              </a>
            </div>

            <div className="f-card">
              <span className="f-card-eyebrow">Particulier</span>
              <h3>Zelf afhalen.</h3>
              <p>
                Bezorgen doen we alleen bij bedrijven. Ben je particulier? Dan maken we je bestelling
                met liefde klaar en haal je hem zelf op bij ons in het café, {B.address} in Etten-Leur.
              </p>
              <p>
                Liever even overleggen, bijvoorbeeld voor een borrel of feestje? Bel
                {" "}<a href={B.phoneHref} style={{ color: "var(--aubergine)", fontWeight: 600 }}>{B.phone}</a>.
              </p>
              <a className="read-link" href={orderMail} onClick={openOrder("afhalen")} style={{ marginTop: 8 }}>
                Bestellen om af te halen <IconArrow />
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="menu-section" id="afhaalkaart">
        <div className="container">
          <div className="menu-section-head">
            <div>
              <h2>Afhaal- en bezorgkaart</h2>
            </div>
            <p>Geen zin in een compleet pakket? Bekijk onze afhaalkaart en kies jouw favoriete gerecht!</p>
          </div>

          <div className="order-info">
            <div><strong>Bedrijven</strong> bestellen via het <a href={orderMail} onClick={openOrder("bezorgen")}>bestelformulier</a>. We bezorgen in Etten-Leur rond 12:00, afhankelijk van de route, vanaf € 35,- gratis. Voor dezelfde dag bestellen kan tot 11:00.</div>
            <div><strong>Particulieren</strong> bestellen via het <a href={orderMail} onClick={openOrder("afhalen")}>afhaalformulier</a> of bellen <a href={B.phoneHref}>{B.phone}</a>, en halen het zelf op.</div>
            <div>Voor plastic verpakkingsmateriaal rekenen we een verplichte toeslag.</div>
          </div>

          <window.MenuCards
            cards={[
              { id: "afhaal", title: "Lunchgerechten", sub: "Broodjes, salades, sandwiches en warme lunch", sections: window.BEZORGKAART },
              { id: "vergader", title: "Vergaderpakketten en schalen", sub: "Pakketten, broodjes op schaal, drinken en high tea to go", sections: window.VERGADERPAKKETTEN },
            ]}
          />
          <p className="allergy-note">
            Ook een compleet verzorgde lunch of borrel op maat is mogelijk, neem gerust contact met ons op.
            Prijzen onder voorbehoud van typfouten; de prijs in de kassa is leidend.
          </p>
        </div>
      </section>
      <window.OrderModal open={!!orderMode} mode={orderMode || "bezorgen"} onClose={closeOrder} />
    </main>
  );
}

Object.assign(window, { PageBezorging });
