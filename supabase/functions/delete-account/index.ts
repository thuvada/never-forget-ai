// Supabase Edge Function: delete-account (required by App Store review for apps with sign-up).
// 1) removes the user's uploaded files (database cascades do not touch storage), 2) deletes the auth user, which cascades to all rows.
// Uses the service-role key, which exists only as a server-side secret.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

Deno.serve(async (req) => {
  const auth = req.headers.get('Authorization') ?? '';
  const asUser = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
  const { data: { user } } = await asUser.auth.getUser();
  if (!user) return new Response('unauthorized', { status: 401 });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const bucket = admin.storage.from('documents');

  // Layout is <user_id>/<document_id>/<file>. Walk both levels and page through results.
  const paths: string[] = [];
  const list = async (prefix: string) => {
    for (let offset = 0; ; offset += 100) {
      const { data, error } = await bucket.list(prefix, { limit: 100, offset });
      if (error) throw error;
      if (!data?.length) return;
      for (const item of data) {
        if (item.id) paths.push(`${prefix}/${item.name}`); // a file
        else await list(`${prefix}/${item.name}`);          // a folder
      }
      if (data.length < 100) return;
    }
  };

  try {
    await list(user.id);
    for (let i = 0; i < paths.length; i += 100) {
      const { error } = await bucket.remove(paths.slice(i, i + 100));
      if (error) throw error;
    }
  } catch (_e) {
    return new Response('file_cleanup_failed', { status: 500 }); // stop: deleting the account now would orphan the files
  }

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return new Response('failed', { status: 500 });
  return new Response(JSON.stringify({ ok: true }), { headers: { 'content-type': 'application/json' } });
});
