/* global window, React */
// =============================================================
// Chrome: Nav (desktop + mobile drawer) and Footer
// =============================================================
const { useState, useEffect } = React;

function IconMenu() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.4">
      <line x1="2" y1="5" x2="16" y2="5" />
      <line x1="2" y1="9" x2="16" y2="9" />
      <line x1="2" y1="13" x2="16" y2="13" />
    </svg>
  );
}
function IconClose() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.4">
      <line x1="3" y1="3" x2="15" y2="15" />
      <line x1="15" y1="3" x2="3" y2="15" />
    </svg>
  );
}
function IconArrow() {
  return (
    <svg className="arr" width="14" height="10" viewBox="0 0 14 10" fill="none" stroke="currentColor" strokeWidth="1.4">
      <line x1="0" y1="5" x2="12" y2="5" />
      <polyline points="8,1 12,5 8,9" />
    </svg>
  );
}

function Logo({ onClick }) {
  return (
    <a className="logo" href="#home" onClick={(e) => { e.preventDefault(); onClick && onClick("home"); }} aria-label="Lunchcafé Zus & Zo, naar home">
      <img className="logo-light" src="assets/logo-light.png" alt="Lunchcafé Zus & Zo" />
      <img className="logo-dark" src="assets/logo-transparent.png" alt="Lunchcafé Zus & Zo" />
    </a>
  );
}

// Subpagina's krijgen een fotostrook met een paarse kaart erover; alleen de
// homepage heeft de grote foto over het hele scherm.
// Foto's per pagina: een lijst = drie naast elkaar, een los pad = één brede foto.
// ?foto=1, 2 of 3 in de adresbalk toont een andere optie, om te vergelijken.
const HERO_S = "assets/Schermafbeelding 2026-05-22 ";
const HERO_PHOTO_OPTIONS = {
  "assets/gastvrouw-tray.png": [
    ["assets/gastvrouw-tray.png", HERO_S + "162842.png", HERO_S + "162823.png"],
    "assets/interieur-hd.jpg",
    [HERO_S + "162801.png", "assets/gastvrouw-tray.png", "assets/terras-proost.png"],
  ],
  [HERO_S + "162856.png"]: [
    [HERO_S + "162856.png", "assets/terras-proost.png", HERO_S + "162801.png"],
    "assets/terras-proost.png",
    [HERO_S + "162801.png", HERO_S + "162856.png", HERO_S + "162905.png"],
  ],
  [HERO_S + "162916.png"]: [
    [HERO_S + "162916.png", HERO_S + "162823.png", "assets/gastvrouw-tray.png"],
    HERO_S + "162916.png",
    [HERO_S + "162842.png", HERO_S + "162916.png", HERO_S + "162823.png"],
  ],
  "assets/Gemini_Generated_Image_eij9mzeij9mzeij9.png": [
    "assets/Gemini_Generated_Image_eij9mzeij9mzeij9.png",
    ["assets/Gemini_Generated_Image_eij9mzeij9mzeij9.png", "assets/feest-dansvloer.png", "assets/interieur-hd.jpg"],
    "assets/interieur-hd.jpg",
  ],
  [HERO_S + "162842.png"]: [
    [HERO_S + "162823.png", HERO_S + "162842.png", HERO_S + "162916.png"],
    "assets/interieur-hd.jpg",
    "assets/terras-proost.png",
  ],
};
// Gekozen optie per pagina (1 = eerste uit de lijst hierboven).
const HERO_PHOTO_CHOICE = { [HERO_S + "162856.png"]: 2 };
function heroPhoto(image) {
  const opts = HERO_PHOTO_OPTIONS[image];
  if (!opts) return image;
  let n = HERO_PHOTO_CHOICE[image] || 1;
  try {
    const q = Number(new URLSearchParams(window.location.search).get("foto"));
    if (q >= 1 && q <= opts.length) n = q;
  } catch (e) { /* oude browser */ }
  return opts[n - 1];
}

