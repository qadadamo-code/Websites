#!/usr/bin/env python3
"""Builds the Planet cold-outreach emails (Swedish + US English).

Outputs (hosted by the cron deploy at https://web.theplanetco.com/email/):
  dist/email/sv.html  dist/email/sv.txt
  dist/email/us.html  dist/email/us.txt
Images live in dist/email/img/ (absolute URLs so they load in mail clients).
"""
import html, os

BASE = "https://web.theplanetco.com/email/img/"
OUT = os.path.join(os.path.dirname(__file__), "..", "dist", "email")
NAVY, MINT, INK, MUTED, LINE, TINT = "#143659", "#92C5B4", "#1d2733", "#5f6b78", "#e3e8ec", "#eef6f3"
FONT = "Arial,Helvetica,sans-serif"

EMAILS = {
    "sv": dict(
        lang="sv",
        title="Planet Creative Marketing",
        preheader="Fyra hemsidor vi byggt i Sverige i höst, och ett erbjudande som gäller året ut.",
        greeting="Hej,",
        intro=[
            "Jag heter Mohammed och jobbar på Planet Creative Marketing. Vi är en byrå som bygger hemsidor, "
            "tar fram varumärken och sköter marknadsföring åt företag. I höst har vi gjort flera nya hemsidor "
            "för svenska företag, och jag ville höra om det kan vara aktuellt för er också.",
            "Här är några av dem:",
        ],
        sites=[
            ("gms.jpg", "GMS Säkerhet, Umeå", "Bevakningsföretag. Ny hemsida på svenska och engelska.", "https://gmsakerhet.com/", "gmsakerhet.com"),
            ("dantel.jpg", "Ateljé Dantel, Umeå", "Webbutik för brud- och festklänningar, med tidsbokning.", "https://ateljedantel.se/", "ateljedantel.se"),
            ("alashi.jpg", "Alashi, Umeå", "Skomakare, skrädderi och kemtvätt. Byggd för att synas lokalt på Google.", "https://alashi.se/", "alashi.se"),
            ("norraid-sv.jpg", "NorrAid Africa", "Insamlingsplattform med adminpanel, på flera språk.", "https://norraid.com/sv/", "norraid.com"),
        ],
        inc_title="Det här ingår",
        includes=[
            "En komplett hemsida, designad för ert företag och med de funktioner ni behöver, till exempel bokning, webbutik, offertförfrågan eller flera språk",
            "En egen adminpanel där ni själva ändrar texter, bilder, produkter och priser",
            "Hög säkerhet med SSL, skydd mot spam och intrång samt regelbundna säkerhetskopior",
            "Snabb och mobilanpassad, byggd för att hittas på Google",
            "Hosting och domän utan kostnad första året",
        ],
        old_label="Ordinarie pris", old_price="16 000 kr",
        new_label="Just nu", new_price="13 500 kr",
        offer_note="Engångspris. Inga löpande kostnader första året. Gäller beställningar till och med 31 december.",
        scarcity="Vi tar bara in ett fåtal nya projekt åt gången, så att varje kund får vår fulla uppmärksamhet.",
        cta_text="Vill du att jag tittar på er nuvarande hemsida och skickar två, tre konkreta förbättringsförslag? "
                 "Det kostar ingenting och förpliktar inte till något. Svara bara på det här mejlet.",
        button="Se fler av våra projekt", button_url="https://web.theplanetco.com/en/",
        signoff="Med vänlig hälsning,",
        footer="Planet Creative Marketing, New Cairo, Egypten. Du får det här mejlet eftersom er e-postadress finns "
               "publicerad som företagskontakt. Vill du inte få fler mejl från oss?",
        unsub_text="Avregistrera dig här", unsub_subject="Avregistrera",
        unsub_plain="Svara med ordet \"Avregistrera\" så tar vi bort er adress direkt.",
    ),
    "us": dict(
        lang="en",
        title="Planet Creative Marketing",
        preheader="A complete website with admin panel, hosting and domain included. $999 for a short time.",
        greeting="Hi,",
        intro=[
            "I'm Mohammed from Planet Creative Marketing. We're an agency that builds websites, creates brands "
            "and runs marketing for growing companies, and I wanted to share an offer we're running right now.",
            "For <b>$999</b> instead of $1,455, we'll build you a complete website that's ready to bring in customers.",
        ],
        sites_title="A few recent builds",
        sites=[
            ("gms-en.jpg", "GMS Security", "Security company. Bilingual site with quote requests.", "https://gmsakerhet.com/en/", "gmsakerhet.com"),
            ("dantel-en.jpg", "Ateljé Dantel", "Bridal and evening wear store with online booking.", "https://ateljedantel.se/?lang=en", "ateljedantel.se"),
            ("alashi-en.jpg", "Alashi", "Local service business, built to rank on Google.", "https://alashi.se/en/", "alashi.se"),
            ("norraid-en.jpg", "NorrAid Africa", "Donation platform with admin panel, in several languages.", "https://norraid.com/en/", "norraid.com"),
        ],
        inc_title="What you get",
        includes=[
            "A custom website designed around your business, with the features you need: booking, online store, quote forms, multiple languages",
            "Your own admin panel to update text, photos, products and prices yourself",
            "Built secure: SSL, spam and intrusion protection, regular backups",
            "Fast, mobile-first and set up to rank on Google",
            "Hosting and a domain free for the first year",
        ],
        old_label="Regular price", old_price="$1,455",
        new_label="Limited-time price", new_price="$999",
        offer_note="One-time payment. No running costs in year one. Available until December 15 only.",
        scarcity="We only take on a handful of projects at this price, so each client gets our full attention.",
        cta_text="Want me to take a quick look at your current site and send you 2 or 3 specific ideas to improve it? "
                 "It's free, with no strings attached. Just reply to this email.",
        button="See more of our work", button_url="https://web.theplanetco.com/en/",
        signoff="Best,",
        footer="Planet Creative Marketing, New Cairo, Egypt. You're receiving this because your email is listed "
               "publicly as a business contact. Don't want to hear from us again?",
        unsub_text="Unsubscribe here", unsub_subject="Unsubscribe",
        unsub_plain="Reply \"unsubscribe\" and we'll remove your address right away.",
    ),
}

