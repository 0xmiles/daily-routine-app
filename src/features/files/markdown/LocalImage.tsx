"use client";

import { useEffect, useState } from "react";
import { fileAt } from "../fs/fileSystem";
import type { DirectoryHandle } from "../fs/handles";

export interface LocalImageProps {
  root: DirectoryHandle;
  /** The image's path inside the opened folder. */
  path: string;
  alt: string;
  title?: string;
  width?: string | number;
  height?: string | number;
}

/** An image from the opened folder, shown through a blob URL that is released when it unmounts. */
export function LocalImage({ root, path, alt, title, width, height }: LocalImageProps) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    fileAt(root, path)
      .then((handle) => handle.getFile())
      .then((file) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(file);
        setUrl(objectUrl);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [root, path]);

  if (failed) return <span title={path}>[이미지를 찾을 수 없음: {alt || path}]</span>;
  if (!url) return null;
  // eslint-disable-next-line @next/next/no-img-element -- a local blob, next/image cannot load it
  return <img src={url} alt={alt} title={title} width={width} height={height} />;
}
