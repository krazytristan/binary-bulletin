import React, { useEffect, useState, useCallback, useMemo } from "react";
import { supabase } from "../../lib/supabase";
import { exportToCsv, checkTableExists } from "../../utils/cmsService";
import { normalizeCategoryName } from "../../utils/editorial";
import {
  BarChart3,
  Download,
  Printer,
  Eye,
  FileText,
  Users,
  Clock,
  TrendingUp,
  PieChart,
  Activity,
} from "lucide-react";

const DATE_RANGES = [
  { id: "7d", label: "Last 7 Days", days: 7 },
  { id: "30d", label: "Last 30 Days", days: 30 },
  { id: "90d", label: "Last 90 Days", days: 90 },
  { id: "365d", label: "Last 12 Months", days: 365 },
  { id: "all", label: "All Time", days: null },
];

const STATUS_COLORS = {
  published: { label: "Published", color: "#059669" },
  draft: { label: "Draft", color: "#64748B" },
  pending_review: { label: "Pending Review", color: "#D97706" },
  in_review: { label: "In Review", color: "#2563EB" },
  revision_required: { label: "Revision Required", color: "#EA580C" },
  scheduled: { label: "Scheduled", color: "#4F46E5" },
  approved: { label: "Approved", color: "#0D9488" },
  rejected: { label: "Rejected", color: "#DC2626" },
  archived: { label: "Archived", color: "#334155" },
};

/**
 * Responsive SVG Line + Area Graph for Readership & Activity Trends.
 */
