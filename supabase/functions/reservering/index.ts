// Supabase Edge Function: reservering
//
// Alles wat met een reservering gebeurt loopt hierlangs, zodat de database
// nooit rechtstreeks door bezoekers beschreven wordt en elke mail hoort bij
// een echte wijziging in de database.
//
// Acties (POST, JSON-body met "action"):
//   create        bezoeker   reservering aanmaken, mail naar gast + café
//   cancel-info   bezoeker   gegevens voor de annuleerpagina (id uit de mail)
//   cancel        bezoeker   annuleren via de link in de mail
//   unsubscribe   bezoeker   afmelden voor nieuws via de link in de mail
//   reviews       bezoeker   Google-score en reviews (12 uur bewaard)
//   order         bezoeker   bestelling van een bedrijf, mail naar bestellen@ + bevestiging
//   confirm       personeel  bevestigen, mail naar gast
//   staff-cancel  personeel  annuleren door het café, mail naar gast (optioneel)
//   staff-save    personeel  reservering invoeren of wijzigen, mail optioneel
//   team-list     personeel  wie heeft toegang tot het beheer
//   team-add      personeel  collega toegang geven (maakt inlogaccount)
//   team-remove   personeel  toegang intrekken
//
// Secrets (Supabase, Edge Functions, Secrets; zet installeer/installeer.mjs):
//   BREVO_API_KEY of RESEND_API_KEY voor mail; MAIL_PROVIDER (brevo|resend) kiest
//                     welke als ze er allebei staan
//   FROM_EMAIL        afzender, standaard reserveren@lunchcafezusenzo.nl
//   SITE_URL          adres van de website
//   ORDER_EMAIL       waar bestellingen heen gaan, standaard bestellen@lunchcafezusenzo.nl
//   GOOGLE_PLACES_KEY Google Places API key voor de reviews (niet verplicht);
//   GOOGLE_PLACE_ID   welk Google-bedrijfsprofiel (anders zelf gezocht)
// Het adres voor meldingen aan het café staat in het beheer (Instellingen).
// Door Supabase zelf gezet: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

// ─── Instellingen ─────────────────────────────────────────────────────────────

const env = (k: string, fallback = '') => Deno.env.get(k) || fallback

const SITE_URL = env('SITE_URL', 'https://www.lunchcafezusenzo.nl').replace(/\/+$/, '')

const CAFE = {
  name: 'Lunchcafé Zus & Zo',
  street: 'Raadhuisplein 37',
  city: '4873 BH Etten-Leur',
  phone: '076 504 1134',
  phoneHref: 'tel:+31765041134',
  email: 'info@lunchcafezusenzo.nl',
  mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Lunchcaf%C3%A9+Zus+%26+Zo+Raadhuisplein+37+Etten-Leur',
}

const FROM_EMAIL = env('FROM_EMAIL', 'reserveren@lunchcafezusenzo.nl')
const ORDER_EMAIL = env('ORDER_EMAIL', 'bestellen@lunchcafezusenzo.nl')
const FROM_NAME = CAFE.name

// Per verzoek opgehaald uit de database (beheer, Instellingen en Openingstijden).
type MailContext = { notifyEmail: string; hours: string; types: Record<string, string> }

const DAY_SHORT = ['', 'Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo']

type HourRow = { isodow: number; closed: boolean; open_time: string | null; close_time: string | null; note?: string }

// "Di t/m do 09:00 tot 17:00 · Vr 09:00 tot 22:00 · ... · Ma gesloten"
function hoursText(rows: HourRow[]): string {
  // Notities zoals "Diner-avond" of "Alleen koopzondag" horen erbij, anders lijkt een dag gewoon open.
  const label = (h: HourRow) => (h.closed || !h.open_time
    ? 'gesloten'
    : `${h.open_time} tot ${h.close_time ?? ''}`.trim() + (h.note ? `, ${h.note.charAt(0).toLowerCase()}${h.note.slice(1)}` : ''))
  const sorted = [...rows].sort((a, b) => a.isodow - b.isodow)
  const groups: { from: number; to: number; text: string }[] = []
  for (const h of sorted) {
    const text = label(h)
    const last = groups[groups.length - 1]
    if (last && last.text === text && last.to === h.isodow - 1) last.to = h.isodow
    else groups.push({ from: h.isodow, to: h.isodow, text })
  }
  const open = groups.filter((g) => g.text !== 'gesloten')
  const closed = groups.filter((g) => g.text === 'gesloten')
  const days = (g: { from: number; to: number }) =>
    g.from === g.to ? DAY_SHORT[g.from] : `${DAY_SHORT[g.from]} ${g.to - g.from === 1 ? 'en' : 't/m'} ${DAY_SHORT[g.to].toLowerCase()}`
  return [...open.map((g) => `${days(g)} ${g.text}`), ...closed.map((g) => `${days(g)} gesloten`)].join(' · ')
}

