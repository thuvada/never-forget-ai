import { supabase } from './supabase';
import { createReminder, deleteBySourceRef } from './reminders';
import { atHour, ymd } from './dates';

export const DOC_KINDS = ['Passport', "Driver's license", 'Vehicle registration', 'Vehicle insurance', 'Home insurance', 'Work certificate', 'Professional license', 'Warranty', 'Membership', 'Other'];

export type Doc = {
  id: string; name: string; kind: string; issued_on: string | null; storage_path: string | null; file_name: string | null; mime_type: string | null;
  document_expirations: { id: string; expires_on: string; remind_days_before: number[] }[];
};

const SELECT = '*, document_expirations(id,expires_on,remind_days_before)';

async function uid() {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error('Not signed in');
  return data.user.id;
}

export async function listDocuments(): Promise<Doc[]> {
  const { data, error } = await supabase.from('documents').select(SELECT).order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as Doc[];
}

export const expiryOf = (d: Doc) => d.document_expirations[0]?.expires_on ?? null;

async function syncDocReminders(d: { id: string; name: string }, expires: string, days: number[]) {
  const ref = `doc:${d.id}`;
  await deleteBySourceRef(ref);
  for (const n of [...new Set([...days, 0])].sort((a, b) => b - a)) {
    const when = atHour(expires, n);
    if (when.getTime() <= Date.now()) continue;
    await createReminder({
      title: n === 0 ? `${d.name} expires today` : n >= 60 ? `${d.name} expires in about ${Math.round(n / 30)} months` : `${d.name} expires in ${n} days`,
      due: when, categoryName: 'Documents', priority: n <= 7 ? 'high' : 'normal', sourceRef: ref,
    });
  }
}

export async function addDocument(i: {
  name: string; kind: string; issued: Date | null; expires: Date | null; days: number[];
  file?: { uri: string; name: string; mimeType?: string } | null;
}) {
  const user_id = await uid();
  const { data, error } = await supabase.from('documents').insert({ user_id, name: i.name.trim(), kind: i.kind, issued_on: i.issued ? ymd(i.issued) : null }).select('id,name').single();
  if (error) throw error;
  try {
    if (i.file) {
      // Private bucket, folder = user id. Encrypted at rest by Supabase Storage; only the owner can read it.
      const safe = i.file.name.replace(/[^A-Za-z0-9._-]/g, '_');
      const path = `${user_id}/${data.id}/${safe}`;
      const buf = await (await fetch(i.file.uri)).arrayBuffer();
      const up = await supabase.storage.from('documents').upload(path, buf, { contentType: i.file.mimeType ?? 'application/octet-stream', upsert: false });
      if (up.error) throw up.error;
      await supabase.from('documents').update({ storage_path: path, file_name: i.file.name, mime_type: i.file.mimeType ?? null }).eq('id', data.id);
    }
    if (i.expires) {
      const exp = ymd(i.expires);
      const ins = await supabase.from('document_expirations').insert({ user_id, document_id: data.id, expires_on: exp, remind_days_before: i.days });
      if (ins.error) throw ins.error;
      await syncDocReminders(data, exp, i.days);
    }
  } catch (e) {
    await supabase.from('documents').delete().eq('id', data.id); // do not leave a half-saved document
    throw e;
  }
  return data.id as string;
}

export async function openFile(d: Doc): Promise<string> {
  if (!d.storage_path) throw new Error('No file attached');
  const { data, error } = await supabase.storage.from('documents').createSignedUrl(d.storage_path, 60); // link works for 60 seconds
  if (error || !data) throw error ?? new Error('Could not open file');
  return data.signedUrl;
}

export async function deleteDocument(d: Doc) {
  await deleteBySourceRef(`doc:${d.id}`);
  if (d.storage_path) await supabase.storage.from('documents').remove([d.storage_path]);
  const { error } = await supabase.from('documents').delete().eq('id', d.id);
  if (error) throw error;
}
