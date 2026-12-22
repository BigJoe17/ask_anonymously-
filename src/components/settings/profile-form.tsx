"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { CameraIcon, Loader2Icon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/api/client";
import { createClient } from "@/lib/supabase/client";
import { LIMITS } from "@/lib/validation/schemas";

type Props = { userId: string; username: string; displayName: string; bio: string; avatarUrl: string | null };

/** Downscale to a 512px square WebP before upload. */
async function toAvatarBlob(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const size = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unsupported");
  ctx.drawImage(bitmap, (bitmap.width - size) / 2, (bitmap.height - size) / 2, size, size, 0, 0, 512, 512);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Encoding failed"))), "image/webp", 0.88),
  );
}

export function ProfileForm(props: Props) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [username, setUsername] = useState(props.username);
  const [displayName, setDisplayName] = useState(props.displayName);
  const [bio, setBio] = useState(props.bio);
  const [avatarUrl, setAvatarUrl] = useState(props.avatarUrl);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const dirty = username !== props.username || displayName !== props.displayName || bio !== props.bio;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    const res = await apiFetch("/api/profile", { method: "PATCH", json: { username, displayName, bio } });
    setSaving(false);
    if (!res.ok) {
      setErrors(res.error.fields ?? {});
      toast.error(res.error.message);
      return;
    }
    toast.success("Profile saved");
    router.refresh();
  };

  const upload = async (file: File) => {
    if (!file.type.startsWith("image/")) return toast.error("Choose an image file.");
    if (file.size > 10 * 1024 * 1024) return toast.error("That image is too large (max 10 MB).");
    setUploading(true);
    try {
      const blob = await toAvatarBlob(file);
      const supabase = createClient();
      const path = `${props.userId}/avatar-${Date.now()}.webp`;
      const { error } = await supabase.storage.from("avatars").upload(path, blob, { contentType: "image/webp", upsert: false });
      if (error) throw error;
      const { data } = supabase.storage.from("avatars").getPublicUrl(path);
      const res = await apiFetch("/api/profile", { method: "PATCH", json: { avatarUrl: data.publicUrl } });
      if (!res.ok) throw new Error(res.error.message);
      // Clean up the previous file.
      const old = avatarUrl?.split("/avatars/")[1];
      if (old) void supabase.storage.from("avatars").remove([old]);
      setAvatarUrl(data.publicUrl);
      toast.success("Profile photo updated");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed. Please try again.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const removeAvatar = async () => {
    setUploading(true);
    const res = await apiFetch("/api/profile", { method: "PATCH", json: { avatarUrl: null } });
    if (res.ok) {
      const old = avatarUrl?.split("/avatars/")[1];
      if (old) void createClient().storage.from("avatars").remove([old]);
      setAvatarUrl(null);
      toast.success("Profile photo removed");
      router.refresh();
    } else toast.error(res.error.message);
    setUploading(false);
  };

  return (
    <form onSubmit={save} className="space-y-5" noValidate>
      <div className="flex items-center gap-4">
        <div className="relative">
          <UserAvatar name={displayName || username} src={avatarUrl} className="size-20" />
          {uploading ? (
            <span className="absolute inset-0 grid place-items-center rounded-full bg-black/40">
              <Loader2Icon className="size-6 animate-spin text-white" />
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="sr-only"
            id="avatar-input"
            onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
          />
          <Button type="button" variant="outline" className="rounded-full" disabled={uploading} onClick={() => fileRef.current?.click()}>
            <CameraIcon /> Change photo
          </Button>
          {avatarUrl ? (
            <Button type="button" variant="ghost" className="rounded-full" disabled={uploading} onClick={removeAvatar}>
              <Trash2Icon /> Remove
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="displayName">Display name</Label>
          <Input id="displayName" value={displayName} maxLength={LIMITS.displayNameMax} onChange={(e) => setDisplayName(e.target.value)} className="h-11 rounded-xl" aria-invalid={errors.displayName ? true : undefined} />
          {errors.displayName ? <p className="text-xs text-destructive">{errors.displayName[0]}</p> : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="username">Username</Label>
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-sm text-muted-foreground">@</span>
            <Input id="username" value={username} maxLength={LIMITS.usernameMax} autoCapitalize="none" spellCheck={false} onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s/g, ""))} className="h-11 rounded-xl pl-8" aria-invalid={errors.username ? true : undefined} />
          </div>
          {errors.username ? (
            <p className="text-xs text-destructive">{errors.username[0]}</p>
          ) : username !== props.username ? (
            <p className="text-xs text-amber-600 dark:text-amber-400">Your old link will stop working.</p>
          ) : null}
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="bio">Bio</Label>
        <Textarea id="bio" value={bio} maxLength={LIMITS.bioMax} rows={3} onChange={(e) => setBio(e.target.value)} placeholder="Tell people what to ask you about…" className="resize-none rounded-xl" />
        <p className="text-right text-xs text-muted-foreground tabular-nums">{LIMITS.bioMax - bio.length}</p>
      </div>
      <div className="flex justify-end">
        <Button type="submit" disabled={!dirty || saving} className="rounded-xl shadow-glow">
          {saving ? <Loader2Icon className="size-4 animate-spin" /> : null} Save changes
        </Button>
      </div>
    </form>
  );
}
