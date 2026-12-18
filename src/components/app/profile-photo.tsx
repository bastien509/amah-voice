"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { Camera, Loader2, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useApp } from "@/components/app/provider";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";

const SIZE = 256;
const MAX_INPUT = 15 * 1024 * 1024;

export function initialsOf(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join("") || "?"
  );
}

/** Round profile picture, falling back to initials on the user's colour. */
export function UserAvatar({
  user,
  src,
  className,
}: {
  user: { name: string; avatarColor: string; avatarUrl: string | null };
  src?: string | null;
  className?: string;
}) {
  const url = src === undefined ? user.avatarUrl : src;
  return (
    <span
      className={cn("flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-semibold text-white", className)}
      style={{ background: user.avatarColor }}
      aria-hidden
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- tiny same-origin image, already sized
        <img src={url} alt="" className="size-full object-cover" />
      ) : (
        initialsOf(user.name)
      )}
    </span>
  );
}

/** Center-crops to a square and shrinks to 256×256 JPEG in the browser, so uploads stay ~20–40 KB. */
async function toSquareJpeg(file: File): Promise<string> {
  const bmp = await createImageBitmap(file).catch(() => {
    throw new Error("This image format isn't supported. Please use a JPG, PNG or WebP photo.");
  });
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const g = canvas.getContext("2d");
  if (!g) throw new Error("Your browser couldn't process this image.");
  g.imageSmoothingQuality = "high";
  g.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  bmp.close();
  return canvas.toDataURL("image/jpeg", 0.86);
}

export function ProfilePhotoDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { me, refreshMe } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);

  function close(o: boolean) {
    if (!o) {
      setPreview(null);
      setError(null);
    }
    onOpenChange(o);
  }

  async function pick(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!file.type.startsWith("image/")) return setError("Please choose an image file.");
    if (file.size > MAX_INPUT) return setError("That photo is over 15 MB. Please choose a smaller one.");
    try {
      setPreview(await toSquareJpeg(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't read this image.");
    }
  }

  async function save() {
    if (!preview) return;
    setBusy("save");
    try {
      await api("/api/me/avatar", { method: "PUT", body: { image: preview } });
      await refreshMe();
      toast.success("Profile photo updated");
      close(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save the photo.");
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    setBusy("remove");
    try {
      await api("/api/me/avatar", { method: "DELETE" });
      await refreshMe();
      toast.success("Profile photo removed");
      close(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't remove the photo.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Profile photo</DialogTitle>
          <DialogDescription>Your teammates see it next to your replies. Square photos work best.</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center gap-4 py-2">
          <button
            type="button"
            onClick={() => input.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void pick(e.dataTransfer.files[0]);
            }}
            className="group relative rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            aria-label="Choose a photo"
          >
            <UserAvatar user={me.user} src={preview ?? me.user.avatarUrl} className="size-28 text-3xl" />
            <span className="absolute inset-0 flex items-center justify-center rounded-full bg-ink/45 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
              <Camera className="size-6" />
            </span>
          </button>
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => {
              void pick(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <Button variant="outline" size="sm" onClick={() => input.current?.click()} disabled={busy !== null}>
            <Upload className="size-3.5" /> {me.user.avatarUrl || preview ? "Choose another photo" : "Upload a photo"}
          </Button>
          <p className="text-xs text-muted-foreground">JPG, PNG or WebP · you can also drop a file on the circle</p>
          {error && (
            <p role="alert" className="text-center text-sm text-destructive">
              {error}
            </p>
          )}
        </div>

        <DialogFooter className="sm:justify-between">
          {me.user.avatarUrl && !preview ? (
            <Button variant="ghost" className="text-destructive" onClick={remove} disabled={busy !== null}>
              {busy === "remove" ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />} Remove photo
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => close(false)} disabled={busy !== null}>
              Cancel
            </Button>
            <Button onClick={save} disabled={!preview || busy !== null}>
              {busy === "save" && <Loader2 className="size-4 animate-spin" />} Save photo
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
