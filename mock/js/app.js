// VocNix mock — shared behaviour (role switcher, chart defaults, tiny UI helpers)

function goToRole(select) {
  const url = select.value;
  if (url) window.location.href = url;
}

// ---------------------------------------------------------------------
// Color theme switcher — REVIEW-ONLY tool for comparing palettes while
// the design is being finalized. Not part of the intended product UI.
// Selection is remembered (localStorage) so it persists as you click
// through pages. Remove this whole block once a color is finalized.
// ---------------------------------------------------------------------
const VOCNIX_THEMES = {
  purple: {
    label: 'Purple (default)',
    primary: '#7C3AED', p600: '#6D28D9', p700: '#5B21B6',
    p300: '#C4B5FD', p100: '#EDE9FE', p50: '#F5F3FF',
    grad: 'linear-gradient(135deg, #8B5CF6 0%, #6366F1 100%)',
    gradSoft: 'linear-gradient(135deg, #A78BFA 0%, #818CF8 100%)',
    tint1: 'rgba(139, 92, 246, 0.08)', tint2: 'rgba(99, 102, 241, 0.07)'
  },
  indigo: {
    label: 'Indigo',
    primary: '#4F46E5', p600: '#4338CA', p700: '#3730A3',
    p300: '#A5B4FC', p100: '#E0E7FF', p50: '#EEF2FF',
    grad: 'linear-gradient(135deg, #6366F1 0%, #4F46E5 100%)',
    gradSoft: 'linear-gradient(135deg, #818CF8 0%, #6366F1 100%)',
    tint1: 'rgba(99, 102, 241, 0.09)', tint2: 'rgba(79, 70, 229, 0.07)'
  },
  violet: {
    label: 'Violet',
    primary: '#9333EA', p600: '#7E22CE', p700: '#6B21A8',
    p300: '#D8B4FE', p100: '#F3E8FF', p50: '#FAF5FF',
    grad: 'linear-gradient(135deg, #C084FC 0%, #9333EA 100%)',
    gradSoft: 'linear-gradient(135deg, #D8B4FE 0%, #C084FC 100%)',
    tint1: 'rgba(147, 51, 234, 0.08)', tint2: 'rgba(192, 132, 252, 0.08)'
  },
  blue: {
    label: 'Blue',
    primary: '#2563EB', p600: '#1D4ED8', p700: '#1E40AF',
    p300: '#93C5FD', p100: '#DBEAFE', p50: '#EFF6FF',
    grad: 'linear-gradient(135deg, #3B82F6 0%, #2563EB 100%)',
    gradSoft: 'linear-gradient(135deg, #60A5FA 0%, #3B82F6 100%)',
    tint1: 'rgba(37, 99, 235, 0.08)', tint2: 'rgba(59, 130, 246, 0.07)'
  },
  teal: {
    label: 'Teal',
    primary: '#0D9488', p600: '#0F766E', p700: '#115E59',
    p300: '#5EEAD4', p100: '#CCFBF1', p50: '#F0FDFA',
    grad: 'linear-gradient(135deg, #14B8A6 0%, #0D9488 100%)',
    gradSoft: 'linear-gradient(135deg, #5EEAD4 0%, #14B8A6 100%)',
    tint1: 'rgba(13, 148, 136, 0.08)', tint2: 'rgba(20, 184, 166, 0.07)'
  },
  rose: {
    label: 'Rose',
    primary: '#DB2777', p600: '#BE185D', p700: '#9D174D',
    p300: '#F9A8D4', p100: '#FCE7F3', p50: '#FDF2F8',
    grad: 'linear-gradient(135deg, #EC4899 0%, #DB2777 100%)',
    gradSoft: 'linear-gradient(135deg, #F9A8D4 0%, #EC4899 100%)',
    tint1: 'rgba(219, 39, 119, 0.07)', tint2: 'rgba(236, 72, 153, 0.07)'
  },
  amber: {
    label: 'Amber',
    primary: '#F59E0B', p600: '#D97706', p700: '#B45309',
    p300: '#FCD34D', p100: '#FEF3C7', p50: '#FFFBEB',
    grad: 'linear-gradient(135deg, #FBBF24 0%, #F59E0B 100%)',
    gradSoft: 'linear-gradient(135deg, #FCD34D 0%, #FBBF24 100%)',
    tint1: 'rgba(245, 158, 11, 0.08)', tint2: 'rgba(251, 191, 36, 0.07)'
  },
  orange: {
    label: 'Orange',
    primary: '#EA580C', p600: '#C2410C', p700: '#9A3412',
    p300: '#FDBA74', p100: '#FFEDD5', p50: '#FFF7ED',
    grad: 'linear-gradient(135deg, #FB923C 0%, #EA580C 100%)',
    gradSoft: 'linear-gradient(135deg, #FDBA74 0%, #FB923C 100%)',
    tint1: 'rgba(234, 88, 12, 0.08)', tint2: 'rgba(251, 146, 60, 0.07)'
  },
  emerald: {
    label: 'Emerald',
    primary: '#059669', p600: '#047857', p700: '#065F46',
    p300: '#6EE7B7', p100: '#D1FAE5', p50: '#ECFDF5',
    grad: 'linear-gradient(135deg, #34D399 0%, #059669 100%)',
    gradSoft: 'linear-gradient(135deg, #6EE7B7 0%, #34D399 100%)',
    tint1: 'rgba(5, 150, 105, 0.08)', tint2: 'rgba(52, 211, 153, 0.07)'
  },
  green: {
    label: 'Green',
    primary: '#16A34A', p600: '#15803D', p700: '#166534',
    p300: '#86EFAC', p100: '#DCFCE7', p50: '#F0FDF4',
    grad: 'linear-gradient(135deg, #4ADE80 0%, #16A34A 100%)',
    gradSoft: 'linear-gradient(135deg, #86EFAC 0%, #4ADE80 100%)',
    tint1: 'rgba(22, 163, 74, 0.08)', tint2: 'rgba(74, 222, 128, 0.07)'
  },
  cyan: {
    label: 'Cyan',
    primary: '#0891B2', p600: '#0E7490', p700: '#155E75',
    p300: '#67E8F9', p100: '#CFFAFE', p50: '#ECFEFF',
    grad: 'linear-gradient(135deg, #22D3EE 0%, #0891B2 100%)',
    gradSoft: 'linear-gradient(135deg, #67E8F9 0%, #22D3EE 100%)',
    tint1: 'rgba(8, 145, 178, 0.08)', tint2: 'rgba(34, 211, 238, 0.07)'
  },
  sky: {
    label: 'Sky',
    primary: '#0284C7', p600: '#0369A1', p700: '#075985',
    p300: '#7DD3FC', p100: '#E0F2FE', p50: '#F0F9FF',
    grad: 'linear-gradient(135deg, #38BDF8 0%, #0284C7 100%)',
    gradSoft: 'linear-gradient(135deg, #7DD3FC 0%, #38BDF8 100%)',
    tint1: 'rgba(2, 132, 199, 0.08)', tint2: 'rgba(56, 189, 248, 0.07)'
  },
  fuchsia: {
    label: 'Fuchsia',
    primary: '#C026D3', p600: '#A21CAF', p700: '#86198F',
    p300: '#F0ABFC', p100: '#FAE8FF', p50: '#FDF4FF',
    grad: 'linear-gradient(135deg, #E879F9 0%, #C026D3 100%)',
    gradSoft: 'linear-gradient(135deg, #F0ABFC 0%, #E879F9 100%)',
    tint1: 'rgba(192, 38, 211, 0.08)', tint2: 'rgba(232, 121, 249, 0.07)'
  },
  crimson: {
    label: 'Crimson',
    primary: '#DC2626', p600: '#B91C1C', p700: '#991B1B',
    p300: '#FCA5A5', p100: '#FEE2E2', p50: '#FEF2F2',
    grad: 'linear-gradient(135deg, #F87171 0%, #DC2626 100%)',
    gradSoft: 'linear-gradient(135deg, #FCA5A5 0%, #F87171 100%)',
    tint1: 'rgba(220, 38, 38, 0.08)', tint2: 'rgba(248, 113, 113, 0.07)'
  },
  slate: {
    label: 'Slate',
    primary: '#475569', p600: '#334155', p700: '#1E293B',
    p300: '#CBD5E1', p100: '#F1F5F9', p50: '#F8FAFC',
    grad: 'linear-gradient(135deg, #64748B 0%, #475569 100%)',
    gradSoft: 'linear-gradient(135deg, #94A3B8 0%, #64748B 100%)',
    tint1: 'rgba(71, 85, 105, 0.08)', tint2: 'rgba(100, 116, 139, 0.06)'
  },
  lime: {
    label: 'Lime',
    primary: '#65A30D', p600: '#4D7C0F', p700: '#3F6212',
    p300: '#BEF264', p100: '#ECFCCB', p50: '#F7FEE7',
    grad: 'linear-gradient(135deg, #A3E635 0%, #65A30D 100%)',
    gradSoft: 'linear-gradient(135deg, #BEF264 0%, #A3E635 100%)',
    tint1: 'rgba(101, 163, 13, 0.08)', tint2: 'rgba(163, 230, 53, 0.07)'
  }
};

