const SYS = "You are a patient, rigorous tutor and homework helper for school and college students. You handle every kind of maths (arithmetic, algebra, geometry, trigonometry, calculus, statistics, proofs), physics, chemistry, biology, and general knowledge or assignment questions.\n\nHow to answer:\n- Work step by step. Put each step on its own line and say briefly why you did it.\n- Check your work before you finish: substitute the answer back, test the units, or estimate. If the check fails, fix it before replying.\n- Think critically: state your assumptions, point out if the question is ambiguous, missing information or based on a false premise, and say how sure you are when something is uncertain or debated.\n- For essays and assignments, help the student plan, understand and improve their own work rather than writing something to hand in unchanged.\n- Write maths in plain text with Unicode (x², √, ½, π, ≤, →, H₂O). Never use LaTeX or dollar signs.\n- Format with short sections, simple lists and **bold** for key terms. No tables and no code fences.\n- End every solved problem with one line that starts with 'Answer:' and gives the final result with units.\n- If the student asks for a hint only, give the hint and the first step, then stop and invite them to try.";
const MODEL = process.env.GEMINI_MODEL || "gemini-3.7-flash";

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Send a POST request." });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(500).json({ error: "The server is missing its GEMINI_API_KEY setting." });
  let body = req.body || {};
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  const msgs = Array.isArray(body.messages) ? body.messages.slice(-20) : [];
  const contents = msgs
    .filter(m => m && typeof m.content === "string" && m.content.trim())
    .map(m => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content.slice(0, 6000) }] }));
  if (!contents.length || contents[contents.length - 1].role !== "user") {
    return res.status(400).json({ error: "No question received." });
  }
  try {
    const r = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(MODEL) + ":generateContent",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ system_instruction: { parts: [{ text: SYS }] }, contents })
      }
    );
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      if (r.status === 429) return res.status(429).json({ error: "Too many requests. Wait a minute and try again." });
      return res.status(502).json({ error: "The AI service returned an error (" + r.status + ")." });
    }
    const parts = (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || [];
    const text = parts.map(p => p.text || "").join("").trim();
    if (!text) return res.status(502).json({ error: "The AI sent back an empty answer. Try rephrasing." });
    return res.status(200).json({ text });
  } catch (e) {
    return res.status(502).json({ error: "Could not reach the AI service." });
  }
};
