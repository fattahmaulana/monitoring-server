import * as THREE from "three";
import type { RakGL } from "@/components/dasbor/rak";
import type { Level } from "@/lib/status";

const FPS_MAKS = 30;
const FPS_MIN = 29; // toleransi pembulatan di bawah 30
const DETIK_LAMBAT = 5;
const ROTASI_PERIODE = 40_000; // ayunan pelan ±7° per 40 detik, bukan putaran penuh

/**
 * Rak server 3D: kotak bergaris tepi tipis, 5 unit (kelompok A–E), lampu mengikuti status.
 * Hanya warna token (aksen, kuning, merah, abu) dibaca dari CSS sehingga tema malam ikut.
 * Mengembalikan null jika WebGL tidak tersedia. `gagal` dipanggil saat FPS rendah 5 detik
 * berturut-turut atau konteks hilang; pemanggil lalu memakai versi statis.
 */
export function buatRakGL(gagal: () => void): (RakGL & { dispose: () => void }) | null {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "display:block;width:100%;height:100%";
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: window.innerWidth < 1920, powerPreference: "low-power" });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 20);
  camera.position.set(1.6, 0.9, 5.2);
  camera.lookAt(0, -0.05, 0);

  const garis = new THREE.LineBasicMaterial();
  const isi = new THREE.MeshBasicMaterial({ polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const rak = new THREE.Group();
  const kotak = (w: number, h: number, d: number, padat = true) => {
    const g = new THREE.BoxGeometry(w, h, d);
    const o = new THREE.Group();
    if (padat) o.add(new THREE.Mesh(g, isi));
    o.add(new THREE.LineSegments(new THREE.EdgesGeometry(g), garis));
    if (!padat) g.dispose(); // hanya garis tepi yang dipakai
    return o;
  };
  rak.add(kotak(1, 1.8, 0.9, false)); // kabinet: rangka terbuka supaya unit terlihat
  const lampu: THREE.MeshBasicMaterial[] = [];
  const gLampu = new THREE.BoxGeometry(0.12, 0.06, 0.02);
  const gCelah = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.34, 0, 0), new THREE.Vector3(0.1, 0, 0)]);
  for (let i = 0; i < 5; i++) {
    const y = 0.64 - i * 0.32;
    const unit = kotak(0.86, 0.24, 0.8);
    unit.position.set(0, y, 0.02);
    const m = new THREE.MeshBasicMaterial();
    const l = new THREE.Mesh(gLampu, m);
    l.position.set(0.3, y, 0.43);
    const celah = new THREE.Line(gCelah, garis); // garis bay disk di muka unit
    celah.position.set(0, y, 0.425);
    lampu.push(m);
    rak.add(unit, l, celah);
  }
  scene.add(rak);

  let level: (Level | null)[] = [null, null, null, null, null];
  const warna = () => {
    const css = getComputedStyle(canvas.parentElement ?? document.documentElement);
    const v = (n: string) => css.getPropertyValue(n).trim() || "#888";
    garis.color.set(v("--color-ink-3"));
    isi.color.set(v("--color-panel"));
    const peta: Record<Level, string> = { normal: v("--color-accent"), waspada: v("--color-warn-fill"), kritis: v("--color-crit-fill") };
    level.forEach((lv, i) => lampu[i].color.set(lv ? peta[lv] : v("--color-line-2")));
  };

  let raf = 0, terakhir = 0, frame = 0, detikMulai = performance.now(), lambat = 0, warnaTerakhir = 0;
  let selesai = false;
  const t0 = performance.now();
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    frame++;
    if (now - detikMulai >= 1000) {
      const fps = (frame * 1000) / (now - detikMulai);
      lambat = fps < FPS_MIN ? lambat + 1 : 0;
      frame = 0; detikMulai = now;
      if (lambat >= DETIK_LAMBAT) { gagal(); return; }
    }
    if (!canvas.isConnected || now - terakhir < 1000 / FPS_MAKS - 1) return;
    terakhir = now;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    if (now - warnaTerakhir > 2000) { warna(); warnaTerakhir = now; } // tema malam berganti tanpa event
    rak.rotation.y = 0.12 + 0.12 * Math.sin(((now - t0) / ROTASI_PERIODE) * Math.PI * 2);
    renderer.render(scene, camera);
  };
  // Tab tersembunyi: rAF berhenti sendiri; ukur ulang FPS dari nol saat kembali.
  const lihat = () => { frame = 0; detikMulai = performance.now(); lambat = 0; };
  const hilang = (e: Event) => { e.preventDefault(); gagal(); };
  document.addEventListener("visibilitychange", lihat);
  canvas.addEventListener("webglcontextlost", hilang);
  raf = requestAnimationFrame(loop);

  return {
    canvas,
    setLevel(l) { level = l; warna(); },
    dispose() {
      if (selesai) return;
      selesai = true;
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", lihat);
      canvas.removeEventListener("webglcontextlost", hilang);
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Line) {
          o.geometry.dispose();
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
        }
      });
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
