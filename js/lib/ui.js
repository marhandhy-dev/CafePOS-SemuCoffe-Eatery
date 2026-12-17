// Helper tampilan bersama
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const KELAS_ON = ["bg-primary", "text-on-primary"];
export const KELAS_OFF = [
  "bg-surface-tile",
  "text-on-surface",
  "hover:bg-surface-container-high",
];
export function setAktif(el, aktif, on = KELAS_ON, off = KELAS_OFF) {
  el.classList.remove(
    ...KELAS_ON,
    ...KELAS_OFF,
    ...on,
    ...off,
    "text-on-surface-muted",
    "hover:text-on-surface",
  );
  el.classList.add(...(aktif ? on : off));
}

export function toast(pesan, ms = 2600) {
  const t = document.createElement("div");
  t.setAttribute("role", "status");
  t.className =
    "fixed bottom-lg left-1/2 -translate-x-1/2 z-50 bg-primary text-on-primary rounded-full px-lg py-sm font-label text-label-md shadow-[0_12px_32px_rgba(17,17,17,0.18)]";
  t.textContent = pesan;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
}

/** Dialog sederhana untuk meminta satu teks. Mengembalikan teks atau null. */
export function tanyaTeks({
  judul,
  ket = "",
  placeholder = "",
  nilai = "",
  tombol = "Cari",
}) {
  return new Promise((resolve) => {
    const ov = document.createElement("div");
    ov.className =
      "fixed inset-0 z-50 bg-primary/45 flex items-center justify-center p-md";
    ov.innerHTML = `
      <form class="w-full max-w-[420px] bg-surface rounded-2xl p-lg shadow-[0_24px_64px_rgba(17,17,17,0.22)] flex flex-col gap-md" role="dialog" aria-modal="true">
        <h2 class="font-headline text-headline-md text-on-surface"></h2>
        <p class="font-body text-body-sm text-on-surface-muted"></p>
        <input type="text" class="w-full min-h-[48px] px-md rounded-md bg-surface-container-low border border-outline-subtle font-body text-body-md text-on-surface focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none" />
        <div class="flex items-center justify-end gap-sm">
          <button type="button" data-batal class="min-h-[44px] px-lg rounded-md bg-surface-tile text-on-surface font-label text-label-lg">Batal</button>
          <button type="submit" class="min-h-[44px] px-lg rounded-md bg-primary text-on-primary font-label text-label-lg"></button>
        </div>
      </form>`;
    ov.querySelector("h2").textContent = judul;
    ov.querySelector("p").textContent = ket;
    ov.querySelector("p").hidden = !ket;
    const inp = ov.querySelector("input");
    inp.placeholder = placeholder;
    inp.value = nilai;
    ov.querySelector("[type=submit]").textContent = tombol;
    const tutup = (v) => {
      ov.remove();
      resolve(v);
    };
    ov.querySelector("form").addEventListener("submit", (e) => {
      e.preventDefault();
      tutup(inp.value.trim() || null);
    });
    ov.querySelector("[data-batal]").addEventListener("click", () =>
      tutup(null),
    );
    document.body.appendChild(ov);
    inp.focus();
  });
}

/** Keypad angka: tombol [data-key] di dalam root. ambil() -> angka sekarang, setel(n) -> simpan. */
export function pasangKeypad(root, ambil, setel, maksDigit = 9) {
  $$("[data-key]", root).forEach((b) =>
    b.addEventListener("click", () => {
      const k = b.dataset.key;
      let s = String(ambil() || 0);
      if (k === "backspace") s = s.slice(0, -1);
      else s = (s === "0" ? "" : s) + k;
      if (s.length > maksDigit) return;
      setel(Number(s) || 0);
    }),
  );
}

export function pasangQuick(root, setel) {
  $$("[data-quick-amount]", root).forEach((b) =>
    b.addEventListener("click", () => setel(Number(b.dataset.quickAmount))),
  );
}

/** Sorot tombol cepat yang nilainya sama dengan nilai sekarang (yang lain dipadamkan). */
export function sorotQuick(root, nilai) {
  $$("[data-quick-amount]", root).forEach((b) => {
    const aktif = Number(b.dataset.quickAmount) === Number(nilai);
    setAktif(b, aktif);
    b.setAttribute("aria-pressed", aktif);
  });
}

/** Avatar bulat berisi inisial (tanpa gambar eksternal) */
export function avatarInisial(img, nama) {
  const huruf = (nama || "?").trim().charAt(0).toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><circle cx="24" cy="24" r="24" fill="#111"/><text x="24" y="31" font-family="Arial,sans-serif" font-size="22" font-weight="700" text-anchor="middle" fill="#fff">${huruf}</text></svg>`;
  img.src = "data:image/svg+xml;utf8," + encodeURIComponent(svg);
  img.alt = nama || "";
}

/** Jalankan animasi kelas sekali pada elemen (bisa diulang). */
export function animasi(el, kelas) {
  if (!el) return;
  el.classList.remove(kelas);
  void el.offsetWidth; // paksa reflow supaya animasi bisa diulang
  el.classList.add(kelas);
  el.addEventListener("animationend", () => el.classList.remove(kelas), {
    once: true,
  });
}

export const denyut = (el) =>
  el &&
  el.animate(
    [
      { transform: "scale(1)" },
      { transform: "scale(1.06)" },
      { transform: "scale(1)" },
    ],
    { duration: 280, easing: "ease-out" },
  );
export const goyang = (el) =>
  el &&
  el.animate(
    [
      { transform: "translateX(0)" },
      { transform: "translateX(-6px)" },
      { transform: "translateX(6px)" },
      { transform: "translateX(-6px)" },
      { transform: "translateX(6px)" },
      { transform: "translateX(0)" },
    ],
    { duration: 320, easing: "ease-in-out" },
  );
export const kedip = (el) => animasi(el, "anim-kedip");

/** Getar singkat di perangkat yang mendukung (diabaikan di desktop). */
export const getar = (pola = 15) => {
  try {
    navigator.vibrate && navigator.vibrate(pola);
  } catch {}
};
