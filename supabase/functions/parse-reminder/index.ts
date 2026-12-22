// Supabase Edge Function: parse-reminder
// Turns natural language into a STRUCTURED DRAFT. It never writes reminders: the app shows the draft,
// asks for anything missing, and only saves after the user confirms.
// Guards: signed-in user, explicit AI consent, per-plan daily limit. The API key stays server-side:
//   supabase secrets set ANTHROPIC_API_KEY=...   (optional: FREE_DAILY_LIMIT, PAID_DAILY_LIMIT, PARSE_MODEL)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') ?? '*', // set ALLOWED_ORIGIN to your web app URL in production
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const TOOL = {
  name: 'propose_reminder',
  description: 'Propose a reminder draft from what the user said. Leave a field null when the user did not say it; list it in "missing". Never guess dates or places.',
  input_schema: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Short imperative task, in the user language' },
      due_local: { type: ['string', 'null'], description: 'Local wall-clock time, ISO "YYYY-MM-DDTHH:mm", in the user time zone. Null if not determinable.' },
      all_day: { type: 'boolean' },
      recurrence: {
        type: ['object', 'null'],
        properties: {
          freq: { enum: ['daily', 'weekly', 'monthly', 'yearly'] },
          interval: { type: 'integer', minimum: 1 },
          by_weekday: { type: 'array', items: { type: 'integer', minimum: 0, maximum: 6 } },
          by_month_day: { type: ['integer', 'null'] },
        },
        required: ['freq', 'interval'],
      },
      category: { enum: ['General', 'Health', 'Bills', 'Vehicle', 'Family', 'Home', 'Work', 'Shopping', 'Travel', 'Documents'] },
      trigger_type: { enum: ['time', 'location', 'mileage', 'expiration'] },
      location_text: { type: ['string', 'null'], description: 'Place named by the user, e.g. "Walmart", "home"' },
      missing: { type: 'array', items: { type: 'string' }, description: 'Plain-language questions for anything required but unknown' },
    },
    required: ['title', 'category', 'trigger_type', 'missing'],
  },
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const auth = req.headers.get('Authorization') ?? '';
    const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await asUser.auth.getUser();
    if (!user) return json({ error: 'unauthorized' }, 401);

    const { text, now, timeZone } = await req.json();
    if (typeof text !== 'string' || text.length < 2 || text.length > 1000) return json({ error: 'bad_input' }, 400);

    const { data: profile } = await asUser.from('profiles').select('plan, ai_consent').eq('id', user.id).single();
    if (!profile?.ai_consent) return json({ error: 'consent_required' }, 403);

    // Count the call before spending money. A failed model call still counts, which keeps retries bounded.
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: calls } = await admin.rpc('bump_ai_usage', { p_user: user.id });
    const limit = profile.plan === 'free'
      ? Number(Deno.env.get('FREE_DAILY_LIMIT') ?? 10)
      : Number(Deno.env.get('PAID_DAILY_LIMIT') ?? 200);
    if (typeof calls === 'number' && calls > limit) return json({ error: 'limit_reached', limit }, 429);

    const system = [
      'You convert a spoken or typed request into a reminder draft by calling propose_reminder.',
      `The user's current local time is ${now} in time zone ${timeZone}. Resolve relative dates ("tomorrow", "next Friday") from that.`,
      'Rules: never invent a date, time or place. If the date is vague or missing, set due_local null and add a question to "missing".',
      'Location phrases ("when I reach Walmart") are trigger_type "location" with location_text; keep due_local null.',
      '"After N miles" is trigger_type "mileage" and needs the current mileage in "missing" if unknown.',
      'If a date is given without a time, use all_day true unless the task implies a time.',
      'The user may write in any language; write the title in that language.',
    ].join('\n');

    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': Deno.env.get('ANTHROPIC_API_KEY')!, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: Deno.env.get('PARSE_MODEL') ?? 'claude-haiku-5-5',
        max_tokens: 600, system, tools: [TOOL],
        tool_choice: { type: 'tool', name: 'propose_reminder' },
        messages: [{ role: 'user', content: text }],
      }),
    });
    if (!res.ok) return json({ error: 'ai_unavailable' }, 502);
    const block = (await res.json()).content?.find((b: any) => b.type === 'tool_use');
    if (!block) return json({ error: 'no_draft' }, 502);

    const draft = block.input;
    if (!draft.due_local && draft.trigger_type === 'time' && !draft.missing?.length) draft.missing = ['When should I remind you?'];
    return json({ draft, remaining: typeof calls === 'number' ? Math.max(0, limit - calls) : null });
  } catch (_e) {
    return json({ error: 'server_error' }, 500);
  }
});

function json(b: unknown, status = 200) {
  return new Response(JSON.stringify(b), { status, headers: { ...CORS, 'content-type': 'application/json' } });
}
