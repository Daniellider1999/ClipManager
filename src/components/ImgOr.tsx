import { useEffect, useState } from "react";

/** An image that shows `fallback` when it has no source or fails to load (TikTok sometimes hands out cover/avatar links that answer 403). */
export default function ImgOr({ src, className, fallback }: { src?: string | null; className?: string; fallback: React.ReactNode }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (!src || failed) return <>{fallback}</>;
  return <img className={className} src={src} alt="" onError={() => setFailed(true)} />;
}
