const shorteners =
  "bit.ly t.co tinyurl.com goo.gl ow.ly buff.ly lnkd.in is.gd rb.gy rebrand.ly shorturl.at cutt.ly youtu.be amzn.to aka.ms x.gd tiny.cc s.id t.ly trib.al short.io forms.gle linktr.ee".split(
    " ",
  );
const trackers = new Set(
  "fbclid gclid dclid msclkid twclid ttclid yclid igshid igsh mc_cid mc_eid _ga _gl _hsenc _hsmi hsctatracking vero_id vero_conv oly_anon_id oly_enc_id wbraid gbraid srsltid ref_src ref_url sc_cid epik mkt_tok li_fat_id irclickid pk_campaign pk_kwd pk_source pk_medium pk_content pk_cid matomo_campaign matomo_source matomo_medium ml_subscriber ml_subscriber_hash".split(
    " ",
  ),
);
function parseLink(raw, base) {
  try {
    const url = new URL(raw, base);
    return /^https?:$/.test(url.protocol) ? url : null;
  } catch {
    return null;
  }
}
function domain(host) {
  return Domains.getDomain(host, { allowPrivateDomains: true }) || host;
}
function clean(url) {
  const names = [...url.searchParams.keys()];
  const protectedLink =
    url.username ||
    url.password ||
    /\/(auth|login|logout|signin|oauth2?|reset|verify|unsubscribe|sso|callback|magic-link)([./_-]|$)/i.test(
      url.pathname,
    ) ||
    names.some((k) =>
      /^(x-amz-|x-goog-|x-ms-|oauth_|.*token$|sig$|signature$|code$|state$|policy$|key-pair-id$|hmac$|expires$|auth$|saml)/i.test(
        k,
      ),
    );
  if (protectedLink)
    return { cleanedUrl: url.href, removed: [], protectedLink: true };
  const removed = [];
  // Preserve every retained parameter byte, including repeated keys and %20.
  const [head, ...fragment] = url.href.split("#");
  const parts = url.search
    .slice(1)
    .split("&")
    .filter((part) => {
      const name = new URLSearchParams("k=" + part.split("=")[0]).get("k");
      if (!/^utm_/i.test(name) && !trackers.has(name.toLowerCase()))
        return true;
      removed.push(name);
      return false;
    });
  return {
    cleanedUrl: removed.length
      ? head.split("?")[0] +
        (parts.length ? "?" + parts.join("&") : "") +
        (fragment.length ? "#" + fragment.join("#") : "")
      : url.href,
    removed,
  };
}
function inspectLink(url, text, settings, hops) {
  const host = url.hostname.toLowerCase(),
    base = domain(host);
  const warnings = [];
  const match = String(text || "").match(
    /(?:https?:\/\/)?(?:[\p{L}\d-]+\.)+[\p{L}]{2,63}\b/iu,
  );
  if (settings.warnOnMismatch && match) {
    const claim = parseLink(
      /^https?:/i.test(match[0]) ? match[0] : "https://" + match[0],
    );
    if (claim && domain(claim.hostname) !== base)
      warnings.push(
        "Link text names " +
          claim.hostname +
          " but the address belongs to " +
          base +
          ".",
      );
  }
  if (settings.threatIntel) {
    const check = (key, flag, note) => {
      if (flag && settings.heuristics[key] !== false) warnings.push(note);
    };
    const decoded = Domains.toUnicode(host);
    check(
      "punycode",
      host.includes("xn--"),
      "Internationalized domain. Check its spelling.",
    );
    check(
      "lookalike",
      decoded
        .split(".")
        .some(
          (label) =>
            /[a-z]/i.test(label) &&
            /[\p{Script=Cyrillic}\p{Script=Greek}]/u.test(label),
        ),
      "Mixed writing systems in a domain label.",
    );
    check(
      "ipHost",
      /^(\d+\.){3}\d+$/.test(host) || host.startsWith("["),
      "Numeric host address.",
    );
    check(
      "atSign",
      url.username || url.password,
      "The host appears after the @ sign.",
    );
    check(
      "credentials",
      url.password || url.username,
      "Contains embedded credentials.",
    );
    const sub = host.slice(0, -base.length).split(".").filter(Boolean);
    check(
      "suspiciousDomain",
      sub.some((s) =>
        /^(paypal|amazon|google|apple|microsoft|facebook|netflix|instagram|bankofamerica|github)$/.test(
          s,
        ),
      ),
      "Brand name in the subdomain. Check " + base + ".",
    );
    check("deepSubdomains", sub.length >= 4, "Unusually deep subdomains.");
    check("longUrl", url.href.length > 200, "Long address.");
    check(
      "encoded",
      (url.href.match(/%[\da-f]{2}/gi) || []).length >= 8,
      "Many encoded characters.",
    );
    check("port", url.port, "Custom port " + url.port + ".");
    check("manyRedirects", hops >= 6, "Long redirect chain.");
  }
  return { host, base, warnings, ...clean(url) };
}
