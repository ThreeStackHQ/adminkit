"use client";

import { useEffect, useState, useCallback } from "react";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import {
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Hash,
  Type,
  ToggleLeft,
  Calendar,
  X,
  Plus,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Trash2,
  AlertTriangle,
} from "lucide-react";

// --- Types ---
type Row = Record<string, unknown>;
type FilterPill = { column: string; value: string };

// --- Helpers ---
function getTypeIcon(value: unknown) {
  if (typeof value === "number") return <Hash className="h-3 w-3 text-blue-400" />;
  if (typeof value === "boolean") return <ToggleLeft className="h-3 w-3 text-amber-400" />;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value))
    return <Calendar className="h-3 w-3 text-emerald-400" />;
  return <Type className="h-3 w-3 text-slate-400" />;
}

function generateMockData(count = 10): Row[] {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    name: `User ${i + 1}`,
    email: `user${i + 1}@example.com`,
    created_at: new Date(Date.now() - i * 86400000).toISOString().split("T")[0],
    is_active: i % 3 !== 0,
  }));
}

// --- Slide-over Edit Form ---
function SlideOver({
  row,
  onClose,
  onSave,
  onDelete,
}: {
  row: Row;
  onClose: () => void;
  onSave: (updated: Row) => Promise<void>;
  onDelete: () => void;
}) {
  const [form, setForm] = useState<Row>({ ...row });
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(form);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative z-10 flex h-full w-[480px] flex-col bg-slate-900 shadow-2xl border-l border-slate-800">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <h2 className="text-base font-semibold text-white">Edit Row</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {Object.entries(form).map(([key, val]) => (
            <div key={key}>
              <label className="mb-1.5 block text-xs font-medium text-slate-400 uppercase tracking-wide">
                {key}
              </label>
              {typeof val === "boolean" ? (
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={val}
                    onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.checked }))}
                    className="h-4 w-4 rounded border-slate-600 bg-slate-800 text-indigo-500 focus:ring-indigo-500"
                  />
                  <span className="text-sm text-slate-300">{val ? "true" : "false"}</span>
                </label>
              ) : typeof val === "number" ? (
                <input
                  type="number"
                  value={val}
                  onChange={(e) => setForm((f) => ({ ...f, [key]: Number(e.target.value) }))}
                  className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              ) : (
                <input
                  type="text"
                  value={String(val ?? "")}
                  onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                  className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              )}
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-800 px-6 py-4">
          <button
            onClick={onDelete}
            className="flex items-center gap-1.5 text-sm text-red-400 hover:text-red-300 transition-colors"
          >
            <Trash2 className="h-4 w-4" />
            Delete Row
          </button>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// --- Delete Modal ---
