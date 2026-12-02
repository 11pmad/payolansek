import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  Save,
} from 'lucide-react';
import {
  KELURAHAN_LIST,
  MONTH_TITLES,
  type AuthUser,
  type KunjunganInput,
  type LayananInput,
  type YearReportData,
} from '../../shared/types.js';
import {
  computeMonthLayanan,
  computeYearKunjungan,
  getKunjunganWarnings,
} from '../../shared/calculations.js';
import {
  getMonthUnifiedStepStates,
  UNIFIED_STEPS,
  UnifiedFormSteps,
  type UnifiedStepId,
} from './UnifiedFormSteps.js';

type AutoSaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error';

const AUTO_SAVE_DEBOUNCE_MS = 1200;

interface InputWorkspaceProps {
  user: AuthUser;
  report: YearReportData;
  month: number;
  step: UnifiedStepId;
  onChangeMonth: (month: number) => void;
  onChangeStep: (step: UnifiedStepId) => void;
  onSaveKunjungan: (month: number, kelurahanIdx: number, data: KunjunganInput) => Promise<void>;
  onSaveLayanan: (month: number, kelurahanIdx: number, data: LayananInput) => Promise<void>;
  onCopyPosyanduPrevMonth: (targetMonth: number, kelurahanIdx?: number) => Promise<void>;
}

