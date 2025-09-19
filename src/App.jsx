import React, { useState, useMemo } from "react";

// Micro app: parse time ranges like "7h32-12h" or "07:32 - 12:00" separated by new lines, commas or spaces
// Tailwind-ready single-file React component. Default export.

function parseTimePart(part) {
  // Accepts formats: 7h32, 07:32, 7:32, 7h, 07
  part = part.trim().replace(/h/gi, ":");
  if (!part.includes(":")) {
    // only hours
    part = part + ":00";
  }
  const [hh, mm] = part.split(":").map((s) => s.replace(/[^0-9]/g, "") || "0");
  const H = parseInt(hh, 10);
  const M = parseInt(mm.slice(0, 2), 10);
  if (Number.isNaN(H) || Number.isNaN(M)) return null;
  return H * 60 + M;
}

function parseRanges(input) {
  // split by newlines, commas, semicolons
  const raw = input
    .split(/\r?\n|,|;/)
    .map((s) => s.trim())
    .filter(Boolean);

  const ranges = [];
  raw.forEach((line) => {
    // Accept separators: '-', '–', '—', ' to '
    const parts = line.split(/[-–—]|\s+to\s+/i).map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      const start = parseTimePart(parts[0]);
      const end = parseTimePart(parts[1]);
      if (start !== null && end !== null) {
        // if end < start assume next day? For this micro app we'll treat as same day.
        ranges.push({ raw: line, start, end });
      }
    }
  });
  return ranges;
}

function minutesToString(mins) {
  const sign = mins < 0 ? "-" : "";
  const abs = Math.abs(mins);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `${sign}${h}h${String(m).padStart(2, "0")}`;
}

export default function App() {
  const sample = `7h32-12h\n12h47-15h30\n15h38-17h`;
  const [input, setInput] = useState(sample);
  const [targetStr, setTargetStr] = useState("8h24");

  const targetMinutes = useMemo(() => {
    const t = parseTimePart(targetStr) ?? 0;
    return t;
  }, [targetStr]);

  const result = useMemo(() => {
    const ranges = parseRanges(input);
    const rows = ranges.map((r) => {
      const dur = Math.max(0, r.end - r.start);
      return { ...r, duration: dur };
    });
    const total = rows.reduce((s, r) => s + r.duration, 0);

    const diff = total - targetMinutes;

    // if diff > 0 means overtime; diff < 0 means need more minutes
    // compute exit time to reach exact target by adjusting the last range's end
    let suggestedLeave = null;
    if (rows.length > 0) {
      const last = rows[rows.length - 1];
      const need = targetMinutes - (total - last.duration); // minutes needed at end
      // if need > last.start then suggested leave = need (minutes since midnight)
      if (need >= last.start) {
        suggestedLeave = need; // minutes since midnight
      }
    }

    return { rows, total, diff, suggestedLeave };
  }, [input, targetMinutes]);

  function fmtMinToClock(mins) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }

  function handleCopy() {
    navigator.clipboard && navigator.clipboard.writeText(input);
  }

  function handleExportCSV() {
    const lines = ["start,end,duration_minutes,raw"];
    result.rows.forEach((r) => {
      lines.push(`${fmtMinToClock(r.start)},${fmtMinToClock(r.end)},${r.duration},"${r.raw.replace(/"/g, '""')}"`);
    });
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "pointage.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="max-w-2xl w-full bg-white rounded-2xl shadow p-6">
        <h1 className="text-2xl font-semibold mb-2">Micro-app pointage</h1>
        <p className="text-sm text-gray-600 mb-4">Colle tes plages horaires (ex: <code>7h32-12h</code>) — séparateurs acceptés : nouvelle ligne, virgule, « - », « to ».</p>

        <div className="grid md:grid-cols-2 gap-4 mb-4">
          <textarea
            className="w-full h-36 p-3 border rounded-lg resize-none"
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />

          <div>
            <label className="block text-sm font-medium">Temps cible (ex. 8h24)</label>
            <input
              className="mt-1 w-full p-2 border rounded-lg"
              value={targetStr}
              onChange={(e) => setTargetStr(e.target.value)}
            />

            <div className="mt-4 space-y-2">
              <div className="p-3 bg-gray-100 rounded">
                <div className="text-sm text-gray-700">Total calculé</div>
                <div className="text-lg font-mono">{minutesToString(result.total)}</div>
              </div>

              <div className={`p-3 rounded ${result.diff >= 0 ? 'bg-green-50' : 'bg-yellow-50'}`}>
                <div className="text-sm">Écart vs cible ({targetStr})</div>
                <div className="text-lg font-mono">{minutesToString(result.diff)} ({result.diff >=0 ? 'en avance' : 'en retard'})</div>
              </div>

              {result.suggestedLeave !== null && (
                <div className="p-3 bg-blue-50 rounded">
                  <div className="text-sm">Heure de départ pour atteindre exactement la cible</div>
                  <div className="text-lg font-mono">{fmtMinToClock(result.suggestedLeave)}</div>
                </div>
              )}

              <div className="flex gap-2">
                <button onClick={handleCopy} className="px-3 py-2 bg-indigo-600 text-white rounded">Copier input</button>
                <button onClick={handleExportCSV} className="px-3 py-2 border rounded">Exporter CSV</button>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4">
          <h2 className="text-sm font-medium mb-2">Détails</h2>
          <div className="overflow-auto border rounded">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-gray-100">
                <tr>
                  <th className="px-3 py-2">Plage</th>
                  <th className="px-3 py-2">Début</th>
                  <th className="px-3 py-2">Fin</th>
                  <th className="px-3 py-2">Durée</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((r, i) => (
                  <tr key={i} className="border-t">
                    <td className="px-3 py-2">{r.raw}</td>
                    <td className="px-3 py-2">{fmtMinToClock(r.start)}</td>
                    <td className="px-3 py-2">{fmtMinToClock(r.end)}</td>
                    <td className="px-3 py-2 font-mono">{minutesToString(r.duration)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <footer className="mt-4 text-xs text-gray-500">Micro-app simple — prête à être poussée sur GitHub puis déployée sur Vercel.</footer>
      </div>
    </div>
  );
}
