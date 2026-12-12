// Menu import/export: read a spreadsheet (Excel .xlsx or .csv) in the
// browser with SheetJS, validate every row, and build .xlsx files for
// export and for the blank template. No backend changes — import creates
// dishes through the existing owner API; this module only parses files
// and builds workbooks.
//
// SheetJS is large (~450 kB), so it is loaded on demand with a dynamic
// import — the main bundle stays small and the library only downloads
// when the owner actually imports or exports a menu.
import { rupeesToPaise } from "./format";

async function loadXlsx() {
  return import("xlsx");
}

export const MENU_COLUMNS = [
  "Category",
  "Name",
  "Description",
  "Price",
  "Tag",
  "Spice",
  "Bestseller",
  "Photo URL",
  "Hindi name",
];

// Header spellings we accept (case-insensitive, order flexible).
const HEADER_ALIASES = {
  category: ["category"],
  name: ["name", "dish", "dish name", "item", "item name"],
  description: ["description", "desc"],
  price: ["price", "price (₹)", "price (rs)", "price inr", "price (inr)"],
  tag: ["tag", "veg", "veg/non-veg", "veg / non-veg", "type"],
  spice: ["spice", "spice level", "spice (0-3)", "spice (0–3)"],
  bestseller: ["bestseller", "best seller", "best-seller"],
  photo_url: ["photo url", "photo", "image", "image url", "photo link"],
  hindi_name: ["hindi name", "hindi", "name (hindi)"],
};

function normaliseHeader(text) {
  return String(text ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function parseTag(raw) {
  const t = String(raw ?? "").trim().toLowerCase().replace(/[\s_-]+/g, "");
  if (t === "" || t === "veg") return "veg";
  if (t === "nonveg") return "non-veg";
  if (t === "egg") return "egg";
  return null;
}

function parseBestseller(raw) {
  const t = String(raw ?? "").trim().toLowerCase();
  if (t === "" || ["no", "n", "false", "0"].includes(t)) return false;
  if (["yes", "y", "true", "1"].includes(t)) return true;
  return null;
}

/**
 * Parse a .xlsx/.xls/.csv File the user picked.
 * Returns { valid, invalid, totalRows, categories } or { fileError }.
 * - valid: rows ready to import, each { category, name, description,
 *   price_paise, tag, spice, bestseller, photo_url, hindi_name, rowNumber }
 * - invalid: [{ rowNumber, name, problems: [..] }] — shown to the user,
 *   never imported.
 */
export async function parseMenuFile(file) {
  const data = await file.arrayBuffer();
  const XLSX = await loadXlsx();
  let workbook;
  try {
    workbook = XLSX.read(data, { type: "array" });
  } catch {
    return { fileError: "That file couldn't be read as a spreadsheet. Try an .xlsx or .csv file." };
  }
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) {
    return { fileError: "That spreadsheet has no sheets in it." };
  }
  const grid = XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    defval: "",
    raw: false,
  });
  if (grid.length === 0) {
    return { fileError: "That file is empty." };
  }

  // Map the header row to our fields.
  const headerRow = grid[0];
  const colIndex = {};
  headerRow.forEach((cell, i) => {
    const h = normaliseHeader(cell);
    for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
      if (aliases.includes(h) && colIndex[field] === undefined) {
        colIndex[field] = i;
      }
    }
  });
  const missing = ["category", "name", "price"].filter(
    (f) => colIndex[f] === undefined,
  );
  if (missing.length > 0) {
    const labels = { category: "Category", name: "Name", price: "Price" };
    return {
      fileError:
        `Couldn't find the ${missing.map((f) => labels[f]).join(", ")} column${missing.length > 1 ? "s" : ""} in the first row. ` +
        "Your file needs a header row: Category | Name | Description | Price | Tag | Spice | Bestseller | Photo URL | Hindi name. " +
        "Download the template to see the exact format.",
    };
  }

  const cell = (row, field) =>
    colIndex[field] === undefined ? "" : String(row[colIndex[field]] ?? "").trim();

  const valid = [];
  const invalid = [];
  let totalRows = 0;
  for (let r = 1; r < grid.length; r++) {
    const row = grid[r];
    if (row.every((c) => String(c ?? "").trim() === "")) continue; // blank row
    totalRows++;
    const rowNumber = r + 1; // 1-based, header is row 1
    const problems = [];

    const category = cell(row, "category");
    const name = cell(row, "name");
    const description = cell(row, "description");
    const photo_url = cell(row, "photo_url");
    const hindi_name = cell(row, "hindi_name");
    if (!category) problems.push("missing category");
    if (!name) problems.push("missing dish name");

    const priceRaw = cell(row, "price");
    let price_paise = null;
    if (!priceRaw) {
      problems.push("missing price");
    } else {
      price_paise = rupeesToPaise(priceRaw);
      if (price_paise === null) problems.push(`price "${priceRaw}" isn't a number`);
    }

    const tag = parseTag(cell(row, "tag"));
    if (tag === null) {
      problems.push(`tag "${cell(row, "tag")}" should be veg, non-veg or egg`);
    }

    const spiceRaw = cell(row, "spice");
    let spice = 0;
    if (spiceRaw !== "") {
      const n = Number(spiceRaw);
      if (!Number.isInteger(n) || n < 0 || n > 3) {
        problems.push(`spice "${spiceRaw}" should be 0–3`);
      } else {
        spice = n;
      }
    }

    const bestseller = parseBestseller(cell(row, "bestseller"));
    if (bestseller === null) {
      problems.push(`bestseller "${cell(row, "bestseller")}" should be yes or no`);
    }

    if (photo_url && !/^https?:\/\//i.test(photo_url)) {
      problems.push("photo URL should start with http:// or https://");
    }

    if (problems.length > 0) {
      invalid.push({ rowNumber, name: name || "(no name)", problems });
      continue;
    }
    valid.push({
      rowNumber,
      category,
      name,
      description,
      price_paise,
      tag,
      spice,
      bestseller,
      photo_url,
      hindi_name,
    });
  }

  if (totalRows === 0) {
    return { fileError: "That file has a header row but no dishes in it." };
  }
  const categories = [...new Set(valid.map((v) => v.category))];
  return { valid, invalid, totalRows, categories };
}

