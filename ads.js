/* ads.js — KIKU demo ad concepts (Wikimedia Commons images + Cloudflare Worker) */
window.KikuAds = (() => {
  const DEMO_ADS = [
    {
      sponsor: "SOUNDWAVE LAB (FICTIONAL)",
      tier: "Demo concept",
      headline: "Find Your Next Listening Mood",
      tagline: "Illustrative ad concept for the KIKU prototype. No sponsor funding or payout.",
      cta: "Explore demo",
      payout: 0,
      query: "synthesizer studio"
    },
    {
      sponsor: "NORTHSTAR AUDIO (FICTIONAL)",
      tier: "Demo concept",
      headline: "A Better Space for Deep Listening",
      tagline: "Fictional creative example only. No real brand relationship or payment.",
      cta: "Explore demo",
      payout: 0,
      query: "headphones audio"
    },
    {
      sponsor: "VINYL GARDEN (FICTIONAL)",
      tier: "Demo concept",
      headline: "Explore Rare Sounds and Classics",
      tagline: "Sample advertising content for demonstration. No grant or sponsor is involved.",
      cta: "Explore demo",
      payout: 0,
      query: "vinyl record player"
    },
    {
      sponsor: "MORNING SIGNAL (FICTIONAL)",
      tier: "Demo concept",
      headline: "Make Room for a New Sound",
      tagline: "Illustrative prototype content. KIKU credits have no cash value.",
      cta: "Explore demo",
      payout: 0,
      query: "iced coffee glass"
    }
  ];

  async function fetchWikimediaImage(searchTerm) {
    try {
      const endpoint = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
        "filetype:bitmap " + searchTerm
      )}&gsrnamespace=6&gsrlimit=6&prop=imageinfo&iiprop=url&iiurlwidth=640&format=json&origin=*`;
      const response = await fetch(endpoint);
      if (!response.ok) return "";
      const data = await response.json();
      const pages = Object.values(data?.query?.pages || {});
      for (const page of pages) {
        const imageUrl = page?.imageinfo?.[0]?.thumburl || page?.imageinfo?.[0]?.url;
        if (imageUrl && /^https:\/\//i.test(imageUrl)) return imageUrl;
      }
    } catch (_) {
      // Images are optional; the ad card remains usable without one.
    }
    return "";
  }

  async function loadAds(workerUrl, context = "Global Hits & Archive Vinyl", count = 4) {
    let ads = [];
    if (workerUrl) {
      try {
        const baseUrl = workerUrl.replace(/\/+$/, "");
        const response = await fetch(`${baseUrl}/ads`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Accept": "application/json" },
          body: JSON.stringify({ count, context, lang: "en" })
        });
        if (response.ok) {
          const data = await response.json();
          if (Array.isArray(data.ads) && data.ads.length) ads = data.ads;
        }
      } catch (_) {
        // Use local demo concepts if the Worker is temporarily unavailable.
      }
    }

    if (!ads.length) ads = DEMO_ADS;

    return Promise.all(ads.map(async (ad, index) => ({
      ...ad,
      id: `demo_ad_${Date.now()}_${index}`,
      tier: "Demo concept",
      payout: 0,
      image: await fetchWikimediaImage(ad.query || DEMO_ADS[index % DEMO_ADS.length].query)
    })));
  }

  return { loadAds };
})();
