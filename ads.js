/* ads.js — KIKU banner: AI-generated copy + Wikimedia Commons imagery */
window.KikuAds = (() => {
  const DEFAULT_IMAGE_QUERIES = [
    "music studio headphones",
    "vinyl record player",
    "live music concert",
    "audio synthesizer"
  ];

  // Generic photographable subjects tied to what the listener searched for.
  // Commons returns unrelated photos for artist names, so we map to instruments/scenes instead.
  const GENRE_TERMS = [
    [/rock|metal|guitar|blues|punk|grunge|dire straits|queen|beatles|led zeppelin|pink floyd|nirvana/, "electric guitar"],
    [/jazz|swing|bebop|sax|trumpet|miles davis|coltrane/, "jazz saxophone"],
    [/classical|symphony|orchestra|piano|mozart|beethoven|bach|chopin|vivaldi/, "symphony orchestra"],
    [/electronic|edm|synth|techno|house|trance|daft punk|kraftwerk/, "analog synthesizer"],
    [/hip.?hop|rap|\bdj\b|turntable/, "dj turntable"],
    [/folk|country|acoustic|bluegrass/, "acoustic guitar"],
    [/reggae|latin|salsa|reggaeton|afro|bossa|samba|flamenco/, "percussion drums"],
    [/opera|choir|gospel/, "choir singers"],
    [/pop|hits|chart|top songs/, "concert stage"]
  ];
  function guessPhotoTerm(context) {
    const c = String(context || "").toLowerCase();
    for (const [re, term] of GENRE_TERMS) if (re.test(c)) return term;
    return null;
  }

  const BAD_TITLE = /logo|\bmap\b|flag|coat of arms|diagram|poster|album|cover|screenshot|icon|signature|stamp|banknote|chart|sheet music|score|infographic|wordmark/i;
  const GOOD_URL = /\.(jpe?g|png|webp)(\?|$)/i;
  const imageCache = new Map();

  async function fetchTimeout(url, options = {}, ms = 10000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    try { return await fetch(url, { ...options, signal: controller.signal }); }
    finally { clearTimeout(timer); }
  }

  function extractJson(text) {
    const raw = String(text || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    try { return JSON.parse(raw); } catch (_) {}
    const match = raw.match(/\{[\s\S]*\}/);
    if (match) {
      try { return JSON.parse(match[0]); } catch (_) {}
    }
    return null;
  }

  function cleanQuery(q) {
    return String(q || "").replace(/[^\p{L}\p{N}\s-]/gu, " ").replace(/\s+/g, " ").trim().split(" ").slice(0, 4).join(" ");
  }

  function shapeCopy(p, context) {
    return {
      sponsor: String(p.sponsor || "KIKU LISTENING SPOTLIGHT").slice(0, 60),
      headline: String(p.headline || "").slice(0, 100),
      tagline: String(p.tagline || "").slice(0, 220),
      cta: String(p.cta || "Discover").slice(0, 28),
      query: cleanQuery(p.imageQuery || p.query || "") || String(context || "music").slice(0, 100)
    };
  }

  async function generateAdCopy(workerUrl, context, lang = "en") {
    const baseUrl = String(workerUrl || "").replace(/\/+$/, "");
    if (!baseUrl) throw new Error("Cloudflare Worker URL is not configured");

    // 1) Dedicated /banner route (clean JSON, no DJ persona). Falls back to /chat if the Worker is older.
    try {
      const r = await fetchTimeout(`${baseUrl}/banner`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({ context, lang })
      }, 25000);
      if (r.ok) {
        const d = await r.json().catch(() => null);
        if (d && (d.headline || d.tagline)) return shapeCopy(d, context);
      }
    } catch (_) {}

    // 2) Fallback: /chat route
    const prompt = [
      "Create ONE fresh, concise promotional banner concept for a music discovery and listening platform called KIKU.",
      `Current context: ${context}.`,
      "Return ONLY valid JSON with exactly these string keys: sponsor, headline, tagline, cta, imageQuery.",
      "Keep sponsor as a short editorial label, not a real company or a claim of a real sponsor.",
      "Headline: 4–9 words. Tagline: one engaging sentence, maximum 18 words. CTA: 1–3 words.",
      "imageQuery: 2–4 generic English keywords for a Wikimedia Commons photo of an instrument, stage, venue or listening scene that fits the context. NEVER an artist, band, song or person name.",
      "Do not mention demo concepts, fictional companies, payments, payouts, guaranteed earnings, or invented product facts.",
      `Write the visible banner text in ${lang === "es" ? "Spanish" : "English"}.`
    ].join(" ");

    const response = await fetchTimeout(`${baseUrl}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({
        messages: [{ role: "user", content: prompt }],
        track: "KIKU sponsor banner creative",
        user: "KIKU Banner",
        lang
      })
    }, 25000);

    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.reply) {
      const detail = data?.error?.message || `Pollinations Worker returned HTTP ${response.status}`;
      throw new Error(detail);
    }
    const parsed = extractJson(data.reply);
    if (parsed && (parsed.headline || parsed.tagline)) return shapeCopy(parsed, context);
    // Plain text instead of JSON: not reliable enough to show as a banner
    throw new Error("Banner text was not valid JSON");
  }

  async function searchCommons(term) {
    if (imageCache.has(term)) return imageCache.get(term);
    const endpoint = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
      "filetype:bitmap " + term
    )}&gsrnamespace=6&gsrlimit=15&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=640&format=json&origin=*`;
    const response = await fetchTimeout(endpoint, { headers: { "Accept": "application/json" } }, 10000);
    if (!response.ok) return null;
    const data = await response.json();
    // Best match first: Commons returns an "index" rank that Object.values() would otherwise lose
    const pages = Object.values(data?.query?.pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0));
    for (const page of pages) {
      const info = page?.imageinfo?.[0];
      const imageUrl = info?.thumburl || info?.url;
      const title = String(page.title || "");
      if (!imageUrl || !/^https:\/\//i.test(imageUrl) || !GOOD_URL.test(imageUrl)) continue;
      if (BAD_TITLE.test(title)) continue;
      const result = {
        url: imageUrl,
        title: title || "Wikimedia Commons image",
        pageUrl: `https://commons.wikimedia.org/wiki/${encodeURIComponent((title || "").replace(/ /g, "_"))}`,
        artist: String(info?.extmetadata?.Artist?.value || "").replace(/<[^>]*>/g, "").slice(0, 180),
        license: String(info?.extmetadata?.LicenseShortName?.value || "").slice(0, 60)
      };
      imageCache.set(term, result);
      return result;
    }
    return null;
  }

  async function fetchWikimediaImage(terms) {
    const list = [...new Set((Array.isArray(terms) ? terms : [terms]).filter(Boolean))];
    for (const term of list) {
      try {
        const found = await searchCommons(term);
        if (found) return found;
      } catch (_) {
        // Try the next Wikimedia search phrase.
      }
    }
    return null;
  }

  function shuffled(a) {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  async function loadAds(workerUrl, context = "music, listening and audio culture", count = 1) {
    const lang = (navigator.language || "en").toLowerCase().startsWith("es") ? "es" : "en";
    // Start the photo search for a confident genre/instrument match while the AI writes the text
    const guess = guessPhotoTerm(context);
    const guessImage = guess ? fetchWikimediaImage([guess]) : Promise.resolve(null);
    guessImage.catch(() => {});
    const ad = await generateAdCopy(workerUrl, context, lang);
    const image = (await guessImage) || (await fetchWikimediaImage([ad.query, ...shuffled(DEFAULT_IMAGE_QUERIES)]));
    return [{
      ...ad,
      id: `kiku_ad_${Date.now()}`,
      tier: "KIKU SPOTLIGHT",
      payout: 0,
      image: image?.url || "",
      imageTitle: image?.title || "",
      imagePageUrl: image?.pageUrl || "",
      imageArtist: image?.artist || "",
      imageLicense: image?.license || ""
    }];
  }

  return { loadAds, _guessPhotoTerm: guessPhotoTerm };
})();
