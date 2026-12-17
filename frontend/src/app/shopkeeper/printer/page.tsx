"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, KeyRound, Loader2, Printer, Save, ShieldOff } from "lucide-react";
import { ShopkeeperShell } from "@/components/layout/ShopkeeperShell";
import { Alert, Badge, Button, Card } from "@/components/ui/primitives";
import { ApiClientError } from "@/lib/api-client";
import { shopkeeperApi } from "@/lib/shopkeeper-api";
import type { PaperSize } from "@/types/shop";

interface AgentRecord {
  id: string;
  status: "ACTIVE" | "REVOKED";
  agentVersion: string;
  osInfo: string | null;
  selectedPrinterQueue: string | null;
  lastErrorCode: string | null;
  lastSeenAt: string | null;
  revokedAt: string | null;
}

export default function ShopPrinterConfigPage() {
  const router = useRouter();
  const [name, setName] = useState("Main Shop Printer");
  const [modelName, setModelName] = useState("");
  const [status, setStatus] = useState("ONLINE");
  const [setupStatus, setSetupStatus] = useState("PENDING_SETUP");
  const [bw, setBw] = useState(true);
  const [color, setColor] = useState(true);
  const [duplex, setDuplex] = useState(true);
  const [scan, setScan] = useState(true);
  const [xerox, setXerox] = useState(true);
  const [paperSizes, setPaperSizes] = useState<PaperSize[]>(["A4", "A3"]);
  const [agents, setAgents] = useState<AgentRecord[]>([]);
  const [pairingCode, setPairingCode] = useState<{ code: string; expiresAt: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [issuingCode, setIssuingCode] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [{ printer }, agentList] = await Promise.all([
        shopkeeperApi.getPrinter(),
        shopkeeperApi.listPrintAgents().catch(() => []),
      ]);
      if (printer) {
        setName(printer.name);
        setModelName(printer.modelName ?? "");
        setStatus(printer.status);
        setSetupStatus(printer.setupStatus);
        setBw(printer.capabilities.bw);
        setColor(printer.capabilities.color);
        setDuplex(printer.capabilities.duplex);
        setScan(Boolean(printer.capabilities.scan));
        setXerox(Boolean(printer.capabilities.xerox));
        setPaperSizes(printer.capabilities.paperSizes);
      }
      setAgents(agentList);
    } catch (err) {
      if (err instanceof ApiClientError && err.statusCode === 401) {
        router.replace("/shopkeeper/login");
        return;
      }
      setError(err instanceof Error ? err.message : "Failed to load printer.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const toggleSize = (size: PaperSize) => {
    setPaperSizes((prev) => {
      if (prev.includes(size)) {
        return prev.length > 1 ? prev.filter((s) => s !== size) : prev;
      }
      return [...prev, size];
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const updated = await shopkeeperApi.upsertPrinter({
        name,
        modelName: modelName || undefined,
        capabilities: { bw, color, duplex, scan, xerox, paperSizes },
      });
      setSetupStatus(updated.setupStatus);
      setMessage("Single shop printer configuration saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save printer.");
    } finally {
      setSaving(false);
    }
  };

  const handleGeneratePairingCode = async () => {
    setIssuingCode(true);
    setError(null);
    try {
      const issued = await shopkeeperApi.createAgentPairingCode();
      setPairingCode({ code: issued.pairingCode, expiresAt: issued.expiresAt });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate pairing code.");
    } finally {
      setIssuingCode(false);
    }
  };

  const handleRevokeAgent = async (agentId: string) => {
    try {
      await shopkeeperApi.revokePrintAgent(agentId);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not revoke agent.");
    }
  };

  const handleCopyCode = async () => {
    if (!pairingCode) return;
    try {
      await navigator.clipboard.writeText(pairingCode.code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore
    }
  };

  const getConnectivityState = (agent: AgentRecord) => {
    if (agent.status === "REVOKED") return { label: "Revoked", tone: "danger" as const };
    if (agent.lastErrorCode) return { label: `Needs attention (${agent.lastErrorCode})`, tone: "warning" as const };
    if (!agent.lastSeenAt) return { label: "Paired — Waiting", tone: "info" as const };
    const ageMs = Date.now() - new Date(agent.lastSeenAt).getTime();
    return ageMs <= 90_000
      ? { label: "Connected", tone: "success" as const }
      : { label: "Disconnected", tone: "warning" as const };
  };

  return (
    <ShopkeeperShell
      title="Single Printer & Windows Agent"
      subtitle="V1 supports one registered printer per shop and authenticated outbound pairing for the Windows Print Agent."
    >
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {message ? <Alert tone="success">{message}</Alert> : null}

      {loading ? (
        <Card className="py-10 text-center text-sm text-slate-500">Loading printer...</Card>
      ) : (
        <div className="space-y-5">
          <Card padding="lg" className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
                <Printer className="h-4 w-4 text-[#155EEF]" />
                Shop Printer (Max 1)
              </div>
              <div className="flex gap-2">
                <Badge tone={setupStatus === "CONFIGURED" ? "success" : "warning"}>
                  {setupStatus}
                </Badge>
                <Badge tone={status === "ONLINE" ? "info" : "neutral"}>{status}</Badge>
              </div>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Display Name</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Printer Model</label>
                  <input
                    value={modelName}
                    onChange={(e) => setModelName(e.target.value)}
                    placeholder="Canon imageRUNNER 2625i"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700">Supported Capabilities</p>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 text-sm">
                  <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2">
                    <input type="checkbox" checked={bw} onChange={(e) => setBw(e.target.checked)} />
                    Black &amp; White
                  </label>
                  <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2">
                    <input type="checkbox" checked={color} onChange={(e) => setColor(e.target.checked)} />
                    Color
                  </label>
                  <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2">
                    <input type="checkbox" checked={duplex} onChange={(e) => setDuplex(e.target.checked)} />
                    Double-sided
                  </label>
                  <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2">
                    <input type="checkbox" checked={xerox} onChange={(e) => setXerox(e.target.checked)} />
                    Xerox
                  </label>
                  <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2">
                    <input type="checkbox" checked={scan} onChange={(e) => setScan(e.target.checked)} />
                    Scan
                  </label>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700">Paper Sizes</p>
                <div className="flex gap-3 text-sm">
                  <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2">
                    <input
                      type="checkbox"
                      checked={paperSizes.includes("A4")}
                      onChange={() => toggleSize("A4")}
                    />
                    A4
                  </label>
                  <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2">
                    <input
                      type="checkbox"
                      checked={paperSizes.includes("A3")}
                      onChange={() => toggleSize("A3")}
                    />
                    A3
                  </label>
                </div>
              </div>

              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save Printer Configuration
              </Button>
            </form>
          </Card>

          {/* Phase 4 Agent Pairing & Diagnostics */}
          <Card padding="lg" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#0F172A]">
                  Windows Print Agent Pairing &amp; Connectivity
                </h2>
                <p className="text-xs text-slate-500">
                  Issue a one-time short-lived code to enroll the Windows 10/11 USB print agent.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={issuingCode}
                onClick={handleGeneratePairingCode}
              >
                {issuingCode ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
                Generate One-Time Pairing Code
              </Button>
            </div>

            {pairingCode ? (
              <div className="flex items-center justify-between rounded-xl border border-blue-200 bg-[#EFF4FF] px-4 py-3">
                <div>
                  <p className="text-xs font-medium text-slate-600">
                    One-Time Pairing Code (Expires {new Date(pairingCode.expiresAt).toLocaleTimeString("en-IN")})
                  </p>
                  <p className="text-lg font-bold tracking-wider text-[#155EEF]">
                    {pairingCode.code}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="rounded-lg border border-blue-200 bg-white p-2 text-[#155EEF]"
                  aria-label="Copy pairing code"
                >
                  {copiedCode ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                </button>
              </div>
            ) : null}

            {agents.length === 0 ? (
              <p className="text-xs text-slate-500">
                No Windows Print Agents enrolled yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {agents.map((agent) => {
                  const state = getConnectivityState(agent);
                  return (
                    <div
                      key={agent.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <Badge tone={state.tone}>{state.label}</Badge>
                          <span className="text-xs font-semibold text-[#0F172A]">
                            v{agent.agentVersion}
                          </span>
                          {agent.osInfo ? (
                            <span className="text-xs text-slate-500">{agent.osInfo}</span>
                          ) : null}
                        </div>
                        <p className="text-xs text-slate-500">
                          Queue: {agent.selectedPrinterQueue ?? "Pending selection"} •{" "}
                          {agent.lastSeenAt
                            ? `Last seen ${new Date(agent.lastSeenAt).toLocaleTimeString("en-IN")}`
                            : "Never checked in"}
                        </p>
                      </div>

                      {agent.status === "ACTIVE" ? (
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          onClick={() => handleRevokeAgent(agent.id)}
                        >
                          <ShieldOff className="h-3.5 w-3.5" />
                          Revoke
                        </Button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}
    </ShopkeeperShell>
  );
}
