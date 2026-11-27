"""Build the static DemandRadar public recovery site using the standard library."""

import argparse
from html import escape
from pathlib import Path
from xml.etree import ElementTree

ORIGIN = "https://demandradar.app"
NAV = (("/", "Overview"), ("/demo", "Research walkthrough"), ("/pricing", "Plans"))
STATUS = "Account access, live research and checkout are temporarily unavailable."


def page(path, title, description, content):
    canonical = ORIGIN + (path or "")
    canonical_tags = (
        f'<link rel="canonical" href="{canonical}">'
        f'<meta property="og:url" content="{canonical}">'
        if path else '<meta name="robots" content="noindex">'
    )
    navigation = "".join(
        f'<a href="{url}"' + (' aria-current="page"' if url == path else '') + f'>{label}</a>'
        for url, label in NAV
    )
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{escape(title)}</title>
<meta name="description" content="{escape(description, quote=True)}">
{canonical_tags}
<meta property="og:type" content="website">
<meta property="og:site_name" content="DemandRadar">
<meta property="og:title" content="{escape(title, quote=True)}">
<meta property="og:description" content="{escape(description, quote=True)}">
<link rel="stylesheet" href="/site.css">
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header>
  <div class="wrap bar">
    <a class="brand" href="/">DemandRadar</a>
    <nav aria-label="Main">{navigation}</nav>
  </div>
</header>
<main id="main" class="wrap">{content}</main>
</body>
</html>
"""


HOME = f"""
<section class="hero">
  <h1>Find market gaps before your competitors</h1>
  <p>DemandRadar brings together competitor ads and customer discussions to help you identify unserved needs and evaluate your next product idea.</p>
  <a class="action" href="/demo">Explore the research walkthrough</a>
</section>
<p class="status"><strong>Service status.</strong> {STATUS}</p>
<section>
  <h2>What to look for in a market gap</h2>
  <div class="grid">
    <article><h3>Competitor positioning</h3><p>Compare how existing products describe their audiences, offers and benefits. Look for patterns in the promises made across ads.</p></article>
    <article><h3>Customer frustrations</h3><p>Review discussions for recurring problems, objections and workarounds. Keep the language customers use so you can connect each finding to its source.</p></article>
    <article><h3>Opportunities to test</h3><p>Compare customer needs with existing offers. Note which gaps have enough evidence to justify testing a product idea, message or campaign.</p></article>
  </div>
</section>
"""

DEMO = f"""
<section class="hero">
  <h1>Market gap research walkthrough</h1>
  <p>Follow the DemandRadar research workflow from a niche question to an idea you can test. Expand each step to see what you would review in a report.</p>
</section>
<p class="status"><strong>Service status.</strong> {STATUS} This walkthrough runs in your browser.</p>
<section class="steps" aria-label="Research steps">
  <details open><summary>Define a niche and research question</summary><p>Start with a prospective customer, problem and market. Write what you need to learn, such as which common workflow still needs a workaround. Identify a few products competing for the same audience.</p></details>
  <details><summary>Review competitor ads and customer discussions</summary><p>Record recurring offers and ad messages, then compare them with complaints, questions and requests in customer discussions. Keep the source and date with each observation. Prioritize themes you can trace to multiple independent sources.</p></details>
  <details><summary>Turn the evidence into a test</summary><p>For each gap, describe who experiences it, what products fail to address, and which evidence supports your conclusion. Choose a focused test, such as a customer interview or a landing-page message, and note what evidence would change your mind.</p></details>
</section>
"""

PLANS = (
    ("Starter", "2", "Full research dossiers and email support."),
    ("Builder", "10", "Full dossiers, a user-generated content pack, and priority support."),
    ("Agency", "35", "Full dossiers, a user-generated content pack, API access, and dedicated support."),
    ("Studio", "90", "Full dossiers, a user-generated content pack, API access, white-label reports, and an account manager."),
)
PLAN_CARDS = "".join(
    f"<article><h2>{name}</h2><p><strong>{runs} research runs per month</strong></p><p>{features}</p></article>"
    for name, runs, features in PLANS
)
PRICING = f"""
<section class="hero">
  <h1>DemandRadar plans</h1>
  <p>Compare the research limits and features for DemandRadar’s Starter, Builder, Agency and Studio plans.</p>
