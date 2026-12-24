import {
  mulaiAdmin,
  rpc,
  ambil,
  sb,
  rupiah,
  rupiahPendek,
  persen,
  fcKategori,
  kelompokChip,
  tampilGalat,
  hariIni,
  awalBulan,
  buatKontrolRentang,
  tglPanjang,
  toast,
  $,
  $$,
} from "../lib/admin.js";
import { angka } from "../lib/format.js";

const SVGNS = "http://www.w3.org/2000/svg";
const WARNA = {
  Bintang: "#16A34A",
  "Sapi Perah": "#2563EB",
  "Teka-teki": "#B45309",
  Beban: "#DC2626",
};
// Nama tampilan. Kunci = nilai kelas dari database (report_menu_engineering), jangan diubah.
const NAMA = {
  Bintang: "Best Seller",
  "Sapi Perah": "Laris (Margin Tipis)",
  "Teka-teki": "Potensial",
  Beban: "Beban",
};
const BELI = (n) => Math.ceil(n);
let P = { dari: awalBulan(hariIni()), sampai: hariIni() };
let T = 35,
  tpl = {};
const tabelDi = (judul) =>
  $$("h2")
    .find((h) => h.textContent.trim().startsWith(judul))
    .closest("article, section");
const nice = (v, langkah) =>
  Math.max(langkah, Math.ceil(v / langkah) * langkah);