function Nav({ page, go, openReserve }) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    document.body.classList.toggle("no-scroll", open);
    if (!open) return;
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 64);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <React.Fragment>
      <header className={"nav" + (scrolled ? " scrolled" : "")}>
        <div className="nav-inner">
          <Logo onClick={(p) => { setOpen(false); go(p); }} />
          <nav className="nav-links" aria-label="Hoofdmenu">
            {window.NAV_PAGES.map((p) => (
              <a
                key={p.id}
                href={`#${p.id}`}
                className={"nav-link" + (page === p.id ? " active" : "")}
                onClick={(e) => { e.preventDefault(); go(p.id); }}
              >
                {p.label}
              </a>
            ))}
          </nav>
          <button
            className="menu-toggle"
            aria-label="Menu"
            onClick={() => setOpen(true)}
          >
            <IconMenu />
          </button>
        </div>
      </header>

      <aside className={"drawer" + (open ? " open" : "")} aria-hidden={!open} aria-label="Menu">
        <div className="drawer-top">
          <Logo onClick={(p) => { setOpen(false); go(p); }} />
          <button className="menu-toggle" onClick={() => setOpen(false)} aria-label="Sluit menu" tabIndex={open ? 0 : -1}>
            <IconClose />
          </button>
        </div>
        <nav className="drawer-nav" aria-label="Menu">
          {window.NAV_PAGES.map((p, i) => (
            <a
              key={p.id}
              href={`#${p.id}`}
              style={{ "--i": i }}
              tabIndex={open ? 0 : -1}
              aria-current={page === p.id ? "page" : undefined}
              className={"drawer-link" + (page === p.id ? " active" : "")}
              onClick={(e) => { e.preventDefault(); setOpen(false); go(p.id); }}
            >
              <span>{p.label}</span>
              <IconArrow />
            </a>
          ))}
        </nav>
        <div className="drawer-bottom" style={{ "--i": window.NAV_PAGES.length }}>
          <button
            className="drawer-cta"
            tabIndex={open ? 0 : -1}
            onClick={() => { setOpen(false); openReserve(); }}
          >
            Reserveer een tafel <IconArrow />
          </button>
          <div className="drawer-quick">
            <a href={window.BRAND.phoneHref} tabIndex={open ? 0 : -1}>Bel {window.BRAND.phone}</a>
            <a href={"https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent("Lunchcafé Zus & Zo, " + window.BRAND.address + ", " + window.BRAND.postcode)} target="_blank" rel="noopener" tabIndex={open ? 0 : -1}>Route</a>
          </div>
          <div className="drawer-foot">{window.BRAND.address} · {window.BRAND.postcode}</div>
        </div>
      </aside>
    </React.Fragment>
  );
}

function Footer({ go, openReserve }) {
  const B = window.BRAND;
  return (
    <footer className="footer">
      <div className="container">
        <div>
          <a href="#home" onClick={(e) => { e.preventDefault(); go("home"); }} aria-label="Naar home">
            <img src="assets/logo-light.png" alt="Lunchcafé Zus & Zo" style={{ height: 56, width: "auto", marginBottom: 16, display: "block" }} />
          </a>
          <button
            className="nav-cta"
            style={{ marginTop: 20, background: "transparent", border: "1px solid rgba(255,255,255,0.35)" }}
            onClick={openReserve}
          >
            Reserveer een tafel <IconArrow />
          </button>
        </div>
        <div>
          <h4>Adres</h4>
          <p>{B.address}<br/>{B.postcode}<br/>Etten-Leur</p>
        </div>
        <div>
          <h4>Contact</h4>
          <p>
            <a href={B.phoneHref}>{B.phone}</a><br/>
            <a href={`mailto:${B.email}`}>{B.email}</a>
          </p>
          <h4 style={{ marginTop: 20 }}>Volg ons</h4>
          <p>
            <a href={B.instagramUrl}>Instagram</a> &nbsp;·&nbsp;
            <a href={B.facebookUrl}>Facebook</a>
          </p>
        </div>
        <div>
          <h4>Snel naar</h4>
          <ul>
            {window.NAV_PAGES.map((p) => (
              <li key={p.id}>
                <a href={`#${p.id}`} onClick={(e) => { e.preventDefault(); go(p.id); }}>{p.label}</a>
              </li>
            ))}
            <li style={{ marginTop: 12 }}>
              <a href="#cookiebeleid" onClick={(e) => { e.preventDefault(); go("cookiebeleid"); }}>Cookiebeleid</a>
            </li>
            <li>
              <a href="#privacybeleid" onClick={(e) => { e.preventDefault(); go("privacybeleid"); }}>Privacybeleid</a>
            </li>
            <li>
              <button
                type="button"
                className="footer-linklike"
                onClick={() => {
                  try { window.localStorage.removeItem("zusenzo.cookieconsent.v1"); } catch (e) {}
                  window.location.reload();
                }}
              >
                Cookie-instellingen
              </button>
            </li>
          </ul>
        </div>
      </div>
      <div className="container footer-bottom">
        <span>© {new Date().getFullYear()} · Lunchcafé Zus &amp; Zo</span>
        <span>Gemaakt met liefde in Etten-Leur</span>
        <span>Website door <a className="footer-credit" href="https://www.sitefront.nl" target="_blank" rel="noopener">Sitefront</a> x <a className="footer-credit" href="https://nextupsolutions.nl/" target="_blank" rel="noopener">NextUp</a></span>
      </div>
    </footer>
  );
}

