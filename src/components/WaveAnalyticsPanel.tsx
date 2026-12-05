import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Clock,
  Moon,
  Search,
  Sun,
  Users,
  Waves,
} from 'lucide-react';
import { RP20Record, TaskCategoryKey, WaveSummary } from '../types/rp20';
import {
  formatDurationThai,
  formatFullDateTime,
  formatTimeOnly,
} from '../utils/analytics';

interface WaveAnalyticsPanelProps {
  waves: WaveSummary[];
  records: RP20Record[];
  selectedCategories: TaskCategoryKey[];
  selectedWave: string;
  onSelectWave: (waveNo: string) => void;
}

type WaveSortKey =
  | 'waveNo'
  | 'taskCount'
  | 'startTime'
  | 'endTime'
  | 'durationMs'
  | 'avgPerHour'
  | 'avgSecondsPerTask'
  | 'userCount';

export const WaveAnalyticsPanel: React.FC<WaveAnalyticsPanelProps> = ({
  waves,
  records,
  selectedCategories,
  selectedWave,
  onSelectWave,
}) => {
  const [searchWave, setSearchWave] = useState('');
  const [sortKey, setSortKey] = useState<WaveSortKey>('startTime');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  const handleSort = (key: WaveSortKey) => {
    if (sortKey === key) {
      setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDirection(key === 'waveNo' ? 'asc' : 'desc');
    }
  };

  const filteredWaves = useMemo(() => {
    const q = searchWave.trim().toLowerCase();
    const base = q
      ? waves.filter((w) => w.waveNo.toLowerCase().includes(q))
      : waves;

    const sorted = [...base].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'waveNo':
          cmp = a.waveNo.localeCompare(b.waveNo);
          break;
        case 'taskCount':
          cmp = a.taskCount - b.taskCount;
          break;
        case 'startTime':
          cmp = a.startTime.getTime() - b.startTime.getTime();
          break;
        case 'endTime':
          cmp = a.endTime.getTime() - b.endTime.getTime();
          break;
        case 'durationMs':
          cmp = a.durationMs - b.durationMs;
          break;
        case 'avgPerHour':
          cmp = a.avgPerHour - b.avgPerHour;
          break;
        case 'avgSecondsPerTask':
          cmp = a.avgSecondsPerTask - b.avgSecondsPerTask;
          break;
        case 'userCount':
          cmp = a.userCount - b.userCount || a.avgPerUser - b.avgPerUser;
          break;
      }
      return sortDirection === 'asc' ? cmp : -cmp;
    });
    return sorted;
  }, [waves, searchWave, sortKey, sortDirection]);

  const renderSortIcon = (key: WaveSortKey) => {
    if (sortKey !== key) {
      return <ArrowUpDown className="w-3 h-3 text-slate-400 shrink-0" />;
    }
    return sortDirection === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-sky-600 shrink-0" />
    ) : (
      <ArrowDown className="w-3 h-3 text-sky-600 shrink-0" />
    );
  };

  // Combined daily/selection totals across displayed waves & selected กลุ่มงาน
  const combinedStats = useMemo(() => {
    if (filteredWaves.length === 0) {
      return {
        waveCount: 0,
        totalTasks: 0,
        firstStart: null as Date | null,
        lastEnd: null as Date | null,
        spanMs: 0,
        avgSpeedPerHour: 0,
        avgSecPerTask: 0,
        uniqueUsers: 0,
        avgPerUserOverall: 0,
        avgBySelectedCategories: 0,
        activeCategoryCount: 0,
        categoryAvgBreakdown: [] as {
          category: TaskCategoryKey;
          tasks: number;
          users: number;
          avgPerUser: number;
        }[],
        totalDay: 0,
        totalNight: 0,
      };
    }

    const activeWaveNames = new Set(filteredWaves.map((w) => w.waveNo));
    const uniqueUserSet = new Set<string>();
    const catStatsMap = new Map<
      TaskCategoryKey,
      { tasks: number; users: Set<string> }
    >();

    for (const r of records) {
      const wName = (r.waveNo || '').trim();
      if (!activeWaveNames.has(wName)) continue;
      if (
        selectedCategories.length > 0 &&
        !selectedCategories.includes(r.category)
      ) {
        continue;
      }
      uniqueUserSet.add(r.byUser);
      let catEntry = catStatsMap.get(r.category);
      if (!catEntry) {
        catEntry = { tasks: 0, users: new Set<string>() };
        catStatsMap.set(r.category, catEntry);
      }
      catEntry.tasks++;
      catEntry.users.add(r.byUser);
    }

    let totalTasks = 0;
    let totalDay = 0;
    let totalNight = 0;
    let minStartTs = Infinity;
    let maxEndTs = -Infinity;

    for (const w of filteredWaves) {
      totalTasks += w.taskCount;
      totalDay += w.dayCount;
      totalNight += w.nightCount;
      if (w.startTime.getTime() < minStartTs) minStartTs = w.startTime.getTime();
      if (w.endTime.getTime() > maxEndTs) maxEndTs = w.endTime.getTime();
    }

    const spanMs = Math.max(0, maxEndTs - minStartTs);
    const spanHours = spanMs / (1000 * 60 * 60);
    const effectiveHours = spanHours > 0.016 ? spanHours : totalTasks > 1 ? 1 / 60 : 0;
    const avgSpeedPerHour = effectiveHours > 0 ? totalTasks / effectiveHours : totalTasks;
    const avgSecPerTask = totalTasks > 0 && spanMs > 0 ? spanMs / 1000 / totalTasks : 0;
    const uniqueUsers = uniqueUserSet.size;
    const avgPerUserOverall = uniqueUsers > 0 ? totalTasks / uniqueUsers : 0;

    const targetCategories: TaskCategoryKey[] =
      selectedCategories.length > 0
        ? selectedCategories
        : Array.from(catStatsMap.keys());

    const categoryAvgBreakdown = targetCategories
      .map((cat) => {
        const entry = catStatsMap.get(cat);
        const tasks = entry?.tasks || 0;
        const users = entry?.users.size || 0;
        return {
          category: cat,
          tasks,
          users,
          avgPerUser: users > 0 ? tasks / users : 0,
        };
      })
      .filter((item) => item.tasks > 0 || selectedCategories.length > 0);

    const groupsWithTasks = categoryAvgBreakdown.filter((c) => c.users > 0);
    const avgBySelectedCategories =
      groupsWithTasks.length > 0
        ? groupsWithTasks.reduce((sum, c) => sum + c.avgPerUser, 0) /
          groupsWithTasks.length
        : avgPerUserOverall;

    return {
      waveCount: filteredWaves.length,
      totalTasks,
      firstStart: Number.isFinite(minStartTs) ? new Date(minStartTs) : null,
      lastEnd: Number.isFinite(maxEndTs) ? new Date(maxEndTs) : null,
      spanMs,
      avgSpeedPerHour,
      avgSecPerTask,
      uniqueUsers,
      avgPerUserOverall,
      avgBySelectedCategories,
      activeCategoryCount: groupsWithTasks.length,
      categoryAvgBreakdown,
      totalDay,
      totalNight,
    };
  }, [filteredWaves, records, selectedCategories]);

  return (
    <section className="liquid-glass rounded-3xl p-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Waves className="w-5 h-5 text-sky-700" />
            <h2 className="font-display text-lg md:text-xl font-bold text-slate-900">
              วิเคราะห์รายเวฟ (Wave No. Productivity)
            </h2>
          </div>
          <p className="text-xs text-slate-600 mt-1">
            ดึงจากคอลัมน์ <span className="font-mono-tabular font-medium">Wave No.</span> อัตโนมัติ ·
            แสดงเวลาเริ่ม (Start) และเวลาจบ (End) ตาม{' '}
            <span className="font-mono-tabular font-medium">Latest Task Update Date</span>
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchWave}
              onChange={(e) => setSearchWave(e.target.value)}
              placeholder="ค้นหา Wave No..."
              className="pl-9 pr-3 py-2 rounded-xl bg-white/80 border border-slate-200/90 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500 w-44 font-mono-tabular"
            />
          </div>

          {selectedWave !== 'all' && (
            <button
              type="button"
              onClick={() => onSelectWave('all')}
              className="px-3 py-2 rounded-xl bg-white/80 border border-slate-200 text-xs font-medium text-sky-700 hover:bg-white cursor-pointer whitespace-nowrap"
            >
              แสดงทุก Wave
            </button>
          )}
        </div>
      </div>

      {/* Combined Summary Strip for the selected Day / Wave set */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        <div className="liquid-glass-subtle rounded-2xl p-3.5">
          <p className="text-[11px] text-slate-600">ยอดงาน ({combinedStats.waveCount} เวฟ)</p>
          <p className="font-mono-tabular text-2xl font-bold text-slate-900 mt-1">
            {combinedStats.totalTasks.toLocaleString()}
          </p>
        </div>
        <div className="liquid-glass-subtle rounded-2xl p-3.5">
          <p className="text-[11px] text-slate-600">เวลาเริ่ม (Start) แรก</p>
          <p className="font-mono-tabular text-xl font-bold text-emerald-700 mt-1.5">
            {combinedStats.firstStart ? formatTimeOnly(combinedStats.firstStart) : '—'}
          </p>
        </div>
        <div className="liquid-glass-subtle rounded-2xl p-3.5">
          <p className="text-[11px] text-slate-600">เวลาจบ (End) สุดท้าย</p>
          <p className="font-mono-tabular text-xl font-bold text-indigo-700 mt-1.5">
            {combinedStats.lastEnd ? formatTimeOnly(combinedStats.lastEnd) : '—'}
          </p>
        </div>
        <div className="liquid-glass-subtle rounded-2xl p-3.5">
          <p className="text-[11px] text-slate-600">สรุปชม.การทำงาน</p>
          <p className="font-mono-tabular text-base font-bold text-slate-900 mt-2">
            {formatDurationThai(combinedStats.spanMs)}
          </p>
        </div>
        <div className="liquid-glass-subtle rounded-2xl p-3.5">
          <p className="text-[11px] text-slate-600">สรุป Avg. ความเร็ว</p>
          <p className="font-mono-tabular text-xl font-bold text-sky-700 mt-1.5">
            {combinedStats.avgSpeedPerHour.toFixed(1)}
            <span className="text-[11px] font-normal text-slate-500 ml-1">งาน/ชม.</span>
          </p>
        </div>
        <div className="liquid-glass-subtle rounded-2xl p-3.5">
          <p className="text-[11px] text-slate-600">สรุป Avg. เวลา/งาน</p>
          <p className="font-mono-tabular text-xl font-bold text-slate-900 mt-1.5">
            {combinedStats.avgSecPerTask > 0
              ? combinedStats.avgSecPerTask >= 60
                ? `${(combinedStats.avgSecPerTask / 60).toFixed(1)} นาที`
                : `${combinedStats.avgSecPerTask.toFixed(1)} วิ`
              : '—'}
          </p>
        </div>
        <div className="liquid-glass-subtle rounded-2xl p-3.5">
          <p className="text-[11px] text-slate-600 flex items-center gap-1">
            <Users className="w-3 h-3 text-slate-500" />
            <span>พนักงาน / Avg.ต่อคน</span>
          </p>
          <p className="font-mono-tabular text-base font-bold text-slate-900 mt-1.5">
            {combinedStats.uniqueUsers} คน · {combinedStats.avgBySelectedCategories.toFixed(1)} งาน
          </p>
          <p className="text-[10px] text-slate-500 font-mono-tabular truncate mt-0.5">
            {selectedCategories.length > 0
              ? `ตาม ${selectedCategories.length} กลุ่มที่เลือก (รวม ${combinedStats.avgPerUserOverall.toFixed(1)}/คน)`
              : `เฉลี่ย ${combinedStats.activeCategoryCount} กลุ่มงาน (รวม ${combinedStats.avgPerUserOverall.toFixed(1)}/คน)`}
          </p>
        </div>
      </div>

      {/* Wave Table */}
      {filteredWaves.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-500">
          ไม่พบข้อมูล Wave No. ตามเงื่อนไขที่เลือก
        </div>
      ) : (
        <div className="overflow-x-auto glass-scroll rounded-2xl border border-slate-200/75 bg-white/55">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200/80 bg-white/80 text-slate-700">
                <th className="text-left px-4 py-3 font-semibold">
                  <button
                    type="button"
                    onClick={() => handleSort('waveNo')}
                    className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer whitespace-nowrap"
                  >
                    <span>Wave No.</span>
                    {renderSortIcon('waveNo')}
                  </button>
                </th>
                <th className="text-right px-3 py-3 font-semibold">
                  <button
                    type="button"
                    onClick={() => handleSort('taskCount')}
                    className="inline-flex items-center justify-end gap-1 hover:text-slate-950 cursor-pointer whitespace-nowrap ml-auto"
                  >
                    <span>งาน Complete</span>
                    {renderSortIcon('taskCount')}
                  </button>
                </th>
                <th className="text-left px-3 py-3 font-semibold">
                  <button
                    type="button"
                    onClick={() => handleSort('startTime')}
                    className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer whitespace-nowrap"
                  >
                    <span>เวลาเริ่มเวฟ (Start)</span>
                    {renderSortIcon('startTime')}
                  </button>
                </th>
                <th className="text-left px-3 py-3 font-semibold">
                  <button
                    type="button"
                    onClick={() => handleSort('endTime')}
                    className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer whitespace-nowrap"
                  >
                    <span>เวลาจบเวฟ (End)</span>
                    {renderSortIcon('endTime')}
                  </button>
                </th>
                <th className="text-left px-3 py-3 font-semibold">
                  <button
                    type="button"
                    onClick={() => handleSort('durationMs')}
                    className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer whitespace-nowrap"
                  >
                    <span>ระยะเวลาเวฟ</span>
                    {renderSortIcon('durationMs')}
                  </button>
                </th>
                <th className="text-right px-3 py-3 font-semibold">
                  <button
                    type="button"
                    onClick={() => handleSort('avgPerHour')}
                    className="inline-flex items-center justify-end gap-1 hover:text-slate-950 cursor-pointer whitespace-nowrap ml-auto"
                  >
                    <span>Avg. ความเร็ว</span>
                    {renderSortIcon('avgPerHour')}
                  </button>
                </th>
                <th className="text-right px-3 py-3 font-semibold">
                  <button
                    type="button"
                    onClick={() => handleSort('avgSecondsPerTask')}
                    className="inline-flex items-center justify-end gap-1 hover:text-slate-950 cursor-pointer whitespace-nowrap ml-auto"
                  >
                    <span>Avg. เวลา/งาน</span>
                    {renderSortIcon('avgSecondsPerTask')}
                  </button>
                </th>
                <th className="text-right px-3 py-3 font-semibold">
                  <button
                    type="button"
                    onClick={() => handleSort('userCount')}
                    className="inline-flex items-center justify-end gap-1 hover:text-slate-950 cursor-pointer whitespace-nowrap ml-auto"
                  >
                    <span>พนักงาน / Avg.ต่อคน</span>
                    {renderSortIcon('userCount')}
                  </button>
                </th>
                <th className="text-left px-4 py-3 font-semibold min-w-[150px] whitespace-nowrap">
                  สัดส่วนกะ
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60">
              {filteredWaves.map((w) => {
                const isSelected = selectedWave === w.waveNo;
                const dayPct = w.taskCount > 0 ? (w.dayCount / w.taskCount) * 100 : 0;
                const nightPct = 100 - dayPct;
                return (
                  <tr
                    key={w.waveNo}
                    onClick={() =>
                      onSelectWave(isSelected ? 'all' : w.waveNo)
                    }
                    className={`transition-colors cursor-pointer ${
                      isSelected ? 'bg-sky-50/90' : 'hover:bg-white/85'
                    }`}
                  >
                    <td className="px-4 py-3 font-mono-tabular font-bold text-slate-900 whitespace-nowrap">
                      {w.waveNo}
                    </td>
                    <td className="px-3 py-3 text-right font-mono-tabular font-bold text-slate-900">
                      {w.taskCount.toLocaleString()}
                    </td>
                    <td
                      className="px-3 py-3 font-mono-tabular text-slate-800 whitespace-nowrap"
                      title={formatFullDateTime(w.startTime)}
                    >
                      {formatTimeOnly(w.startTime)}
                    </td>
                    <td
                      className="px-3 py-3 font-mono-tabular text-slate-800 whitespace-nowrap"
                      title={formatFullDateTime(w.endTime)}
                    >
                      {formatTimeOnly(w.endTime)}
                    </td>
                    <td className="px-3 py-3 text-slate-800 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 font-mono-tabular">
                        <Clock className="w-3 h-3 text-slate-400" />
                        {formatDurationThai(w.durationMs)}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right font-mono-tabular font-semibold text-sky-700 whitespace-nowrap">
                      {w.avgPerHour.toFixed(1)} งาน/ชม.
                    </td>
                    <td className="px-3 py-3 text-right font-mono-tabular text-slate-700 whitespace-nowrap">
                      {w.avgSecondsPerTask > 0
                        ? w.avgSecondsPerTask >= 60
                          ? `${(w.avgSecondsPerTask / 60).toFixed(1)} นาที`
                          : `${w.avgSecondsPerTask.toFixed(1)} วิ`
                        : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono-tabular text-slate-700 whitespace-nowrap">
                      {w.userCount} คน · {w.avgPerUser.toFixed(1)} งาน
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 rounded-full bg-slate-200/80 overflow-hidden flex">
                          {w.dayCount > 0 && (
                            <div
                              className="h-full bg-amber-500"
                              style={{ width: `${dayPct}%` }}
                            />
                          )}
                          {w.nightCount > 0 && (
                            <div
                              className="h-full bg-indigo-600"
                              style={{ width: `${nightPct}%` }}
                            />
                          )}
                        </div>
                        <span className="font-mono-tabular text-[11px] text-slate-600 inline-flex items-center gap-1 whitespace-nowrap">
                          <Sun className="w-3 h-3 text-amber-500" />
                          {w.dayCount}
                          <Moon className="w-3 h-3 text-indigo-500 ml-1" />
                          {w.nightCount}
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            {/* Combined Summary Footer Row */}
            <tfoot>
              <tr className="border-t-2 border-slate-300/80 bg-slate-100/85 font-bold text-slate-900">
                <td className="px-4 py-3 whitespace-nowrap">
                  รวมทั้งหมด ({combinedStats.waveCount} เวฟ)
                </td>
                <td className="px-3 py-3 text-right font-mono-tabular text-slate-950">
                  {combinedStats.totalTasks.toLocaleString()}
                </td>
                <td className="px-3 py-3 font-mono-tabular text-emerald-800 whitespace-nowrap">
                  {combinedStats.firstStart ? formatTimeOnly(combinedStats.firstStart) : '—'}
                </td>
                <td className="px-3 py-3 font-mono-tabular text-indigo-800 whitespace-nowrap">
                  {combinedStats.lastEnd ? formatTimeOnly(combinedStats.lastEnd) : '—'}
                </td>
                <td className="px-3 py-3 font-mono-tabular text-slate-900 whitespace-nowrap">
                  {formatDurationThai(combinedStats.spanMs)}
                </td>
                <td className="px-3 py-3 text-right font-mono-tabular text-sky-800 whitespace-nowrap">
                  {combinedStats.avgSpeedPerHour.toFixed(1)} งาน/ชม.
                </td>
                <td className="px-3 py-3 text-right font-mono-tabular text-slate-900 whitespace-nowrap">
                  {combinedStats.avgSecPerTask > 0
                    ? combinedStats.avgSecPerTask >= 60
                      ? `${(combinedStats.avgSecPerTask / 60).toFixed(1)} นาที`
                      : `${combinedStats.avgSecPerTask.toFixed(1)} วิ`
                    : '—'}
                </td>
                <td className="px-3 py-3 text-right font-mono-tabular text-slate-900 whitespace-nowrap">
                  <div>
                    {combinedStats.uniqueUsers} คน ·{' '}
                    {combinedStats.avgBySelectedCategories.toFixed(1)} งาน
                  </div>
                  {combinedStats.categoryAvgBreakdown.length > 0 && (
                    <div className="text-[10px] font-normal text-slate-600 mt-0.5">
                      {selectedCategories.length > 0
                        ? combinedStats.categoryAvgBreakdown
                            .map((c) => `${c.category}: ${c.avgPerUser.toFixed(1)}`)
                            .join(' · ')
                        : `รวมทุกกลุ่ม ${combinedStats.avgPerUserOverall.toFixed(1)} งาน/คน`}
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 font-mono-tabular text-[11px] text-slate-700 whitespace-nowrap">
                  <span className="inline-flex items-center gap-1">
                    <Sun className="w-3 h-3 text-amber-500" />
                    {combinedStats.totalDay.toLocaleString()}
                    <Moon className="w-3 h-3 text-indigo-500 ml-1" />
                    {combinedStats.totalNight.toLocaleString()}
                  </span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
};