/* --------------------------------------------------------------- kuadran */
function gambarKuadran(rows) {
  const svg = $('svg[aria-label^="Grafik kuadran"]');
  svg.innerHTML = "";
  const el = (t, a, txt) => {
    const e = document.createElementNS(SVGNS, t);
    for (const k in a) e.setAttribute(k, a[k]);
    if (txt != null) e.textContent = txt;
    svg.appendChild(e);
    return e;
  };
  const X0 = 62,
    X1 = 418,
    Y0 = 310,
    Y1 = 28,
    W = X1 - X0,
    H = Y0 - Y1;
  if (!rows.length) {
    el(
      "text",
      {
        x: 240,
        y: 170,
        "text-anchor": "middle",
        fill: "#5D5E60",
        "font-family": "Inter, sans-serif",
        "font-size": 12,
      },
      "Belum ada penjualan pada periode ini",
    );
    return;
  }
  const n = rows.length,
    batasPop = (0.7 / n) * 100;
  const totMargin = rows.reduce(
      (s, r) => s + (Number(r.omzet) - Number(r.hpp_total)),
      0,
    ),
    totQty = rows.reduce((s, r) => s + Number(r.qty), 0);
  const rataMargin = totMargin / totQty;
  const maksX = nice(
      Math.max(...rows.map((r) => Number(r.popularitas_pct)), batasPop) * 1.15,
      5,
    ),
    maksY = nice(
      Math.max(...rows.map((r) => Number(r.margin_per_porsi)), rataMargin) *
        1.15,
      5000,
    );
  const px = (v) => X0 + (v / maksX) * W,
    py = (v) => Y0 - (Math.max(0, v) / maksY) * H;
  const xb = px(batasPop),
    yb = py(rataMargin);
  el("rect", {
    x: X0,
    y: Y1,
    width: xb - X0,
    height: yb - Y1,
    fill: "#FAFBFB",
  });
  el("rect", {
    x: xb,
    y: Y1,
    width: X1 - xb,
    height: yb - Y1,
    fill: "#F0FDF4",
    "fill-opacity": 0.55,
  });
  el("rect", {
    x: X0,
    y: yb,
    width: xb - X0,
    height: Y0 - yb,
    fill: "#FEF2F2",
    "fill-opacity": 0.45,
  });
  el("rect", {
    x: xb,
    y: yb,
    width: X1 - xb,
    height: Y0 - yb,
    fill: "#EFF6FF",
    "fill-opacity": 0.45,
  });
  el("rect", {
    x: X0,
    y: Y1,
    width: W,
    height: H,
    fill: "none",
    stroke: "#E2E2E3",
  });
  el("line", {
    x1: xb,
    x2: xb,
    y1: Y1,
    y2: Y0,
    stroke: "#9CA3AF",
    "stroke-dasharray": "5 4",
    "stroke-width": 1.5,
  });
  el("line", {
    x1: X0,
    x2: X1,
    y1: yb,
    y2: yb,
    stroke: "#9CA3AF",
    "stroke-dasharray": "5 4",
    "stroke-width": 1.5,
  });
  const f = { "font-family": "Inter, sans-serif" };
  el(
    "text",
    {
      ...f,
      x: xb + 4,
      y: 324,
      fill: "#5D5E60",
      "font-size": 10,
      "font-weight": 600,
    },
    persen(batasPop),
  );
  el(
    "text",
    {
      ...f,
      x: X0 + 4,
      y: yb - 6,
      fill: "#5D5E60",
      "font-size": 10,
      "font-weight": 600,
    },
    rupiah(rataMargin),
  );
  el(
    "text",
    {
      ...f,
      x: X0 + 10,
      y: Y1 + 17,
      fill: WARNA["Teka-teki"],
      "font-size": 11,
      "font-weight": 700,
    },
    NAMA["Teka-teki"],
  );
  el(
    "text",
    {
      ...f,
      x: X1 - 10,
      y: Y1 + 17,
      fill: "#15803D",
      "font-size": 11,
      "font-weight": 700,
      "text-anchor": "end",
    },
    `★ ${NAMA["Bintang"]}`,
  );
  el(
    "text",
    {
      ...f,
      x: X0 + 10,
      y: Y0 - 10,
      fill: WARNA["Beban"],
      "font-size": 11,
      "font-weight": 700,
    },
    NAMA["Beban"],
  );
  el(
    "text",
    {
      ...f,
      x: X1 - 10,
      y: Y0 - 10,
      fill: WARNA["Sapi Perah"],
      "font-size": 11,
      "font-weight": 700,
      "text-anchor": "end",
    },
    NAMA["Sapi Perah"],
  );
  [0, 0.5, 1].forEach((q) => {
    el(
      "text",
      {
        ...f,
        x: 56,
        y: py(maksY * q) + 3,
        fill: "#5D5E60",
        "font-size": 10,
        "text-anchor": "end",
      },
      q === 0 ? "0" : rupiahPendek(maksY * q).replace("Rp ", ""),
    );
    el(
      "text",
      {
        ...f,
        x: px(maksX * q),
        y: 324,
        fill: "#5D5E60",
        "font-size": 10,
        "text-anchor": q === 0 ? "start" : q === 1 ? "end" : "middle",
        "data-skip": q === 0 ? "" : null,
      },
      `${Math.round(maksX * q)}%`,
    );
  });
  el(
    "text",
    {
      ...f,
      x: 16,
      y: 170,
      fill: "#1A1C1D",
      "font-size": 11,
      "font-weight": 600,
      "text-anchor": "middle",
      transform: "rotate(-90 16 170)",
    },
    "Margin per Porsi (Rp)",
  );
  el(
    "text",
    {
      ...f,
      x: 240,
      y: 346,
      fill: "#1A1C1D",
      "font-size": 11,
      "font-weight": 600,
      "text-anchor": "middle",
    },
    "Popularitas (porsi)",
  );
  const dipakai = [];
  [...rows]
    .sort((a, b) => Number(b.qty) - Number(a.qty))
    .forEach((r) => {
      const cx = px(Number(r.popularitas_pct)),
        cy = py(Number(r.margin_per_porsi));
      const c = el("circle", {
        cx,
        cy,
        r: 6,
        fill: WARNA[r.kelas],
        stroke: "#FFFFFF",
        "stroke-width": 2,
      });
      const t = document.createElementNS(SVGNS, "title");
      t.textContent = `${r.nama}: ${angka(r.qty)} porsi, margin ${rupiah(r.margin_per_porsi)}, food cost ${persen(r.food_cost_pct)} (${NAMA[r.kelas]})`;
      c.appendChild(t);
      const nama = r.nama.length > 16 ? r.nama.slice(0, 15) + "…" : r.nama,
        lebar = nama.length * 5.6;
      const kiri = cx + 9 + lebar > X1;
      const kotak = {
        x1: kiri ? cx - 9 - lebar : cx + 9,
        x2: kiri ? cx - 9 : cx + 9 + lebar,
        y1: cy - 14,
        y2: cy,
      };
      if (
        !dipakai.some(
          (k) =>
            k.x1 < kotak.x2 &&
            k.x2 > kotak.x1 &&
            k.y1 < kotak.y2 &&
            k.y2 > kotak.y1,
        )
      ) {
        dipakai.push(kotak);
        el(
          "text",
          {
            ...f,
            x: kiri ? cx - 9 : cx + 9,
            y: cy - 4,
            fill: "#1A1C1D",
            "font-size": 10,
            "font-weight": 600,
            "text-anchor": kiri ? "end" : "start",
          },
          nama,
        );
      }
    });
  return rataMargin;
}