async function mailContext(): Promise<MailContext> {
  const { data } = await rpc<{ notify_email: string; hours: HourRow[]; types: Record<string, string> }>('get_mail_settings', {})
  return {
    notifyEmail: data?.notify_email || env('RESTAURANT_EMAIL', CAFE.email),
    hours: data?.hours ? hoursText(data.hours) : '',
    types: data?.types ?? {},
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

// Alles wat een gast intypt gaat door escape() voordat het in de HTML komt.
const escape = (v: unknown): string =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

const nl2br = (v: string): string => escape(v).replace(/\r?\n/g, '<br>')

function formatDutchDate(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr
  const d = new Date(dateStr + 'T12:00:00Z')
  const s = d.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function shortDate(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr
  return new Date(dateStr + 'T12:00:00Z').toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
}

const guestsLabel = (n: number) => `${n} ${n === 1 ? 'persoon' : 'personen'}`
const cancelUrl = (id: string) => `${SITE_URL}/#annuleren?id=${encodeURIComponent(id)}`
const unsubscribeUrl = (token: string) => `${SITE_URL}/#afmelden?token=${encodeURIComponent(token)}`
const beheerUrl = () => `${SITE_URL}/beheer.html`

// Kleuren en lettertypes van de website (styles.css): roze-crème, aubergine, warm donker.
const C = {
  bg: '#F7EDED',     // --cream, achtergrond van de site
  card: '#FDF8F7',   // --paper
  wash: '#F7EDED',   // vlak met de reserveringsgegevens
  ink: '#2B1D29',    // --ink
  text: '#574752',   // --ink-soft
  muted: '#85717E',  // --ink-mute
  line: '#DBC6CF',   // --line
  accent: '#6B4E71', // --aubergine
}
const SANS = "'Hanken Grotesk', 'Helvetica Neue', Helvetica, Arial, sans-serif"
const DISPLAY = "'Bricolage Grotesque', 'Hanken Grotesk', 'Helvetica Neue', Helvetica, Arial, sans-serif"
const LOGO_URL = `${SITE_URL}/assets/logo-mail.png`

// ─── Bouwstenen ───────────────────────────────────────────────────────────────

const wrapper = (ctx: MailContext, preheader: string, content: string, footerNote: string) => `<!DOCTYPE html>
<html lang="nl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escape(CAFE.name)}</title>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@600;700&family=Hanken+Grotesk:wght@400;600&display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background-color:${C.bg};">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;font-size:1px;line-height:1px;">${escape(preheader)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:${C.bg};">
    <tr><td align="center" style="padding:36px 14px 40px 14px;">
      <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;">
        <tr>
          <td align="center" style="padding:0 0 26px 0;">
            <a href="${SITE_URL}/" style="text-decoration:none;"><img src="${LOGO_URL}" width="190" alt="Lunchcafé Zus &amp; Zo" style="display:block;width:190px;max-width:60%;height:auto;border:0;"></a>
          </td>
        </tr>
        <tr>
          <td style="background-color:${C.card};border-radius:22px;padding:38px 36px 14px 36px;">${content}</td>
        </tr>
        <tr>
          <td align="center" style="padding:26px 24px 0 24px;font-family:${SANS};font-size:13px;color:${C.muted};line-height:1.7;">
            <a href="${CAFE.mapsUrl}" style="color:${C.text};text-decoration:none;">${escape(CAFE.street)}, ${escape(CAFE.city)}</a><br>
            <a href="${CAFE.phoneHref}" style="color:${C.text};text-decoration:none;">${escape(CAFE.phone)}</a>
            &nbsp;&middot;&nbsp;
            <a href="mailto:${escape(CAFE.email)}" style="color:${C.text};text-decoration:none;">${escape(CAFE.email)}</a>
            ${ctx.hours ? `<br>${escape(ctx.hours)}` : ''}
            <p style="margin:16px 0 0 0;font-size:12px;color:${C.muted};">${footerNote}</p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`

// Eén regel in het gegevensvlak: label links, waarde rechts (zoals de samenvatting op de site).
const row = (label: string, value: string, last = false) => `
      <tr>
        <td valign="top" style="padding:11px 0;${last ? '' : `border-bottom:1px solid ${C.line};`}font-family:${SANS};font-size:14px;color:${C.muted};width:40%;">${label}</td>
        <td valign="top" style="padding:11px 0;${last ? '' : `border-bottom:1px solid ${C.line};`}font-family:${SANS};font-size:15px;font-weight:600;color:${C.ink};line-height:1.45;">${value}</td>
      </tr>`

const table = (rows: string) => `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.wash};border-radius:16px;margin:0 0 26px 0;">
      <tr><td style="padding:8px 22px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table>
      </td></tr>
    </table>`

const heading = (title: string, intro: string) => `
    <h1 style="margin:0 0 12px 0;font-family:${DISPLAY};font-size:28px;font-weight:700;color:${C.ink};line-height:1.15;letter-spacing:-0.6px;">${title}</h1>
    <p style="margin:0 0 26px 0;font-family:${SANS};font-size:16px;color:${C.text};line-height:1.65;">${intro}</p>`

const para = (html: string) =>
  `<p style="margin:0 0 18px 0;font-family:${SANS};font-size:15px;color:${C.text};line-height:1.7;">${html}</p>`

const button = (href: string, label: string) => `
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 26px 0;">
      <tr><td style="background:${C.accent};border-radius:999px;">
        <a href="${href}" style="display:inline-block;padding:13px 26px;font-family:${SANS};font-size:15px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:999px;">${label}</a>
      </td></tr>
    </table>`

const signOff = () => `
    <p style="margin:8px 0 24px 0;font-family:${SANS};font-size:15px;color:${C.text};line-height:1.6;">Tot zo!<br>
      <span style="font-family:${DISPLAY};font-size:18px;font-weight:600;color:${C.accent};">Liefs, Zus &amp; Zo</span></p>`

const link = (href: string, label: string) => `<a href="${href}" style="color:${C.accent};">${label}</a>`

type Res = {
  id?: string
  name: string
  email?: string | null
  phone?: string
  date: string
  time: string
  guests: number
  reservation_type: string
  type_name?: string
  choice?: string | null
  message?: string | null
}

type Mail = { subject: string; html: string; text: string }

// Een gekozen optie (zoals High tea binnen High Moments) zegt meer dan de soort.
const typeName = (ctx: MailContext, r: Res) => r.choice || r.type_name || ctx.types[r.reservation_type] || 'Reservering'

const detailRows = (ctx: MailContext, r: Res, withMessage = true) => [
  row('Reservering', escape(typeName(ctx, r))),
  row('Datum', escape(formatDutchDate(r.date))),
  row('Tijd', `${escape(r.time)} uur`),
  row('Personen', escape(guestsLabel(r.guests)), !(withMessage && r.message)),
  withMessage && r.message ? row('Opmerking', nl2br(r.message), true) : '',
].join('')

const detailText = (ctx: MailContext, r: Res, withMessage = true) => [
  `Reservering:     ${typeName(ctx, r)}`,
  `Datum:           ${formatDutchDate(r.date)}`,
  `Tijd:            ${r.time} uur`,
  `Aantal personen: ${guestsLabel(r.guests)}`,
  withMessage && r.message ? `Opmerking:       ${r.message}` : null,
].filter((l) => l !== null) as string[]

const marketingNote = (token?: string | null) => token
  ? para(`Je hebt aangegeven dat je af en toe nieuws van ons wilt ontvangen. Bedacht? ${link(unsubscribeUrl(token), 'Meld je hier af')}.`)
  : ''

// ─── Mails naar de gast ───────────────────────────────────────────────────────

function mailReceived(ctx: MailContext, r: Res & { id: string }, token?: string | null): Mail {
  const d = formatDutchDate(r.date)
  return {
    subject: `Aanvraag ontvangen: ${typeName(ctx, r).toLowerCase()} op ${d.toLowerCase()} om ${r.time}`,
    html: wrapper(ctx,
      `${typeName(ctx, r)} voor ${guestsLabel(r.guests)} op ${d.toLowerCase()} om ${r.time}.`,
      `
      ${heading('We hebben je aanvraag', `Hoi ${escape(r.name)}, dank je wel! Hieronder staat wat je hebt aangevraagd.`)}
      ${table(detailRows(ctx, r))}
      ${para(`We kijken even of het past en sturen je zo snel mogelijk een bevestiging. Hoor je binnen een dag niks,
        bel ons dan even op ${link(CAFE.phoneHref, escape(CAFE.phone))}.`)}
      ${para(`Kun je toch niet? ${link(cancelUrl(r.id), 'Annuleer je aanvraag online')}.`)}
      ${marketingNote(token)}
      ${signOff()}`,
      'Je krijgt deze mail omdat je via onze website een reservering hebt aangevraagd. Antwoorden op deze mail komen bij ons terecht.',
    ),
    text: [
      `Hoi ${r.name},`,
      '',
      'Dank je wel! We hebben je aanvraag ontvangen en sturen je zo snel mogelijk een bevestiging.',
      '',
      ...detailText(ctx, r),
      '',
      `Hoor je binnen een dag niets? Bel ${CAFE.phone}.`,
      `Annuleren kan via: ${cancelUrl(r.id)}`,
      token ? `Afmelden voor nieuws: ${unsubscribeUrl(token)}` : null,
      '',
      'Tot zo,',
      CAFE.name,
      `${CAFE.street}, ${CAFE.city}`,
    ].filter((l) => l !== null).join('\n'),
  }
}

function mailConfirmed(ctx: MailContext, r: Res & { id: string }, token?: string | null): Mail {
  const d = formatDutchDate(r.date)
  return {
    subject: `Bevestigd: ${typeName(ctx, r).toLowerCase()} op ${d.toLowerCase()} om ${r.time}`,
    html: wrapper(ctx,
      `Je reservering op ${d.toLowerCase()} om ${r.time} staat vast.`,
      `
      ${heading('Je reservering staat vast', `Hoi ${escape(r.name)}, leuk dat je komt! Je tafel staat voor je klaar.`)}
      ${table(detailRows(ctx, r))}
      ${para(`We zitten aan het ${link(CAFE.mapsUrl, `${escape(CAFE.street)} in Etten-Leur`)}.
        Iets wijzigen? Bel ${link(CAFE.phoneHref, escape(CAFE.phone))} of antwoord op deze mail.`)}
      ${para(`Kun je toch niet? ${link(cancelUrl(r.id), 'Annuleer je reservering online')}, dan geven we de tafel aan iemand anders.`)}
      ${marketingNote(token)}
      ${signOff()}`,
      'Je krijgt deze mail omdat je bij ons hebt gereserveerd. Antwoorden op deze mail komen bij ons terecht.',
    ),
    text: [
      `Hoi ${r.name},`,
      '',
      'Je reservering staat vast. Leuk dat je komt!',
      '',
      ...detailText(ctx, r),
      '',
      `Adres: ${CAFE.street}, ${CAFE.city}`,
      `Wijzigen? Bel ${CAFE.phone}.`,
      `Annuleren kan via: ${cancelUrl(r.id)}`,
      token ? `Afmelden voor nieuws: ${unsubscribeUrl(token)}` : null,
      '',
      'Tot zo,',
      CAFE.name,
    ].filter((l) => l !== null).join('\n'),
  }
}

function mailChanged(ctx: MailContext, r: Res & { id: string }): Mail {
  const d = formatDutchDate(r.date)
  return {
    subject: `Gewijzigd: je reservering op ${d.toLowerCase()} om ${r.time}`,
    html: wrapper(ctx,
      `Je reservering is aangepast: ${d.toLowerCase()} om ${r.time}.`,
      `
      ${heading('Je reservering is aangepast', `Hoi ${escape(r.name)}, we hebben je reservering bijgewerkt. Dit zijn de nieuwe gegevens.`)}
      ${table(detailRows(ctx, r))}
      ${para(`Klopt er iets niet? Bel ${link(CAFE.phoneHref, escape(CAFE.phone))} of antwoord op deze mail.`)}
      ${para(`Kun je toch niet? ${link(cancelUrl(r.id), 'Annuleer je reservering online')}.`)}
      ${signOff()}`,
      'Je krijgt deze mail omdat je reservering bij ons is aangepast.',
    ),
    text: [
      `Hoi ${r.name},`,
      '',
      'We hebben je reservering bijgewerkt. Dit zijn de nieuwe gegevens:',
      '',
      ...detailText(ctx, r),
      '',
      `Klopt er iets niet? Bel ${CAFE.phone}.`,
      `Annuleren kan via: ${cancelUrl(r.id)}`,
      '',
      CAFE.name,
    ].join('\n'),
  }
}

function mailCancelledToGuest(ctx: MailContext, r: Res, byGuest: boolean): Mail {
  const d = formatDutchDate(r.date)
  const intro = byGuest
    ? `Hoi ${escape(r.name)}, je hebt je reservering geannuleerd. Jammer, hopelijk tot een andere keer!`
    : `Hoi ${escape(r.name)}, helaas hebben we je reservering moeten annuleren. Bel ons gerust als je wilt weten waarom, of om samen een ander moment te kiezen.`
  return {
    subject: `Geannuleerd: je reservering op ${d.toLowerCase()} om ${r.time}`,
    html: wrapper(ctx,
      `Je reservering op ${d.toLowerCase()} om ${r.time} is geannuleerd.`,
      `
      ${heading('Je reservering is geannuleerd', intro)}
      ${table(detailRows(ctx, r, false))}
      ${button(`${SITE_URL}/`, 'Opnieuw reserveren')}
      ${para(`Vragen? Bel ${link(CAFE.phoneHref, escape(CAFE.phone))}.`)}
      ${signOff()}`,
      'Je krijgt deze mail omdat een reservering op jouw naam bij ons is geannuleerd.',
    ),
    text: [
      `Hoi ${r.name},`,
      '',
      byGuest
        ? 'Je hebt je reservering geannuleerd.'
        : 'Helaas hebben we je reservering moeten annuleren. Bel ons gerust om een ander moment te kiezen.',
      '',
      `${typeName(ctx, r)} op ${d} om ${r.time} uur, ${guestsLabel(r.guests)}.`,
      '',
      `Opnieuw reserveren: ${SITE_URL}/`,
      `Vragen? Bel ${CAFE.phone}.`,
      '',
      CAFE.name,
    ].join('\n'),
  }
}

// ─── Mails naar het café ──────────────────────────────────────────────────────

function mailNewToCafe(ctx: MailContext, r: Res & { id: string; email: string; phone: string }, autoConfirmed: boolean, subscribed: boolean): Mail {
  const phoneDigits = r.phone.replace(/[^\d+]/g, '')
  const label = autoConfirmed ? 'Nieuwe reservering' : 'Nieuwe aanvraag'
  return {
    subject: `${label}: ${typeName(ctx, r).toLowerCase()}, ${shortDate(r.date)} ${r.time}, ${guestsLabel(r.guests)} (${r.name})`,
    html: wrapper(ctx,
      `${r.name}, ${guestsLabel(r.guests)}, ${shortDate(r.date)} om ${r.time}.${autoConfirmed ? '' : ' Nog bevestigen.'}`,
      `
      ${heading(autoConfirmed ? 'Nieuwe reservering' : 'Nieuwe reserveringsaanvraag',
        autoConfirmed
          ? 'Deze reservering is <strong>automatisch bevestigd</strong> (zie Instellingen in het beheer). De gast heeft de bevestiging al.'
          : 'Deze aanvraag staat in het beheer op <strong>aangevraagd</strong>. De gast krijgt pas een bevestiging als je op Bevestigen drukt.')}
      ${table(
        row('Naam', escape(r.name)) +
        row('Telefoon', `<a href="tel:${escape(phoneDigits)}" style="color:${C.accent};text-decoration:none;">${escape(r.phone)}</a>`) +
        row('E-mail', `<a href="mailto:${escape(r.email)}" style="color:${C.accent};text-decoration:none;">${escape(r.email)}</a>${subscribed ? ' (wil nieuws ontvangen)' : ''}`) +
        detailRows(ctx, r),
      )}
      ${button(beheerUrl(), autoConfirmed ? 'Open het beheer' : 'Open het beheer om te bevestigen')}
      ${para('Antwoord je op deze mail, dan gaat je antwoord rechtstreeks naar de gast.')}`,
      'Automatisch verstuurd door het reserveringssysteem van de website.',
    ),
    text: [
      `${label} via de website`,
      '',
      `Naam:            ${r.name}`,
      `Telefoon:        ${r.phone}`,
      `E-mail:          ${r.email}${subscribed ? ' (wil nieuws ontvangen)' : ''}`,
      ...detailText(ctx, r),
      '',
      `${autoConfirmed ? 'Beheer' : 'Bevestigen in het beheer'}: ${beheerUrl()}`,
    ].join('\n'),
  }
}

function mailGuestCancelledToCafe(ctx: MailContext, r: Res): Mail {
  return {
    subject: `Geannuleerd door gast: ${r.name}, ${shortDate(r.date)} ${r.time}`,
    html: wrapper(ctx,
      `${r.name} heeft ${shortDate(r.date)} om ${r.time} geannuleerd.`,
      `
      ${heading('Een gast heeft geannuleerd', 'De reservering staat in het beheer al op geannuleerd en de plek is weer vrij. Je hoeft niets te doen.')}
      ${table(row('Naam', escape(r.name)) + detailRows(ctx, r, false))}`,
      'Automatisch verstuurd door het reserveringssysteem van de website.',
    ),
    text: [
      'Een gast heeft via de website geannuleerd.',
      '',
      `Naam:            ${r.name}`,
      ...detailText(ctx, r, false),
      '',
      'De plek is weer vrij.',
    ].join('\n'),
  }
}

// ─── Bestellingen van bedrijven ──────────────────────────────────────────────

type Order = {
  id: string; company: string; name: string; email: string; phone: string; date: string
  time: string; delivery: boolean; address: string; guests: number | null; items: string
}

// Bezorgen: maandag t/m vrijdag rond 12:00. Op de dag zelf bestellen (bezorgen
// en afhalen) kan online tot 11:00.
const ORDER_SAME_DAY_UNTIL = '11:00'
const ORDER_DELIVERY_TIME = 'Rond 12.00 uur'

// Datum en tijd nu in Nederland (de functie draait in UTC).
function amsterdamNow(): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date())
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` }
}

function orderRows(o: Order): string {
  return (o.company ? row('Bedrijf', escape(o.company)) : '') +
    row('Datum', escape(formatDutchDate(o.date))) +
    (o.delivery ? row('Bezorgtijd', ORDER_DELIVERY_TIME) : o.time ? row('Afhaaltijd', escape(o.time)) : '') +
    row(o.delivery ? 'Bezorgen op' : 'Afhalen', o.delivery ? nl2br(o.address) : 'Ophalen bij het café') +
    (o.guests ? row('Personen', String(o.guests)) : '') +
    row('Bestelling', nl2br(o.items), true)
}

function orderText(o: Order): string[] {
  return [
    o.company ? `Bedrijf:         ${o.company}` : null,
    `Datum:           ${formatDutchDate(o.date)}`,
    o.delivery ? `Bezorgtijd:      ${ORDER_DELIVERY_TIME}` : o.time ? `Afhaaltijd:      ${o.time}` : null,
    o.delivery ? `Bezorgen op:     ${o.address}` : 'Afhalen:         ophalen bij het café',
    o.guests ? `Personen:        ${o.guests}` : null,
    '',
    'Bestelling:',
    o.items,
  ].filter((l): l is string => l !== null)
}

function mailOrderToCafe(ctx: MailContext, o: Order): Mail {
  const phoneDigits = o.phone.replace(/[^\d+]/g, '')
  const who = o.company ? `${o.company} (${o.name})` : o.name
  return {
    subject: `Nieuwe bestelling: ${who}, ${shortDate(o.date)}${o.time ? ' ' + o.time : ''}, ${o.delivery ? 'bezorgen' : 'afhalen'}`,
    html: wrapper(ctx,
      `${who} wil bestellen voor ${shortDate(o.date)}.`,
      `
      ${heading('Nieuwe bestelling', 'Via het bestelformulier op de website. De klant heeft een ontvangstbevestiging gekregen; jullie bevestigen de bestelling zelf.')}
      ${table(
        row('Naam', escape(o.name)) +
        row('Telefoon', `<a href="tel:${escape(phoneDigits)}" style="color:${C.accent};text-decoration:none;">${escape(o.phone)}</a>`) +
        row('E-mail', `<a href="mailto:${escape(o.email)}" style="color:${C.accent};text-decoration:none;">${escape(o.email)}</a>`) +
        orderRows(o),
      )}
      ${para('Antwoord je op deze mail, dan gaat je antwoord rechtstreeks naar de klant.')}`,
      'Automatisch verstuurd door het bestelformulier van de website.',
    ),
    text: [
      'Nieuwe bestelling via de website',
      '',
      `Naam:            ${o.name}`,
      `Telefoon:        ${o.phone}`,
      `E-mail:          ${o.email}`,
      ...orderText(o),
      '',
      'Antwoord op deze mail om de klant te bereiken.',
    ].join('\n'),
  }
}

function mailOrderReceived(ctx: MailContext, o: Order): Mail {
  return {
    subject: `Bestelling ontvangen voor ${formatDutchDate(o.date).toLowerCase()}`,
    html: wrapper(ctx,
      `We hebben je bestelling voor ${formatDutchDate(o.date).toLowerCase()} ontvangen.`,
      `
      ${heading('We hebben je bestelling', `Hoi ${escape(o.name)}, dank je wel! Hieronder staat wat je hebt doorgegeven.`)}
      ${table(orderRows(o))}
      ${para(`We kijken ernaar en nemen zo snel mogelijk contact met je op om de bestelling te bevestigen. Wil je iets wijzigen,
        antwoord dan op deze mail of bel ons op ${link(CAFE.phoneHref, escape(CAFE.phone))}.`)}
      ${signOff()}`,
      'Je krijgt deze mail omdat je via onze website een bestelling hebt doorgegeven. Antwoorden op deze mail komen bij ons terecht.',
    ),
    text: [
      `Hoi ${o.name},`,
      '',
      'Dank je wel! We hebben je bestelling ontvangen en nemen zo snel mogelijk contact met je op om hem te bevestigen.',
      '',
      ...orderText(o),
      '',
      `Iets wijzigen? Antwoord op deze mail of bel ${CAFE.phone}.`,
      '',
      'Groet,',
      CAFE.name,
      `${CAFE.street}, ${CAFE.city}`,
    ].join('\n'),
  }
}

// ─── Mail versturen (Resend, of Brevo als dat is ingesteld) ───────────────────

type Addr = { email: string; name?: string }

async function sendMail(to: Addr, replyTo: Addr, mail: Mail, tag: string): Promise<boolean> {
  const resendKey = env('RESEND_API_KEY')
  const brevoKey = env('BREVO_API_KEY')
  try {
    let res: Response
    const useBrevo = !!brevoKey && (env('MAIL_PROVIDER') === 'brevo' || !resendKey)
    if (resendKey && !useBrevo) {
      res = await fetch(env('RESEND_API_URL', 'https://api.resend.com/emails'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: `${FROM_NAME} <${FROM_EMAIL}>`,
          to: [to.email],
          reply_to: replyTo.email,
          subject: mail.subject,
          html: mail.html,
          text: mail.text,
          tags: [{ name: 'type', value: tag }],
        }),
      })
    } else if (useBrevo) {
      res = await fetch(env('BREVO_API_URL', 'https://api.brevo.com/v3/smtp/email'), {
        method: 'POST',
        headers: { 'api-key': brevoKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sender: { name: FROM_NAME, email: FROM_EMAIL },
          to: [to],
          replyTo,
          subject: mail.subject,
          htmlContent: mail.html,
          textContent: mail.text,
          tags: [tag],
        }),
      })
    } else {
      console.error('[reservering] Geen RESEND_API_KEY of BREVO_API_KEY ingesteld; mail niet verstuurd:', tag)
      return false
    }
    if (!res.ok) {
      console.error('[reservering] Mail mislukt:', tag, res.status, await res.text().catch(() => ''))
      return false
    }
    return true
  } catch (e) {
    console.error('[reservering] Mail mislukt:', tag, e)
    return false
  }
}

// ─── Database en Auth (met de service role) ──────────────────────────────────

type DbError = { code?: string; message?: string }

function serviceHeaders(): Record<string, string> {
  const key = env('SUPABASE_SERVICE_ROLE_KEY')
  const h: Record<string, string> = { apikey: key, 'Content-Type': 'application/json' }
  if (key.startsWith('eyJ')) h.Authorization = `Bearer ${key}`
  return h
}

async function rest<T>(method: string, path: string, body?: unknown, extra: Record<string, string> = {}): Promise<{ data: T | null; error: DbError | null; status: number }> {
  try {
    const res = await fetch(`${env('SUPABASE_URL')}${path}`, {
      method,
      headers: { ...serviceHeaders(), ...extra },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const text = await res.text()
    const data = text ? JSON.parse(text) : null
    if (!res.ok) return { data: null, error: (data as DbError) ?? { message: `HTTP ${res.status}` }, status: res.status }
    return { data: data as T, error: null, status: res.status }
  } catch (e) {
    return { data: null, error: { message: String(e) }, status: 0 }
  }
}

const rpc = <T>(fn: string, args: Record<string, unknown>) => rest<T>('POST', `/rest/v1/rpc/${fn}`, args)

// Ingelogd personeel? Eerst het token laten controleren door Supabase Auth,
// dan is_staff() met dat token (leest auth.uid()).
async function staffUser(req: Request): Promise<{ id: string; email: string } | null> {
  const auth = req.headers.get('Authorization') ?? ''
  if (!/^Bearer\s+eyJ/.test(auth)) return null
  const anon = env('SUPABASE_ANON_KEY')
  try {
    const u = await fetch(`${env('SUPABASE_URL')}/auth/v1/user`, { headers: { apikey: anon, Authorization: auth } })
    if (!u.ok) return null
    const user = await u.json()
    if (!user?.id) return null
    const s = await fetch(`${env('SUPABASE_URL')}/rest/v1/rpc/is_staff`, {
      method: 'POST',
      headers: { apikey: anon, Authorization: auth, 'Content-Type': 'application/json' },
      body: '{}',
    })
    if (!s.ok || (await s.json()) !== true) return null
    return { id: user.id, email: user.email ?? '' }
  } catch {
    return null
  }
}

// ─── Invoer ───────────────────────────────────────────────────────────────────

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } })

const str = (v: unknown, max = 200): string => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 254

// Databasefout naar een vaste code die de site kan vertalen.
const ERROR_CODES: Record<string, string> = {
  P0001: 'vol',
  P0002: 'gesloten',
  P0003: 'ongeldig',
  P0004: 'niet_gevonden',
  P0005: 'geannuleerd',
  P0006: 'voorbij',
  P0007: 'te_veel',
  P0008: 'al_bevestigd',
}
const dbFail = (error: DbError) => {
  const code = ERROR_CODES[error.code ?? ''] ?? 'fout'
  if (code === 'fout') console.error('[reservering] Databasefout:', JSON.stringify(error))
  return json({ ok: false, code }, code === 'fout' ? 500 : 400)
}

const cafeAddr = (ctx: MailContext) => ({ email: ctx.notifyEmail, name: CAFE.name })
const replyCafe = { email: CAFE.email, name: CAFE.name }

// ─── Handler ──────────────────────────────────────────────────────────────────

async function handle(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS })
  if (req.method !== 'POST') return json({ ok: false, code: 'methode' }, 405)

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return json({ ok: false, code: 'ongeldig' }, 400)
  }

  const action = str(body.action, 20)
  const id = str(body.id, 36)

  // ── Bezoekers ──

  if (action === 'create') {
    // Honeypot: een verborgen veld dat mensen niet invullen, bots wel.
    if (str(body.website)) return json({ ok: true, id: null, status: 'bevestigd', mailed: false })

    const input = {
      p_name: str(body.name, 100),
      p_email: str(body.email, 254),
      p_phone: str(body.phone, 40),
      p_date: str(body.date, 10),
      p_time: str(body.time, 5),
      p_guests: Math.floor(Number(body.guests)) || 0,
      p_type: str(body.type, 30),
      p_message: str(body.message, 1000) || null,
      p_marketing: body.marketing === true,
      p_choice: str(body.choice, 60) || null,
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.p_date)) return json({ ok: false, code: 'ongeldig' }, 400)

    const { data, error } = await rpc<{ id: string; status: string; unsubscribe_token: string | null }[]>('create_reservation', input)
    const created = data?.[0]
    if (error || !created) return dbFail(error ?? {})

    const ctx = await mailContext()
    const r = {
      id: created.id,
      name: input.p_name,
      email: input.p_email.toLowerCase(),
      phone: input.p_phone,
      date: input.p_date,
      time: input.p_time,
      guests: input.p_guests,
      reservation_type: input.p_type,
      choice: input.p_choice,
      message: input.p_message,
    }
    const confirmed = created.status === 'bevestigd'
    const token = created.unsubscribe_token
    const [toGuest] = await Promise.all([
      sendMail({ email: r.email, name: r.name }, replyCafe,
        confirmed ? mailConfirmed(ctx, r, token) : mailReceived(ctx, r, token), confirmed ? 'confirmed' : 'received'),
      sendMail(cafeAddr(ctx), { email: r.email, name: r.name }, mailNewToCafe(ctx, r, confirmed, !!token), 'new'),
    ])
    return json({ ok: true, id: created.id, status: created.status, mailed: toGuest })
  }

  if (action === 'order') {
    if (str(body.website)) return json({ ok: true, mailed: false }) // honeypot
    const delivery = body.delivery !== false
    const guests = Math.floor(Number(body.guests)) || null
    const input = {
      p_company: str(body.company, 100) || null,
      p_name: str(body.name, 100),
      p_email: str(body.email, 254),
      p_phone: str(body.phone, 40),
      p_date: str(body.date, 10),
      p_time: delivery ? null : (str(body.time, 40) || null),
      p_delivery: delivery,
      p_address: delivery ? str(body.address, 300) : null,
      p_guests: guests,
      p_items: str(body.items, 3000),
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.p_date) || !isEmail(input.p_email)) return json({ ok: false, code: 'ongeldig' }, 400)
    if (delivery) {
      if (!input.p_company) return json({ ok: false, code: 'ongeldig' }, 400) // bezorgen alleen voor bedrijven
      const dow = new Date(input.p_date + 'T12:00:00Z').getUTCDay()
      if (dow === 0 || dow === 6) return json({ ok: false, code: 'bezorgen_weekend' }, 400)
    }
    const now = amsterdamNow()
    if (input.p_date === now.date && now.time >= ORDER_SAME_DAY_UNTIL) return json({ ok: false, code: 'vandaag_te_laat' }, 400)

    const { data: orderId, error } = await rpc<string>('create_order', input)
    if (error || !orderId) return dbFail(error ?? {})

    const ctx = await mailContext()
    const o: Order = {
      id: String(orderId), company: input.p_company ?? '', name: input.p_name, email: input.p_email.toLowerCase(),
      phone: input.p_phone, date: input.p_date, time: input.p_time ?? '', delivery,
      address: input.p_address ?? '', guests, items: input.p_items,
    }
    const orderAddr = { email: ORDER_EMAIL, name: CAFE.name }
    const [toCafe, toCustomer] = await Promise.all([
      sendMail(orderAddr, { email: o.email, name: o.name }, mailOrderToCafe(ctx, o), 'order'),
      sendMail({ email: o.email, name: o.name }, orderAddr, mailOrderReceived(ctx, o), 'order-received'),
    ])
    // Kwam de mail niet bij het café aan, dan moet de klant het weten: de bestelling staat alleen in de database.
    if (!toCafe) return json({ ok: false, code: 'mail_mislukt' }, 502)
    return json({ ok: true, mailed: toCustomer })
  }

  if (action === 'cancel-info') {
    if (!isUuid(id)) return json({ ok: false, code: 'niet_gevonden' }, 404)
    const { data, error } = await rpc<Res[]>('get_reservation_for_cancel', { p_id: id })
    if (error) return dbFail(error)
    const r = data?.[0]
    if (!r) return json({ ok: false, code: 'niet_gevonden' }, 404)
    return json({ ok: true, reservation: r })
  }

  if (action === 'cancel') {
    if (!isUuid(id)) return json({ ok: false, code: 'niet_gevonden' }, 404)
    const { data, error } = await rpc<Res[]>('cancel_reservation', { p_id: id, p_by: 'gast' })
    if (error) return dbFail(error)
    const r = data?.[0]
    if (r) {
      const ctx = await mailContext()
      await Promise.all([
        sendMail(cafeAddr(ctx), r.email ? { email: r.email, name: r.name } : replyCafe, mailGuestCancelledToCafe(ctx, r), 'guest_cancelled'),
        r.email ? sendMail({ email: r.email, name: r.name }, replyCafe, mailCancelledToGuest(ctx, r, true), 'cancelled') : Promise.resolve(false),
      ])
    }
    return json({ ok: true })
  }

  if (action === 'unsubscribe') {
    const token = str(body.token, 36)
    if (!isUuid(token)) return json({ ok: false, code: 'niet_gevonden' }, 404)
    const { data, error } = await rpc<string | null>('unsubscribe', { p_token: token })
    if (error) return dbFail(error)
    if (!data) return json({ ok: false, code: 'niet_gevonden' }, 404)
    return json({ ok: true })
  }

  if (action === 'reviews') return json(await googleReviews())

  // ── Personeel ──

  const staffActions = ['confirm', 'staff-cancel', 'staff-save', 'team-list', 'team-add', 'team-remove']
  if (!staffActions.includes(action)) return json({ ok: false, code: 'onbekende_actie' }, 400)

  const me = await staffUser(req)
  if (!me) return json({ ok: false, code: 'geen_toegang' }, 401)

  if (action === 'confirm') {
    if (!isUuid(id)) return json({ ok: false, code: 'niet_gevonden' }, 404)
    const { data, error } = await rpc<Res[]>('confirm_reservation', { p_id: id })
    if (error) return dbFail(error)
    const r = data?.[0]
    let mailed = false
    if (r?.email) {
      const ctx = await mailContext()
      mailed = await sendMail({ email: r.email, name: r.name }, replyCafe, mailConfirmed(ctx, { ...r, id }), 'confirmed')
    }
    return json({ ok: true, mailed, hasEmail: !!r?.email })
  }

  if (action === 'staff-cancel') {
    if (!isUuid(id)) return json({ ok: false, code: 'niet_gevonden' }, 404)
    const { data, error } = await rpc<Res[]>('cancel_reservation', { p_id: id, p_by: 'cafe' })
    if (error) return dbFail(error)
    const r = data?.[0]
    let mailed = false
    if (r?.email && body.notify !== false) {
      const ctx = await mailContext()
      mailed = await sendMail({ email: r.email, name: r.name }, replyCafe, mailCancelledToGuest(ctx, r, false), 'cancelled')
    }
    return json({ ok: true, mailed, hasEmail: !!r?.email })
  }

  if (action === 'staff-save') {
    const status = str(body.status, 20)
    const input = {
      p_id: id ? (isUuid(id) ? id : 'x') : null,
      p_name: str(body.name, 100),
      p_email: str(body.email, 254) || null,
      p_phone: str(body.phone, 40),
      p_date: str(body.date, 10),
      p_time: str(body.time, 5),
      p_guests: Math.floor(Number(body.guests)) || 0,
      p_type: str(body.type, 30),
      p_message: str(body.message, 1000) || null,
      p_status: status || null,
      // Niet meegestuurd = niet aanpassen (null); lege lijst = geen tafel.
      p_tables: Array.isArray(body.tables) ? body.tables.map((t) => str(t, 36)).slice(0, 12) : null,
      p_internal_note: typeof body.internal_note === 'string' ? body.internal_note.slice(0, 500) : null,
      p_choice: typeof body.choice === 'string' ? body.choice.slice(0, 60) : null,
    }
    if (input.p_id === 'x') return json({ ok: false, code: 'niet_gevonden' }, 404)
    if (input.p_tables && !input.p_tables.every(isUuid)) return json({ ok: false, code: 'ongeldig' }, 400)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.p_date)) return json({ ok: false, code: 'ongeldig' }, 400)
    const { data, error } = await rpc<(Res & { id: string; status: string })[]>('staff_save_reservation', input)
    if (error) return dbFail(error)
    const r = data?.[0]
    let mailed = false
    if (r?.email && body.notify === true && r.status !== 'geannuleerd') {
      const ctx = await mailContext()
      const mail = input.p_id ? mailChanged(ctx, r) : mailConfirmed(ctx, r)
      mailed = await sendMail({ email: r.email, name: r.name }, replyCafe, mail, input.p_id ? 'changed' : 'confirmed')
    }
    return json({ ok: true, id: r?.id, mailed })
  }

  if (action === 'team-list') {
    const staff = await rest<{ user_id: string; note: string | null; created_at: string }[]>('GET', '/rest/v1/staff?select=user_id,note,created_at&order=created_at')
    const users = await rest<{ users: { id: string; email: string; last_sign_in_at: string | null }[] }>('GET', '/auth/v1/admin/users?per_page=1000')
    if (staff.error || users.error) return json({ ok: false, code: 'fout' }, 500)
    const byId = new Map((users.data?.users ?? []).map((u) => [u.id, u]))
    return json({
      ok: true,
      me: me.id,
      team: (staff.data ?? []).map((s) => ({
        user_id: s.user_id,
        email: byId.get(s.user_id)?.email ?? '(onbekend)',
        note: s.note,
        last_sign_in_at: byId.get(s.user_id)?.last_sign_in_at ?? null,
      })),
    })
  }

  if (action === 'team-add') {
    const email = str(body.email, 254).toLowerCase()
    const password = typeof body.password === 'string' ? body.password : ''
    const note = str(body.note, 60) || null
    if (!isEmail(email)) return json({ ok: false, code: 'ongeldig_email' }, 400)
    if (password.length < 8 || password.length > 72) return json({ ok: false, code: 'wachtwoord_kort' }, 400)

    let userId = ''
    const created = await rest<{ id: string }>('POST', '/auth/v1/admin/users', { email, password, email_confirm: true })
    if (created.data?.id) userId = created.data.id
    else {
      // Bestaat het account al? Dan alleen toegang geven.
      const list = await rest<{ users: { id: string; email: string }[] }>('GET', '/auth/v1/admin/users?per_page=1000')
      userId = list.data?.users.find((u) => (u.email ?? '').toLowerCase() === email)?.id ?? ''
      if (!userId) return json({ ok: false, code: 'fout' }, 500)
    }
    const ins = await rest('POST', '/rest/v1/staff', { user_id: userId, note }, { Prefer: 'resolution=ignore-duplicates' })
    if (ins.error) return json({ ok: false, code: 'fout' }, 500)
    return json({ ok: true, existing: !created.data?.id })
  }

  if (action === 'team-remove') {
    const userId = str(body.user_id, 36)
    if (!isUuid(userId)) return json({ ok: false, code: 'niet_gevonden' }, 404)
    if (userId === me.id) return json({ ok: false, code: 'jezelf' }, 400)
    const del = await rest('DELETE', `/rest/v1/staff?user_id=eq.${userId}`)
    if (del.error) return json({ ok: false, code: 'fout' }, 500)
    await rest('DELETE', `/auth/v1/admin/users/${userId}`)
    return json({ ok: true })
  }

  return json({ ok: false, code: 'onbekende_actie' }, 400)
}

// ─── Google-reviews ───────────────────────────────────────────────────────────
// Rechtstreeks van Google (Places API), zodat er nooit iets verzonnen op de
// site staat. Bewaard in google_reviews, zodat Google hooguit twee keer per
// dag gevraagd wordt; mislukt het, dan blijft de vorige versie staan.

type GReview = { author: string; rating: number; text: string; when: string }
type GReviews = { ok: true; rating: number; count: number; url: string; writeUrl: string; reviews: GReview[] } | { ok: false; code: string }

const REVIEWS_FRESH_MS = 12 * 3600 * 1000
const REVIEWS_RETRY_MS = 3600 * 1000

async function googleReviews(): Promise<GReviews> {
  const key = env('GOOGLE_PLACES_KEY')
  const cached = await rest<{ data: GReviews | null; fetched_at: string; tried_at: string | null }[]>(
    'GET', '/rest/v1/google_reviews?id=eq.1&select=data,fetched_at,tried_at')
  const row = cached.data?.[0]
  const age = row ? Date.now() - new Date(row.fetched_at).getTime() : Infinity
  const triedAgo = row?.tried_at ? Date.now() - new Date(row.tried_at).getTime() : Infinity
  const have = row?.data && row.data.ok ? row.data : null
  if (!key || (have && age < REVIEWS_FRESH_MS) || triedAgo < REVIEWS_RETRY_MS) return have ?? { ok: false, code: 'geen_reviews' }

  await rest('POST', '/rest/v1/google_reviews?on_conflict=id', { id: 1, tried_at: new Date().toISOString() },
    { Prefer: 'resolution=merge-duplicates' })
  const fresh = await fetchGoogle(key)
  if (!fresh) return have ?? { ok: false, code: 'geen_reviews' }
  await rest('POST', '/rest/v1/google_reviews?on_conflict=id', { id: 1, data: fresh, fetched_at: new Date().toISOString() },
    { Prefer: 'resolution=merge-duplicates' })
  return fresh
}

async function fetchGoogle(key: string): Promise<GReviews | null> {
  const base = env('GOOGLE_PLACES_URL', 'https://places.googleapis.com/v1').replace(/\/+$/, '')
  const headers = { 'X-Goog-Api-Key': key, 'Content-Type': 'application/json' }
  try {
    let placeId = env('GOOGLE_PLACE_ID')
    if (!placeId) {
      const s = await fetch(`${base}/places:searchText`, {
        method: 'POST',
        headers: { ...headers, 'X-Goog-FieldMask': 'places.id' },
        body: JSON.stringify({ textQuery: `${CAFE.name}, ${CAFE.street}, ${CAFE.city}`, languageCode: 'nl', regionCode: 'NL' }),
      })
      if (!s.ok) { console.error('[reservering] Google zoeken mislukt', s.status, await s.text()); return null }
      placeId = (await s.json())?.places?.[0]?.id ?? ''
      if (!placeId) return null
    }
    const d = await fetch(`${base}/places/${encodeURIComponent(placeId)}?languageCode=nl&regionCode=NL`, {
      headers: { ...headers, 'X-Goog-FieldMask': 'id,rating,userRatingCount,googleMapsUri,reviews' },
    })
    if (!d.ok) { console.error('[reservering] Google reviews mislukt', d.status, await d.text()); return null }
    const p = await d.json()
    if (typeof p.rating !== 'number') return null
    const reviews: GReview[] = (p.reviews ?? [])
      .map((r: Record<string, any>) => ({
        author: String(r.authorAttribution?.displayName ?? '').slice(0, 80),
        rating: Number(r.rating) || 0,
        text: String(r.text?.text ?? r.originalText?.text ?? '').slice(0, 1200),
        when: String(r.relativePublishTimeDescription ?? '').slice(0, 40),
      }))
      .filter((r: GReview) => r.author && r.text)
    const id = String(p.id ?? placeId)
    return {
      ok: true, rating: p.rating, count: Number(p.userRatingCount) || 0, url: String(p.googleMapsUri ?? ''),
      writeUrl: `https://search.google.com/local/writereview?placeid=${encodeURIComponent(id)}`, reviews,
    }
  } catch (e) {
    console.error('[reservering] Google reviews fout', String(e))
    return null
  }
}

Deno.serve(handle)
