import { Fragment, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Building2, Copy, MapPin } from 'lucide-react';
import {
  KELURAHAN_LIST,
  MONTH_TITLES,
  type KunjunganComputed,
  type KunjunganInput,
  type LayananComputed,
  type LayananInput,
} from '../../shared/types.js';
import {
  getKunjunganStepStatus,
  getLayananStepStatus,
  KELAINAN_DEFINITIONS,
  n,
} from '../../shared/calculations.js';
import { NumericInput } from './NumericInput.js';

export type UnifiedStepId = 'kunjungan' | 'kemandirian' | 'kelainan' | 'tindak_lanjut';

export const UNIFIED_STEPS: ReadonlyArray<{
  id: UnifiedStepId;
  num: string;
  title: string;
}> = [
  { id: 'kunjungan', num: '1', title: 'Kunjungan' },
  { id: 'kemandirian', num: '2', title: 'Kemandirian' },
  { id: 'kelainan', num: '3', title: 'Kelainan' },
  { id: 'tindak_lanjut', num: '4', title: 'Tindak Lanjut' },
];

export interface UnifiedStepState {
  id: UnifiedStepId;
  title: string;
  filled: boolean;
  complete: boolean;
  countLabel: string;
}

export function getMonthUnifiedStepStates(
  kDrafts: KunjunganInput[],
  lDrafts: LayananInput[],
  lockedKelIdx: number | null,
): Record<UnifiedStepId, UnifiedStepState> {
  if (lockedKelIdx !== null) {
    const kRow = kDrafts[lockedKelIdx];
    const lRow = lDrafts[lockedKelIdx];
    const kSteps = kRow ? getKunjunganStepStatus(kRow).steps : null;
    const lSteps = lRow ? getLayananStepStatus(lRow).steps : null;

    const kFilled = kSteps ? kSteps.dalam.filledCount + kSteps.luar.filledCount : 0;
    const kTotal = kSteps ? kSteps.dalam.totalCount + kSteps.luar.totalCount : 12;

    const kemFilled = kSteps ? kSteps.kemandirian.filledCount + kSteps.posyandu.filledCount : 0;
    const kemTotal = kSteps ? kSteps.kemandirian.totalCount + kSteps.posyandu.totalCount : 12;

    const kelFilled = lSteps ? lSteps.kelainan.filledCount : 0;
    const kelTotal = lSteps ? lSteps.kelainan.totalCount : 28;

    const tlFilled = lSteps ? lSteps.pengobatan.filledCount + lSteps.lainnya.filledCount : 0;
    const tlTotal = lSteps ? lSteps.pengobatan.totalCount + lSteps.lainnya.totalCount : 10;

    return {
      kunjungan: {
        id: 'kunjungan',
        title: 'Kunjungan',
        filled: kFilled > 0,
        complete: kFilled > 0,
        countLabel: `${kFilled}/${kTotal}`,
      },
      kemandirian: {
        id: 'kemandirian',
        title: 'Kemandirian',
        filled: kemFilled > 0,
        complete: kemFilled > 0,
        countLabel: `${kemFilled}/${kemTotal}`,
      },
      kelainan: {
        id: 'kelainan',
        title: 'Kelainan',
        filled: kelFilled > 0,
        complete: kelFilled > 0,
        countLabel: `${kelFilled}/${kelTotal}`,
      },
      tindak_lanjut: {
        id: 'tindak_lanjut',
        title: 'Tindak Lanjut',
        filled: tlFilled > 0,
        complete: tlFilled > 0,
        countLabel: `${tlFilled}/${tlTotal}`,
      },
    };
  }

  const totalKel = KELURAHAN_LIST.length;
  let kunjunganKel = 0;
  let kemandirianKel = 0;
  let kelainanKel = 0;
  let tindakLanjutKel = 0;

  for (const k of KELURAHAN_LIST) {
    const kRow = kDrafts[k.idx];
    if (kRow) {
      const kSteps = getKunjunganStepStatus(kRow).steps;
      if (kSteps.dalam.filled || kSteps.luar.filled) kunjunganKel += 1;
      if (kSteps.kemandirian.filled || kSteps.posyandu.filled) kemandirianKel += 1;
    }
    const lRow = lDrafts[k.idx];
    if (lRow) {
      const lSteps = getLayananStepStatus(lRow).steps;
      if (lSteps.kelainan.filled) kelainanKel += 1;
      if (lSteps.pengobatan.filled || lSteps.lainnya.filled) tindakLanjutKel += 1;
    }
  }

  return {
    kunjungan: {
      id: 'kunjungan',
      title: 'Kunjungan',
      filled: kunjunganKel > 0,
      complete: kunjunganKel === totalKel,
      countLabel: `${kunjunganKel}/${totalKel} kel.`,
    },
    kemandirian: {
      id: 'kemandirian',
      title: 'Kemandirian',
      filled: kemandirianKel > 0,
      complete: kemandirianKel === totalKel,
      countLabel: `${kemandirianKel}/${totalKel} kel.`,
    },
    kelainan: {
      id: 'kelainan',
      title: 'Kelainan',
      filled: kelainanKel > 0,
      complete: kelainanKel === totalKel,
      countLabel: `${kelainanKel}/${totalKel} kel.`,
    },
    tindak_lanjut: {
      id: 'tindak_lanjut',
      title: 'Tindak Lanjut',
      filled: tindakLanjutKel > 0,
      complete: tindakLanjutKel === totalKel,
      countLabel: `${tindakLanjutKel}/${totalKel} kel.`,
    },
  };
}

