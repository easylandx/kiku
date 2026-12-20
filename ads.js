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

  // Home banner: a different theme (photo + copy angle) on each visit
  const HOME_THEMES = [
    { term: "vinyl record player", angle: "the warmth of vinyl" },
    { term: "live music concert", angle: "the energy of live concerts" },
    { term: "music studio headphones", angle: "private headphone listening" },
    { term: "acoustic guitar", angle: "acoustic sounds" },
    { term: "jazz saxophone", angle: "late-night jazz" },
    { term: "piano keys", angle: "piano music" },
    { term: "drum kit", angle: "rhythm and groove" },
    { term: "analog synthesizer", angle: "electronic textures" },
    { term: "cassette tape", angle: "nostalgic mixtapes" },
    { term: "symphony orchestra", angle: "orchestral music" },
    { term: "festival crowd music", angle: "festival nights" },
    { term: "microphone stage", angle: "singers and stages" },
    { term: "vintage radio", angle: "radio discoveries" },
    { term: "choir singers", angle: "voices together" },
    { term: "dj turntable", angle: "dance floors and DJs" },
    { term: "guitar amplifier", angle: "loud guitars" },
    { term: "violin", angle: "strings" },
    { term: "street musician", angle: "street music" }
  ];
  function pickRandom(list) { return list[Math.floor(Math.random() * list.length)]; }
  function lastGet(k) { try { return localStorage.getItem(k) || ""; } catch (_) { return ""; } }
  function lastSet(k, v) { try { localStorage.setItem(k, String(v).slice(0, 200)); } catch (_) {} }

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

  async function searchCommons(term, pick = 1) {
    let list = imageCache.get(term);
    if (!list) {
      const endpoint = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
        "filetype:bitmap " + term
      )}&gsrnamespace=6&gsrlimit=20&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=640&format=json&origin=*`;
      const response = await fetchTimeout(endpoint, { headers: { "Accept": "application/json" } }, 10000);
      if (!response.ok) return null;
      const data = await response.json();
      // Best match first: Commons returns an "index" rank that Object.values() would otherwise lose
      const pages = Object.values(data?.query?.pages || {}).sort((x, y) => (x.index || 0) - (y.index || 0));
      list = [];
      for (const page of pages) {
        const info = page?.imageinfo?.[0];
        const imageUrl = info?.thumburl || info?.url;
        const title = String(page.title || "");
        if (!imageUrl || !/^https:\/\//i.test(imageUrl) || !GOOD_URL.test(imageUrl)) continue;
        if (BAD_TITLE.test(title)) continue;
        list.push({
          url: imageUrl,
          title: title || "Wikimedia Commons image",
          pageUrl: `https://commons.wikimedia.org/wiki/${encodeURIComponent((title || "").replace(/ /g, "_"))}`,
          artist: String(info?.extmetadata?.Artist?.value || "").replace(/<[^>]*>/g, "").slice(0, 180),
          license: String(info?.extmetadata?.LicenseShortName?.value || "").slice(0, 60)
        });
      }
      imageCache.set(term, list);
    }
    if (!list.length) return null;
    // choose randomly among the best `pick` results, avoiding the photo shown last time
    const last = lastGet("kiku_last_ad_img");
    let pool = list.slice(0, Math.max(1, pick));
    const fresh = pool.filter(x => x.title !== last);
    if (fresh.length) pool = fresh;
    return pickRandom(pool);
  }

  async function fetchWikimediaImage(terms, pick = 1) {
    const list = [...new Set((Array.isArray(terms) ? terms : [terms]).filter(Boolean))];
    for (const term of list) {
      try {
        const found = await searchCommons(term, pick);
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
    const isHome = context === "music, listening and audio culture";
    let theme = null;
    let adContext = context;
    let guess = guessPhotoTerm(context);
    let pick = 3;                                   // searches: random among the 3 best matches
    if (isHome) {
      // no search yet: rotate themes, and never repeat the one from the previous visit
      const lastTheme = lastGet("kiku_last_ad_theme");
      const options = HOME_THEMES.filter(t => t.term !== lastTheme);
      theme = pickRandom(options.length ? options : HOME_THEMES);
      lastSet("kiku_last_ad_theme", theme.term);
      adContext = `${context}. Angle for this banner: ${theme.angle}`;
      guess = theme.term;
      pick = 10;                                    // home: random among the 10 best matches
    }
    // Start the photo search while the AI writes the text
    const guessImage = guess ? fetchWikimediaImage([guess], pick) : Promise.resolve(null);
    guessImage.catch(() => {});
    const ad = await generateAdCopy(workerUrl, adContext, lang);
    const image = (await guessImage) || (await fetchWikimediaImage([ad.query, ...shuffled(DEFAULT_IMAGE_QUERIES)], pick));
    if (image?.title) lastSet("kiku_last_ad_img", image.title);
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