export function InputWorkspace({
  user,
  report,
  month,
  step,
  onChangeMonth,
  onChangeStep,
  onSaveKunjungan,
  onSaveLayanan,
  onCopyPosyanduPrevMonth,
}: InputWorkspaceProps) {
  const lockedKelIdx = user.role === 'petugas' && user.kelurahanIdx !== null ? user.kelurahanIdx : null;

  const [kDrafts, setKDrafts] = useState<KunjunganInput[]>(() => [...report.kunjungan[month]]);
  const [lDrafts, setLDrafts] = useState<LayananInput[]>(() => [...report.layanan[month]]);
  const [dirtyKSet, setDirtyKSet] = useState<Set<number>>(() => new Set());
  const [dirtyLSet, setDirtyLSet] = useState<Set<number>>(() => new Set());

  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<AutoSaveStatus>('idle');
  const [lastSavedTime, setLastSavedTime] = useState<string | null>(null);
  const [isCopying, setIsCopying] = useState(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  // Refs for race-safe debounced auto-save & unmount flush
  const kDraftsRef = useRef(kDrafts);
  const lDraftsRef = useRef(lDrafts);
  const dirtyKSetRef = useRef(dirtyKSet);
  const dirtyLSetRef = useRef(dirtyLSet);
  const kRevRef = useRef<number[]>([0, 0, 0, 0, 0, 0]);
  const lRevRef = useRef<number[]>([0, 0, 0, 0, 0, 0]);
  const lastContextKeyRef = useRef(`${report.year}-${month}`);
  const saveInFlightRef = useRef<Promise<boolean> | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const autoSavePausedRef = useRef(false);

  const monthRef = useRef(month);
  const reportYearRef = useRef(report.year);
  const lockedKelIdxRef = useRef(lockedKelIdx);
  const onSaveKunjunganRef = useRef(onSaveKunjungan);
  const onSaveLayananRef = useRef(onSaveLayanan);

  kDraftsRef.current = kDrafts;
  lDraftsRef.current = lDrafts;
  monthRef.current = month;
  reportYearRef.current = report.year;
  lockedKelIdxRef.current = lockedKelIdx;
  onSaveKunjunganRef.current = onSaveKunjungan;
  onSaveLayananRef.current = onSaveLayanan;

  const isDirty = dirtyKSet.size > 0 || dirtyLSet.size > 0;

  const showBanner = useCallback((msg: string, ms = 3000) => {
    setSavedBanner(msg);
    window.setTimeout(() => setSavedBanner(null), ms);
  }, []);

  // Sync report props into drafts without clobbering dirty rows during same-month auto-saves
  useEffect(() => {
    const contextKey = `${report.year}-${month}`;
    const monthK = report.kunjungan[month] ?? [];
    const monthL = report.layanan[month] ?? [];

    if (contextKey !== lastContextKeyRef.current) {
      lastContextKeyRef.current = contextKey;
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      kRevRef.current = [0, 0, 0, 0, 0, 0];
      lRevRef.current = [0, 0, 0, 0, 0, 0];
      autoSavePausedRef.current = false;

      const emptyK = new Set<number>();
      const emptyL = new Set<number>();
      dirtyKSetRef.current = emptyK;
      dirtyLSetRef.current = emptyL;
      kDraftsRef.current = [...monthK];
      lDraftsRef.current = [...monthL];

      setKDrafts([...monthK]);
      setLDrafts([...monthL]);
      setDirtyKSet(emptyK);
      setDirtyLSet(emptyL);
      setSaveStatus('idle');
      return;
    }

    setKDrafts((prev) => {
      const merged = prev.map((row, idx) =>
        dirtyKSetRef.current.has(idx) ? row : (monthK[idx] ?? row),
      );
      kDraftsRef.current = merged;
      return merged;
    });
    setLDrafts((prev) => {
      const merged = prev.map((row, idx) =>
        dirtyLSetRef.current.has(idx) ? row : (monthL[idx] ?? row),
      );
      lDraftsRef.current = merged;
      return merged;
    });
  }, [report, month]);

  const executeSaveBatch = useCallback(
    async (source: 'auto' | 'manual'): Promise<boolean> => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }

      if (saveInFlightRef.current) {
        await saveInFlightRef.current;
      }

      const allowed = (idx: number) =>
        lockedKelIdxRef.current === null || idx === lockedKelIdxRef.current;
      const kIndices = Array.from(dirtyKSetRef.current).filter(allowed);
      const lIndices = Array.from(dirtyLSetRef.current).filter(allowed);

      if (kIndices.length === 0 && lIndices.length === 0) {
        if (source === 'manual') {
          showBanner('Semua data sudah tersimpan', 2500);
        }
        return true;
      }

      const activeMonth = monthRef.current;
      const kBatch = kIndices.map((idx) => ({
        idx,
        data: kDraftsRef.current[idx],
        rev: kRevRef.current[idx],
      }));
      const lBatch = lIndices.map((idx) => ({
        idx,
        data: lDraftsRef.current[idx],
        rev: lRevRef.current[idx],
      }));

      setIsSaving(true);
      setSaveStatus('saving');
      autoSavePausedRef.current = false;

      const run = (async () => {
        try {
          await Promise.all([
            ...kBatch.map((item) => onSaveKunjunganRef.current(activeMonth, item.idx, item.data)),
            ...lBatch.map((item) => onSaveLayananRef.current(activeMonth, item.idx, item.data)),
          ]);

          const nextDirtyK = new Set(dirtyKSetRef.current);
          for (const item of kBatch) {
            if (kRevRef.current[item.idx] === item.rev) {
              nextDirtyK.delete(item.idx);
            }
          }
          const nextDirtyL = new Set(dirtyLSetRef.current);
          for (const item of lBatch) {
            if (lRevRef.current[item.idx] === item.rev) {
              nextDirtyL.delete(item.idx);
            }
          }

          dirtyKSetRef.current = nextDirtyK;
          dirtyLSetRef.current = nextDirtyL;
          setDirtyKSet(nextDirtyK);
          setDirtyLSet(nextDirtyL);

          if (nextDirtyK.size > 0 || nextDirtyL.size > 0) {
            setSaveStatus('pending');
          } else {
            setSaveStatus('saved');
            setLastSavedTime(
              new Date().toLocaleTimeString('id-ID', {
                hour: '2-digit',
                minute: '2-digit',
              }),
            );
            if (source === 'manual') {
              showBanner(`Tersimpan (${MONTH_TITLES[activeMonth - 1]} ${reportYearRef.current})`);
            }
          }
          return true;
        } catch {
          setSaveStatus('error');
          autoSavePausedRef.current = true;
          return false;
        } finally {
          setIsSaving(false);
          saveInFlightRef.current = null;
        }
      })();

      saveInFlightRef.current = run;
      return run;
    },
    [showBanner],
  );

  // Debounced auto-save after inactivity
  useEffect(() => {
    if (!isDirty || isSaving || autoSavePausedRef.current) {
      return;
    }

    setSaveStatus((prev) => (prev === 'saving' ? prev : 'pending'));
    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      void executeSaveBatch('auto');
    }, AUTO_SAVE_DEBOUNCE_MS);

    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [isDirty, isSaving, kDrafts, lDrafts, executeSaveBatch]);

  // Flush remaining dirty edits if user switches away from Input tab
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      const allowed = (idx: number) =>
        lockedKelIdxRef.current === null || idx === lockedKelIdxRef.current;
      const kIndices = Array.from(dirtyKSetRef.current).filter(allowed);
      const lIndices = Array.from(dirtyLSetRef.current).filter(allowed);
      const m = monthRef.current;

      for (const idx of kIndices) {
        void onSaveKunjunganRef.current(m, idx, kDraftsRef.current[idx]).catch(() => undefined);
      }
      for (const idx of lIndices) {
        void onSaveLayananRef.current(m, idx, lDraftsRef.current[idx]).catch(() => undefined);
      }
    };
  }, []);

  // Ctrl+S / Cmd+S shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void executeSaveBatch('manual');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [executeSaveBatch]);

  const liveKunjunganYear = useMemo(() => {
    const cloned: Record<number, KunjunganInput[]> = {};
    for (let m = 1; m <= 12; m++) {
      cloned[m] = [...(report.kunjungan[m] ?? [])];
    }
    cloned[month] = [...kDrafts];
    return computeYearKunjungan(cloned);
  }, [report.kunjungan, month, kDrafts]);

  const liveLayananMonth = useMemo(
    () => computeMonthLayanan(month, lDrafts),
    [month, lDrafts],
  );

  const kComputedRows = liveKunjunganYear[month].rows;
  const kComputedTotals = liveKunjunganYear[month].totals;
  const lComputedRows = liveLayananMonth.rows;
  const lComputedTotals = liveLayananMonth.totals;

  const summaryK = lockedKelIdx !== null ? kComputedRows[lockedKelIdx] : kComputedTotals;
  const summaryL = lockedKelIdx !== null ? lComputedRows[lockedKelIdx] : lComputedTotals;

  const warnings = useMemo(() => {
    if (lockedKelIdx !== null) {
      return getKunjunganWarnings(kComputedRows[lockedKelIdx]);
    }
    const list: string[] = [];
    for (const row of kComputedRows) {
      const kelName = KELURAHAN_LIST[row.kelurahanIdx]?.name ?? `Kelurahan ${row.kelurahanIdx + 1}`;
      for (const w of getKunjunganWarnings(row)) {
        list.push(`${kelName}: ${w}`);
      }
    }
    return list;
  }, [lockedKelIdx, kComputedRows]);

  const unifiedStepStates = useMemo(
    () => getMonthUnifiedStepStates(kDrafts, lDrafts, lockedKelIdx),
    [kDrafts, lDrafts, lockedKelIdx],
  );

  const withAutoSave = async (fn: () => void) => {
    if (dirtyKSetRef.current.size > 0 || dirtyLSetRef.current.size > 0) {
      const ok = await executeSaveBatch('manual');
      if (!ok) return;
    }
    fn();
  };

  const handleCopyPosyandu = async () => {
    if (month <= 1) return;
    setIsCopying(true);
    try {
      if (dirtyKSetRef.current.size > 0 || dirtyLSetRef.current.size > 0) {
        const ok = await executeSaveBatch('manual');
        if (!ok) return;
      }
      await onCopyPosyanduPrevMonth(month, lockedKelIdx ?? undefined);
      setSaveStatus('saved');
      setLastSavedTime(
        new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      );
      showBanner(`Data Posyandu, Kader & JKN disalin dari ${MONTH_TITLES[month - 2]}`);
    } finally {
      setIsCopying(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Compact Unified Top Bar */}
      <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
        {/* Row 1: Month Switcher + Auto-Save Status & Save Button */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={month <= 1}
                aria-label="Bulan sebelumnya"
                onClick={() => void withAutoSave(() => onChangeMonth(month - 1))}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>

              <label htmlFor="input-month-select" className="sr-only">
                Pilih Bulan
              </label>
              <select
                id="input-month-select"
                value={month}
                onChange={(e) => {
                  const nextM = Number(e.target.value);
                  void withAutoSave(() => onChangeMonth(nextM));
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-semibold text-slate-900 focus:border-[#0D7A6F] focus:outline-none"
              >
                {MONTH_TITLES.map((t, i) => (
                  <option key={t} value={i + 1}>
                    {t} {report.year}
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={month >= 12}
                aria-label="Bulan berikutnya"
                onClick={() => void withAutoSave(() => onChangeMonth(month + 1))}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {lockedKelIdx !== null && (
              <span className="rounded-md bg-[#F0FDFA] px-2.5 py-1 text-xs font-semibold text-[#0A645B]">
                Mode: {KELURAHAN_LIST[lockedKelIdx].name}
              </span>
            )}
          </div>

          {/* Auto-Save Status + Manual Save Trigger */}
          <div className="flex flex-wrap items-center gap-2">
            {saveStatus === 'saving' && (
              <span
                role="status"
                className="inline-flex items-center gap-1.5 rounded-md bg-[#F0FDFA] px-2.5 py-1 text-xs font-medium text-[#0A645B]"
              >
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>Menyimpan otomatis...</span>
              </span>
            )}

            {saveStatus === 'pending' && isDirty && (
              <span
                role="status"
                className="inline-flex items-center gap-1.5 rounded-md bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800"
              >
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Akan disimpan otomatis...</span>
              </span>
            )}

            {saveStatus === 'saved' && !isDirty && (
              <span
                role="status"
                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 tabular-nums"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tersimpan otomatis{lastSavedTime ? ` (${lastSavedTime})` : ''}</span>
              </span>
            )}

            {saveStatus === 'error' && (
              <span
                role="alert"
                className="inline-flex items-center gap-1.5 rounded-md bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700"
              >
                <span>Gagal simpan — klik Simpan</span>
              </span>
            )}

            {saveStatus === 'idle' && !isDirty && (
              <span className="hidden text-xs text-slate-400 sm:inline">Auto-save aktif</span>
            )}

            <button
              type="button"
              disabled={isSaving}
              onClick={() => void executeSaveBatch('manual')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                isDirty
                  ? 'bg-[#0D7A6F] text-white hover:bg-[#0A645B]'
                  : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
              }`}
            >
              <Save
                className={`h-3.5 w-3.5 ${isDirty ? 'text-white' : 'text-[#0D7A6F]'}`}
                aria-hidden="true"
              />
              <span>{isSaving ? 'Menyimpan...' : 'Simpan (Ctrl+S)'}</span>
            </button>
          </div>
        </div>

        {/* Row 2: Live Summary 4-Column Strip (Aligned Above Step Tabs) */}
        <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-2.5 sm:grid-cols-4">
          <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2">
            <div className="text-[11px] text-slate-500">Kunjungan Baru</div>
            <div className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
              {summaryK.kunjunganBaruBulanIni}
            </div>
            <div className="text-[11px] text-slate-500 tabular-nums">
              Dalam {summaryK.dalamGedungBaruBulanIni} • Luar {summaryK.luarGedungBaruBulanIni}
            </div>
          </div>

          <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2">
            <div className="text-[11px] text-slate-500">Komdat &gt;60 Th</div>
            <div className="mt-0.5 text-base font-bold text-[#0D7A6F] tabular-nums">
              {summaryK.komdatTotal} / {summaryK.sasTotal60}
            </div>
            <div className="text-[11px] text-slate-500">Dilayani standar s.d. bln ini</div>
          </div>

          <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2">
            <div className="text-[11px] text-slate-500">Capaian Standar (&gt;60 Th)</div>
            <div className="mt-0.5 text-base font-bold text-[#0D7A6F] tabular-nums">
              {summaryK.komdatPct.toFixed(1)}%
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
              <div
                className="h-full rounded-full bg-[#0D7A6F] transition-all"
                style={{ width: `${Math.min(100, summaryK.komdatPct)}%` }}
              />
            </div>
          </div>

          <div className="rounded-lg bg-[#F0FDFA] px-3 py-2 text-[#0A645B]">
            <div className="text-[11px] font-medium">Total Kelainan (L / P)</div>
            <div className="mt-0.5 text-base font-bold tabular-nums">{summaryL.kelainanTotal}</div>
            <div className="text-[11px] font-medium tabular-nums">
              ({summaryL.kelainanL} L / {summaryL.kelainanP} P)
            </div>
          </div>
        </div>

        {/* Row 3: Unified 4-Step Tabs + Kelengkapan */}
        <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-2.5 sm:grid-cols-4">
          {UNIFIED_STEPS.map((s) => {
            const active = s.id === step;
            const st = unifiedStepStates[s.id];
            const badgeClass = st.complete
              ? 'bg-emerald-50 text-emerald-700'
              : 'bg-amber-50 text-amber-800';
            const badgeText = st.complete ? 'Terisi' : st.filled ? 'Sebagian' : 'Kosong';

            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onChangeStep(s.id)}
                className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[#0D7A6F] bg-[#F0FDFA] text-[#0A645B]'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                      active ? 'bg-[#0D7A6F] text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {s.num}
                  </span>
                  <span className="truncate">
                    {s.title}{' '}
                    <span className="font-normal text-slate-500 tabular-nums">
                      ({st.countLabel})
                    </span>
                  </span>
                </span>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${badgeClass}`}
                >
                  {badgeText}
                </span>
              </button>
            );
          })}
        </div>

        {savedBanner && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800"
          >
            <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{savedBanner}</span>
          </div>
        )}
      </div>

      {warnings.length > 0 && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <ul className="list-disc space-y-0.5 pl-4">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Full-Width Form Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
        <UnifiedFormSteps
          month={month}
          lockedKelIdx={lockedKelIdx}
          step={step}
          onChangeStep={onChangeStep}
          kDrafts={kDrafts}
          lDrafts={lDrafts}
          kComputedRows={kComputedRows}
          kComputedTotals={kComputedTotals}
          lComputedRows={lComputedRows}
          lComputedTotals={lComputedTotals}
          onChangeKunjunganRow={(idx, field, value) => {
            autoSavePausedRef.current = false;
            kRevRef.current[idx] += 1;

            const nextDrafts = kDraftsRef.current.map((row, i) =>
              i === idx ? { ...row, [field]: value } : row,
            );
            kDraftsRef.current = nextDrafts;
            setKDrafts(nextDrafts);

            const nextDirty = new Set(dirtyKSetRef.current);
            nextDirty.add(idx);
            dirtyKSetRef.current = nextDirty;
            setDirtyKSet(nextDirty);
          }}
          onChangeLayananNumRow={(idx, field, value) => {
            autoSavePausedRef.current = false;
            lRevRef.current[idx] += 1;

            const nextDrafts = lDraftsRef.current.map((row, i) =>
              i === idx ? { ...row, [field]: value } : row,
            );
            lDraftsRef.current = nextDrafts;
            setLDrafts(nextDrafts);

            const nextDirty = new Set(dirtyLSetRef.current);
            nextDirty.add(idx);
            dirtyLSetRef.current = nextDirty;
            setDirtyLSet(nextDirty);
          }}
          onChangeLayananTextRow={(idx, value) => {
            autoSavePausedRef.current = false;
            lRevRef.current[idx] += 1;

            const nextDrafts = lDraftsRef.current.map((row, i) =>
              i === idx ? { ...row, keterangan: value } : row,
            );
            lDraftsRef.current = nextDrafts;
            setLDrafts(nextDrafts);

            const nextDirty = new Set(dirtyLSetRef.current);
            nextDirty.add(idx);
            dirtyLSetRef.current = nextDirty;
            setDirtyLSet(nextDirty);
          }}
          onCopyPosyanduPrevMonth={() => void handleCopyPosyandu()}
          isCopyingPosyandu={isCopying}
        />
      </div>
    </div>
  );
}
