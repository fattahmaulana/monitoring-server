import { StatusLevel } from "@/components/status";
import { ITEM_KEAMANAN, KELOMPOK_KARTU, KODE_KEAMANAN } from "@/config/kartu";
import type { KartuRecord, KeamananRecord, Koreksi, SuhuRecord } from "@/lib/schema";
import { levelBeban, levelCadangan, levelItem, levelKelembapan, levelSuhu } from "@/lib/status";
import { fmt1, fmtWaktu } from "@/lib/time";

const Baris = ({ k, v }: { k: React.ReactNode; v: React.ReactNode }) => (
  <div className="flex justify-between gap-4 py-1.5"><dt className="text-ink-2">{k}</dt><dd className="text-right">{v}</dd></div>
);

function Label({ r }: { r: { susulan?: boolean; alasanSusulan?: string; sumber: string } }) {
  return (
    <>
      {r.sumber === "contoh" && <p className="mt-2 text-sm font-medium text-warn">Data contoh, bukan isian petugas.</p>}
      {r.susulan && <p className="mt-2 text-sm"><span className="mr-2 rounded-sm border border-warn-fill px-1.5 text-xs font-medium text-warn">Susulan</span>{r.alasanSusulan}</p>}
    </>
  );
}

export function RiwayatKoreksi({ koreksi }: { koreksi?: Koreksi[] }) {
  if (!koreksi?.length) return null;
  const nilai = (n: Koreksi["nilaiLama"]) => [n.suhu !== undefined && `${fmt1(n.suhu)} °C`, n.kelembapan !== undefined && `${n.kelembapan}%`].filter(Boolean).join(", ");
  return (
    <section className="mt-4">
      <h3 className="text-sm font-semibold">Riwayat koreksi</h3>
      <ol className="mt-1 divide-y divide-line border-y border-line text-sm">
        {koreksi.map((k, i) => (
          <li key={i} className="py-2">
            <p className="font-medium">{fmtWaktu(k.waktu)} · {k.petugas}</p>
            <p className="text-ink-2">Alasan: {k.alasan}</p>
            {nilai(k.nilaiLama) && <p>Dari {nilai(k.nilaiLama)} menjadi {nilai(k.nilaiBaru)}</p>}
            {k.itemLama && Object.keys(k.itemLama).length > 0 && (
              <p>{Object.entries(k.itemLama).map(([c, lama]) => `${c}: ${lama} menjadi ${k.itemBaru?.[c]}`).join("; ")}</p>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

export function IsiSuhu({ r }: { r: SuhuRecord }) {
  return (
    <div>
      <dl className="mt-3 divide-y divide-line border-y border-line text-sm">
        <Baris k="Suhu" v={<StatusLevel level={levelSuhu(r.suhu)} teks={`${fmt1(r.suhu)} °C`} />} />
        <Baris k="Kelembapan" v={r.kelembapan === undefined ? "Tidak diisi" : <StatusLevel level={levelKelembapan(r.kelembapan)} teks={`${r.kelembapan}%`} />} />
        <Baris k="Petugas" v={r.petugas} />
        <Baris k="Waktu input" v={fmtWaktu(r.waktuInput)} />
        {r.keterangan && <Baris k="Keterangan" v={r.keterangan} />}
      </dl>
      <Label r={r} />
      <RiwayatKoreksi koreksi={r.koreksi} />
    </div>
  );
}

export function IsiKartu({ r }: { r: KartuRecord }) {
  return (
    <div>
      <p className="mt-2 text-sm text-ink-2">{r.petugas} · {fmtWaktu(r.waktuInput)}</p>
      {KELOMPOK_KARTU.map((g) => (
        <section key={g.kode} className="mt-3">
          <h3 className="text-sm font-semibold">{g.kode}. {g.judul}</h3>
          <dl className="divide-y divide-line border-y border-line text-sm">
            {g.item.map(([kode, label]) => (
              <div key={kode} className="py-1.5">
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-2"><span className="mr-1.5 font-semibold">{kode}</span>{label}</dt>
                  <dd><StatusLevel level={levelItem(kode, r.items[kode])} teks={r.items[kode] === "normal" ? "Normal" : "Masalah"} /></dd>
                </div>
                {r.catatan[kode] && <p className="mt-0.5 text-ink">{r.catatan[kode]}</p>}
              </div>
            ))}
          </dl>
        </section>
      ))}
      {r.ups && (
        <dl className="mt-3 divide-y divide-line border-y border-line text-sm">
          <Baris k="Beban UPS" v={<StatusLevel level={levelBeban(r.ups.bebanPersen)} teks={`${r.ups.bebanPersen}%`} />} />
          <Baris k="Estimasi cadangan UPS" v={<StatusLevel level={levelCadangan(r.ups.estimasiCadanganMenit)} teks={`${r.ups.estimasiCadanganMenit} menit`} />} />
        </dl>
      )}
      {r.catatanUmum && <p className="mt-3 text-sm"><span className="text-ink-2">Catatan umum: </span>{r.catatanUmum}</p>}
      <Label r={r} />
      <RiwayatKoreksi koreksi={r.koreksi} />
    </div>
  );
}

export function IsiKeamanan({ r }: { r: KeamananRecord }) {
  return (
    <div>
      <p className="mt-2 text-sm text-ink-2">{r.petugas} · {fmtWaktu(r.waktuInput)} · minggu {r.id}</p>
      <dl className="mt-2 divide-y divide-line border-y border-line text-sm">
        {KODE_KEAMANAN.map((k) => (
          <div key={k} className="py-1.5">
            <div className="flex justify-between gap-4">
              <dt className="text-ink-2">{ITEM_KEAMANAN[k]}</dt>
              <dd><StatusLevel level={r.items[k] === "baik" ? "normal" : "waspada"} teks={r.items[k] === "baik" ? "Baik" : "Masalah"} /></dd>
            </div>
            {r.catatan[k] && <p className="mt-0.5">{r.catatan[k]}</p>}
          </div>
        ))}
      </dl>
      {r.catatanUmum && <p className="mt-3 text-sm"><span className="text-ink-2">Catatan umum: </span>{r.catatanUmum}</p>}
      <Label r={r} />
    </div>
  );
}
