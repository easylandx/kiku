/* ads.js — KIKU banner: Pollinations-generated copy + Wikimedia Commons imagery */
window.KikuAds = (() => {
  const DEFAULT_IMAGE_QUERIES = [
    "music studio headphones",
    "vinyl record player",
    "live music concert",
    "audio synthesizer"
  ];

  function extractJson(text) {
    const raw = String(text || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    try { return JSON.parse(raw); } catch (_) {}
    const match = raw.match(/\{[\s\S]*\}/);
    if (match) {
      try { return JSON.parse(match[0]); } catch (_) {}
    }
    return null;
  }

  async function generateAdCopy(workerUrl, context, lang = "en") {
    const baseUrl = String(workerUrl || "").replace(/\/+$/, "");
    if (!baseUrl) throw new Error("Cloudflare Worker URL is not configured");

    const prompt = [
      "Create ONE fresh, concise promotional banner concept for a music discovery and listening platform called KIKU.",
      `Current context: ${context}.`,
      "Return ONLY valid JSON with exactly these string keys: sponsor, headline, tagline, cta, imageQuery.",
      "Keep sponsor as a short editorial label, not a real company or a claim of a real sponsor.",
      "Headline: 4–9 words. Tagline: one engaging sentence, maximum 18 words. CTA: 1–3 words.",
      "imageQuery: 2–5 concrete English keywords suitable for finding a relevant photograph on Wikimedia Commons.",
      "Do not mention demo concepts, fictional companies, payments, payouts, guaranteed earnings, or invented product facts.",
      `Write the visible banner text in ${lang === "es" ? "Spanish" : "English"}.`
    ].join(" ");

    const response = await fetch(`${baseUrl}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({
        messages: [
          { role: "system", content: "You are a concise advertising copywriter. Follow the requested JSON schema exactly." },
          { role: "user", content: prompt }
        ],
        track: "KIKU sponsor banner creative",
        user: "KIKU Banner",
        lang
      })
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.reply) {
      const detail = data?.error?.message || `Pollinations Worker returned HTTP ${response.status}`;
      throw new Error(detail);
    }

    const parsed = extractJson(data.reply);
    if (parsed && (parsed.headline || parsed.tagline)) {
      return {
        sponsor: String(parsed.sponsor || "KIKU LISTENING SPOTLIGHT").slice(0, 60),
        headline: String(parsed.headline || "").slice(0, 100),
        tagline: String(parsed.tagline || "").slice(0, 220),
        cta: String(parsed.cta || "Discover").slice(0, 28),
        query: String(parsed.imageQuery || context || "music").slice(0, 100)
      };
    }

    // If the model returns plain text instead of JSON, still use its generated copy.
    const lines = String(data.reply).split(/\n+/).map(line => line.replace(/^[-*#\s]+/, "").trim()).filter(Boolean);
    if (!lines.length) throw new Error("Pollinations returned empty banner text");
    return {
      sponsor: "KIKU LISTENING SPOTLIGHT",
      headline: lines[0].slice(0, 100),
      tagline: (lines.slice(1).join(" ") || "Discover a new sound and explore something different today.").slice(0, 220),
      cta: "Discover",
      query: context || "music"
    };
  }

  async function fetchWikimediaImage(searchTerm) {
    const terms = [searchTerm, ...DEFAULT_IMAGE_QUERIES].filter(Boolean);
    for (const term of [...new Set(terms)]) {
      try {
        const endpoint = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
          "filetype:bitmap " + term
        )}&gsrnamespace=6&gsrlimit=8&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=900&format=json&origin=*`;
        const response = await fetch(endpoint, { headers: { "Accept": "application/json" } });
        if (!response.ok) continue;
        const data = await response.json();
        const pages = Object.values(data?.query?.pages || {});
        for (const page of pages) {
          const info = page?.imageinfo?.[0];
          const imageUrl = info?.thumburl || info?.url;
          if (!imageUrl || !/^https:\/\//i.test(imageUrl)) continue;
          const title = String(page.title || "Wikimedia Commons image");
          return {
            url: imageUrl,
            title,
            pageUrl: `https://commons.wikimedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`,
            artist: String(info?.extmetadata?.Artist?.value || "").replace(/<[^>]*>/g, "").slice(0, 180),
            license: String(info?.extmetadata?.LicenseShortName?.value || "").slice(0, 60)
          };
        }
      } catch (_) {
        // Try the next Wikimedia search phrase.
      }
    }
    return null;
  }

  async function loadAds(workerUrl, context = "music, listening and audio culture", count = 1) {
    const lang = (navigator.language || "en").toLowerCase().startsWith("es") ? "es" : "en";
    // Generate the text through the existing Cloudflare Worker chat route (Pollinations).
    const ad = await generateAdCopy(workerUrl, context, lang);
    const image = await fetchWikimediaImage(ad.query);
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

  return { loadAds };
})();