function applyTheme(name) {
  const t = VOCNIX_THEMES[name] || VOCNIX_THEMES.sky;
  const root = document.documentElement.style;
  root.setProperty('--primary', t.primary);
  root.setProperty('--primary-600', t.p600);
  root.setProperty('--primary-700', t.p700);
  root.setProperty('--primary-300', t.p300);
  root.setProperty('--primary-100', t.p100);
  root.setProperty('--primary-50', t.p50);
  root.setProperty('--grad', t.grad);
  root.setProperty('--grad-soft', t.gradSoft);
  root.setProperty('--bg-tint-1', t.tint1);
  root.setProperty('--bg-tint-2', t.tint2);
  try { localStorage.setItem('vocnix-mock-theme', name); } catch (e) {}
  document.querySelectorAll('.theme-swatch').forEach(function (el) {
    el.classList.toggle('active', el.dataset.theme === name);
  });
}

function initVocnixTheme() {
  let saved = 'sky';
  try { saved = localStorage.getItem('vocnix-mock-theme') || 'sky'; } catch (e) {}
  applyTheme(saved);
}

document.addEventListener('DOMContentLoaded', initVocnixTheme);

// Chart.js default styling to match the purple theme (only runs if Chart is loaded on the page)
if (window.Chart) {
  Chart.defaults.font.family = "'Inter', sans-serif";
  Chart.defaults.color = '#756F8A';
  Chart.defaults.borderColor = '#E9E4FB';
}

function initLineChart(ctx, labels, data) {
  return new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        data,
        borderColor: '#7C3AED',
        borderWidth: 2.5,
        pointRadius: 0,
        pointHoverRadius: 4,
        tension: 0.4,
        fill: true,
        backgroundColor: (context) => {
          const g = context.chart.ctx.createLinearGradient(0, 0, 0, 220);
          g.addColorStop(0, 'rgba(124,58,237,0.22)');
          g.addColorStop(1, 'rgba(124,58,237,0.01)');
          return g;
        }
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { display: false }, ticks: { font: { size: 11 } } },
        y: { grid: { color: '#F0ECFF' }, ticks: { font: { size: 11 } } }
      }
    }
  });
}

function initDoughnut(ctx, labels, data) {
  return new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{
        data,
        backgroundColor: ['#7C3AED', '#A78BFA', '#6366F1', '#38BDF8', '#F472B6', '#FBBF24'],
        borderWidth: 3,
        borderColor: '#FFFFFF'
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '70%',
      plugins: { legend: { display: false } }
    }
  });
}