/* ---------------------------------------------------------------- engineering */
function isiEngineering(rows) {
  const sandi = Object.entries(NAMA).flatMap(([k, v]) => [
    [k, k],
    [v, k],
  ]); // teks lama di HTML atau nama baru -> kelas
  $$("span").forEach((s) => {
    const m = /^\d+ (.+)$/.exec(s.textContent.trim()),
      k = m && sandi.find((x) => x[0] === m[1])?.[1];
    if (k)
      s.textContent = `${rows.filter((r) => r.kelas === k).length} ${NAMA[k]}`;
  });
  $$("span").find((s) =>
    /menu aktif|menu terjual/.test(s.textContent),
  ).textContent = `${rows.length} menu terjual`;
  $$("span").find(
    (s) =>
      /^\d{2} \w{3} – \d{2} \w{3} \d{4}$/.test(s.textContent.trim()) ||
      (/–/.test(s.textContent) && /\d{4}/.test(s.textContent)),
  ).textContent = `${tglPanjang(P.dari)} – ${tglPanjang(P.sampai)}`;
  const rata = gambarKuadran(rows);
  const art = tabelDi("Peringkat");
  const tb = art.querySelector("tbody");
  if (!tpl.baris) {
    const r = $$("tr", tb);
    tpl.baris = r[0].cloneNode(true);
    tpl.kelas = {};
    r.forEach((x) => {
      const s = x.querySelector("span");
      tpl.kelas[s.textContent.trim()] = s.className;
    });
  }
  tb.innerHTML = "";
  if (!rows.length)
    tb.insertAdjacentHTML(
      "beforeend",
      '<tr><td colspan="7" class="py-lg font-body text-body-md text-on-surface-muted">Belum ada penjualan pada periode ini.</td></tr>',
    );
  rows.forEach((m) => {
    const r = tpl.baris.cloneNode(true),
      td = r.children;
    td[0].textContent = m.nama;
    td[1].textContent = angka(m.qty);
    td[2].textContent = persen(m.popularitas_pct);
    td[3].textContent = persen(m.food_cost_pct);
    td[4].textContent = angka(m.margin_per_porsi);
    const sp = td[5].querySelector("span");
    sp.textContent = NAMA[m.kelas];
    sp.className = tpl.kelas[m.kelas];
    td[6].textContent = m.saran;
    tb.appendChild(r);
  });
  const rm = $$("span", art).find((s) =>
    /^Rata-rata margin/.test(s.textContent.trim()),
  );
  if (rm && rata != null) rm.textContent = `Rata-rata margin ${rupiah(rata)}`;
}

