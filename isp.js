// Who is your internet provider? Asks free lookup services in turn; the first that answers wins.
// Each one only sees this browser's public address, the same as any website you open.

const ISP = (() => {
  // Registry names are often old or legal names. These are the names people know.
  const BRANDS = {
    29614: 'Telecel Ghana',
  };

  const SOURCES = [
    ['https://ipwho.is/', (d) => d.success !== false && {
      asn: d.connection && d.connection.asn, name: d.connection && (d.connection.isp || d.connection.org),
      city: d.city, country: d.country_code }],
    ['https://ipinfo.io/json', (d) => {
      const m = /^AS(\d+)\s+(.*)$/.exec(d.org || '');
      return { asn: m && +m[1], name: m ? m[2] : d.org, city: d.city, country: d.country };
    }],
    ['https://ipapi.co/json/', (d) => !d.error && {
      asn: d.asn && +String(d.asn).replace(/\D/g, ''), name: d.org, city: d.city, country: d.country_code }],
  ];

  function tidy(name) {
    if (!name) return '';
    let n = String(name).replace(/\bAS\d+\b/gi, '')
      .replace(/\b(limited|ltd\.?|llc|inc\.?|plc|company|co\.|corporation|as international transit|international transit)\b/gi, '')
      .replace(/\s{2,}/g, ' ').replace(/[\s,.-]+$/, '').trim();
    if (n === n.toUpperCase()) n = n.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
    return n;
  }

  async function lookup() {
    for (const [url, read] of SOURCES) {
      try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 4000);
        const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
        clearTimeout(t);
        if (!res.ok) continue;
        const r = read(await res.json());
        if (!r || !r.name) continue;
        return { asn: r.asn || null, name: BRANDS[r.asn] || tidy(r.name), city: r.city || '', country: r.country || '' };
      } catch {}
    }
    return null;
  }

  return { lookup, tidy };
})();

if (typeof module !== 'undefined') module.exports = ISP;