SIGNATURE = ("Mohammed", "Planet Creative Marketing", "web.theplanetco.com", "info@theplanetco.com")


def p(text, extra=""):
    return (f'<p style="margin:0 0 16px;font-family:{FONT};font-size:15px;line-height:24px;color:{INK};{extra}">'
            f"{text}</p>")


def site_cell(s):
    img, name, desc, url, label = s
    return f"""<td class="col" width="50%" valign="top" style="padding:0 8px 20px;">
  <a href="{url}" style="text-decoration:none;"><img src="{BASE}{img}" width="264" alt="{html.escape(name)}" style="display:block;width:100%;max-width:264px;height:auto;border:1px solid {LINE};border-radius:6px;"></a>
  <p style="margin:10px 0 2px;font-family:{FONT};font-size:14px;line-height:20px;font-weight:bold;color:{NAVY};">{html.escape(name)}</p>
  <p style="margin:0 0 4px;font-family:{FONT};font-size:13px;line-height:19px;color:{MUTED};">{html.escape(desc)}</p>
  <a href="{url}" style="font-family:{FONT};font-size:13px;line-height:19px;color:{NAVY};text-decoration:underline;">{label}</a>
</td>"""


def build_html(e):
    sites = e["sites"]
    rows = "".join(f"<tr>{site_cell(sites[i])}{site_cell(sites[i+1])}</tr>" for i in range(0, len(sites), 2))
    intro = "".join(p(t) for t in e["intro"])
    sites_title = p(f'<b>{e["sites_title"]}:</b>') if e.get("sites_title") else ""
    lis = "".join(
        f'<tr><td valign="top" style="padding:0 10px 10px 0;font-family:{FONT};font-size:15px;line-height:24px;color:{MINT};">&#9679;</td>'
        f'<td style="padding:0 0 10px;font-family:{FONT};font-size:15px;line-height:24px;color:{INK};">{html.escape(t)}</td></tr>'
        for t in e["includes"])
    unsub = f'mailto:info@theplanetco.com?subject={e["unsub_subject"]}'
    name, company, web, mail = SIGNATURE
    return f"""<!DOCTYPE html>
<html lang="{e['lang']}" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<meta name="x-apple-disable-message-reformatting">
<title>{e['title']}</title>
<style>
  @media only screen and (max-width:620px) {{
    .wrap {{ width:100% !important; }}
    .pad {{ padding-left:20px !important; padding-right:20px !important; }}
    .col {{ display:block !important; width:100% !important; padding-left:0 !important; padding-right:0 !important; }}
    .col img {{ max-width:100% !important; }}
  }}
</style>
</head>
<body style="margin:0;padding:0;background:#f4f6f8;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">{html.escape(e['preheader'])}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4f6f8;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" class="wrap" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;background:#ffffff;border-radius:8px;">
  <tr><td class="pad" style="padding:28px 40px 20px;border-bottom:1px solid {LINE};">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
      <td valign="middle" style="padding-right:12px;"><img src="{BASE}planet-mark.png" width="40" height="40" alt="Planet" style="display:block;width:40px;height:40px;"></td>
      <td valign="middle" style="font-family:{FONT};">
        <div style="font-size:17px;line-height:20px;font-weight:bold;letter-spacing:2px;color:{NAVY};">PLANET</div>
        <div style="font-size:12px;line-height:16px;color:#5b9c87;">Creative Marketing</div>
      </td>
    </tr></table>
  </td></tr>
  <tr><td class="pad" style="padding:32px 40px 8px;">
    {p(e['greeting'])}
    {intro}
    {sites_title}
  </td></tr>
  <tr><td class="pad" style="padding:0 32px 4px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">{rows}</table>
  </td></tr>
  <tr><td class="pad" style="padding:8px 40px 0;">
    <p style="margin:0 0 14px;font-family:{FONT};font-size:16px;line-height:24px;font-weight:bold;color:{NAVY};">{e['inc_title']}</p>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0">{lis}</table>
  </td></tr>
  <tr><td class="pad" style="padding:16px 40px 8px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:{TINT};border-left:4px solid {MINT};border-radius:6px;">
      <tr><td style="padding:20px 24px;font-family:{FONT};">
        <div style="font-size:13px;line-height:20px;color:{MUTED};">{e['old_label']}: <span style="text-decoration:line-through;">{e['old_price']}</span></div>
        <div style="font-size:15px;line-height:22px;color:{INK};margin-top:4px;">{e['new_label']}: <span style="font-size:26px;line-height:34px;font-weight:bold;color:{NAVY};">{e['new_price']}</span></div>
        <div style="font-size:13px;line-height:20px;color:{MUTED};margin-top:8px;">{e['offer_note']}</div>
      </td></tr>
    </table>
  </td></tr>
  <tr><td class="pad" style="padding:20px 40px 8px;">
    {p(e['scarcity'])}
    {p(e['cta_text'])}
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 24px;"><tr>
      <td style="background:{NAVY};border-radius:6px;">
        <a href="{e['button_url']}" style="display:inline-block;padding:12px 22px;font-family:{FONT};font-size:14px;font-weight:bold;color:#ffffff;text-decoration:none;">{e['button']}</a>
      </td></tr></table>
    {p(e['signoff'], 'margin-bottom:4px;')}
    <p style="margin:0 0 28px;font-family:{FONT};font-size:15px;line-height:22px;color:{INK};">
      <b>{name}</b><br>{company}<br>
      <a href="https://{web}" style="color:{NAVY};">{web}</a> &middot; <a href="mailto:{mail}" style="color:{NAVY};">{mail}</a>
    </p>
  </td></tr>
  <tr><td class="pad" style="padding:18px 40px 26px;border-top:1px solid {LINE};">
    <p style="margin:0;font-family:{FONT};font-size:11px;line-height:17px;color:#8a95a1;">{e['footer']} <a href="{unsub}" style="color:#8a95a1;text-decoration:underline;">{e['unsub_text']}</a>.</p>
  </td></tr>
</table>
</td></tr>
</table>
</body>
</html>
"""


def strip(t):
    return t.replace("<b>", "").replace("</b>", "")


def build_txt(e):
    L = [e["greeting"], ""]
    for t in e["intro"]:
        L += [strip(t), ""]
    if e.get("sites_title"):
        L += [e["sites_title"] + ":", ""]
    for _, name, desc, url, _ in e["sites"]:
        L += [f"- {name}: {desc}", f"  {url}"]
    L += ["", e["inc_title"] + ":"]
    L += [f"- {t}" for t in e["includes"]]
    L += ["", f"{e['old_label']}: {e['old_price']}", f"{e['new_label']}: {e['new_price']}", e["offer_note"], "",
          e["scarcity"], "", e["cta_text"], "", f"{e['button']}: {e['button_url']}", "",
          e["signoff"], *SIGNATURE, "", "--", e["footer"] + " " + e["unsub_plain"]]
    return "\n".join(L) + "\n"


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for key, e in EMAILS.items():
        open(os.path.join(OUT, f"{key}.html"), "w", encoding="utf-8").write(build_html(e))
        open(os.path.join(OUT, f"{key}.txt"), "w", encoding="utf-8").write(build_txt(e))
        print("built", key)