interface KunjunganColumnLeaf {
  key: string;
  usia: '45_59' | '60_69' | '70';
  gender: 'L' | 'P';
  baruField: keyof KunjunganInput;
  lamaField: keyof KunjunganComputed;
}

const KUNJUNGAN_COLUMNS_BY_LOKASI: Record<'dalam' | 'luar', readonly KunjunganColumnLeaf[]> = {
  dalam: [
    { key: 'dg_45_59_L', usia: '45_59', gender: 'L', baruField: 'dg45_59L', lamaField: 'dg45_59L_Lama' },
    { key: 'dg_45_59_P', usia: '45_59', gender: 'P', baruField: 'dg45_59P', lamaField: 'dg45_59P_Lama' },
    { key: 'dg_60_69_L', usia: '60_69', gender: 'L', baruField: 'dg60_69L', lamaField: 'dg60_69L_Lama' },
    { key: 'dg_60_69_P', usia: '60_69', gender: 'P', baruField: 'dg60_69P', lamaField: 'dg60_69P_Lama' },
    { key: 'dg_70_L', usia: '70', gender: 'L', baruField: 'dg70L', lamaField: 'dg70L_Lama' },
    { key: 'dg_70_P', usia: '70', gender: 'P', baruField: 'dg70P', lamaField: 'dg70P_Lama' },
  ],
  luar: [
    { key: 'lg_45_59_L', usia: '45_59', gender: 'L', baruField: 'lg45_59L', lamaField: 'lg45_59L_Lama' },
    { key: 'lg_45_59_P', usia: '45_59', gender: 'P', baruField: 'lg45_59P', lamaField: 'lg45_59P_Lama' },
    { key: 'lg_60_69_L', usia: '60_69', gender: 'L', baruField: 'lg60_69L', lamaField: 'lg60_69L_Lama' },
    { key: 'lg_60_69_P', usia: '60_69', gender: 'P', baruField: 'lg60_69P', lamaField: 'lg60_69P_Lama' },
    { key: 'lg_70_L', usia: '70', gender: 'L', baruField: 'lg70L', lamaField: 'lg70L_Lama' },
    { key: 'lg_70_P', usia: '70', gender: 'P', baruField: 'lg70P', lamaField: 'lg70P_Lama' },
  ],
};

const USIA_GROUPS: ReadonlyArray<{ id: '45_59' | '60_69' | '70'; label: string }> = [
  { id: '45_59', label: '45–59' },
  { id: '60_69', label: '60–69' },
  { id: '70', label: '> 70' },
];

const KEMANDIRIAN_ADL_COLUMNS: ReadonlyArray<{
  field: 'kem60_69A' | 'kem60_69B' | 'kem60_69C' | 'kem70A' | 'kem70B' | 'kem70C';
  shortLabel: string;
  ariaPrefix: string;
}> = [
  { field: 'kem60_69A', shortLabel: 'A (Mandiri)', ariaPrefix: 'Usia 60–69 Kemandirian A' },
  { field: 'kem60_69B', shortLabel: 'B (Sedang)', ariaPrefix: 'Usia 60–69 Kemandirian B' },
  { field: 'kem60_69C', shortLabel: 'C (Berat)', ariaPrefix: 'Usia 60–69 Kemandirian C' },
  { field: 'kem70A', shortLabel: 'A (Mandiri)', ariaPrefix: 'Usia >70 Kemandirian A' },
  { field: 'kem70B', shortLabel: 'B (Sedang)', ariaPrefix: 'Usia >70 Kemandirian B' },
  { field: 'kem70C', shortLabel: 'C (Berat)', ariaPrefix: 'Usia >70 Kemandirian C' },
];

