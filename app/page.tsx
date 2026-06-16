"use client";

import { useEffect, useMemo, useState } from "react";

type Issue = {
  type: string;
  category: string;
  severity: "critical" | "high" | "medium" | "low";
  message: string;
};

type RecordItem = {
  id: string;
  name: string;
  serviceNumber: string;
  phone: string | null;
  email: string | null;
  rank: string | null;
  unit: string | null;
  category: string | null;
  verificationStatus: string;
  recordStatus: string;
  primaryProblem: string;
  severityScore: number;
  actionableIssueCount: number;
  isLegacyIncomplete: boolean;
  actionableIssues: Issue[];
};

type ApiData = {
  totalChecked: number;
  totalWithActionableIssues: number;
  cleanActionableRecords: number;
  actionableRate: number;
  verifiedCount: number;
  unverifiedCount: number;
  legacyIncompleteCount: number;
  recordsWithBrokenFiles: number;
  recordsNeedingVerification: number;
  primaryProblemBreakdown: Record<string, number>;
  records: RecordItem[];
};

type TrackingStatus =
  | "Pending"
  | "Called"
  | "No Answer"
  | "Wrong Number"
  | "Follow Up Later"
  | "Corrected"
  | "Escalated";

const trackingOptions: TrackingStatus[] = [
  "Pending",
  "Called",
  "No Answer",
  "Wrong Number",
  "Follow Up Later",
  "Corrected",
  "Escalated",
];

const severityRank: Record<string, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

function cleanPhone(phone: string) {
  return phone.replace(/[^\d+]/g, "");
}

function groupIssues(issues: Issue[]) {
  return Object.values(
    issues.reduce<Record<string, Issue & { count: number }>>((acc, issue) => {
      const key = `${issue.category}-${issue.severity}-${issue.message}`;

      if (!acc[key]) acc[key] = { ...issue, count: 1 };
      else acc[key].count++;

      return acc;
    }, {})
  ).sort((a, b) => severityRank[b.severity] - severityRank[a.severity]);
}