// Verschijnt pas als de bezoeker voorbij de hero is gescrold, zodat hij de
// knoppen in de hero niet bedekt.
function FloatingReserve({ onClick }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > window.innerHeight * 0.6);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <button className={"fab" + (show ? " fab-show" : "")} onClick={onClick} aria-label="Reserveer hier" tabIndex={show ? 0 : -1}>
      Reserveer hier
    </button>
  );
}

// ---------------------------------------------------------------
// Shared PageHero, full-bleed, full-viewport
//
// Props:
//   image      , src for hero photo (optional)
//   alt        , alt text
//   tint       , overlay tint: "" | "evening" | "tea" | "warm"
//   placeholder, boolean; if true (no image), shows a tinted gradient placeholder
//   eyebrow    , top-left mono label, like "Lunch"
//   number     , small "№ 02"
//   titleNode  , React node for the h1 content (can include spans)
//   lede       , short paragraph in the right column
//   tag        , bottom-right caption (e.g. "PLACEHOLDER, etagère shot")
//   children   , extra content in the aside column (CTAs)
// ---------------------------------------------------------------
function PageHero({ image, alt, tint, placeholder, eyebrow, number, titleNode, lede, tag, children, full, srcSet }) {
  const tintClass = tint ? ` tint-${tint}` : "";
  if (!full && image && !placeholder) {
    const photos = heroPhoto(image);
    return (
      <section className="sub-hero sub-hero-card">
        <div className={"sub-hero-card-photo" + (Array.isArray(photos) ? " is-trio" : "")}>
          {(Array.isArray(photos) ? photos : [photos]).map((src, i) => <img key={src + i} src={src} alt={i === 0 ? alt || "" : ""} />)}
        </div>
        <div className="container">
          <div className="sub-hero-card-box">
            <div className="sub-hero-text">
              <h1>{titleNode}</h1>
              {lede && <p className="sub-hero-lede">{lede}</p>}
              {children && <div className="sub-hero-actions">{children}</div>}
            </div>
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className={"page-hero" + tintClass + (full ? "" : " page-hero-compact")}>
      {image && !placeholder && (
        <img className="page-hero-img" src={image} srcSet={srcSet} sizes={srcSet ? "100vw" : undefined} alt={alt || ""} fetchpriority={full ? "high" : undefined} />
      )}
      {placeholder && (
        <div className={"page-hero-placeholder" + tintClass} aria-hidden="true"></div>
      )}
      <div className="page-hero-overlay" aria-hidden="true"></div>

      <div className="page-hero-content">
        <div>
          {(number || eyebrow) && (
            <div className="page-hero-eyebrow">
              
              {eyebrow && <span>{eyebrow}</span>}
            </div>
          )}
          <h1>{titleNode}</h1>
        </div>
        {(lede || children) && (
          <div className="page-hero-aside">
            {lede && <p className="page-hero-lede">{lede}</p>}
            {children}
          </div>
        )}
      </div>

      {/* hero tag removed per user request */}

    </section>
  );
}

Object.assign(window, { Nav, Footer, FloatingReserve, IconArrow, IconClose, IconMenu, PageHero });