const POSYANDU_COLUMNS: ReadonlyArray<{
  field:
    | 'jmlPosyandu'
    | 'pemberdayaanLansia'
    | 'posyanduPtm'
    | 'jmlKader'
    | 'kaderTerlatih'
    | 'jmlJkn';
  label: string;
}> = [
  { field: 'jmlPosyandu', label: 'Jml Posyandu' },
  { field: 'pemberdayaanLansia', label: 'Pemberdayaan' },
  { field: 'posyanduPtm', label: 'Posyandu PTM' },
  { field: 'jmlKader', label: 'Jml Kader' },
  { field: 'kaderTerlatih', label: 'Kader Terlatih' },
  { field: 'jmlJkn', label: 'Memiliki JKN' },
];

const KELAINAN_SHORT_LABELS: Record<string, string> = {
  ggnMe: 'Ggn ME',
  imtLebih: 'IMT Lebih',
  imtKurang: 'IMT Kurang',
  tdTinggi: 'TD Tinggi',
  tdRendah: 'TD Rendah',
  hbKurang: 'Hb Kurang',
  kolesterol: 'Kolesterol',
  dm: 'DM',
  asamUrat: 'Asam Urat',
  ggnGinjal: 'Ggn Ginjal',
  ggnKognitif: 'Kognitif',
  ggnPenglihatan: 'Penglihatan',
  ggnPendengaran: 'Pendengaran',
  lainLain: 'Lain-lain',
};

const TINDAK_LANJUT_NUM_COLUMNS: ReadonlyArray<{
  field:
    | 'diedukasi'
    | 'diobati'
    | 'dirujuk'
    | 'konselingBaru'
    | 'konselingLama'
    | 'konselingSelesai'
    | 'penyuluhan'
    | 'aktifBekerja'
    | 'pantiWredha'
    | 'homecare';
  label: string;
  group: 'pengobatan' | 'konseling' | 'kegiatan';
}> = [
  { field: 'diedukasi', label: 'Diedukasi', group: 'pengobatan' },
  { field: 'diobati', label: 'Diobati', group: 'pengobatan' },
  { field: 'dirujuk', label: 'Dirujuk', group: 'pengobatan' },
  { field: 'konselingBaru', label: 'Baru', group: 'konseling' },
  { field: 'konselingLama', label: 'Lama', group: 'konseling' },
  { field: 'konselingSelesai', label: 'Selesai', group: 'konseling' },
  { field: 'penyuluhan', label: 'Penyuluhan', group: 'kegiatan' },
  { field: 'aktifBekerja', label: 'Aktif Kerja', group: 'kegiatan' },
  { field: 'pantiWredha', label: 'Panti Wredha', group: 'kegiatan' },
  { field: 'homecare', label: 'Homecare', group: 'kegiatan' },
];

function sumColumn<T extends object>(rows: T[], key: keyof T): number {
  let total = 0;
  for (const row of rows) {
    total += n(row[key] as number | null | undefined);
  }
  return total;
}

function StickyKelHeaders({ rowSpan }: { rowSpan: number }) {
  return (
    <>
      <th
        rowSpan={rowSpan}
        className="sticky left-0 z-20 w-9 border border-slate-300 bg-slate-100 px-2 py-2 text-center font-bold text-slate-800"
      >
        No
      </th>
      <th
        rowSpan={rowSpan}
        className="sticky left-9 z-20 min-w-[114px] border border-slate-300 bg-slate-100 px-3 py-2 text-left font-bold text-slate-800 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]"
      >
        Kelurahan
      </th>
    </>
  );
}

function StickyKelCells({ idx, label }: { idx: number; label: string }) {
  return (
    <>
      <td className="sticky left-0 z-10 border border-slate-300 bg-white px-2 py-1.5 text-center font-semibold text-slate-700">
        {idx + 1}
      </td>
      <td className="sticky left-9 z-10 border border-slate-300 bg-white px-3 py-1.5 font-bold text-slate-900 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]">
        {label}
      </td>
    </>
  );
}

function JumlahFooterRow({ children }: { children: ReactNode }) {
  return (
    <tfoot>
      <tr className="bg-emerald-50 font-bold text-slate-900">
        <td
          colSpan={2}
          className="sticky left-0 z-10 border border-slate-300 bg-emerald-100/90 px-3 py-2 text-center tracking-wide shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]"
        >
          JUMLAH
        </td>
        {children}
      </tr>
    </tfoot>
  );
}

interface UnifiedFormStepsProps {
  month: number;
  lockedKelIdx: number | null;
  step: UnifiedStepId;
  onChangeStep: (step: UnifiedStepId) => void;
  kDrafts: KunjunganInput[];
  lDrafts: LayananInput[];
  kComputedRows: KunjunganComputed[];
  kComputedTotals: KunjunganComputed;
  lComputedRows: LayananComputed[];
  lComputedTotals: LayananComputed;
  onChangeKunjunganRow: (kelIdx: number, field: keyof KunjunganInput, value: number | null) => void;
  onChangeLayananNumRow: (kelIdx: number, field: keyof LayananInput, value: number | null) => void;
  onChangeLayananTextRow: (kelIdx: number, value: string) => void;
  onCopyPosyanduPrevMonth: () => void;
  isCopyingPosyandu: boolean;
}

