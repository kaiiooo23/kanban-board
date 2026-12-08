"use client";

import { useEffect } from "react";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Ruang page failed to render", error);
  }, [error]);

  return (
    <main className="route-error">
      <div>
        <h1>Ruang kerja belum dapat dibuka</h1>
        <p>Terjadi kendala saat menampilkan papan. Coba muat ulang bagian ini.</p>
        <button className="button-primary" onClick={reset} type="button">
          Coba lagi
        </button>
      </div>
    </main>
  );
}
