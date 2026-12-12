// Import menu modal: pick an .xlsx/.csv file, preview what it contains,
// then import the valid rows through the existing owner API. Invalid rows
// are listed with their problem and skipped — an import never creates a
// half-broken menu.
import { useRef, useState } from "react";
import { apiPost, apiPut, withOutlet } from "../lib/api";
import { formatPaise } from "../lib/format";
import { parseMenuFile } from "../lib/menuFile";
import {
  DangerButton,
  ErrorBox,
  GhostButton,
  PrimaryButton,
  VegMark,
} from "../components/ui";

export default function MenuImportModal({
  outletId,
  categories,
  items,
  onClose,
  onImported,
}) {
  const fileRef = useRef(null);
  const [phase, setPhase] = useState("pick"); // pick | preview | importing | done
  const [fileName, setFileName] = useState("");
  const [parsed, setParsed] = useState(null);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [result, setResult] = useState(null);

  async function onFileChosen(file) {
    if (!file) return;
    setError("");
    const lower = file.name.toLowerCase();
    if (!/\.(xlsx|xls|csv)$/.test(lower)) {
      setError(
        "That file type isn't supported — pick an Excel (.xlsx) or CSV (.csv) file.",
      );
      return;
    }
    setFileName(file.name);
    const out = await parseMenuFile(file);
    if (out.fileError) {
      setError(out.fileError);
      setParsed(null);
      setPhase("pick");
      return;
    }
    setParsed(out);
    setPhase("preview");
  }

  async function runImport() {
    if (!parsed) return;
    setPhase("importing");
    setError("");

    // Existing categories/items, matched by lowercase name.
    const categoryByName = new Map(
      categories.map((c) => [c.name.trim().toLowerCase(), c.id]),
    );
    const existingItems = new Set(
      items.map((i) => `${i.category_id}::${i.name.trim().toLowerCase()}`),
    );

    let imported = 0;
    let duplicates = 0;
    const failed = [];

    for (let i = 0; i < parsed.valid.length; i++) {
      const row = parsed.valid[i];
      setProgress({ done: i, total: parsed.valid.length });
      try {
        const catKey = row.category.trim().toLowerCase();
        let categoryId = categoryByName.get(catKey);
        if (!categoryId) {
          const created = await apiPost(
            withOutlet("/api/restaurants/me/categories", outletId),
            { name: row.category.trim() },
            { auth: true },
          );
          categoryId = created.id;
          categoryByName.set(catKey, categoryId);
        }
        const itemKey = `${categoryId}::${row.name.trim().toLowerCase()}`;
        if (existingItems.has(itemKey)) {
          duplicates++;
          continue;
        }
        const saved = await apiPost(
          withOutlet("/api/restaurants/me/items", outletId),
          {
            category_id: categoryId,
            name: row.name.trim(),
            description: row.description,
            price_paise: row.price_paise,
            photo_url: row.photo_url || "",
            veg: row.tag,
            spice: row.spice,
            bestseller: row.bestseller,
            in_stock: true,
          },
          { auth: true },
        );
        existingItems.add(itemKey);
        if (row.hindi_name) {
          await apiPut(
            withOutlet(
              `/api/restaurants/me/items/${saved.id}/translation`,
              outletId,
            ),
            { lang: "hi", name: row.hindi_name, description: "" },
            { auth: true },
          );
        }
        imported++;
      } catch (e) {
        failed.push({ rowNumber: row.rowNumber, name: row.name, message: e.message });
      }
    }
    setProgress({ done: parsed.valid.length, total: parsed.valid.length });
    setResult({
      imported,
      duplicates,
      skippedInvalid: parsed.invalid.length,
      failed,
    });
    setPhase("done");
  }

  function reset() {
    setPhase("pick");
    setParsed(null);
    setResult(null);
    setError("");
    setFileName("");
    if (fileRef.current) fileRef.current.value = "";
  }

  const grouped = {};
  for (const row of parsed?.valid ?? []) {
    (grouped[row.category] ??= []).push(row);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4">
      <div className="my-8 w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold">Import menu from a file</h3>
            <p className="mt-1 text-sm text-stone-600">
              Excel (.xlsx) or CSV, one dish per row. Nothing is created until
              you review the preview and press Import.
            </p>
          </div>
          <GhostButton onClick={onClose} aria-label="Close">
            ✕
          </GhostButton>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          className="hidden"
          onChange={(e) => onFileChosen(e.target.files?.[0])}
        />

        <ErrorBox message={error} />

        {phase === "pick" ? (
          <div className="mt-5">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="w-full rounded-xl border-2 border-dashed border-green-700/40 bg-green-50/60 px-4 py-8 text-center text-sm font-semibold text-green-800 hover:border-green-700"
            >
              Choose an Excel or CSV file
              <span className="mt-1 block text-xs font-normal text-stone-500">
                Columns: Category · Name · Description · Price · Tag ·
                Spice · Bestseller · Photo URL · Hindi name
              </span>
            </button>
            {fileName ? (
              <p className="mt-2 text-xs text-stone-500">
                Last file: {fileName}
              </p>
            ) : null}
          </div>
        ) : null}

        {phase === "preview" && parsed ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-xl bg-green-50 px-4 py-3 text-sm">
              <strong>
                {parsed.valid.length} dishes in {parsed.categories.length}{" "}
                {parsed.categories.length === 1 ? "category" : "categories"}
              </strong>
              {parsed.invalid.length > 0 ? (
                <span className="text-red-700">
                  {" "}· {parsed.invalid.length} row{parsed.invalid.length === 1 ? "" : "s"} with
                  problems — they&rsquo;ll be skipped, listed below.
                </span>
              ) : (
                " — every row looks good."
              )}
            </div>

            <div className="max-h-72 space-y-4 overflow-y-auto pr-1">
              {Object.entries(grouped).map(([category, rows]) => (
                <div key={category}>
                  <p className="text-sm font-bold text-green-900">{category}</p>
                  <ul className="mt-1 divide-y divide-stone-100 border-t border-stone-100">
                    {rows.map((row) => (
                      <li
                        key={row.rowNumber}
                        className="flex flex-wrap items-center gap-x-2 gap-y-0.5 py-1.5 text-sm"
                      >
                        <VegMark veg={row.tag} size="sm" />
                        <span className="font-medium">{row.name}</span>
                        {row.bestseller ? (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                            Bestseller
                          </span>
                        ) : null}
                        <span className="ml-auto font-semibold">
                          {formatPaise(row.price_paise)}
                        </span>
                        {row.hindi_name ? (
                          <span className="w-full text-xs text-stone-500">
                            हिन्दी: {row.hindi_name}
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            {parsed.invalid.length > 0 ? (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3">
                <p className="text-sm font-bold text-red-800">
                  Rows that will be skipped
                </p>
                <ul className="mt-2 space-y-1.5 text-sm text-red-700">
                  {parsed.invalid.map((row) => (
                    <li key={row.rowNumber}>
                      Row {row.rowNumber} ({row.name}): {row.problems.join("; ")}.
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <PrimaryButton
                onClick={runImport}
                disabled={parsed.valid.length === 0}
              >
                Import {parsed.valid.length}{" "}
                {parsed.valid.length === 1 ? "dish" : "dishes"}
              </PrimaryButton>
              <GhostButton onClick={reset}>Choose a different file</GhostButton>
            </div>
          </div>
        ) : null}

        {phase === "importing" ? (
          <div className="mt-5">
            <p className="text-sm font-semibold">
              Importing… {progress.done} of {progress.total} dishes
            </p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-stone-100">
              <div
                className="h-full rounded-full bg-green-700 transition-all"
                style={{
                  width: `${
                    progress.total
                      ? (progress.done / progress.total) * 100
                      : 0
                  }%`,
                }}
              />
            </div>
            <p className="mt-2 text-xs text-stone-500">
              Creating categories and dishes — don&rsquo;t close this window.
            </p>
          </div>
        ) : null}

        {phase === "done" && result ? (
          <div className="mt-5 space-y-3">
            <div className="rounded-xl bg-green-50 px-4 py-3 text-sm">
              <p className="font-bold text-green-900">Import finished</p>
              <ul className="mt-1 list-disc pl-5 text-green-900">
                <li>
                  {result.imported} dish{result.imported === 1 ? "" : "es"} added
                </li>
                {result.duplicates > 0 ? (
                  <li>
                    {result.duplicates} skipped — already on the menu
                  </li>
                ) : null}
                {result.skippedInvalid > 0 ? (
                  <li>
                    {result.skippedInvalid} skipped — invalid rows (see the
                    preview list)
                  </li>
                ) : null}
              </ul>
            </div>
            {result.failed.length > 0 ? (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3">
                <p className="text-sm font-bold text-red-800">
                  {result.failed.length} dish
                  {result.failed.length === 1 ? "" : "es"} couldn&rsquo;t be
                  saved
                </p>
                <ul className="mt-2 space-y-1 text-sm text-red-700">
                  {result.failed.map((f) => (
                    <li key={f.rowNumber}>
                      Row {f.rowNumber} ({f.name}): {f.message}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="flex gap-2">
              <PrimaryButton
                onClick={() => {
                  onImported();
                  onClose();
                }}
              >
                Done — view menu
              </PrimaryButton>
              <GhostButton onClick={reset}>Import another file</GhostButton>
            </div>
          </div>
        ) : null}

        {phase !== "done" ? (
          <p className="mt-4 text-xs leading-relaxed text-stone-500">
            Expected columns: Category, Name, Description, Price (₹), Tag
            (veg / non-veg / egg), Spice (0–3), Bestseller (yes/no), Photo
            URL, Hindi name. Use the “Download template” button on the Menu
            tab for a file with the exact format.
          </p>
        ) : null}
        {phase === "pick" ? (
          <div className="mt-4 flex justify-end">
            <DangerButton onClick={onClose}>Cancel</DangerButton>
          </div>
        ) : null}
      </div>
    </div>
  );
}
