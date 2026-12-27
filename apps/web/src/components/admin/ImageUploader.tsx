'use client';

import React, { useRef, useState } from 'react';
import { ImagePlus, Loader2, RefreshCw, Trash2, UploadCloud } from 'lucide-react';
import { GlassButtonGroup, GlassButtonGroupItem } from '@/components/liquid-glass';
import { toast } from '@/components/liquid-glass/glass-toast';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB (matches backend StorageService limit)

export interface UploadedAsset {
  provider?: string;
  bucket?: string;
  path?: string;
  url: string;
}

interface ImageUploaderProps {
  label: string;
  folder: 'events' | 'collage' | 'team' | 'projects' | 'articles';
  value: string;
  onChange: (url: string, meta?: UploadedAsset) => void;
  onRemove?: () => void;
  hint?: string;
  aspectClass?: string;
}

/**
 * Direct Supabase Storage/S3 uploader using the same-origin `/api/v1/storage/upload` proxy.
 * - Uses native file picker + drag-and-drop.
 * - Validates MIME type and 10 MB max size client-side (backend re-validates magic bytes).
 * - Reports live upload progress via XHR with HttpOnly session cookie (`withCredentials`).
 * - Stores public assets in the `event-media` bucket (`scope=app_media`).
 */
export function ImageUploader({
  label,
  folder,
  value,
  onChange,
  onRemove,
  hint = 'JPEG, PNG, WebP, or GIF · Max 10 MB',
  aspectClass = 'aspect-[16/9]'
}: ImageUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [lastPath, setLastPath] = useState<string | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);

  const previewUrl = localPreview || value;

  const uploadFile = (file: File) => {
    setError(null);
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      const msg = 'Unsupported format. Please select a JPEG, PNG, WebP, or GIF image.';
      setError(msg);
      toast.error('Invalid image', { description: msg });
      return;
    }
    if (file.size <= 0 || file.size > MAX_IMAGE_SIZE_BYTES) {
      const msg = 'Image size must be between 1 byte and 10 MB.';
      setError(msg);
      toast.error('Image too large', { description: msg });
      return;
    }

    const tempUrl = URL.createObjectURL(file);
    setLocalPreview(tempUrl);
    setUploading(true);
    setProgress(0);

    const formData = new FormData();
    formData.append('file', file);
    formData.append('scope', 'app_media');
    formData.append('folder', folder);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/v1/storage/upload');
    xhr.withCredentials = true;

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        setProgress(Math.min(Math.round((ev.loaded / ev.total) * 100), 99));
      }
    };

    xhr.onload = () => {
      setUploading(false);
      URL.revokeObjectURL(tempUrl);
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const data = JSON.parse(xhr.responseText) as {
            provider?: string;
            bucket?: string;
            path?: string;
            publicUrl?: string | null;
          };
          if (!data.publicUrl) {
            setLocalPreview(null);
            setError('Upload succeeded but Supabase Storage did not return a public URL.');
            return;
          }
          setProgress(100);
          setLastPath(data.path || null);
          setLocalPreview(null);
          onChange(data.publicUrl, {
            provider: data.provider,
            bucket: data.bucket,
            path: data.path,
            url: data.publicUrl
          });
          toast.success('Image uploaded', {
            description: `${label} saved to Supabase Storage.`
          });
        } catch {
          setLocalPreview(null);
          setError('Unexpected response from upload server.');
        }
      } else {
        setLocalPreview(null);
        let message = `Upload failed (${xhr.status})`;
        try {
          const body = JSON.parse(xhr.responseText);
          if (body.message) {
            message = Array.isArray(body.message) ? body.message.join(', ') : String(body.message);
          }
        } catch {
          // keep fallback message
        }
        setError(message);
        toast.error('Upload failed', { description: message });
      }
    };

    xhr.onerror = () => {
      setUploading(false);
      URL.revokeObjectURL(tempUrl);
      setLocalPreview(null);
      const msg = 'Network error while uploading image.';
      setError(msg);
      toast.error('Upload failed', { description: msg });
    };

    xhr.send(formData);
  };

  const handleRemove = async () => {
    setError(null);
    if (lastPath) {
      await fetch(
        `/api/v1/storage?scope=app_media&path=${encodeURIComponent(lastPath)}`,
        {
          method: 'DELETE',
          credentials: 'include'
        }
      ).catch(() => {});
      setLastPath(null);
    }
    setLocalPreview(null);
    setProgress(0);
    onChange('');
    if (onRemove) onRemove();
    if (inputRef.current) inputRef.current.value = '';
    toast.info('Image removed');
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="block text-xs font-semibold text-ink">{label}</label>
        <span className="text-[11px] text-muted">{hint}</span>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) uploadFile(file);
        }}
      />

      {previewUrl ? (
        <div className="relative rounded-2xl border border-line bg-surface-muted overflow-hidden">
          <div className={`${aspectClass} w-full bg-surface-muted overflow-hidden`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt={`${label} preview`}
              className="w-full h-full object-cover"
            />
          </div>

          {uploading && (
            <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center gap-2 text-white">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span className="text-xs font-medium">Uploading… {progress}%</span>
              <div className="w-40 h-1.5 rounded-full bg-white/30 overflow-hidden">
                <div className="h-full bg-white transition-all" style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}

          {!uploading && (
            <div className="px-3.5 py-2.5 bg-surface border-t border-line flex items-center justify-between gap-2">
              <span className="text-[11px] text-[#137333] dark:text-[#81C995] font-semibold truncate">
                {lastPath ? 'Uploaded to Supabase Storage' : 'Saved image'}
              </span>
              <GlassButtonGroup
                aria-label={`${label} actions`}
                size="sm"
                material="tinted"
                className="bg-surface-muted text-ink border border-line"
              >
                <GlassButtonGroupItem onClick={() => inputRef.current?.click()}>
                  <RefreshCw /> Replace
                </GlassButtonGroupItem>
                <GlassButtonGroupItem
                  onClick={() => void handleRemove()}
                  className="text-[#c5221f] dark:text-[#F28B82]"
                >
                  <Trash2 /> Remove
                </GlassButtonGroupItem>
              </GlassButtonGroup>
            </div>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) uploadFile(file);
          }}
          disabled={uploading}
          className={`w-full ${aspectClass} min-h-[140px] rounded-2xl border-2 border-dashed px-4 py-6 flex flex-col items-center justify-center gap-2 text-center transition-colors ${
            dragging
              ? 'border-[#4285F4] bg-[#E8F0FE]/60 dark:bg-[#1a2944]/60'
              : 'border-line-strong bg-surface-muted/50 hover:bg-surface-muted hover:border-muted/50'
          }`}
        >
          {uploading ? (
            <>
              <Loader2 className="w-6 h-6 text-[#4285F4] animate-spin" />
              <span className="text-xs font-medium text-ink">Uploading… {progress}%</span>
            </>
          ) : (
            <>
              {dragging ? (
                <UploadCloud className="w-6 h-6 text-[#4285F4]" />
              ) : (
                <ImagePlus className="w-6 h-6 text-muted" />
              )}
              <span className="text-xs font-medium text-ink">
                Click to choose an image or drag and drop
              </span>
              <span className="text-[11px] text-muted">Uploads directly to Supabase Storage</span>
            </>
          )}
        </button>
      )}

      {error && (
        <p role="alert" className="text-xs text-[#c5221f] dark:text-[#F28B82] font-medium">
          {error}
        </p>
      )}
    </div>
  );
}
