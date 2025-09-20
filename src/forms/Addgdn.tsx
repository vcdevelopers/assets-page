import React from "react";
import TextInput from "../components/TextInput";
import Select from "../components/Select";
import { showToast } from "../utils/toast";
import { GetStocks, CreateGDN, type GDN } from "../api/endpoints";

type StockOpt = { value: number; label: string; qty: number };

const Addgdn: React.FC<{
  onSubmit: (created: GDN) => void;
  onCancel?: () => void;
}> = ({ onSubmit, onCancel }) => {
  const [stocks, setStocks] = React.useState<StockOpt[]>([]);
  const [loading, setLoading] = React.useState(false);

  const [stockEntry, setStockEntry] = React.useState<number | "">("");
  const [gdnNumber, setGdnNumber] = React.useState("");
  const [date, setDate] = React.useState("");
  const [qty, setQty] = React.useState<number | "">("");
  const [receiverId, setReceiverId] = React.useState<number | "">("");
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const res = await GetStocks({ page: 1, ordering: "-created_at" });
        const items = res?.results || [];
        setStocks(
          items.map((s: any) => ({
            value: s.id,
            qty: Number(s.quantity) || 0,
            label: `${s.id} - ${s.master_name} [${s.master_code}] • ${s.code} • qty:${s.quantity}`,
          }))
        );
      } catch {
        setStocks([]);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const validate = () => {
    if (!stockEntry) return showToast("Select stock entry", "error"), false;
    if (!gdnNumber.trim())
      return showToast("GDN Number required", "error"), false;
    if (!date) return showToast("Dispatched date required", "error"), false;
    if (!qty || Number(qty) <= 0)
      return showToast("Quantity must be > 0", "error"), false;

    const selected = stocks.find((s) => s.value === Number(stockEntry));
    if (selected && Number(qty) > selected.qty) {
      return (
        showToast(`Dispatch qty exceeds available (${selected.qty})`, "error"),
        false
      );
    }
    if (!receiverId) return showToast("Receiver ID required", "error"), false;
    return true;
  };

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    try {
      setSaving(true);
      const gdn = await CreateGDN({
        gdn_number: gdnNumber,
        stock_entry: Number(stockEntry),
        dispatched_date: date,
        quantity_dispatched: Number(qty),
        receiver_id: Number(receiverId),
      });
      showToast("GDN created", "success");
      onSubmit(gdn);
    } catch (err: any) {
      const msg =
        err?.response?.data?.detail ||
        err?.response?.data?.message ||
        (err?.response?.data && typeof err.response.data === "object"
          ? JSON.stringify(err.response.data)
          : err?.message) ||
        "Failed to save GDN";
      showToast(msg, "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={onSave}
      className="bg-white p-4 rounded shadow max-w-4xl mx-auto"
    >
      <h3 className="text-lg font-semibold mb-3">Create GDN</h3>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div>
          <label className="text-sm text-gray-600 block mb-1">
            Stock Entry
          </label>
          <select
            className="w-full border rounded px-2 py-1"
            value={stockEntry}
            onChange={(e) =>
              setStockEntry(e.target.value ? Number(e.target.value) : "")
            }
            disabled={loading}
          >
            <option value="">Select stock</option>
            {stocks.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <TextInput
          label="GDN Number"
          name="gdn"
          value={gdnNumber}
          onChange={(e) => setGdnNumber(e.target.value)}
        />
        <TextInput
          label="Dispatch Date"
          name="date"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <TextInput
          label="Quantity"
          name="qty"
          value={String(qty)}
          onChange={(e) => setQty(e.target.value)}
        />
        <TextInput
          label="Receiver ID"
          name="recv"
          value={String(receiverId)}
          onChange={(e) => setReceiverId(e.target.value)}
        />
      </div>

      <div className="flex justify-end gap-2 mt-4">
        {onCancel && (
          <button
            type="button"
            className="border px-4 py-1 rounded"
            onClick={onCancel}
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={saving}
          className={`${
            saving ? "bg-indigo-300" : "bg-indigo-500 hover:bg-indigo-600"
          } text-white px-6 py-1 rounded`}
        >
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
};

export default Addgdn;
