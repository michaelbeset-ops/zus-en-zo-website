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
        lede="Voor bedrijven in Etten-Leur en omgeving bezorgen we lunch, vergaderpakketten en hapjes."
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
              <h3>Een lekkere lunch op kantoor? Wij regelen het!</h3>
              <p>
                Van maandag tot en met vrijdag bezorgen wij verse broodjes, lunchpakketten en hapjes
                bij bedrijven in Etten-Leur en omgeving.
              </p>
              <p>
                Geen tijd om de deur uit te gaan? Geen probleem! Wij zorgen ervoor dat de lunch gewoon
                bij jullie op kantoor wordt bezorgd. Zo kunnen jullie onbezorgd genieten van een
                heerlijke lunch.
              </p>
              <p><strong>Wij bezorgen rond 12.00 uur</strong>, zodat alles klaarstaat voor jullie lunchpauze.</p>
              <p>Ook op het laatste moment nog iets nodig? Bestel op werkdagen tot 11.00 uur voor bezorging op dezelfde dag.</p>
              <ul>
                <li>Vers belegde broodjes, per persoon samengesteld</li>
                <li>Complete vergaderlunches met soep, fruit en broodjes</li>
                <li>Heerlijke hapjes voor vergaderingen en zakelijke bijeenkomsten</li>
                <li>Gratis bezorging vanaf € 35,-</li>
              </ul>
              <p><strong>Maak de lunch op kantoor net even lekkerder!</strong></p>
              <a className="read-link" href={orderMail} onClick={openOrder("bezorgen")}
                 style={{ marginTop: 8, color: "var(--paper)", borderColor: "rgba(255,255,255,0.4)" }}>
                Bestel eenvoudig online <IconArrow />
              </a>
            </div>

            <div className="f-card">
              <span className="f-card-eyebrow">Particulier</span>
              <h3>Liever thuis genieten? Wij maken het voor je klaar!</h3>
              <p>
                Geen zin om zelf in de keuken te staan of wil je iets lekkers op tafel zetten? Bij
                Lunchcafé Zus &amp; Zo kun je eenvoudig bestellen om af te halen.
              </p>
              <p>
                Van heerlijke broodjes en lunchgerechten tot hapjes voor een gezellige borrel of een
                feestje. Wij bereiden jouw bestelling met liefde en zorgen dat alles voor je klaarstaat.
              </p>
              <p>
                <strong>Toch liever thuis laten bezorgen?</strong> Bestel eenvoudig via Hebbes en geniet
                lekker thuis van al het lekkers!
              </p>
              <p>
                Heb je speciale wensen of wil je iets overleggen voor een feestje of borrel? Neem gerust
                contact met ons op via <a href={B.phoneHref} style={{ color: "var(--aubergine)", fontWeight: 600 }}>{B.phone}</a>.
              </p>
              <a className="read-link" href={orderMail} onClick={openOrder("afhalen")} style={{ marginTop: 8 }}>
                Bestel eenvoudig en geniet thuis! <IconArrow />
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
            <div><strong>Bedrijven</strong> bestellen via het <a href={orderMail} onClick={openOrder("bezorgen")}>bestelformulier</a>. We bezorgen maandag t/m vrijdag in Etten-Leur en omgeving rond 12.00 uur, vanaf € 35,- gratis. Voor dezelfde dag bestellen kan tot 11.00 uur.</div>
            <div><strong>Particulieren</strong> bestellen via het <a href={orderMail} onClick={openOrder("afhalen")}>afhaalformulier</a> of bellen <a href={B.phoneHref}>{B.phone}</a>, en halen het zelf op. Voor dezelfde dag kan dat online tot 11.00 uur, daarna even bellen.</div>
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