export function UnifiedFormSteps({
  month,
  lockedKelIdx,
  step,
  onChangeStep,
  kDrafts,
  lDrafts,
  kComputedRows,
  kComputedTotals,
  lComputedRows,
  lComputedTotals,
  onChangeKunjunganRow,
  onChangeLayananNumRow,
  onChangeLayananTextRow,
  onCopyPosyanduPrevMonth,
  isCopyingPosyandu,
}: UnifiedFormStepsProps) {
  const [lokasiTab, setLokasiTab] = useState<'dalam' | 'luar'>('dalam');
  const [kelainanGroup, setKelainanGroup] = useState<'g1' | 'g2' | 'all'>('g1');

  const stepIdx = UNIFIED_STEPS.findIndex((s) => s.id === step);

  const summaryK = lockedKelIdx !== null ? kComputedRows[lockedKelIdx] : kComputedTotals;
  const summaryL = lockedKelIdx !== null ? lComputedRows[lockedKelIdx] : lComputedTotals;

  const kunjunganCols = KUNJUNGAN_COLUMNS_BY_LOKASI[lokasiTab];
  const visibleKelainan =
    kelainanGroup === 'g1'
      ? KELAINAN_DEFINITIONS.slice(0, 7)
      : kelainanGroup === 'g2'
        ? KELAINAN_DEFINITIONS.slice(7)
        : KELAINAN_DEFINITIONS;

  return (
    <div className="space-y-4">
      {/* Step 1: Kunjungan (Dalam Gedung | Luar Gedung) */}
      {step === 'kunjungan' && (
        <div data-form-grid className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setLokasiTab('dalam')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold transition-colors tabular-nums ${
                  lokasiTab === 'dalam'
                    ? 'bg-[#0D7A6F] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white'
                }`}
              >
                <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Dalam Gedung (Puskesmas)</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                    lokasiTab === 'dalam' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {summaryK.dalamGedungBaruBulanIni}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setLokasiTab('luar')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold transition-colors tabular-nums ${
                  lokasiTab === 'luar'
                    ? 'bg-sky-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white'
                }`}
              >
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Luar Gedung (Posyandu / Poskeskel)</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                    lokasiTab === 'luar' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {summaryK.luarGedungBaruBulanIni}
                </span>
              </button>
            </div>

            <span className="text-xs text-slate-500">
              Kolom <strong className="text-slate-700">Lama</strong> dihitung otomatis dari Jan s.d. bulan lalu.
            </span>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-300 bg-white">
            <table className="w-full border-collapse text-xs tabular-nums">
              <thead>
                <tr>
                  <StickyKelHeaders rowSpan={4} />
                  <th
                    rowSpan={4}
                    title="Persentase Capaian Standar Komdat >60 Th"
                    className="w-[74px] border border-slate-300 bg-slate-100 px-2 py-2 text-center font-bold leading-tight text-slate-800"
                  >
                    Capaian
                    <span className="block text-[10px] font-medium text-slate-500">&gt;60 Th</span>
                  </th>
                  <th
                    colSpan={12}
                    className={`border border-slate-300 px-3 py-2 text-center font-bold ${
                      lokasiTab === 'dalam'
                        ? 'bg-[#F0FDFA] text-[#0A645B]'
                        : 'bg-sky-50 text-sky-900'
                    }`}
                  >
                    {lokasiTab === 'dalam'
                      ? 'Kunjungan Lansia Dalam Gedung (Puskesmas)'
                      : 'Kunjungan Lansia Luar Gedung (Posyandu / Poskeskel)'}
                  </th>
                </tr>

                <tr>
                  {USIA_GROUPS.map((ug) => (
                    <th
                      key={ug.id}
                      colSpan={4}
                      className={`border border-slate-300 px-2 py-1.5 text-center font-bold text-slate-800 ${
                        lokasiTab === 'dalam' ? 'bg-teal-50/40' : 'bg-sky-50/40'
                      }`}
                    >
                      {ug.label}
                    </th>
                  ))}
                </tr>

                <tr>
                  {kunjunganCols.map((col) => (
                    <th
                      key={`${col.key}_jk`}
                      colSpan={2}
                      className={`border border-slate-300 px-2 py-1 text-center font-bold ${
                        col.gender === 'L'
                          ? 'bg-sky-50/70 text-sky-800'
                          : 'bg-rose-50/70 text-rose-800'
                      }`}
                    >
                      {col.gender}
                    </th>
                  ))}
                </tr>

                <tr className="bg-slate-50 text-[11px] font-semibold text-slate-600">
                  {kunjunganCols.map((col) => (
                    <Fragment key={`${col.key}_sub`}>
                      <th className="w-12 border border-slate-300 px-1 py-1.5 text-center leading-tight">
                        Lama
                      </th>
                      <th className="w-[74px] border border-slate-300 bg-white px-1 py-1.5 text-center leading-tight text-slate-900">
                        Baru
                      </th>
                    </Fragment>
                  ))}
                </tr>
              </thead>

              <tbody>
                {KELURAHAN_LIST.map((kel) => {
                  const rowComputed = kComputedRows[kel.idx];
                  const rowDraft = kDrafts[kel.idx];
                  const isLockedOut = lockedKelIdx !== null && kel.idx !== lockedKelIdx;

                  return (
                    <tr
                      key={kel.id}
                      className={isLockedOut ? 'bg-slate-50/70 text-slate-400' : 'hover:bg-slate-50/60'}
                    >
                      <StickyKelCells idx={kel.idx} label={kel.kunjunganLabel} />
                      <td
                        title={`Komdat >60 Th: ${rowComputed.komdatTotal} / ${rowComputed.sasTotal60}`}
                        className="border border-slate-300 bg-[#F0FDFA]/50 px-2 py-1.5 text-right font-bold text-[#0A645B] tabular-nums"
                      >
                        {rowComputed.komdatPct.toFixed(1)}%
                      </td>
                      {kunjunganCols.map((col) => {
                        const lamaVal = rowComputed[col.lamaField] as number;
                        const baruVal = rowDraft[col.baruField];
                        return (
                          <Fragment key={`${kel.id}_${col.key}`}>
                            <td className="border border-slate-300 bg-slate-50/80 px-2 py-1.5 text-right font-medium text-slate-500">
                              {lamaVal}
                            </td>
                            <td className="border border-slate-300 bg-white p-1">
                              <NumericInput
                                id={`matrix-${kel.idx}-${col.baruField}`}
                                compact
                                navCol={col.key}
                                disabled={isLockedOut}
                                value={baruVal}
                                onChange={(v) => onChangeKunjunganRow(kel.idx, col.baruField, v)}
                                ariaLabel={`${kel.name} ${lokasiTab === 'dalam' ? 'Dalam Gedung' : 'Luar Gedung'} ${col.usia} ${col.gender} Baru`}
                              />
                            </td>
                          </Fragment>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>

              <JumlahFooterRow>
                <td
                  title={`Total Komdat >60 Th: ${kComputedTotals.komdatTotal} / ${kComputedTotals.sasTotal60}`}
                  className="border border-slate-300 bg-emerald-50 px-2 py-2 text-right font-bold text-[#0A645B] tabular-nums"
                >
                  {kComputedTotals.komdatPct.toFixed(1)}%
                </td>
                {kunjunganCols.map((col) => (
                  <Fragment key={`tot_${col.key}`}>
                    <td className="border border-slate-300 px-2 py-2 text-right text-slate-700">
                      {kComputedTotals[col.lamaField] as number}
                    </td>
                    <td className="border border-slate-300 px-2 py-2 text-right text-[#0A645B]">
                      {(kComputedTotals[col.baruField] as number | null) ?? 0}
                    </td>
                  </Fragment>
                ))}
              </JumlahFooterRow>
            </table>
          </div>
        </div>
      )}

      {/* Step 2: Kemandirian (ADL) + Posyandu & JKN Direct 6-Kelurahan Tables */}
      {step === 'kemandirian' && (
        <div data-form-grid className="space-y-5">
          {/* Table A: Kemandirian ADL */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">Tingkat Kemandirian (ADL)</h3>
              <span className="text-xs text-slate-500">
                <strong>A</strong>: Mandiri • <strong>B</strong>: Sedang • <strong>C</strong>: Berat
              </span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-300 bg-white">
              <table className="w-full border-collapse text-xs tabular-nums">
                <thead>
                  <tr>
                    <StickyKelHeaders rowSpan={2} />
                    <th
                      colSpan={3}
                      className="border border-slate-300 bg-[#F0FDFA] px-3 py-1.5 text-center font-bold text-[#0A645B]"
                    >
                      Usia 60–69 Tahun
                    </th>
                    <th
                      colSpan={3}
                      className="border border-slate-300 bg-sky-50 px-3 py-1.5 text-center font-bold text-sky-900"
                    >
                      Usia &gt; 70 Tahun
                    </th>
                  </tr>
                  <tr className="bg-slate-50 text-[11px] font-semibold text-slate-700">
                    {KEMANDIRIAN_ADL_COLUMNS.map((col) => (
                      <th
                        key={col.field}
                        className="min-w-[84px] border border-slate-300 px-2 py-1.5 text-center"
                      >
                        {col.shortLabel}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {KELURAHAN_LIST.map((kel) => {
                    const rowDraft = kDrafts[kel.idx];
                    const isLockedOut = lockedKelIdx !== null && kel.idx !== lockedKelIdx;
                    return (
                      <tr
                        key={kel.id}
                        className={isLockedOut ? 'bg-slate-50/70 text-slate-400' : 'hover:bg-slate-50/60'}
                      >
                        <StickyKelCells idx={kel.idx} label={kel.kunjunganLabel} />
                        {KEMANDIRIAN_ADL_COLUMNS.map((col) => (
                          <td key={`${kel.id}_${col.field}`} className="border border-slate-300 bg-white p-1">
                            <NumericInput
                              id={`kunj-${kel.idx}-${col.field}`}
                              compact
                              navCol={col.field}
                              disabled={isLockedOut}
                              value={rowDraft[col.field]}
                              onChange={(v) => onChangeKunjunganRow(kel.idx, col.field, v)}
                              ariaLabel={`${kel.name} ${col.ariaPrefix}`}
                            />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
                <JumlahFooterRow>
                  {KEMANDIRIAN_ADL_COLUMNS.map((col) => (
                    <td
                      key={`tot_${col.field}`}
                      className="border border-slate-300 px-2.5 py-2 text-right text-[#0A645B]"
                    >
                      {sumColumn(kDrafts, col.field)}
                    </td>
                  ))}
                </JumlahFooterRow>
              </table>
            </div>
          </div>

          {/* Table B: Posyandu, Kader & JKN */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Posyandu, Kader &amp; Kepemilikan JKN
              </h3>
              {month > 1 && (
                <button
                  type="button"
                  onClick={onCopyPosyanduPrevMonth}
                  disabled={isCopyingPosyandu}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#0D7A6F] bg-[#F0FDFA] px-3 py-1.5 text-xs font-semibold text-[#0A645B] hover:bg-teal-100/70 disabled:opacity-50"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {isCopyingPosyandu
                      ? 'Menyalin...'
                      : `Salin dari ${MONTH_TITLES[month - 2]}`}
                  </span>
                </button>
              )}
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-300 bg-white">
              <table className="w-full border-collapse text-xs tabular-nums">
                <thead>
                  <tr className="bg-slate-50 text-[11px] font-semibold text-slate-700">
                    <StickyKelHeaders rowSpan={1} />
                    {POSYANDU_COLUMNS.map((col) => (
                      <th
                        key={col.field}
                        className="min-w-[94px] border border-slate-300 px-2 py-2 text-center"
                      >
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {KELURAHAN_LIST.map((kel) => {
                    const rowDraft = kDrafts[kel.idx];
                    const isLockedOut = lockedKelIdx !== null && kel.idx !== lockedKelIdx;
                    return (
                      <tr
                        key={kel.id}
                        className={isLockedOut ? 'bg-slate-50/70 text-slate-400' : 'hover:bg-slate-50/60'}
                      >
                        <StickyKelCells idx={kel.idx} label={kel.kunjunganLabel} />
                        {POSYANDU_COLUMNS.map((col) => (
                          <td key={`${kel.id}_${col.field}`} className="border border-slate-300 bg-white p-1">
                            <NumericInput
                              id={`kunj-${kel.idx}-${col.field}`}
                              compact
                              navCol={col.field}
                              disabled={isLockedOut}
                              value={rowDraft[col.field]}
                              onChange={(v) => onChangeKunjunganRow(kel.idx, col.field, v)}
                              ariaLabel={`${kel.name} ${col.label}`}
                            />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
                <JumlahFooterRow>
                  {POSYANDU_COLUMNS.map((col) => (
                    <td
                      key={`tot_${col.field}`}
                      className="border border-slate-300 px-2.5 py-2 text-right text-[#0A645B]"
                    >
                      {sumColumn(kDrafts, col.field)}
                    </td>
                  ))}
                </JumlahFooterRow>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Step 3: Kelainan Lansia (Direct 6-Kelurahan + JUMLAH Table) */}
      {step === 'kelainan' && (
        <div data-form-grid className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
              {(
                [
                  { id: 'g1', label: 'Umum & Metabolik (7)' },
                  { id: 'g2', label: 'DM, Organ & Lainnya (7)' },
                  { id: 'all', label: 'Semua (14)' },
                ] as const
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setKelainanGroup(g.id)}
                  className={`rounded-md px-3 py-1.5 font-semibold transition-colors ${
                    kelainanGroup === g.id
                      ? 'bg-[#0D7A6F] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-white'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 rounded-lg bg-[#F0FDFA] px-3 py-1.5 text-xs font-semibold text-[#0A645B] tabular-nums">
              <span>L: {summaryL.kelainanL}</span>
              <span>•</span>
              <span>P: {summaryL.kelainanP}</span>
              <span>•</span>
              <span>Total: {summaryL.kelainanTotal}</span>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-300 bg-white">
            <table className="w-full border-collapse text-xs tabular-nums">
              <thead>
                <tr>
                  <StickyKelHeaders rowSpan={2} />
                  {visibleKelainan.map((def) => (
                    <th
                      key={def.id}
                      colSpan={2}
                      title={def.label}
                      className="border border-slate-300 bg-slate-50 px-2 py-1.5 text-center font-bold text-slate-800"
                    >
                      {KELAINAN_SHORT_LABELS[def.id] ?? def.label}
                    </th>
                  ))}
                  <th
                    rowSpan={2}
                    className="w-14 border border-slate-300 bg-sky-50 px-2 py-1.5 text-center font-bold text-sky-900"
                  >
                    Total L
                  </th>
                  <th
                    rowSpan={2}
                    className="w-14 border border-slate-300 bg-rose-50 px-2 py-1.5 text-center font-bold text-rose-900"
                  >
                    Total P
                  </th>
                  <th
                    rowSpan={2}
                    className="w-16 border border-slate-300 bg-[#F0FDFA] px-2 py-1.5 text-center font-bold text-[#0A645B]"
                  >
                    Total
                  </th>
                </tr>
                <tr>
                  {visibleKelainan.map((def) => (
                    <Fragment key={`${def.id}_jk`}>
                      <th className="min-w-[54px] border border-slate-300 bg-sky-50/70 px-1.5 py-1 text-center font-bold text-sky-800">
                        L
                      </th>
                      <th className="min-w-[54px] border border-slate-300 bg-rose-50/70 px-1.5 py-1 text-center font-bold text-rose-800">
                        P
                      </th>
                    </Fragment>
                  ))}
                </tr>
              </thead>
              <tbody>
                {KELURAHAN_LIST.map((kel) => {
                  const rowDraft = lDrafts[kel.idx];
                  const rowComputed = lComputedRows[kel.idx];
                  const isLockedOut = lockedKelIdx !== null && kel.idx !== lockedKelIdx;

                  return (
                    <tr
                      key={kel.id}
                      className={isLockedOut ? 'bg-slate-50/70 text-slate-400' : 'hover:bg-slate-50/60'}
                    >
                      <StickyKelCells idx={kel.idx} label={kel.kunjunganLabel} />
                      {visibleKelainan.map((def) => (
                        <Fragment key={`${kel.id}_${def.id}`}>
                          <td className="border border-slate-300 bg-white p-1">
                            <NumericInput
                              id={`lay-${kel.idx}-${def.lKey}`}
                              compact
                              navCol={String(def.lKey)}
                              disabled={isLockedOut}
                              value={rowDraft[def.lKey] as number | null}
                              onChange={(v) => onChangeLayananNumRow(kel.idx, def.lKey, v)}
                              ariaLabel={`${kel.name} ${def.label} Laki-laki`}
                            />
                          </td>
                          <td className="border border-slate-300 bg-white p-1">
                            <NumericInput
                              id={`lay-${kel.idx}-${def.pKey}`}
                              compact
                              navCol={String(def.pKey)}
                              disabled={isLockedOut}
                              value={rowDraft[def.pKey] as number | null}
                              onChange={(v) => onChangeLayananNumRow(kel.idx, def.pKey, v)}
                              ariaLabel={`${kel.name} ${def.label} Perempuan`}
                            />
                          </td>
                        </Fragment>
                      ))}
                      <td className="border border-slate-300 bg-sky-50/30 px-2 py-1.5 text-right font-semibold text-sky-900">
                        {rowComputed.kelainanL}
                      </td>
                      <td className="border border-slate-300 bg-rose-50/30 px-2 py-1.5 text-right font-semibold text-rose-900">
                        {rowComputed.kelainanP}
                      </td>
                      <td className="border border-slate-300 bg-[#F0FDFA]/70 px-2 py-1.5 text-right font-bold text-[#0A645B]">
                        {rowComputed.kelainanTotal}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <JumlahFooterRow>
                {visibleKelainan.map((def) => (
                  <Fragment key={`tot_${def.id}`}>
                    <td className="border border-slate-300 px-2 py-2 text-right text-sky-900">
                      {sumColumn(lDrafts, def.lKey)}
                    </td>
                    <td className="border border-slate-300 px-2 py-2 text-right text-rose-900">
                      {sumColumn(lDrafts, def.pKey)}
                    </td>
                  </Fragment>
                ))}
                <td className="border border-slate-300 px-2 py-2 text-right text-sky-900">
                  {lComputedTotals.kelainanL}
                </td>
                <td className="border border-slate-300 px-2 py-2 text-right text-rose-900">
                  {lComputedTotals.kelainanP}
                </td>
                <td className="border border-slate-300 px-2 py-2 text-right text-[#0A645B]">
                  {lComputedTotals.kelainanTotal}
                </td>
              </JumlahFooterRow>
            </table>
          </div>
        </div>
      )}

      {/* Step 4: Tindak Lanjut (Direct 6-Kelurahan + JUMLAH Table) */}
      {step === 'tindak_lanjut' && (
        <div data-form-grid className="space-y-3">
          <div className="overflow-x-auto rounded-xl border border-slate-300 bg-white">
            <table className="w-full border-collapse text-xs tabular-nums">
              <thead>
                <tr>
                  <StickyKelHeaders rowSpan={2} />
                  <th
                    colSpan={3}
                    className="border border-slate-300 bg-[#F0FDFA] px-2 py-1.5 text-center font-bold text-[#0A645B]"
                  >
                    Pengobatan
                  </th>
                  <th
                    colSpan={3}
                    className="border border-slate-300 bg-sky-50 px-2 py-1.5 text-center font-bold text-sky-900"
                  >
                    Konseling
                  </th>
                  <th
                    colSpan={4}
                    className="border border-slate-300 bg-slate-100 px-2 py-1.5 text-center font-bold text-slate-800"
                  >
                    Kegiatan &amp; Pembinaan
                  </th>
                  <th
                    rowSpan={2}
                    className="min-w-[160px] border border-slate-300 bg-slate-50 px-2.5 py-2 text-left font-bold text-slate-800"
                  >
                    Keterangan
                  </th>
                </tr>
                <tr className="bg-slate-50 text-[11px] font-semibold text-slate-700">
                  {TINDAK_LANJUT_NUM_COLUMNS.map((col) => (
                    <th
                      key={col.field}
                      className="min-w-[74px] border border-slate-300 px-1.5 py-1.5 text-center"
                    >
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {KELURAHAN_LIST.map((kel) => {
                  const rowDraft = lDrafts[kel.idx];
                  const isLockedOut = lockedKelIdx !== null && kel.idx !== lockedKelIdx;
                  return (
                    <tr
                      key={kel.id}
                      className={isLockedOut ? 'bg-slate-50/70 text-slate-400' : 'hover:bg-slate-50/60'}
                    >
                      <StickyKelCells idx={kel.idx} label={kel.kunjunganLabel} />
                      {TINDAK_LANJUT_NUM_COLUMNS.map((col) => (
                        <td key={`${kel.id}_${col.field}`} className="border border-slate-300 bg-white p-1">
                          <NumericInput
                            id={`lay-${kel.idx}-${col.field}`}
                            compact
                            navCol={col.field}
                            disabled={isLockedOut}
                            value={rowDraft[col.field]}
                            onChange={(v) => onChangeLayananNumRow(kel.idx, col.field, v)}
                            ariaLabel={`${kel.name} ${col.label}`}
                          />
                        </td>
                      ))}
                      <td className="border border-slate-300 bg-white p-1">
                        <input
                          id={`lay-${kel.idx}-keterangan`}
                          type="text"
                          disabled={isLockedOut}
                          value={rowDraft.keterangan}
                          onChange={(e) => onChangeLayananTextRow(kel.idx, e.target.value)}
                          aria-label={`${kel.name} Keterangan`}
                          placeholder="Catatan..."
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 placeholder:text-slate-300 focus:border-[#0D7A6F] focus:outline-none focus:ring-2 focus:ring-[#0D7A6F]/20 disabled:bg-slate-100 disabled:text-slate-400"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <JumlahFooterRow>
                {TINDAK_LANJUT_NUM_COLUMNS.map((col) => (
                  <td
                    key={`tot_${col.field}`}
                    className="border border-slate-300 px-2 py-2 text-right text-[#0A645B]"
                  >
                    {sumColumn(lDrafts, col.field)}
                  </td>
                ))}
                <td className="border border-slate-300 px-2.5 py-2 text-center text-slate-400">—</td>
              </JumlahFooterRow>
            </table>
          </div>
        </div>
      )}

      {/* Compact Footer Navigation & Enter Shortcut Hint */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={stepIdx === 0}
            onClick={() => onChangeStep(UNIFIED_STEPS[stepIdx - 1].id)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:invisible"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sebelumnya</span>
          </button>
          <span className="hidden text-xs text-slate-400 sm:inline">
            Tekan <kbd className="rounded border border-slate-300 bg-slate-50 px-1 py-0.5 text-[10px]">Enter</kbd> untuk pindah ke kelurahan berikutnya
          </span>
        </div>

        {stepIdx < UNIFIED_STEPS.length - 1 && (
          <button
            type="button"
            onClick={() => onChangeStep(UNIFIED_STEPS[stepIdx + 1].id)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <span>Lanjut: {UNIFIED_STEPS[stepIdx + 1].title}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