function rowsToSheet(XLSX, rows) {
  const aoa = [
    MENU_COLUMNS,
    ...rows.map((r) => [
      r.category,
      r.name,
      r.description ?? "",
      r.price_paise != null ? r.price_paise / 100 : "",
      r.tag ?? "veg",
      r.spice ?? 0,
      r.bestseller ? "yes" : "no",
      r.photo_url ?? "",
      r.hindi_name ?? "",
    ]),
  ];
  return XLSX.utils.aoa_to_sheet(aoa);
}

async function saveWorkbook(sheet, filename) {
  const XLSX = await loadXlsx();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheet, "Menu");
  XLSX.writeFile(wb, filename);
}

/** Download the current outlet's menu as .xlsx (same columns as import). */
export async function downloadMenuXlsx(filename, categories, items, translations) {
  const XLSX = await loadXlsx();
  const catName = {};
  for (const c of categories) catName[c.id] = c.name;
  const rows = items.map((item) => ({
    category: catName[item.category_id] ?? "",
    name: item.name,
    description: item.description ?? "",
    price_paise: item.price_paise,
    tag: item.veg,
    spice: item.spice,
    bestseller: item.bestseller,
    photo_url: item.photo_url ?? "",
    hindi_name: translations?.[`item:${item.id}`]?.name ?? "",
  }));
  await saveWorkbook(rowsToSheet(XLSX, rows), filename);
}

/** Download a blank template .xlsx (headers + one example row). */
export async function downloadTemplateXlsx(filename) {
  const XLSX = await loadXlsx();
  const rows = [
    {
      category: "Starters",
      name: "Paneer Tikka",
      description: "Char-grilled cottage cheese, mint chutney",
      price_paise: 24900,
      tag: "veg",
      spice: 2,
      bestseller: true,
      photo_url: "",
      hindi_name: "पनीर टिक्का",
    },
  ];
  await saveWorkbook(rowsToSheet(XLSX, rows), filename);
}

/** Download the daily closing report as .xlsx (summary + best sellers). */
export async function downloadReportXlsx(filename, report) {
  const XLSX = await loadXlsx();
  const wb = XLSX.utils.book_new();
  const summary = [
    ["MenuQR closing report", report.date],
    [],
    ["Orders", report.orders_count],
    ["Revenue", report.revenue_paise / 100],
    ["Paid by UPI", report.upi_paise / 100],
    ["Paid at the counter", report.counter_paise / 100],
    [],
    ["Best sellers"],
    ["Dish", "Qty sold", "Revenue (₹)"],
    ...(report.best_sellers ?? []).map((b) => [
      b.name,
      b.qty,
      b.revenue_paise / 100,
    ]),
  ];
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet(summary),
    "Closing report",
  );
  XLSX.writeFile(wb, filename);
}