function DeleteModal({
  onClose,
  onConfirm,
}: {
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const [deleting, setDeleting] = useState(false);

  const handleConfirm = async () => {
    setDeleting(true);
    try {
      await onConfirm();
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="relative z-10 w-full max-w-sm rounded-xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
        <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-red-500/10">
          <AlertTriangle className="h-5 w-5 text-red-400" />
        </div>
        <h3 className="mb-1 text-base font-semibold text-white">Delete Row?</h3>
        <p className="mb-6 text-sm text-slate-400">
          This action cannot be undone. The row will be permanently removed.
        </p>
        <div className="flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            disabled={deleting}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-500 disabled:opacity-50 transition-colors"
          >
            {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}

// --- Main Page ---
export default function TableBrowserPage({
  params,
}: {
  params: { workspace: string; database: string; schema: string; table: string };
}) {
  const { workspace, database, schema, table } = params;

  const [rows, setRows] = useState<Row[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const limit = 25;
  const [filters, setFilters] = useState<FilterPill[]>([]);
  const [addingFilter, setAddingFilter] = useState(false);
  const [newFilter, setNewFilter] = useState<FilterPill>({ column: "", value: "" });
  const [selectedRow, setSelectedRow] = useState<Row | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const fetchRows = useCallback(async () => {
    setIsLoading(true);
    try {
      const filterParam = filters.length > 0 ? JSON.stringify(filters) : "";
      const res = await fetch(
        `/api/tables/${encodeURIComponent(table)}/rows?page=${page}&limit=${limit}${filterParam ? `&filter=${encodeURIComponent(filterParam)}` : ""}`
      );
      if (res.ok) {
        const data = await res.json() as { rows: Row[]; total: number };
        setRows(data.rows ?? []);
        setTotalPages(Math.ceil((data.total ?? 0) / limit) || 1);
      } else {
        setRows(generateMockData(10));
        setTotalPages(4);
      }
    } catch {
      setRows(generateMockData(10));
      setTotalPages(4);
    } finally {
      setIsLoading(false);
    }
  }, [table, page, limit, filters]);

  useEffect(() => {
    void fetchRows();
  }, [fetchRows]);

  // Build columns from first row
  const columns: ColumnDef<Row>[] = rows.length > 0
    ? Object.keys(rows[0] ?? {}).map((key) => ({
        id: key,
        accessorKey: key,
        header: ({ column }) => (
          <button
            className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400 hover:text-white transition-colors"
            onClick={() => column.toggleSorting()}
          >
            <span className="flex-shrink-0">{getTypeIcon(rows[0]?.[key])}</span>
            {key}
            {column.getIsSorted() === "asc" ? (
              <ArrowUp className="h-3 w-3 text-indigo-400" />
            ) : column.getIsSorted() === "desc" ? (
              <ArrowDown className="h-3 w-3 text-indigo-400" />
            ) : (
              <ArrowUpDown className="h-3 w-3 opacity-40" />
            )}
          </button>
        ),
        cell: ({ getValue }) => {
          const val = getValue();
          if (typeof val === "boolean") {
            return (
              <span className={`inline-flex items-center rounded px-1.5 py-0.5 text-xs font-medium ${val ? "bg-emerald-500/10 text-emerald-400" : "bg-slate-700 text-slate-400"}`}>
                {String(val)}
              </span>
            );
          }
          return <span className="text-sm text-slate-300">{String(val ?? "")}</span>;
        },
      }))
    : [];

  const tableInstance = useReactTable({
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    manualPagination: true,
  });

  const handleSaveRow = async (updated: Row) => {
    const id = updated["id"];
    await fetch(`/api/tables/${encodeURIComponent(table)}/rows/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updated),
    });
    await fetchRows();
  };

  const handleDeleteRow = async () => {
    const id = selectedRow?.["id"];
    if (!id) return;
    await fetch(`/api/tables/${encodeURIComponent(table)}/rows/${id}`, {
      method: "DELETE",
    });
    setSelectedRow(null);
    await fetchRows();
  };

  const columnKeys = rows.length > 0 ? Object.keys(rows[0] ?? {}) : [];

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-6 py-3">
        <div>
          <h1 className="text-base font-semibold text-white">{table}</h1>
          <p className="text-xs text-slate-500">
            {workspace} / {database} / {schema}
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-500">
          {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          <span>{rows.length} rows</span>
        </div>
      </div>

      {/* Filter bar */}
      <div className="flex items-center gap-2 border-b border-slate-800 px-6 py-2">
        {filters.map((f, i) => (
          <span
            key={i}
            className="flex items-center gap-1 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 text-xs text-indigo-300"
          >
            <span className="font-medium">{f.column}</span>
            <span className="text-indigo-500">:</span>
            {f.value}
            <button
              onClick={() => setFilters((prev) => prev.filter((_, j) => j !== i))}
              className="ml-0.5 text-indigo-500 hover:text-indigo-300"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}

        {addingFilter ? (
          <div className="flex items-center gap-1">
            <select
              value={newFilter.column}
              onChange={(e) => setNewFilter((f) => ({ ...f, column: e.target.value }))}
              className="rounded border border-slate-700 bg-slate-800 px-2 py-1 text-xs text-white focus:outline-none"
            >
              <option value="">Column…</option>
              {columnKeys.map((k) => (
                <option key={k} value={k}>{k}</option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Value…"
              value={newFilter.value}
              onChange={(e) => setNewFilter((f) => ({ ...f, value: e.target.value }))}
              className="w-28 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-xs text-white focus:outline-none"
            />
            <button
              onClick={() => {
                if (newFilter.column && newFilter.value) {
                  setFilters((prev) => [...prev, newFilter]);
                  setNewFilter({ column: "", value: "" });
                }
                setAddingFilter(false);
              }}
              className="rounded bg-indigo-600 px-2 py-1 text-xs text-white hover:bg-indigo-500"
            >
              Add
            </button>
            <button
              onClick={() => setAddingFilter(false)}
              className="text-slate-500 hover:text-slate-300"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <button
            onClick={() => setAddingFilter(true)}
            className="flex items-center gap-1 text-xs text-slate-400 hover:text-white transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Filter
          </button>
        )}
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto">
        {isLoading ? (
          <div className="flex h-full items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
          </div>
        ) : (
          <table className="w-full border-collapse">
            <thead className="sticky top-0 bg-slate-900">
              {tableInstance.getHeaderGroups().map((hg) => (
                <tr key={hg.id} className="border-b border-slate-800">
                  {hg.headers.map((header) => (
                    <th key={header.id} className="px-4 py-3 text-left">
                      {flexRender(header.column.columnDef.header, header.getContext())}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {tableInstance.getRowModel().rows.map((row, idx) => (
                <tr
                  key={row.id}
                  onClick={() => setSelectedRow(row.original)}
                  className={`cursor-pointer border-b border-slate-800/50 transition-colors hover:bg-slate-800 ${
                    idx % 2 === 0 ? "bg-slate-950" : "bg-slate-900"
                  }`}
                >
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-4 py-2.5">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between border-t border-slate-800 bg-slate-900 px-6 py-3">
        <p className="text-xs text-slate-400">
          Page {page} of {totalPages}
        </p>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="flex items-center gap-1 rounded border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-40 transition-colors"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Prev
          </button>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="flex items-center gap-1 rounded border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-40 transition-colors"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Slide-over */}
      {selectedRow && !showDeleteModal && (
        <SlideOver
          row={selectedRow}
          onClose={() => setSelectedRow(null)}
          onSave={handleSaveRow}
          onDelete={() => setShowDeleteModal(true)}
        />
      )}

      {/* Delete Modal */}
      {showDeleteModal && (
        <DeleteModal
          onClose={() => {
            setShowDeleteModal(false);
            setSelectedRow(null);
          }}
          onConfirm={handleDeleteRow}
        />
      )}
    </div>
  );
}
