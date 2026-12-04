import {
  BodyMeasurement,
  CompletedWorkout,
  Exercise,
  UserProfile,
} from '../types';
import {
  MUSCLE_LABELS,
  calculateExercisesCompletedSets,
  calculateExercisesVolume,
  calculateSetEffectiveVolume,
  calculateVTaperIndex,
  calculateWaistToHeightRatio,
  calculateWeeklyWeightMovingAverage,
  formatDuration,
  getCurrentBodyWeightKg,
  getEffectiveSetNumber,
  getPrimaryWaistCm,
} from './fitness';

export function escapeCsvCell(val: unknown): string {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (/[",\r\n;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildWorkoutsCsv(
  workouts: CompletedWorkout[],
  exerciseMap: Record<string, Exercise>,
  bodyWeightKg = 0
): string {
  const headers = [
    'Treino_ID',
    'Titulo',
    'Data',
    'Timestamp',
    'Duracao_Seg',
    'Exercicio',
    'Grupo_Muscular',
    'Assistido',
    'Serie_Num',
    'Tipo_Serie',
    'Carga_Kg',
    'Reps',
    'RIR',
    'RPE',
    'Volume_Efetivo_Kg',
    'Dor_Lombar',
    'Dor_Cervical',
    'Sono_H',
    'Energia',
  ];

  const rows: string[] = [headers.join(',')];

  for (const w of workouts) {
    const checkIn = w.checkIn && !w.checkIn.skipped ? w.checkIn : null;
    for (const ex of w.exercises) {
      const meta = exerciseMap[ex.exerciseId];
      const exTitle = meta?.title || ex.exerciseId;
      const muscle = meta ? MUSCLE_LABELS[meta.muscle_group] || meta.muscle_group : '';

      ex.sets.forEach((s, idx) => {
        if (!s.completed) return;
        const effNum = getEffectiveSetNumber(ex.sets, idx);
        const setLabel = s.type === 'warmup' ? 'W' : String(effNum ?? idx + 1);
        const effVol = calculateSetEffectiveVolume(s, {
          isAssisted: Boolean(ex.isAssisted),
          bodyWeightKg,
        });

        rows.push(
          [
            w.id,
            w.title,
            w.date,
            w.timestamp,
            w.durationSeconds,
            exTitle,
            muscle,
            ex.isAssisted ? 'Sim' : 'Nao',
            setLabel,
            s.type,
            s.weightKg ?? '',
            s.reps ?? '',
            s.rir ?? '',
            s.rpe ?? '',
            Math.round(effVol),
            checkIn ? checkIn.lowerBackPain : '',
            checkIn ? checkIn.neckPain : '',
            checkIn ? checkIn.sleepHours : '',
            checkIn ? checkIn.energyLevel : '',
          ]
            .map(escapeCsvCell)
            .join(',')
        );
      });
    }
  }

  return '\uFEFF' + rows.join('\r\n');
}

export function buildMeasurementsCsv(
  measurements: BodyMeasurement[],
  heightCm?: number
): string {
  const headers = [
    'Data',
    'Peso_Kg',
    'Gordura_Pct',
    'Cintura_Umbilical_Cm',
    'Cintura_Menor_Cm',
    'Torax_Cm',
    'Ombros_Cm',
    'Bracos_Cm',
    'Coxas_Cm',
    'RCE',
    'VTaper',
  ];

  const rows: string[] = [headers.join(',')];

  for (const m of measurements) {
    const waistPrimary = getPrimaryWaistCm(m);
    const whtr = calculateWaistToHeightRatio(waistPrimary, heightCm);
    const vTaper = calculateVTaperIndex(m.shouldersCm, waistPrimary, m.chestCm);

    rows.push(
      [
        m.date,
        m.weightKg,
        m.bodyFatPct ?? '',
        m.waistUmbilicalCm ?? '',
        m.waistMinCm ?? m.waistCm ?? '',
        m.chestCm ?? '',
        m.shouldersCm ?? '',
        m.armsCm ?? '',
        m.thighsCm ?? '',
        whtr ? whtr.ratio.toFixed(3) : '',
        vTaper ? vTaper.ratio.toFixed(2) : '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  return '\uFEFF' + rows.join('\r\n');
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeHtml(text: unknown): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function openPrintableReport(params: {
  userProfile: UserProfile;
  workouts: CompletedWorkout[];
  measurements: BodyMeasurement[];
  exerciseMap: Record<string, Exercise>;
}): void {
  const { userProfile, workouts, measurements, exerciseMap } = params;
  const bodyWeightKg = getCurrentBodyWeightKg(measurements);
  const movingAvg = calculateWeeklyWeightMovingAverage(measurements);
  const latestMeas = measurements[0] || null;
  const latestWaist = getPrimaryWaistCm(latestMeas);
  const whtr = calculateWaistToHeightRatio(latestWaist, userProfile.heightCm);
  const vTaper = calculateVTaperIndex(
    latestMeas?.shouldersCm,
    latestWaist,
    latestMeas?.chestCm
  );

  const totalVolume = workouts.reduce(
    (acc, w) => acc + calculateExercisesVolume(w.exercises, bodyWeightKg),
    0
  );
  const totalSets = workouts.reduce(
    (acc, w) => acc + calculateExercisesCompletedSets(w.exercises),
    0
  );

  const validCheckIns = workouts
    .map((w) => w.checkIn)
    .filter((c): c is NonNullable<typeof c> => Boolean(c && !c.skipped));

  const avgCheckIn =
    validCheckIns.length > 0
      ? {
          count: validCheckIns.length,
          lumbar: (
            validCheckIns.reduce((a, c) => a + c.lowerBackPain, 0) /
            validCheckIns.length
          ).toFixed(1),
          neck: (
            validCheckIns.reduce((a, c) => a + c.neckPain, 0) /
            validCheckIns.length
          ).toFixed(1),
          sleep: (
            validCheckIns.reduce((a, c) => a + c.sleepHours, 0) /
            validCheckIns.length
          ).toFixed(1),
          energy: (
            validCheckIns.reduce((a, c) => a + c.energyLevel, 0) /
            validCheckIns.length
          ).toFixed(1),
        }
      : null;

  const workoutRows = workouts
    .slice(0, 30)
    .map((w) => {
      const vol = calculateExercisesVolume(w.exercises, bodyWeightKg);
      const sets = calculateExercisesCompletedSets(w.exercises);
      const exercisesList = w.exercises
        .map((e) => escapeHtml(exerciseMap[e.exerciseId]?.title || e.exerciseId))
        .join(', ');
      return `<tr>
        <td>${escapeHtml(w.date)}</td>
        <td><strong>${escapeHtml(w.title)}</strong><div class="sub">${exercisesList}</div></td>
        <td>${escapeHtml(formatDuration(w.durationSeconds))}</td>
        <td>${sets}</td>
        <td>${vol.toLocaleString('pt-BR')} kg</td>
        <td>${w.prCount}</td>
      </tr>`;
    })
    .join('');

  const measurementRows = measurements
    .slice(0, 30)
    .map((m) => {
      const waist = getPrimaryWaistCm(m);
      const rowRce = calculateWaistToHeightRatio(waist, userProfile.heightCm);
      const rowVT = calculateVTaperIndex(m.shouldersCm, waist, m.chestCm);
      return `<tr>
        <td>${escapeHtml(m.date)}</td>
        <td>${m.weightKg.toFixed(1)} kg</td>
        <td>${m.bodyFatPct != null ? `${m.bodyFatPct}%` : '—'}</td>
        <td>${m.waistUmbilicalCm != null ? `${m.waistUmbilicalCm} cm` : '—'}</td>
        <td>${(m.waistMinCm ?? m.waistCm) != null ? `${m.waistMinCm ?? m.waistCm} cm` : '—'}</td>
        <td>${m.chestCm != null ? `${m.chestCm} cm` : '—'}</td>
        <td>${m.shouldersCm != null ? `${m.shouldersCm} cm` : '—'}</td>
        <td>${rowRce ? rowRce.ratio.toFixed(3) : '—'}</td>
        <td>${rowVT ? rowVT.ratio.toFixed(2) : '—'}</td>
      </tr>`;
    })
    .join('');

  const html = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<title>Relatório Tatagan.sh — ${escapeHtml(userProfile.displayName)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #111827; margin: 24px; line-height: 1.45; }
  h1 { margin: 0; font-size: 22px; }
  h2 { font-size: 15px; margin: 22px 0 8px; padding-bottom: 4px; border-bottom: 2px solid #008CFF; color: #0F172A; }
  .meta { color: #4B5563; font-size: 13px; margin-top: 4px; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-top: 14px; }
  .card { border: 1px solid #E5E7EB; border-radius: 10px; padding: 10px 12px; background: #F9FAFB; }
  .card .lbl { font-size: 10px; font-weight: 700; text-transform: uppercase; color: #6B7280; }
  .card .val { font-size: 18px; font-weight: 800; margin-top: 2px; color: #111827; }
  .card .sub { font-size: 11px; color: #4B5563; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 12px; }
  th, td { border: 1px solid #E5E7EB; padding: 6px 8px; text-align: left; vertical-align: top; }
  th { background: #F3F4F6; font-weight: 700; font-size: 11px; text-transform: uppercase; }
  .sub { font-size: 11px; color: #6B7280; margin-top: 2px; }
  .toolbar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; padding-bottom: 12px; border-bottom: 1px solid #E5E7EB; }
  .print-btn { background: #008CFF; color: #fff; border: none; border-radius: 8px; padding: 9px 16px; font-weight: 700; font-size: 13px; cursor: pointer; }
  @media print { .toolbar { display: none; } body { margin: 10mm; } }
</style>
</head>
<body>
  <div class="toolbar">
    <div>
      <h1>Tatagan.sh — Relatório de Treino &amp; Recomposição Corporal</h1>
      <div class="meta">Atleta: <strong>${escapeHtml(userProfile.displayName)}</strong> (@${escapeHtml(userProfile.username)}) • Estatura: ${userProfile.heightCm ? `${userProfile.heightCm} cm` : 'Não informada'} • Emitido em ${escapeHtml(new Date().toLocaleDateString('pt-BR'))}</div>
    </div>
    <button class="print-btn" onclick="window.print()">Imprimir / Salvar PDF</button>
  </div>

  <div class="grid">
    <div class="card">
      <div class="lbl">Treinos Realizados</div>
      <div class="val">${workouts.length}</div>
      <div class="sub">${totalSets} séries efetivas (sem aquec.)</div>
    </div>
    <div class="card">
      <div class="lbl">Volume Total Efetivo</div>
      <div class="val">${totalVolume.toLocaleString('pt-BR')} kg</div>
      <div class="sub">Peso atual ref.: ${bodyWeightKg > 0 ? `${bodyWeightKg} kg` : '—'}</div>
    </div>
    <div class="card">
      <div class="lbl">Média Móvel Peso (7d)</div>
      <div class="val">${movingAvg.currentAvgKg !== null ? `${movingAvg.currentAvgKg.toFixed(2)} kg` : '—'}</div>
      <div class="sub">${movingAvg.deltaKg !== null ? `Δ vs 7d ant.: ${movingAvg.deltaKg > 0 ? '+' : ''}${movingAvg.deltaKg.toFixed(2)} kg` : `${movingAvg.sampleCount} registro(s)`}</div>
    </div>
    <div class="card">
      <div class="lbl">RCE / V-Taper</div>
      <div class="val">${whtr ? whtr.ratio.toFixed(3) : '—'} / ${vTaper ? vTaper.ratio.toFixed(2) : '—'}</div>
      <div class="sub">${whtr ? escapeHtml(whtr.label) : 'Informe altura e cintura'}</div>
    </div>
  </div>

  ${
    avgCheckIn
      ? `<h2>Check-in Pós-Treino (Média de ${avgCheckIn.count} sessões)</h2>
         <div class="grid">
           <div class="card"><div class="lbl">Dor Lombar</div><div class="val">${avgCheckIn.lumbar}/10</div></div>
           <div class="card"><div class="lbl">Dor Cervical</div><div class="val">${avgCheckIn.neck}/10</div></div>
           <div class="card"><div class="lbl">Sono</div><div class="val">${avgCheckIn.sleep}h</div></div>
           <div class="card"><div class="lbl">Energia</div><div class="val">${avgCheckIn.energy}/5</div></div>
         </div>`
      : ''
  }

  <h2>Evolução Corporal (${measurements.length} registros)</h2>
  ${
    measurements.length > 0
      ? `<table>
          <thead><tr><th>Data</th><th>Peso</th><th>% Gord.</th><th>Cint. Umbilical</th><th>Cint. Menor</th><th>Tórax</th><th>Ombros</th><th>RCE</th><th>V-Taper</th></tr></thead>
          <tbody>${measurementRows}</tbody>
        </table>`
      : '<p class="sub">Nenhuma medida corporal registrada.</p>'
  }

  <h2>Treinos Recentes (Últimos ${Math.min(30, workouts.length)})</h2>
  ${
    workouts.length > 0
      ? `<table>
          <thead><tr><th>Data</th><th>Treino &amp; Exercícios</th><th>Duração</th><th>Séries Efet.</th><th>Volume Efet.</th><th>PRs</th></tr></thead>
          <tbody>${workoutRows}</tbody>
        </table>`
      : '<p class="sub">Nenhum treino finalizado.</p>'
  }
</body>
</html>`;

  const popup = window.open('', '_blank', 'width=900,height=720');
  if (popup) {
    popup.document.open();
    popup.document.write(html);
    popup.document.close();
    popup.focus();
    window.setTimeout(() => {
      try {
        popup.print();
      } catch {
        // user can click inline print button
      }
    }, 300);
    return;
  }

  // Fallback for strict popup blockers: hidden print iframe
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(html);
    doc.close();
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
  }
  window.setTimeout(() => {
    document.body.removeChild(iframe);
  }, 3000);
}
