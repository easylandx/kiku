/* KIKU Cloudflare Worker — Pollinations proxy
   GET  /       -> service status
   POST /ads    -> { count, context } => { ads: [...] }
   POST /chat   -> { messages, track, user, lang } => { reply, botUser }
   Required Worker secret: POLLINATIONS_KEY
   Optional Worker variable: KIKU_ALLOWED_ORIGIN (exact site origin, e.g. https://kiku.example)
   Also configure Cloudflare rate limiting for /chat and /ads. CORS is not authentication. */

const corsHeaders = (req, env) => {
  const configuredOrigin = String(env.KIKU_ALLOWED_ORIGIN || "").trim();
  const requestOrigin = req.headers.get("Origin") || "";
  const originAllowed = !configuredOrigin || !requestOrigin || requestOrigin === configuredOrigin;
  return {
    allowed: originAllowed,
    headers: {
      "Access-Control-Allow-Origin": configuredOrigin ? (originAllowed ? configuredOrigin : "null") : "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Accept, Authorization",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin"
    }
  };
};

const json = (data, status = 200, cors = {}) => new Response(JSON.stringify(data), {
  status,
  headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
});

const str = (value, maxLength) => String(value ?? "").slice(0, maxLength);

async function ask(messages, env) {
  if (!env.POLLINATIONS_KEY) throw new Error("POLLINATIONS_KEY is not configured in Cloudflare Worker secrets.");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25000);
  try {
    const response = await fetch("https://gen.pollinations.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
        "Authorization": `Bearer ${env.POLLINATIONS_KEY}`
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: "openai/gpt-5.4-nano",
        messages,
        stream: false
      })
    });

    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      const detail = payload?.error?.message || payload?.message || `HTTP ${response.status}`;
      throw new Error(`Pollinations request failed: ${str(detail, 180)}`);
    }

    const content = payload?.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) {
      throw new Error("Pollinations returned an empty or unexpected response.");
    }
    return content.trim();
  } catch (error) {
    if (error?.name === "AbortError") throw new Error("Pollinations request timed out.");
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function parseArray(value) {
  const start = value.indexOf("[");
  const end = value.lastIndexOf("]");
  if (start < 0 || end < start) throw new Error("The ad generator did not return a JSON array.");
  return JSON.parse(value.slice(start, end + 1));
}

async function generateAds(body, env) {
  const count = Math.min(Math.max(Number(body.count) || 4, 1), 6);
  const context = str(body.context || "Pop, Electronic, Lo-Fi & Classic Vinyl", 120);
  const result = await ask([
    {
      role: "system",
      content: "You create clearly fictional DEMO advertisement concepts for a prototype music app. Never claim that a real company, celebrity, charity, foundation, or sponsor funds KIKU. Use invented generic brand names only. Never promise cash, royalties, rewards, or real payouts. Reply ONLY with a valid JSON array, no markdown."
    },
    {
      role: "user",
      content: `Create ${count} fictional demo ad concepts for KIKU. Context: ${context}. Each item must be JSON with: {"sponsor":"invented fictional name","tier":"Demo concept","headline":"max 48 chars","tagline":"max 95 chars; clearly illustrative, no real payout claims","cta":"max 20 chars; e.g. Explore demo","payout":0,"query":"two-word English Wikimedia Commons photo search term"}.`
    }
  ], env);

  const items = parseArray(result).slice(0, count).map(item => ({
    sponsor: "FICTIONAL DEMO SPONSOR",
    tier: "Demo concept",
    headline: str(item.headline, 60) || "Discover a new sound",
    tagline: "Fictional prototype ad. No real sponsor, funding, or payout is involved.",
    cta: "Explore demo",
    payout: 0,
    query: str(item.query, 40) || "headphones audio"
  }));
  return { ads: items };
}

async function chat(body, env) {
  const user = str(body.user || "Listener", 30);
  const track = str(body.track || "Global Top Hits", 100);
  const messages = (Array.isArray(body.messages) ? body.messages : [])
    .filter(message =>
      message &&
      (message.role === "user" || message.role === "assistant") &&
      typeof message.content === "string"
    )
    .slice(-10)
    .map(message => ({ role: message.role, content: message.content.slice(0, 400) }));

  if (!messages.some(message => message.role === "user")) {
    return { error: { message: "No user message" }, httpStatus: 400 };
  }

  const systemPrompt = `You are DJ Ren, the AI host in the KIKU music-app demo. Current listener: "${user}". Track playing: "${track}". KIKU is a prototype: its wallet, listener activity, sponsor cards, and payouts are simulated and have no cash value. Never claim that real users are earning, sponsors are funding the app, or payments are being sent. Reply in the user's language (default English), energetically and concisely in 1-2 short sentences, plain text without markdown.`;
  const reply = await ask([{ role: "system", content: systemPrompt }, ...messages], env);
  return { reply: str(reply, 500).trim(), botUser: "DJ Ren · AI Host" };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = corsHeaders(request, env).headers;
    const originCheck = corsHeaders(request, env);

    if (!originCheck.allowed) {
      return json({ error: { message: "Origin not allowed." } }, 403, cors);
    }
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    try {
      if (request.method === "GET" && url.pathname === "/") {
        return json({
          success: true,
          service: "KIKU demo Worker",
          endpoints: ["POST /ads", "POST /chat"],
          secretConfigured: Boolean(env.POLLINATIONS_KEY),
          originRestrictionConfigured: Boolean(env.KIKU_ALLOWED_ORIGIN)
        }, 200, cors);
      }

      if (request.method !== "POST") {
        return json({ error: { message: "Method not allowed." } }, 405, cors);
      }

      const contentLength = Number(request.headers.get("Content-Length") || 0);
      if (contentLength > 20000) {
        return json({ error: { message: "Request body is too large." } }, 413, cors);
      }

      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: { message: "Invalid JSON." } }, 400, cors);
      }
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return json({ error: { message: "A JSON object is required." } }, 400, cors);
      }

      if (url.pathname === "/ads") {
        const result = await generateAds(body, env);
        return json(result, 200, cors);
      }
      if (url.pathname === "/chat") {
        const result = await chat(body, env);
        const status = result.httpStatus || 200;
        delete result.httpStatus;
        return json(result, status, cors);
      }
      return json({ error: { message: "Not found." } }, 404, cors);
    } catch (error) {
      return json({ error: { message: error?.message || "Unexpected Worker error." } }, 502, cors);
    }
  }
};
