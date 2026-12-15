"use client";
export function TombolCetak() {
  return (
    <button type="button" onClick={() => window.print()} className="min-h-touch rounded-md bg-ink px-4 font-medium text-bg">
      Cetak atau simpan PDF
    </button>
  );
}
