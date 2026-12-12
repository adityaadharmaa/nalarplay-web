'use client';

import React, { useState } from 'react';
import { Check, Pencil, Trash2, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';

interface CommunityPostOwnerActionsProps {
  postId: string;
  initialTitle?: string;
  initialContent: string;
  onUpdated: () => Promise<void> | void;
  onNotify?: (msg: string) => void;
}

export default function CommunityPostOwnerActions({
  postId,
  initialTitle = '',
  initialContent,
  onUpdated,
  onNotify,
}: CommunityPostOwnerActionsProps) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(initialTitle);
  const [content, setContent] = useState(initialContent);
  const [busy, setBusy] = useState(false);

  const handleSave = async () => {
    const cleanContent = content.trim();
    if (!cleanContent) {
      onNotify?.('Isi postingan tidak boleh kosong.');
      return;
    }
    setBusy(true);
    try {
      const payload: Record<string, string> = { content: cleanContent };
      if (initialTitle !== undefined) {
        payload.title = title.trim();
      }
      const { error } = await supabase.from('community_posts').update(payload).eq('id', postId);
      if (error) throw new Error(error.message);
      setEditing(false);
      onNotify?.('Postingan berhasil diperbarui.');
      await onUpdated();
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Gagal memperbarui postingan.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setBusy(true);
    try {
      const { error } = await supabase.from('community_posts').delete().eq('id', postId);
      if (error) throw new Error(error.message);
      onNotify?.('Postingan berhasil dihapus.');
      await onUpdated();
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Gagal menghapus postingan.');
    } finally {
      setBusy(false);
    }
  };

  if (editing) {
    return (
      <div className="mt-2.5 space-y-2 rounded-xl border border-[#1B525C] bg-[#06181B] p-2.5">
        {initialTitle !== undefined && (
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Judul postingan..."
            className="w-full rounded-lg border border-[#174A52] bg-[#082024] px-2.5 py-1.5 text-xs text-white"
          />
        )}
        <textarea
          rows={3}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          className="w-full rounded-lg border border-[#174A52] bg-[#082024] px-2.5 py-1.5 text-xs text-white"
        />
        <div className="flex items-center justify-end gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => setEditing(false)}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 px-2.5 py-1 text-[11px] font-bold text-zinc-300"
          >
            <X className="h-3 w-3" />
            Batal
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1 rounded-lg bg-[#64F7B8] px-2.5 py-1 text-[11px] font-black text-[#05181B]"
          >
            <Check className="h-3 w-3" />
            Simpan
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-1">
      <button
        type="button"
        disabled={busy}
        onClick={() => setEditing(true)}
        className="rounded-lg border border-[#1B525C] bg-[#0A252A] p-1 text-[#64F7B8] hover:bg-[#103840]"
        title="Edit postingan"
      >
        <Pencil className="h-3 w-3" />
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => void handleDelete()}
        className="rounded-lg border border-rose-500/40 bg-rose-500/15 p-1 text-rose-300 hover:bg-rose-500/25"
        title="Hapus postingan"
      >
        <Trash2 className="h-3 w-3" />
      </button>
    </div>
  );
}
