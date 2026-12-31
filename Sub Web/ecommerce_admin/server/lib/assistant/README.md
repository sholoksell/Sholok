# Sholok Suggestion

Guest-only, read-only shopping assistant. API: `GET /api/assistant/status`, `POST /api/assistant/chat`.
Widget: `src/components/assistant/` (portal homepage). Tests: `node --test test/assistant.test.js`.

## Keys (server `.env`, never in git)
`GEMINI_API_KEY`, `GROQ_API_KEY`: run `bash deploy/set-ai-keys.sh` on the server.
Use keys from accounts without billing. Without keys, product search, comparison, calculator,
delivery charge, public policy, order status and photo search still work; free chat is off.
Photo search (`visual.js`) compares with the product photos in `uploads/`: it recognises the same
photo and offers look-alikes, but does not name what is in an unrelated picture.

## Optional settings
`ASSISTANT_PROVIDER_ORDER` (default `gemini,groq`), `ASSISTANT_GEMINI_MODEL`, `ASSISTANT_GROQ_MODEL`
(only models listed as free in `providers.js` are accepted), `ASSISTANT_GEMINI_DAILY` (450),
`ASSISTANT_GROQ_DAILY` (95). Usage counts: `.assistant-usage.json` next to `index.js`.

## Limits
12 requests/minute and 150/day per IP, 10 photos/hour, 500 characters per message.

## Not available
External web search: no free option (Gemini 3 grounding is paid; Groq compound was retired).