</section>
<p class="status"><strong>Service status.</strong> {STATUS}</p>
<section class="grid" aria-label="Plans">{PLAN_CARDS}</section>
"""

PAGES = {
    "/": (
        "Market Gap Research and Competitive Analysis | DemandRadar",
        "Research market gaps by comparing competitor advertising and customer discussions. Learn how DemandRadar turns market evidence into ideas you can test.",
        HOME,
    ),
    "/demo": (
        "Market Gap Research Walkthrough | DemandRadar",
        "Follow the DemandRadar workflow from defining a niche to reviewing ads and customer discussions, then use the evidence to design a market test.",
        DEMO,
    ),
    "/pricing": (
        "Compare DemandRadar Research Plans | DemandRadar",
        "Compare DemandRadar Starter, Builder, Agency and Studio research limits, reports, content support and API access.",
        PRICING,
    ),
}

STYLES = """
:root { color-scheme: dark; background: #10101a; color: #f4f2ff; font: 1rem/1.65 system-ui, sans-serif; }
* { box-sizing: border-box; }
body { margin: 0; }
.wrap { max-width: 68rem; margin: auto; padding-inline: clamp(1rem, 4vw, 2.5rem); }
header { border-bottom: 1px solid #34334e; }
.bar { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: .5rem 1.25rem; padding-block: .75rem; }
.brand { font-size: 1.2rem; font-weight: 800; color: #fff; text-decoration: none; }
nav { display: flex; flex-wrap: wrap; gap: .5rem 1.25rem; }
a { color: #d0c3ff; text-underline-offset: .22em; }
a[aria-current] { color: #fff; font-weight: 700; }
a:focus-visible, summary:focus-visible { outline: 2px solid #ffc86a; outline-offset: .25rem; }
.skip { position: absolute; top: .5rem; left: 1rem; transform: translateY(-200%); background: #10101a; padding-inline: .5rem; }
.skip:focus { transform: none; }
main { padding-block-end: 4rem; }
.hero { padding-block: clamp(2.5rem, 8vw, 6rem) 2rem; max-width: 52rem; }
h1 { font-size: clamp(2.25rem, 6.5vw, 4.8rem); line-height: 1.04; letter-spacing: -.045em; margin: 0 0 1.25rem; }
h2, h3 { line-height: 1.25; margin: 0 0 .85rem; }
h2 { font-size: 1.5rem; }
p { margin-block: 0 1rem; color: #ceccdf; }
.hero p { max-width: 43rem; font-size: clamp(1rem, 2vw, 1.24rem); }
.action { display: inline-block; padding: .65em 1em; background: #ccbaff; color: #19102c; border-radius: .5rem; font-weight: 750; }
.status { background: #242039; padding: .75rem 1rem; border-left: .25rem solid #ccbaff; margin-block: 0 2rem; color: #eee8ff; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr)); gap: 1rem; }
article, details { border: 1px solid #34334e; background: #181824; padding: 1rem; border-radius: .75rem; }
article p:last-child, details p:last-child { margin-bottom: 0; }
.steps { max-width: 50rem; }
details + details { margin-top: .65rem; }
summary { cursor: pointer; font-weight: 750; }
details p { margin-top: .75rem; }
"""

HEADERS = """/*
  Content-Security-Policy: default-src 'none'; style-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()

https://:deployment.demandradar-public.pages.dev/*
  X-Robots-Tag: noindex
https://demandradar-public.pages.dev/*
  X-Robots-Tag: noindex
"""


def build(output):
    output.mkdir(parents=True, exist_ok=False)
    sitemap = ElementTree.Element("urlset", xmlns="http://www.sitemaps.org/schemas/sitemap/0.9")
    for path, (title, description, content) in PAGES.items():
        filename = "index.html" if path == "/" else f"{path[1:]}.html"
        (output / filename).write_text(page(path, title, description, content), encoding="utf-8")
        ElementTree.SubElement(ElementTree.SubElement(sitemap, "url"), "loc").text = ORIGIN + path
    ElementTree.ElementTree(sitemap).write(output / "sitemap.xml", encoding="utf-8", xml_declaration=True)
    (output / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {ORIGIN}/sitemap.xml\n", encoding="utf-8")
    (output / "site.css").write_text(STYLES.lstrip(), encoding="utf-8")
    (output / "_headers").write_text(HEADERS, encoding="utf-8")
    (output / "404.html").write_text(
        page(None, "Page unavailable | DemandRadar", STATUS,
             f'<section class="hero"><h1>Page unavailable</h1><p>{STATUS}</p><a href="/">Go to DemandRadar</a></section>'),
        encoding="utf-8",
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="new directory for the generated static site")
    build(parser.parse_args().output)
