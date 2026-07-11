// VocNix mock — shared behaviour (role switcher, chart defaults, tiny UI helpers)

function goToRole(select) {
  const url = select.value;
  if (url) window.location.href = url;
}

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