/* ------------------------------------------------------------ peringatan food cost */
function isiFoodCost(rows) {
  const tb = $$("table")[1].querySelector("tbody");
  if (!tpl.fc) {
    const r = $$("tr", tb);
    tpl.fc = {
      baris: r[0].cloneNode(true),
      melebihi: r[0].querySelector("span").className,
      aman: r[2].querySelector("span").className,
    };
    tpl.fc.waspada =
      "inline-flex items-center px-sm py-xs rounded-full bg-status-warning/20 text-on-status-warning font-label text-label-sm";
    tpl.fc.tanpa =
      "inline-flex items-center px-sm py-xs rounded-full bg-surface-tile text-on-surface-muted font-label text-label-sm";
  }
  tb.innerHTML = "";
  const n = rows.filter((r) => r.status === "melebihi").length;
  $("#foodcost-alert-text").textContent = n
    ? `${n} menu melebihi target food cost`
    : "Semua menu dalam target food cost";
  rows.forEach((m) => {
    const r = tpl.fc.baris.cloneNode(true),
      td = r.children;
    td[0].textContent = m.nama;
    td[1].textContent = rupiah(m.harga_jual);
    td[2].textContent = rupiah(m.biaya_bahan);
    td[3].textContent =
      m.status === "tanpa_resep" ? "-" : fcKategori(Number(m.food_cost_pct), T);
    td[3].classList.toggle("text-status-error", m.status === "melebihi");
    td[3].classList.toggle("text-on-surface", m.status !== "melebihi");
    const sp = td[4].querySelector("span");
    sp.textContent = {
      aman: "Aman",
      waspada: "Waspada",
      melebihi: "Melebihi",
      tanpa_resep: "Tanpa resep",
    }[m.status];
    sp.className =
      m.status === "aman"
        ? tpl.fc.aman
        : m.status === "melebihi"
          ? tpl.fc.melebihi
          : m.status === "waspada"
            ? tpl.fc.waspada
            : tpl.fc.tanpa;
    td[5].textContent =
      m.harga_disarankan == null ? "-" : rupiah(m.harga_disarankan);
    const btn = td[6].querySelector("button");
    const bisa =
      m.status !== "aman" &&
      m.status !== "tanpa_resep" &&
      m.harga_disarankan != null &&
      Number(m.harga_disarankan) !== Number(m.harga_jual);
    btn.hidden = !bisa;
    btn.setAttribute("aria-label", `Terapkan harga ${m.nama}`);
    btn.addEventListener("click", async () => {
      if (
        !confirm(
          `Ubah harga ${m.nama} dari ${rupiah(m.harga_jual)} menjadi ${rupiah(m.harga_disarankan)}?`,
        )
      )
        return;
      const { error } = await sb
        .from("menu_items")
        .update({ harga_jual: m.harga_disarankan })
        .eq("id", m.menu_item_id);
      if (error) {
        tampilGalat(error);
        return;
      }
      toast(`Harga ${m.nama} menjadi ${rupiah(m.harga_disarankan)}`);
      await muatFoodCost();
    });
    tb.appendChild(r);
  });
  $("#target-value").textContent = `${T}%`;
}

let u1 = 0,
  u2 = 0;
async function muatEngineering() {
  const s = ++u1;
  const rows = await rpc("report_menu_engineering", {
    p_from: P.dari,
    p_to: P.sampai,
  });
  if (s === u1) isiEngineering(rows);
}
async function muatFoodCost() {
  const s = ++u2;
  const rows = await rpc("report_peringatan_food_cost", { p_target: T });
  if (s === u2) isiFoodCost(rows);
}

let timerSimpan;
function ubahTarget(d) {
  T = Math.min(80, Math.max(10, T + d));
  $("#target-value").textContent = `${T}%`;
  muatFoodCost().catch(tampilGalat);
  clearTimeout(timerSimpan);
  timerSimpan = setTimeout(async () => {
    const { error } = await sb
      .from("settings")
      .upsert({
        kunci: "target_food_cost",
        nilai: T,
        updated_at: new Date().toISOString(),
      });
    if (error) tampilGalat(error);
    else toast(`Target food cost ${T}% disimpan`);
  }, 700);
}

async function mulai() {
  if (!(await mulaiAdmin())) return;
  const set = await ambil(
    sb.from("settings").select("nilai").eq("kunci", "target_food_cost"),
  );
  T = Number(set[0]?.nilai ?? 35);
  const tools = buatKontrolRentang(P, async (r) => {
    P = r;
    try {
      await muatEngineering();
    } catch (e) {
      tampilGalat(e);
    }
  });
  const kepala = $("#adm-judul").parentElement.parentElement;
  kepala.insertBefore(tools, kepala.lastElementChild);
  const tabs = [$("#tab-btn-engineering"), $("#tab-btn-foodcost")],
    panel = [$("#panel-engineering"), $("#panel-foodcost")];
  kelompokChip(
    tabs,
    (t) => {
      const i = tabs.indexOf(t);
      panel.forEach((p, k) => {
        p.hidden = k !== i;
      });
    },
    0,
  );
  $("#target-minus").addEventListener("click", () => ubahTarget(-1));
  $("#target-plus").addEventListener("click", () => ubahTarget(1));
  try {
    await Promise.all([muatEngineering(), muatFoodCost()]);
  } catch (e) {
    tampilGalat(e);
  }
  document.body.dataset.siap = "1";
}
mulai();
