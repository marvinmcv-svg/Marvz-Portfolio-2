/* Builds the SEO blocks in index.html from the project list.
   Shared by scripts/seo.js (Node) and the admin page (browser), so both write the same thing. */
(function (root) {
  const SITE = "https://marvz-portfolio.vercel.app";
  const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  function jsonld(projects) {
    const ld = {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "ProfessionalService",
          "@id": `${SITE}/#studio`,
          name: "Marvz Studio",
          url: `${SITE}/`,
          image: `${SITE}/assets/og.jpg`,
          logo: `${SITE}/assets/icon-512.png`,
          description: "Websites, web apps and digital products for schools, restaurants, startups and growing brands.",
          areaServed: "Worldwide",
          knowsAbout: ["Web design", "Web development", "Web apps", "E-commerce", "Multilingual websites", "AI assistants"],
          sameAs: ["https://github.com/marvinmcv-svg"],
        },
        {
          "@type": "ItemList",
          name: "Selected work",
          numberOfItems: projects.length,
          itemListElement: projects.map((p, i) => ({
            "@type": "ListItem",
            position: i + 1,
            item: {
              "@type": "CreativeWork",
              name: p.name,
              url: p.url,
              description: p.desc,
              genre: p.sector,
              image: `${SITE}/assets/work/${p.slug}.webp`,
              creator: { "@id": `${SITE}/#studio` },
            },
          })),
        },
      ],
    };
    return `<script type="application/ld+json">\n${JSON.stringify(ld, null, 1).replace(/</g, "\\u003c")}\n</script>`;
  }

  // caseItems: the <li> lines of the case-study list.
  function noscript(projects, caseItems) {
    return `<noscript>
<section class="noscript">
  <h2>Selected work</h2>
  <ul>
${projects.map((p) => `    <li><a href="${esc(p.url)}">${esc(p.name)}</a> · ${esc(String(p.sector).includes(p.type) ? p.sector : `${p.type} · ${p.sector}`)}. ${esc(p.desc)}</li>`).join("\n")}
  </ul>
  <h2>Case studies</h2>
  <ul>
${caseItems.join("\n")}
  </ul>
</section>
</noscript>`;
  }

  function swap(html, tag, content) {
    const re = new RegExp(`(<!-- ${tag}:start -->)[\\s\\S]*?(<!-- ${tag}:end -->)`);
    if (!re.test(html)) throw new Error(`Missing <!-- ${tag}:start/end --> markers in index.html`);
    return html.replace(re, (_, a, b) => `${a}\n${content}\n${b}`);
  }

  // Reads the case-study <li> lines already in index.html (used by the admin page).
  function existingCaseItems(html) {
    const m = html.match(/<h2>Case studies<\/h2>\s*<ul>\n?([\s\S]*?)\n?\s*<\/ul>/);
    return m ? m[1].split("\n").filter((l) => l.trim()) : [];
  }

  function apply(html, projects, caseItems) {
    html = swap(html, "jsonld", jsonld(projects));
    return swap(html, "noscript", noscript(projects, caseItems || existingCaseItems(html)));
  }

  const api = { SITE, esc, jsonld, noscript, swap, existingCaseItems, apply };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.MarvzSEO = api;
})(this);
