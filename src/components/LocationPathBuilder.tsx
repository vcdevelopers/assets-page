import React from "react";

type Mapping = Record<number, string>;
type Props = {
  /** The API shape: an array with a single object { 1:"...", 2:"..." } */
  value?: Mapping[] | null;
  onChange: (val: Mapping[]) => void;
  label?: string;
  maxSteps?: number;
};

type Row = { order: number; path: string };

const toRows = (value?: Mapping[] | null): Row[] => {
  const first = value && value.length ? value[0] : null;
  if (!first)
    return [
      { order: 1, path: "" },
      { order: 2, path: "" },
      { order: 3, path: "" },
    ];
  const keys = Object.keys(first)
    .map((k) => Number(k))
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b);
  return keys.map((k) => ({ order: k, path: String(first[k] ?? "") }));
};

const toMappingArray = (rows: Row[]): Mapping[] => {
  const m: Mapping = {};
  rows.forEach((r) => {
    const t = (r.path || "").trim();
    if (t) m[r.order] = t;
  });
  return [m];
};

const LocationPathBuilder: React.FC<Props> = ({
  value,
  onChange,
  label = "Detailed Location Path (ordered)",
  maxSteps = 12,
}) => {
  const [rows, setRows] = React.useState<Row[]>(toRows(value));

  // keep controlled if parent changes
  React.useEffect(() => setRows(toRows(value)), [value]);

  // push upstream whenever rows change
  React.useEffect(() => onChange(toMappingArray(rows)), [rows]); // eslint-disable-line

  const addRow = () => {
    if (rows.length >= maxSteps) return;
    const nextOrder = rows.length
      ? Math.max(...rows.map((r) => r.order)) + 1
      : 1;
    setRows((r) => [...r, { order: nextOrder, path: "" }]);
  };

  const removeRow = (idx: number) => {
    const copy = rows.slice();
    copy.splice(idx, 1);
    // re-sequence orders to 1..N
    copy.forEach((r, i) => (r.order = i + 1));
    setRows(copy);
  };

  const move = (idx: number, dir: -1 | 1) => {
    const j = idx + dir;
    if (j < 0 || j >= rows.length) return;
    const copy = rows.slice();
    const tmp = copy[idx];
    copy[idx] = copy[j];
    copy[j] = tmp;
    // normalize orders to list order
    copy.forEach((r, i) => (r.order = i + 1));
    setRows(copy);
  };

  const updatePath = (idx: number, v: string) => {
    const copy = rows.slice();
    copy[idx] = { ...copy[idx], path: v };
    setRows(copy);
  };

  const preview = rows
    .map((r) => (r.path || "").trim())
    .filter(Boolean)
    .join(" / ");

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-2">
        <label className="text-sm font-medium text-gray-700">{label}</label>
        <button
          type="button"
          onClick={addRow}
          className="text-sm px-3 py-1 rounded bg-white border hover:bg-gray-50"
        >
          + Add step
        </button>
      </div>

      <div className="space-y-2">
        {rows.map((row, idx) => (
          <div
            key={`${row.order}-${idx}`}
            className="flex items-center gap-2 bg-gray-50 rounded border px-2 py-2"
          >
            <div className="text-xs w-8 text-center bg-white border rounded py-1">
              {row.order}
            </div>
            <input
              className="flex-1 border rounded px-2 py-1"
              placeholder={
                idx === 0
                  ? "e.g., Hall"
                  : idx === 1
                  ? "e.g., Right side"
                  : idx === 2
                  ? "e.g., Wall"
                  : "Describe the next step"
              }
              value={row.path}
              onChange={(e) => updatePath(idx, e.target.value)}
            />
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="px-2 py-1 border rounded text-xs hover:bg-white"
                onClick={() => move(idx, -1)}
                title="Move up"
              >
                ↑
              </button>
              <button
                type="button"
                className="px-2 py-1 border rounded text-xs hover:bg-white"
                onClick={() => move(idx, +1)}
                title="Move down"
              >
                ↓
              </button>
              <button
                type="button"
                className="px-2 py-1 border rounded text-xs text-red-600 hover:bg-white"
                onClick={() => removeRow(idx)}
                title="Remove"
              >
                ✕
              </button>
            </div>
          </div>
        ))}
      </div>

      {preview && (
        <div className="mt-2 text-xs text-gray-600">
          Preview: <span className="italic">{preview}</span>
        </div>
      )}
    </div>
  );
};

export default LocationPathBuilder;