function SvgLineChart({ data, valueLabel = "Views", stroke = "#7A1324" }) {
  const [hoverIdx, setHoverIdx] = useState(null);

  if (!data || data.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-xs font-serif italic text-gray-400">
        No time-series data recorded in this period.
      </div>
    );
  }

  const width = 640;
  const height = 220;
  const padL = 42;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const maxVal = Math.max(1, ...data.map((d) => d.value));
  const stepX = data.length > 1 ? innerW / (data.length - 1) : innerW / 2;

  const points = data.map((d, i) => {
    const x = data.length === 1 ? padL + innerW / 2 : padL + i * stepX;
    const y = padT + innerH - (d.value / maxVal) * innerH;
    return { ...d, x, y };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");

  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`
      : "";

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
    val: Math.round(maxVal * t),
    y: padT + innerH - t * innerH,
  }));

  const labelInterval = Math.max(1, Math.ceil(points.length / 7));

  return (
    <div className="relative w-full">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-56 overflow-visible">
        <defs>
          <linearGradient id="bbLineAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={stroke} stopOpacity="0.22" />
            <stop offset="100%" stopColor={stroke} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Horizontal Gridlines & Y-Axis Labels */}
        {yTicks.map((tick, i) => (
          <g key={i}>
            <line
              x1={padL}
              y1={tick.y}
              x2={width - padR}
              y2={tick.y}
              stroke="#E2E8F0"
              strokeDasharray="3 3"
            />
            <text
              x={padL - 8}
              y={tick.y + 3}
              textAnchor="end"
              className="fill-gray-400 text-[10px] font-mono"
            >
              {tick.val}
            </text>
          </g>
        ))}

        {/* Area Fill */}
        {areaPath && <path d={areaPath} fill="url(#bbLineAreaGrad)" />}

        {/* Line Path */}
        {points.length > 1 && (
          <path
            d={linePath}
            fill="none"
            stroke={stroke}
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}

        {/* X-Axis Labels */}
        {points.map((p, i) =>
          i % labelInterval === 0 || i === points.length - 1 ? (
            <text
              key={`lbl-${i}`}
              x={p.x}
              y={height - 10}
              textAnchor="middle"
              className="fill-gray-500 text-[9px] font-mono"
            >
              {p.label}
            </text>
          ) : null
        )}

        {/* Data Points + Hover Targets */}
        {points.map((p, i) => (
          <g
            key={`pt-${i}`}
            onMouseEnter={() => setHoverIdx(i)}
            onMouseLeave={() => setHoverIdx(null)}
            className="cursor-pointer"
          >
            <circle cx={p.x} cy={p.y} r="10" fill="transparent" />
            <circle
              cx={p.x}
              cy={p.y}
              r={hoverIdx === i ? 5 : 3.5}
              fill={hoverIdx === i ? "#20232A" : stroke}
              stroke="#FFFFFF"
              strokeWidth="1.5"
            />
          </g>
        ))}

        {/* Tooltip */}
        {hoverIdx !== null && points[hoverIdx] && (
          <g
            transform={`translate(${Math.min(
              width - 125,
              Math.max(padL, points[hoverIdx].x - 55)
            )}, ${Math.max(4, points[hoverIdx].y - 38)})`}
          >
            <rect width="115" height="30" rx="3" fill="#20232A" />
            <text x="8" y="13" className="fill-gray-300 text-[9px] font-mono">
              {points[hoverIdx].fullLabel || points[hoverIdx].label}
            </text>
            <text x="8" y="24" className="fill-white text-[10px] font-bold">
              {points[hoverIdx].value.toLocaleString()} {valueLabel}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}

/**
 * Responsive SVG Vertical Column Chart for Monthly Publication Output.
 */
function SvgColumnChart({ data }) {
  const [hoverIdx, setHoverIdx] = useState(null);

  if (!data || data.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-xs font-serif italic text-gray-400">
        No monthly publication data in selected range.
      </div>
    );
  }

  const width = 560;
  const height = 220;
  const padL = 36;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const maxVal = Math.max(1, ...data.map((d) => d.total));
  const groupW = innerW / data.length;
  const barW = Math.min(28, Math.max(8, groupW * 0.34));

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-56 overflow-visible">
      {[0, 0.5, 1].map((t, i) => {
        const y = padT + innerH - t * innerH;
        return (
          <g key={i}>
            <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#E2E8F0" strokeDasharray="3 3" />
            <text x={padL - 6} y={y + 3} textAnchor="end" className="fill-gray-400 text-[10px] font-mono">
              {Math.round(maxVal * t)}
            </text>
          </g>
        );
      })}

      {data.map((d, i) => {
        const cx = padL + i * groupW + groupW / 2;
        const hTotal = (d.total / maxVal) * innerH;
        const hPub = (d.published / maxVal) * innerH;
        return (
          <g
            key={d.month}
            onMouseEnter={() => setHoverIdx(i)}
            onMouseLeave={() => setHoverIdx(null)}
            className="cursor-pointer"
          >
            <rect
              x={cx - barW - 1}
              y={padT + innerH - hTotal}
              width={barW}
              height={Math.max(2, hTotal)}
              fill="#20232A"
              opacity={hoverIdx === i ? 1 : 0.85}
            />
            <rect
              x={cx + 1}
              y={padT + innerH - hPub}
              width={barW}
              height={Math.max(d.published > 0 ? 2 : 0, hPub)}
              fill="#7A1324"
              opacity={hoverIdx === i ? 1 : 0.9}
            />
            <text x={cx} y={height - 10} textAnchor="middle" className="fill-gray-500 text-[9px] font-mono">
              {d.month}
            </text>
          </g>
        );
      })}

      {hoverIdx !== null && data[hoverIdx] && (
        <g transform={`translate(${Math.min(width - 135, Math.max(padL, padL + hoverIdx * groupW))}, 6)`}>
          <rect width="130" height="32" rx="3" fill="#20232A" />
          <text x="8" y="13" className="fill-gray-300 text-[9px] font-mono">
            {data[hoverIdx].month}
          </text>
          <text x="8" y="25" className="fill-white text-[10px] font-bold">
            Total: {data[hoverIdx].total} | Pub: {data[hoverIdx].published}
          </text>
        </g>
      )}
    </svg>
  );
}

/**
 * Responsive SVG Donut Chart for Editorial Status Breakdown.
 */
function SvgDonutChart({ segments }) {
  const total = segments.reduce((s, seg) => s + seg.value, 0);
  if (total === 0) {
    return (
      <div className="h-44 flex items-center justify-center text-xs font-serif italic text-gray-400">
        No articles in selected range.
      </div>
    );
  }

  const size = 160;
  const r = 56;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * r;
  let cumulative = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0">
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="#F1F5F9" strokeWidth="22" />
        {segments.map((seg) => {
          const dash = (seg.value / total) * circumference;
          const offset = -(cumulative / total) * circumference;
          cumulative += seg.value;
          return (
            <circle
              key={seg.key}
              cx={cx}
              cy={cy}
              r={r}
              fill="none"
              stroke={seg.color}
              strokeWidth="22"
              strokeDasharray={`${dash} ${circumference}`}
              strokeDashoffset={offset}
              transform={`rotate(-90 ${cx} ${cy})`}
            />
          );
        })}
        <text x={cx} y={cy - 2} textAnchor="middle" className="fill-[#20232A] text-xl font-black">
          {total}
        </text>
        <text x={cx} y={cy + 14} textAnchor="middle" className="fill-gray-500 text-[9px] font-bold uppercase">
          Articles
        </text>
      </svg>

      <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2 w-full">
        {segments.map((seg) => (
          <div key={seg.key} className="flex items-center justify-between text-xs border-b border-gray-100 pb-1">
            <span className="flex items-center gap-2 font-semibold text-gray-700">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
              {seg.label}
            </span>
            <span className="font-bold text-[#20232A]">
              {seg.value} ({Math.round((seg.value / total) * 100)}%)
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Analytics() {
  const [range, setRange] = useState("all");
  const [loading, setLoading] = useState(true);
  const [articles, setArticles] = useState([]);
  const [comments, setComments] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [pageViews, setPageViews] = useState([]);
  const [reactions, setReactions] = useState([]);
  const [hasPageViewsTable, setHasPageViewsTable] = useState(false);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const [pvReady, reactReady] = await Promise.all([
        checkTableExists("page_views"),
        checkTableExists("article_reactions"),
      ]);
      setHasPageViewsTable(pvReady);

      const [artRes, commRes, profRes, pvRes, reactRes] = await Promise.all([
        supabase.from("articles").select("*").order("created_at", { ascending: false }),
        supabase.from("comments").select("*"),
        supabase.from("profiles").select("*"),
        pvReady
          ? supabase.from("page_views").select("*").order("created_at", { ascending: true }).limit(3000)
          : Promise.resolve({ data: [] }),
        reactReady
          ? supabase.from("article_reactions").select("reaction_type, created_at")
          : Promise.resolve({ data: [] }),
      ]);

      setArticles(artRes.data || []);
      setComments(commRes.data || []);
      setProfiles(profRes.data || []);
      setPageViews(pvRes.data || []);
      setReactions(reactRes.data || []);
    } catch (err) {
      console.error("Analytics load error:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const selectedRangeObj = DATE_RANGES.find((r) => r.id === range);
  const rangeDays = selectedRangeObj?.days || null;

  const filterByDate = useCallback(
    (rows) => {
      if (!rangeDays) return rows;
      const cutoff = new Date(Date.now() - rangeDays * 86400000);
      return rows.filter((r) => r.created_at && new Date(r.created_at) >= cutoff);
    },
    [rangeDays]
  );

  const filteredArticles = useMemo(() => filterByDate(articles), [articles, filterByDate]);
  const filteredComments = useMemo(() => filterByDate(comments), [comments, filterByDate]);
  const filteredPageViews = useMemo(() => filterByDate(pageViews), [pageViews, filterByDate]);
  const filteredReactions = useMemo(() => filterByDate(reactions), [reactions, filterByDate]);

  const totalViews = filteredArticles.reduce((sum, a) => sum + (Number(a.views) || 0), 0);
  const publishedArticles = filteredArticles.filter((a) => (a.status || "published") === "published");

  // Average draft-to-publish turnaround in hours
  const turnaroundHoursList = publishedArticles
    .filter((a) => a.created_at && (a.published_at || a.updated_at))
    .map((a) => {
      const start = new Date(a.created_at).getTime();
      const end = new Date(a.published_at || a.updated_at).getTime();
      return Math.max(0, (end - start) / 3600000);
    });
  const avgTurnaroundHours =
    turnaroundHoursList.length > 0
      ? (turnaroundHoursList.reduce((s, h) => s + h, 0) / turnaroundHoursList.length).toFixed(1)
      : null;

  // Line Graph Series: Page Views over time (or article views by date if page_views is empty)
  const readershipLineSeries = useMemo(() => {
    const map = {};
    if (filteredPageViews.length > 0) {
      filteredPageViews.forEach((pv) => {
        const key = (pv.created_at || "").slice(0, 10);
        if (!key) return;
        map[key] = (map[key] || 0) + 1;
      });
    } else {
      filteredArticles.forEach((a) => {
        const key = (a.published_at || a.created_at || "").slice(0, 10);
        if (!key) return;
        map[key] = (map[key] || 0) + (Number(a.views) || 0);
      });
    }
    return Object.entries(map)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-30)
      .map(([dateStr, value]) => ({
        label: dateStr.slice(5), // MM-DD
        fullLabel: dateStr,
        value,
      }));
  }, [filteredPageViews, filteredArticles]);

  // Monthly Column Chart Series
  const monthlyColumnSeries = useMemo(() => {
    const map = {};
    filteredArticles.forEach((a) => {
      if (!a.created_at) return;
      const d = new Date(a.created_at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      if (!map[key]) map[key] = { month: key, total: 0, published: 0 };
      map[key].total += 1;
      if ((a.status || "published") === "published") map[key].published += 1;
    });
    return Object.values(map).sort((a, b) => a.month.localeCompare(b.month));
  }, [filteredArticles]);

  // Workflow Status Donut Segments
  const statusDonutSegments = useMemo(() => {
    const counts = {};
    filteredArticles.forEach((a) => {
      const s = (a.status || "published").toLowerCase();
      counts[s] = (counts[s] || 0) + 1;
    });
    return Object.entries(counts)
      .map(([key, value]) => ({
        key,
        value,
        label: STATUS_COLORS[key]?.label || key.replace(/_/g, " "),
        color: STATUS_COLORS[key]?.color || "#64748B",
      }))
      .sort((a, b) => b.value - a.value);
  }, [filteredArticles]);

  // Popular sections
  const popularCategories = useMemo(() => {
    const map = {};
    filteredArticles.forEach((a) => {
      const cat = normalizeCategoryName(a.category);
      if (!map[cat]) map[cat] = { category: cat, articles: 0, views: 0 };
      map[cat].articles += 1;
      map[cat].views += Number(a.views) || 0;
    });
    return Object.values(map).sort((a, b) => b.views - a.views || b.articles - a.articles);
  }, [filteredArticles]);
  const maxCatViews = Math.max(1, ...popularCategories.map((c) => c.views));

  // Contributor productivity
  const contributorStats = useMemo(() => {
    const map = {};
    filteredArticles.forEach((a) => {
      const name = a.author_name || "Editorial Staff";
      if (!map[name]) map[name] = { author: name, total: 0, published: 0, views: 0 };
      map[name].total += 1;
      if ((a.status || "published") === "published") map[name].published += 1;
      map[name].views += Number(a.views) || 0;
    });
    return Object.values(map).sort((a, b) => b.total - a.total || b.views - a.views);
  }, [filteredArticles]);

  const topArticles = useMemo(
    () => [...filteredArticles].sort((a, b) => (Number(b.views) || 0) - (Number(a.views) || 0)).slice(0, 8),
    [filteredArticles]
  );

  const handleExportCsv = () => {
    const rows = filteredArticles.map((a) => ({
      ID: a.id,
      Headline: a.title,
      Section: normalizeCategoryName(a.category),
      Author: a.author_name || "Editorial Staff",
      Status: a.status || "published",
      Views: Number(a.views) || 0,
      CreatedAt: a.created_at,
      PublishedAt: a.published_at || "",
    }));
    exportToCsv(`binary-bulletin-analytics-${range}.csv`, rows);
  };

  return (
    <div className="space-y-6 print:space-y-4">
      {/* Unified Header */}
      <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 print:pb-3">
        <div>
          <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A1324]">
            Engagement &amp; Standards &bull; Live Metrics
          </p>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold uppercase tracking-tight text-[#1A1A1A] dark:text-white mt-1">
            Analytics &amp; Editorial Reports
          </h1>
          <p className="font-sans text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Visual readership trends, publication output, workflow distribution, and contributor metrics from Supabase.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <select
            value={range}
            onChange={(e) => setRange(e.target.value)}
            className="px-3 py-2 text-xs bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg font-bold text-[#20232A]"
          >
            {DATE_RANGES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border-2 border-[#20232A] bg-white text-xs font-bold uppercase tracking-wider text-[#20232A] hover:bg-[#F5F3EF]"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#7A1324] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#A52A36]"
          >
            <Printer className="w-3.5 h-3.5" /> Print / PDF
          </button>
        </div>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        {[
          { label: "Article Views", value: totalViews.toLocaleString(), sub: "Recorded on articles", icon: <Eye className="w-4 h-4 text-[#7A1324]" /> },
          {
            label: "Page Visits",
            value: hasPageViewsTable ? filteredPageViews.length.toLocaleString() : "N/A",
            sub: hasPageViewsTable ? "Tracked reader sessions" : "Run migration 001",
            icon: <TrendingUp className="w-4 h-4 text-[#7A1324]" />,
          },
          { label: "Published Output", value: publishedArticles.length, sub: `Out of ${filteredArticles.length} articles`, icon: <FileText className="w-4 h-4 text-emerald-700" /> },
          { label: "Comments & Reactions", value: filteredComments.length + filteredReactions.length, sub: `${filteredComments.length} comments • ${filteredReactions.length} reactions`, icon: <Users className="w-4 h-4 text-indigo-700" /> },
          { label: "Avg Turnaround", value: avgTurnaroundHours !== null ? `${avgTurnaroundHours}h` : "N/A", sub: `Staff accounts: ${profiles.length}`, icon: <Clock className="w-4 h-4 text-amber-600" /> },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-4">
            <div className="flex items-center justify-between text-gray-500 mb-2">
              <span className="text-[10px] font-bold uppercase tracking-wider">{kpi.label}</span>
              {kpi.icon}
            </div>
            <p className="text-2xl font-serif font-black text-[#20232A]">
              {loading ? "—" : kpi.value}
            </p>
            <p className="text-[10px] text-gray-500 mt-1">{kpi.sub}</p>
          </div>
        ))}
      </div>

      {/* PRIMARY GRAPHS ROW: LINE GRAPH + MONTHLY COLUMN CHART */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-5">
          <div className="flex items-center justify-between mb-3 border-b border-gray-200 pb-2">
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-[#20232A] flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-[#7A1324]" /> Readership Trend (Line Graph)
              </h3>
              <p className="text-[10px] text-gray-500">
                {filteredPageViews.length > 0 ? "Daily tracked page visits" : "Article views by publication date"}
              </p>
            </div>
          </div>
          <SvgLineChart data={readershipLineSeries} valueLabel="reads" stroke="#7A1324" />
        </div>

        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-5">
          <div className="flex items-center justify-between mb-3 border-b border-gray-200 pb-2">
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-[#20232A] flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4 text-[#7A1324]" /> Monthly Output (Column Graph)
              </h3>
              <p className="text-[10px] text-gray-500">Charcoal: Total Created &bull; Maroon: Published</p>
            </div>
          </div>
          <SvgColumnChart data={monthlyColumnSeries} />
        </div>
      </div>

      {/* SECONDARY GRAPHS ROW: STATUS DONUT + SECTION BAR CHART */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-5">
          <div className="flex items-center justify-between mb-4 border-b border-gray-200 pb-2">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#20232A] flex items-center gap-1.5">
              <PieChart className="w-4 h-4 text-[#7A1324]" /> Editorial Workflow Distribution
            </h3>
          </div>
          <SvgDonutChart segments={statusDonutSegments} />
        </div>

        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-5">
          <div className="flex items-center justify-between mb-4 border-b border-gray-200 pb-2">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#20232A] flex items-center gap-1.5">
              <BarChart3 className="w-4 h-4 text-[#7A1324]" /> Readership by Publication Section
            </h3>
          </div>
          {popularCategories.length === 0 ? (
            <p className="text-xs text-gray-500 py-8 text-center">No section data in selected window.</p>
          ) : (
            <div className="space-y-3">
              {popularCategories.map((c) => {
                const pct = Math.round((c.views / maxCatViews) * 100);
                return (
                  <div key={c.category} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-bold text-[#20232A]">
                        {c.category} ({c.articles} {c.articles === 1 ? "article" : "articles"})
                      </span>
                      <span className="font-bold text-[#7A1324]">{c.views.toLocaleString()} views</span>
                    </div>
                    <div className="h-2.5 bg-[#F5F3EF] border border-gray-200 overflow-hidden">
                      <div
                        className="h-full bg-[#7A1324]"
                        style={{ width: `${c.views > 0 ? Math.max(5, pct) : 4}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* TABLES: MOST-READ ARTICLES & CONTRIBUTOR PRODUCTIVITY */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b-2 border-[#20232A] bg-[#F5F3EF]">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#20232A]">Most-Read Articles</h3>
          </div>
          <div className="divide-y divide-gray-200 text-xs">
            {topArticles.length === 0 ? (
              <p className="p-6 text-center text-gray-500">No articles.</p>
            ) : (
              topArticles.map((art, i) => (
                <div key={art.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-serif font-bold text-[#20232A] truncate">
                      {i + 1}. {art.title}
                    </p>
                    <p className="text-[10px] text-gray-500">
                      {normalizeCategoryName(art.category)} &middot; {art.author_name || "Staff"}
                    </p>
                  </div>
                  <span className="font-black text-[#7A1324] shrink-0">
                    {(Number(art.views) || 0).toLocaleString()} views
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b-2 border-[#20232A] bg-[#F5F3EF]">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#20232A]">Contributor Productivity</h3>
          </div>
          <div className="md:hidden divide-y divide-gray-200 text-xs">
            {contributorStats.map((c) => (
              <div key={`m-${c.author}`} className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-[#20232A] truncate">{c.author}</p>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    {c.total} total &middot; <span className="text-emerald-700 font-semibold">{c.published} published</span>
                  </p>
                </div>
                <span className="font-black text-[#7A1324] shrink-0">{c.views.toLocaleString()} views</span>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-gray-200 text-[10px] font-bold uppercase text-gray-500">
                  <th className="py-2.5 px-4">Author</th>
                  <th className="py-2.5 px-3">Total</th>
                  <th className="py-2.5 px-3">Published</th>
                  <th className="py-2.5 px-4 text-right">Total Views</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {contributorStats.map((c) => (
                  <tr key={c.author}>
                    <td className="py-2.5 px-4 font-bold text-[#20232A]">{c.author}</td>
                    <td className="py-2.5 px-3">{c.total}</td>
                    <td className="py-2.5 px-3 text-emerald-700 font-bold">{c.published}</td>
                    <td className="py-2.5 px-4 text-right font-bold text-[#7A1324]">
                      {c.views.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