export default function Home() {
  const [data, setData] = useState<ApiData | null>(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [problemFilter, setProblemFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [verificationFilter, setVerificationFilter] = useState("All");
  const [trackingFilter, setTrackingFilter] = useState("All");
  const [activeView, setActiveView] = useState("Dashboard");

  const [selectedRecord, setSelectedRecord] = useState<RecordItem | null>(null);
  const [tracking, setTracking] = useState<Record<string, TrackingStatus>>({});

  useEffect(() => {
    async function load() {
  try {
    const res = await fetch("/api/issues", { cache: "no-store" });

    if (!res.ok) {
      throw new Error(`API failed: ${res.status}`);
    }

    const json = await res.json();
    setData(json);
  } catch (error) {
    console.error("Failed to load dashboard", error);
    setData(null);
  } finally {
    setLoading(false);
  }
}

    load();
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem("personnel_tracking_status");
    if (saved) {
      try {
        setTracking(JSON.parse(saved));
      } catch {
        setTracking({});
      }
    }
  }, []);

  function updateTrackingStatus(recordId: string, status: TrackingStatus) {
    const updated = { ...tracking, [recordId]: status };
    setTracking(updated);
    localStorage.setItem("personnel_tracking_status", JSON.stringify(updated));
  }

  function resetFilters() {
    setSearch("");
    setProblemFilter("All");
    setStatusFilter("All");
    setVerificationFilter("All");
    setTrackingFilter("All");
  }

  const problemOptions = useMemo(() => {
    if (!data) return ["All"];
    return [
      "All",
      ...Object.keys(data.primaryProblemBreakdown).filter((p) => p !== "None"),
    ];
  }, [data]);

  const filteredRecords = useMemo(() => {
    if (!data) return [];

    return data.records.filter((record) => {
      const query = search.toLowerCase();
      const trackingStatus = tracking[record.id] ?? "Pending";

      const matchesSearch =
        record.name?.toLowerCase().includes(query) ||
        record.serviceNumber?.toLowerCase().includes(query) ||
        record.phone?.toLowerCase().includes(query) ||
        record.email?.toLowerCase().includes(query) ||
        record.rank?.toLowerCase().includes(query) ||
        record.unit?.toLowerCase().includes(query);

      const matchesProblem =
        problemFilter === "All" || record.primaryProblem === problemFilter;

      const matchesStatus =
        statusFilter === "All" || record.recordStatus === statusFilter;

      const matchesVerification =
        verificationFilter === "All" ||
        record.verificationStatus === verificationFilter;

      const matchesTracking =
        trackingFilter === "All" || trackingStatus === trackingFilter;

      const matchesActiveView =
        activeView === "Dashboard" ||
        activeView === "Records" ||
        (activeView === "Needs Calls" && trackingStatus !== "Corrected") ||
        (activeView === "Corrected" && trackingStatus === "Corrected");

      return (
        matchesSearch &&
        matchesProblem &&
        matchesStatus &&
        matchesVerification &&
        matchesTracking &&
        matchesActiveView
      );
    });
  }, [
    data,
    search,
    problemFilter,
    statusFilter,
    verificationFilter,
    trackingFilter,
    tracking,
    activeView,
  ]);

  const trackingCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    if (!data) return counts;

    for (const record of data.records) {
      const status = tracking[record.id] ?? "Pending";
      counts[status] = (counts[status] ?? 0) + 1;
    }

    return counts;
  }, [data, tracking]);

  if (loading) {
    return (
      <main className="min-h-screen bg-[#07111f] p-8 text-slate-200">
        Loading dashboard...
      </main>
    );
  }

  if (!data) {
    return (
      <main className="min-h-screen bg-[#07111f] p-8 text-red-300">
        Failed to load dashboard.
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#07111f] text-slate-200">
      <div className="flex min-h-screen">
        <aside className="hidden w-64 border-r border-slate-800 bg-[#06101d] p-5 md:block">
          <div className="mb-10 flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-lg border border-cyan-400 text-cyan-300">
              ▦
            </div>
            <div>
              <h1 className="text-lg font-bold text-cyan-200">
                Personnel Audit
              </h1>
              <p className="text-xs text-slate-500">Data Quality Monitor</p>
            </div>
          </div>

          <nav className="space-y-2">
            {["Dashboard", "Records", "Needs Calls", "Corrected"].map((item) => (
              <button
                key={item}
                onClick={() => setActiveView(item)}
                className={`w-full rounded-lg px-4 py-3 text-left text-sm ${
                  activeView === item
                    ? "bg-cyan-500 text-slate-950"
                    : "text-slate-400 hover:bg-slate-800"
                }`}
              >
                {item}
              </button>
            ))}
          </nav>
        </aside>

        <section className="flex-1">
          <header className="sticky top-0 z-10 border-b border-slate-800 bg-[#07111f]/95 px-4 py-3 backdrop-blur md:px-6">
            <input
              className="w-full max-w-2xl rounded-xl border border-slate-700 bg-[#172235] px-4 py-3 text-sm text-slate-100 outline-none placeholder:text-slate-400 focus:border-cyan-300"
              placeholder="Search name, service number, phone, rank, unit..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </header>

          <div className="mx-auto max-w-7xl p-4 md:p-6">
            <section className="grid gap-4 md:grid-cols-4">
              <MetricCard title="Total Checked" value={data.totalChecked} tone="blue" />
              <MetricCard title="Need Attention" value={data.totalWithActionableIssues} tone="red" />
              <MetricCard title="Called" value={trackingCounts["Called"] ?? 0} tone="amber" />
              <MetricCard title="Clean" value={data.cleanActionableRecords} tone="cyan" />
            </section>

            <section className="mt-7">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-semibold">
                  Primary Problem Breakdown
                </h2>
                <button onClick={resetFilters} className="text-sm text-cyan-300">
                  Reset filters
                </button>
              </div>

              <div className="grid gap-4 md:grid-cols-5">
                {Object.entries(data.primaryProblemBreakdown)
                  .filter(([problem]) => problem !== "None")
                  .slice(0, 5)
                  .map(([problem, count]) => (
                    <button
                      key={problem}
                      onClick={() => setProblemFilter(problem)}
                      className={`rounded-lg border p-4 text-left ${
                        problemFilter === problem
                          ? "border-cyan-300 bg-[#06374c]"
                          : "border-slate-700 bg-[#202b3d] hover:border-cyan-300"
                      }`}
                    >
                      <p className="text-slate-300">{problem}</p>
                      <p className="mt-2 text-xl font-semibold">{count}</p>
                    </button>
                  ))}
              </div>
            </section>

            <section className="mt-7">
              <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
                <div>
                  <h2 className="text-lg font-semibold">
                    Records Needing Attention
                  </h2>
                  <p className="text-sm text-slate-400">
                    Showing {filteredRecords.length} records
                  </p>
                </div>

                <div className="grid gap-2 md:grid-cols-4">
                  <select className="select" value={problemFilter} onChange={(e) => setProblemFilter(e.target.value)}>
                    {problemOptions.map((option) => <option key={option}>{option}</option>)}
                  </select>

                  <select className="select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                    <option>All</option>
                    <option>Very Poor</option>
                    <option>Needs Major Attention</option>
                    <option>Needs Review</option>
                    <option>Clean</option>
                  </select>

                  <select className="select" value={verificationFilter} onChange={(e) => setVerificationFilter(e.target.value)}>
                    <option>All</option>
                    <option>verified</option>
                    <option>unverified</option>
                  </select>

                  <select className="select" value={trackingFilter} onChange={(e) => setTrackingFilter(e.target.value)}>
                    <option>All</option>
                    {trackingOptions.map((option) => <option key={option}>{option}</option>)}
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-700 bg-[#172235]">
                <table className="w-full min-w-[950px] border-collapse text-sm">
                  <thead className="bg-[#202b3d] text-xs uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="p-4 text-left">Personnel Member</th>
                      <th className="p-4 text-left">Audit Status</th>
                      <th className="p-4 text-left">Flags</th>
                      <th className="p-4 text-left">Main Issue</th>
                      <th className="p-4 text-right">Actions</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredRecords.map((record) => (
                      <RecordRow
                        key={record.id}
                        record={record}
                        trackingStatus={tracking[record.id] ?? "Pending"}
                        onTrackingChange={updateTrackingStatus}
                        onView={() => setSelectedRecord(record)}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </section>
      </div>

      {selectedRecord && (
        <DetailsModal
          record={selectedRecord}
          trackingStatus={tracking[selectedRecord.id] ?? "Pending"}
          onTrackingChange={updateTrackingStatus}
          onClose={() => setSelectedRecord(null)}
        />
      )}
    </main>
  );
}

function MetricCard({ title, value, tone }: { title: string; value: string | number; tone: "blue" | "red" | "amber" | "cyan" }) {
  const tones = {
    blue: "border-sky-300 text-sky-300",
    red: "border-red-300 text-red-300",
    amber: "border-amber-300 text-amber-300",
    cyan: "border-cyan-300 text-cyan-300",
  };

  return (
    <div className={`rounded-xl border bg-[#172235] p-5 ${tones[tone]}`}>
      <p className="text-sm uppercase tracking-widest text-slate-400">{title}</p>
      <p className="mt-2 text-3xl font-bold">{value}</p>
    </div>
  );
}

function RecordRow({
  record,
  trackingStatus,
  onTrackingChange,
  onView,
}: {
  record: RecordItem;
  trackingStatus: TrackingStatus;
  onTrackingChange: (recordId: string, status: TrackingStatus) => void;
  onView: () => void;
}) {
  const initials = record.name
    ?.split(" ")
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

  const groupedIssues = groupIssues(record.actionableIssues);
  const firstIssue = groupedIssues[0];

  return (
    <tr className="border-t border-slate-700 hover:bg-[#1d293b]">
      <td className="p-4">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#24364f] font-bold text-cyan-200">
            {initials}
          </div>
          <div>
            <p className="font-medium">{record.name}</p>
            <p className="text-xs text-slate-400">
              {record.rank ?? "N/A"} | {record.serviceNumber}
            </p>
            <p className="text-xs text-slate-500">{record.unit ?? "N/A"}</p>
            <p className="mt-1 text-xs text-slate-400">
              {record.phone ?? "No phone"} {record.email ? `· ${record.email}` : ""}
            </p>
          </div>
        </div>
      </td>

      <td className="p-4">
        <StatusPill text={record.recordStatus} />
      </td>

      <td className="p-4">
        <div className="flex flex-wrap gap-1">
          <SmallFlag text={record.primaryProblem} />
          <SmallFlag text={trackingStatus} />
          <SmallFlag text={`${record.actionableIssueCount} issue(s)`} />
        </div>
      </td>

      <td className="max-w-sm p-4 text-slate-300">
        <p className="line-clamp-2 italic">
          “{firstIssue?.message ?? "No issue details"}”
        </p>
      </td>

      <td className="p-4">
        <div className="flex justify-end gap-2">
          <button onClick={onView} className="action-btn bg-slate-700">
            View
          </button>

          {record.phone && (
            <a href={`tel:${cleanPhone(record.phone)}`} className="action-btn bg-green-700">
              Call
            </a>
          )}

          {record.email && (
            <a href={`mailto:${record.email}`} className="action-btn bg-blue-700">
              Email
            </a>
          )}

          <select
            value={trackingStatus}
            onChange={(e) => onTrackingChange(record.id, e.target.value as TrackingStatus)}
            className="rounded-full border border-slate-700 bg-[#07111f] px-2 py-2 text-xs"
          >
            {trackingOptions.map((option) => <option key={option}>{option}</option>)}
          </select>
        </div>
      </td>
    </tr>
  );
}

function DetailsModal({
  record,
  trackingStatus,
  onTrackingChange,
  onClose,
}: {
  record: RecordItem;
  trackingStatus: TrackingStatus;
  onTrackingChange: (recordId: string, status: TrackingStatus) => void;
  onClose: () => void;
}) {
  const groupedIssues = groupIssues(record.actionableIssues);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4">
      <div className="max-h-[90vh] w-full max-w-4xl overflow-auto rounded-xl border border-slate-700 bg-[#172235] p-5 shadow-2xl">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold">{record.name}</h2>
            <p className="mt-1 text-sm text-slate-400">
              {record.serviceNumber} · {record.rank ?? "N/A"} · {record.unit ?? "N/A"}
            </p>
            <p className="mt-1 text-sm text-slate-400">
              {record.category ?? "N/A"} · {record.verificationStatus}
            </p>
          </div>

          <button onClick={onClose} className="rounded-lg bg-slate-700 px-3 py-2 text-sm hover:bg-slate-600">
            Close
          </button>
        </div>

        <div className="mb-5 grid gap-3 md:grid-cols-4">
          <InfoBox label="Primary Problem" value={record.primaryProblem} />
          <InfoBox label="Audit Status" value={record.recordStatus} />
          <InfoBox label="Severity Score" value={record.severityScore} />
          <InfoBox label="Issues" value={record.actionableIssueCount} />
        </div>

        <div className="mb-5 flex flex-wrap gap-2">
          {record.phone ? (
            <a href={`tel:${cleanPhone(record.phone)}`} className="rounded-lg bg-green-700 px-3 py-2 text-sm">
              Call {record.phone}
            </a>
          ) : (
            <span className="rounded-lg bg-red-900/50 px-3 py-2 text-sm text-red-200">
              No phone number
            </span>
          )}

          {record.email ? (
            <a href={`mailto:${record.email}`} className="rounded-lg bg-blue-700 px-3 py-2 text-sm">
              Email {record.email}
            </a>
          ) : (
            <span className="rounded-lg bg-slate-700 px-3 py-2 text-sm">
              No email
            </span>
          )}

          <select
            value={trackingStatus}
            onChange={(e) => onTrackingChange(record.id, e.target.value as TrackingStatus)}
            className="rounded-lg border border-slate-700 bg-[#07111f] px-3 py-2 text-sm"
          >
            {trackingOptions.map((option) => <option key={option}>{option}</option>)}
          </select>
        </div>

        <h3 className="mb-3 text-lg font-semibold">Issue Details</h3>

        <div className="grid gap-3 md:grid-cols-2">
          {groupedIssues.map((issue, index) => (
            <div key={index} className="rounded-lg border border-slate-700 bg-[#202b3d] p-4">
              <div className="mb-2 flex justify-between gap-2">
                <p className="font-semibold">{issue.category}</p>
                <span className="text-xs uppercase text-amber-300">
                  {issue.severity}
                </span>
              </div>
              <p className="text-sm text-slate-300">
                {issue.message}
                {issue.count > 1 ? ` (${issue.count} repeated)` : ""}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function InfoBox({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-slate-700 bg-[#202b3d] p-3">
      <p className="text-xs uppercase text-slate-400">{label}</p>
      <p className="mt-1 font-semibold">{value}</p>
    </div>
  );
}

function StatusPill({ text }: { text: string }) {
  const color =
    text === "Very Poor"
      ? "bg-red-600 text-white"
      : text === "Needs Major Attention"
        ? "bg-amber-400 text-slate-950"
        : "bg-slate-600 text-white";

  return (
    <span className={`rounded px-2 py-1 text-xs font-bold uppercase ${color}`}>
      {text}
    </span>
  );
}

function SmallFlag({ text }: { text: string }) {
  return (
    <span className="rounded border border-slate-600 bg-slate-700 px-2 py-1 text-xs text-slate-200">
      {text}
    </span>
  );
}
