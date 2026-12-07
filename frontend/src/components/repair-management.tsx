
"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  Pencil,
  X,
  RefreshCw,
  Wrench,
  Trash2,
} from "lucide-react";

type RepairStatus =
  | "RECEIVED"
  | "REPAIRING"
  | "WAITING FOR PARTS"
  | "COMPLETED";

type RepairRecord = {
  id: string;
  customerName: string;
  customerPhone: string;
  device: string;
  issue: string;
  estimatedCost: number;
  status: RepairStatus;
  createdAt: string;
  updatedAt: string;
};

type RepairInput = {
  customerName: string;
  customerPhone: string;
  device: string;
  issue: string;
  estimatedCost: number;
};

const emptyForm: RepairInput = {
  customerName: "",
  customerPhone: "",
  device: "",
  issue: "",
  estimatedCost: 0,
};

const statusLabels: Record<RepairStatus, string> = {
  RECEIVED: "Received",
  REPAIRING: "Repairing",
  "WAITING FOR PARTS": "Waiting for Parts",
  COMPLETED: "Completed",
};

export default function RepairManagement({
  isOwner,
}: {
  isOwner: boolean;
}) {
  const [repairs, setRepairs] = useState<RepairRecord[]>([]);
  const [form, setForm] = useState<RepairInput>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingStatus, setEditingStatus] =
    useState<RepairStatus>("RECEIVED");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadRepairs() {
    try {
      setLoading(true);
      setError("");

      const api = window.desktop?.repairs;

      if (!api) {
        throw new Error("Desktop application is not available.");
      }

      const records = await api.list();
      setRepairs(records);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load repairs."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadRepairs();
  }, []);

  const filteredRepairs = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return repairs;

    return repairs.filter((repair) =>
      [
        repair.id,
        repair.customerName,
        repair.customerPhone,
        repair.device,
        repair.issue,
        statusLabels[repair.status],
      ].some((value) => value.toLowerCase().includes(query))
    );
  }, [repairs, search]);

  function openNewForm() {
    setForm(emptyForm);
    setEditingId(null);
    setEditingStatus("RECEIVED");
    setMessage("");
    setError("");
    setShowForm(true);
  }

  function openEditForm(repair: RepairRecord) {
    setForm({
      customerName: repair.customerName,
      customerPhone: repair.customerPhone,
      device: repair.device,
      issue: repair.issue,
      estimatedCost: repair.estimatedCost,
    });

    setEditingId(repair.id);
    setEditingStatus(repair.status);
    setMessage("");
    setError("");
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
    setError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (
      !form.customerName.trim() ||
      !form.customerPhone.trim() ||
      !form.device.trim() ||
      !form.issue.trim()
    ) {
      setError("Please fill in all required fields.");
      return;
    }

    if (!Number.isFinite(form.estimatedCost) || form.estimatedCost < 0) {
      setError("Please enter a valid estimated cost.");
      return;
    }

    const api = window.desktop?.repairs;

    if (!api) {
      setError("Desktop application is not available.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setMessage("");

      const result = editingId
        ? await api.update(editingId, form, editingStatus)
        : await api.create(form);

      if (!result.success) {
        setError(result.message || "Could not save repair.");
        return;
      }

      closeForm();
      setMessage(
        editingId
          ? "Repair record updated successfully."
          : "New repair record added successfully."
      );

      await loadRepairs();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save repair."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteRepair(repair: RepairRecord) {
    const confirmed = window.confirm(
      `Delete repair record ${repair.id}?\n\nThis repair will be hidden from normal repair lists. Related repair bills, payment history, and advance payments will be preserved.`
    );

    if (!confirmed) return;

    const api = window.desktop?.repairs;

    if (!api) {
      setError("Desktop application is not available.");
      return;
    }

    try {
      setDeletingId(repair.id);
      setError("");
      setMessage("");

      const result = await api.delete(repair.id);

      if (!result.success) {
        setError(result.message || "Could not delete repair.");
        return;
      }

      setMessage("Repair record deleted successfully.");
      await loadRepairs();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not delete repair."
      );
    } finally {
      setDeletingId(null);
    }
  }

  async function handleStatusChange(
    repair: RepairRecord,
    status: RepairStatus
  ) {
    if (repair.status === status) return;

    const api = window.desktop?.repairs;

    if (!api) {
      setError("Desktop application is not available.");
      return;
    }

    try {
      setError("");
      setMessage("");

      const input: RepairInput = {
        customerName: repair.customerName,
        customerPhone: repair.customerPhone,
        device: repair.device,
        issue: repair.issue,
        estimatedCost: repair.estimatedCost,
      };

      const result = await api.update(repair.id, input, status);

      if (!result.success) {
        setError(result.message || "Could not update repair status.");
        return;
      }

      setMessage("Repair status updated successfully.");
      await loadRepairs();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update status."
      );
    }
  }

  const inputStyle = {
    width: "100%",
    minHeight: 40,
    padding: "9px 11px",
    border: "1px solid #dce2ea",
    borderRadius: 7,
    outline: "none",
    background: "#fff",
    color: "#243248",
    fontSize: 13,
  } as const;

  const labelStyle = {
    display: "block",
    marginBottom: 6,
    color: "#536174",
    fontSize: 12,
    fontWeight: 650,
  } as const;

  return (
    <div className="dashboard-content">
      <div className="panel" style={{ marginBottom: 18 }}>
        <div
          className="panel-heading"
          style={{ alignItems: "center", flexWrap: "wrap" }}
        >
          <div>
            <h4>Repair Records</h4>
            <p>Manage customer device repairs and their current status.</p>
          </div>

          <button className="primary-button" onClick={openNewForm}>
            <Plus size={15} />
            New Repair
          </button>
        </div>

        <div
          style={{
            display: "flex",
            gap: 10,
            marginTop: 18,
            flexWrap: "wrap",
          }}
        >
          <div
            className="search-box"
            style={{ flex: 1, minWidth: 200 }}
          >
            <Search size={16} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search repair, customer, phone or device..."
            />
          </div>

          <button
            type="button"
            className="primary-button"
            onClick={() => void loadRepairs()}
            disabled={loading}
          >
            <RefreshCw size={14} />
            Refresh
          </button>
        </div>
      </div>

      {message && (
        <div
          role="status"
          style={{
            padding: 12,
            marginBottom: 14,
            borderRadius: 8,
            background: "#ecfdf3",
            color: "#167044",
            fontSize: 13,
          }}
        >
          {message}
        </div>
      )}

      {error && (
        <div
          role="alert"
          style={{
            padding: 12,
            marginBottom: 14,
            borderRadius: 8,
            background: "#fff1f1",
            color: "#b42318",
            fontSize: 13,
          }}
        >
          {error}
        </div>
      )}

      {showForm && (
        <div className="panel" style={{ marginBottom: 18 }}>
          <div
            className="panel-heading"
            style={{ alignItems: "center", marginBottom: 18 }}
          >
            <div>
              <h4>{editingId ? "Edit Repair" : "Add New Repair"}</h4>
              <p>Enter the customer and device repair details.</p>
            </div>

            <button
              type="button"
              onClick={closeForm}
              aria-label="Close form"
              style={{
                border: 0,
                background: "transparent",
                color: "#64748b",
                padding: 5,
              }}
            >
              <X size={19} />
            </button>
          </div>

          <form onSubmit={handleSubmit}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: 15,
              }}
            >
              <label>
                <span style={labelStyle}>Customer Name *</span>
                <input
                  style={inputStyle}
                  value={form.customerName}
                  onChange={(event) =>
                    setForm({ ...form, customerName: event.target.value })
                  }
                  placeholder="Enter customer name"
                  required
                />
              </label>

              <label>
                <span style={labelStyle}>Phone Number *</span>
                <input
                  style={inputStyle}
                  value={form.customerPhone}
                  onChange={(event) =>
                    setForm({ ...form, customerPhone: event.target.value })
                  }
                  placeholder="Enter phone number"
                  required
                />
              </label>

              <label>
                <span style={labelStyle}>Device *</span>
                <input
                  style={inputStyle}
                  value={form.device}
                  onChange={(event) =>
                    setForm({ ...form, device: event.target.value })
                  }
                  placeholder="e.g. iPhone 13"
                  required
                />
              </label>

              <label>
                <span style={labelStyle}>Estimated Cost (LKR)</span>
                <input
                  style={inputStyle}
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.estimatedCost}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      estimatedCost: Number(event.target.value),
                    })
                  }
                />
              </label>

              <label style={{ gridColumn: "1 / -1" }}>
                <span style={labelStyle}>Repair Issue *</span>
                <textarea
                  style={{
                    ...inputStyle,
                    minHeight: 85,
                    resize: "vertical",
                  }}
                  value={form.issue}
                  onChange={(event) =>
                    setForm({ ...form, issue: event.target.value })
                  }
                  placeholder="Describe the device issue..."
                  required
                />
              </label>

              {editingId && (
                <label>
                  <span style={labelStyle}>Repair Status</span>
                  <select
                    style={inputStyle}
                    value={editingStatus}
                    onChange={(event) =>
                      setEditingStatus(event.target.value as RepairStatus)
                    }
                  >
                    {Object.entries(statusLabels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 9,
                marginTop: 18,
                flexWrap: "wrap",
              }}
            >
              <button
                type="button"
                onClick={closeForm}
                disabled={saving}
                style={{
                  padding: "9px 15px",
                  border: "1px solid #dce2ea",
                  borderRadius: 7,
                  background: "#fff",
                  color: "#536174",
                }}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="primary-button"
                disabled={saving}
              >
                {saving ? "Saving..." : editingId ? "Update Repair" : "Save Repair"}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="panel">
        <div
          className="panel-heading"
          style={{ alignItems: "center", marginBottom: 15 }}
        >
          <div>
            <h4>All Repairs</h4>
            <p>{filteredRepairs.length} repair records found</p>
          </div>

          <div style={{ color: "#718096", fontSize: 12 }}>
            <Wrench size={15} style={{ verticalAlign: "middle" }} />{" "}
            {repairs.length} Total
          </div>
        </div>

        {loading ? (
          <p style={{ padding: 25, textAlign: "center", color: "#718096" }}>
            Loading repair records...
          </p>
        ) : filteredRepairs.length === 0 ? (
          <div style={{ padding: 35, textAlign: "center", color: "#718096" }}>
            <Wrench size={30} style={{ margin: "0 auto 10px" }} />
            <p style={{ margin: 0, fontSize: 13 }}>
              {search
                ? "No matching repair records found."
                : "No repair records yet. Add your first repair."}
            </p>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Repair ID</th>
                  <th>Customer</th>
                  <th>Device / Issue</th>
                  <th>Estimated Cost</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {filteredRepairs.map((repair) => (
                  <tr key={repair.id}>
                    <td style={{ fontWeight: 650, whiteSpace: "nowrap" }}>
                      {repair.id}
                    </td>

                    <td>
                      <div style={{ fontWeight: 600 }}>
                        {repair.customerName}
                      </div>
                      <div style={{ color: "#8792a2", fontSize: 11 }}>
                        {repair.customerPhone}
                      </div>
                    </td>

                    <td>
                      <div style={{ fontWeight: 600 }}>{repair.device}</div>
                      <div
                        style={{
                          color: "#8792a2",
                          fontSize: 11,
                          maxWidth: 210,
                        }}
                      >
                        {repair.issue}
                      </div>
                    </td>

                    <td style={{ whiteSpace: "nowrap" }}>
                      LKR {repair.estimatedCost.toLocaleString("en-LK", {
                        minimumFractionDigits: 2,
                      })}
                    </td>

                    <td>
                      <select
                        aria-label={`Status for ${repair.id}`}
                        value={repair.status}
                        onChange={(event) =>
                          void handleStatusChange(
                            repair,
                            event.target.value as RepairStatus
                          )
                        }
                        style={{
                          ...inputStyle,
                          minHeight: 32,
                          padding: "5px 7px",
                          minWidth: 130,
                          fontSize: 11,
                        }}
                      >
                        {Object.entries(statusLabels).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td>
                      <button
                        type="button"
                        onClick={() => openEditForm(repair)}
                        title="Edit repair"
                        aria-label={`Edit ${repair.id}`}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          width: 32,
                          height: 32,
                          border: "1px solid #dce2ea",
                          borderRadius: 7,
                          background: "#fff",
                          color: "#536174",
                        }}
                      >
                        <Pencil size={14} />
                      </button>

                      {isOwner && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteRepair(repair)}
                          disabled={deletingId === repair.id}
                          title="Delete repair"
                          aria-label={`Delete ${repair.id}`}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            width: 32,
                            height: 32,
                            marginLeft: 6,
                            border: "1px solid #fecaca",
                            borderRadius: 7,
                            background: "#fff",
                            color: "#dc2626",
                          }}
                        >
                          {deletingId === repair.id ? (
                            <RefreshCw size={14} />
                          ) : (
                            <Trash2 size={14} />
                          )}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
