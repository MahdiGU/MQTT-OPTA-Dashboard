(() => {
  I18n.add({
    'Feed chains': 'Chaînes d’aliment',
    'Running feedback': 'Retours de marche',
    'Simulation · no physical chain inputs': 'Simulation · aucune entrée physique de chaîne',
    'Row 1': 'Rangée 1', 'Row 2': 'Rangée 2', 'Row 3': 'Rangée 3', 'Row 4': 'Rangée 4',
    'Level 1': 'Étage 1', 'Level 2': 'Étage 2', 'Level 3': 'Étage 3', 'Level 4': 'Étage 4',
    'Chain running': 'En marche', 'Chain stopped': 'À l’arrêt', 'Chain status unavailable': 'Indisponible',
    'No recent expansion reading': 'Aucune lecture récente de l’extension',
  });

  document.head.insertAdjacentHTML('beforeend', `<style>
    .feed-chain-row{margin:12px 0 0}
    .feed-chain-row h4{margin:0 0 6px;font-size:.78rem}
    .feed-chain-levels{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
    .feed-chain-tile{padding:8px 5px;border:1px solid var(--line);border-radius:10px;text-align:center;background:#f5f7f6}
    .feed-chain-tile strong,.feed-chain-tile small{display:block}
    .feed-chain-tile strong{font-size:.72rem}
    .feed-chain-tile small{color:var(--muted);font-size:.63rem}
    .feed-chain-symbol{display:block;width:54px;max-width:100%;height:25px;margin:0 auto 5px;color:var(--muted)}
    .feed-chain-track{stroke-dasharray:4 3}
    .feed-chain-wheel{transform-box:fill-box;transform-origin:center}
    .feed-chain-state{display:block;margin-top:5px;font-weight:750;font-size:.65rem;color:var(--muted)}
    .feed-chain-state::before{content:'';display:inline-block;width:6px;height:6px;margin-right:4px;border-radius:50%;background:currentColor;vertical-align:1px}
    .feed-chain-tile[data-state="running"]{background:#eaf7ef;border-color:#b9dfc9}
    .feed-chain-tile[data-state="running"] .feed-chain-state{color:#08734f}
    .feed-chain-tile[data-state="running"] .feed-chain-symbol{color:#08734f}
    .feed-chain-tile[data-state="running"] .feed-chain-track{animation:feed-chain-travel .45s linear infinite}
    .feed-chain-tile[data-state="running"] .feed-chain-wheel{animation:feed-chain-turn 1.8s linear infinite}
    .feed-chain-tile[data-state="stopped"] .feed-chain-state{color:#a23040}
    .feed-chain-tile[data-state="stopped"] .feed-chain-symbol{color:#a23040}
    @keyframes feed-chain-travel{to{stroke-dashoffset:-7}}
    @keyframes feed-chain-turn{to{transform:rotate(360deg)}}
    @media(prefers-reduced-motion:reduce){
      .feed-chain-tile[data-state="running"] .feed-chain-track,
      .feed-chain-tile[data-state="running"] .feed-chain-wheel{animation:none}
    }
    .feed-chain-summary{margin:4px 0;color:var(--muted);font-size:.72rem}
  </style>`);

  const symbol = `<svg class="feed-chain-symbol" viewBox="0 0 64 28" aria-hidden="true"
      focusable="false" fill="none" stroke="currentColor" stroke-linecap="round">
    <path class="feed-chain-track" stroke-width="2.5" d="M16 3h32a11 11 0 0 1 0 22H16a11 11 0 0 1 0-22Z"/>
    <g class="feed-chain-wheel" stroke-width="1.6">
      <circle cx="16" cy="14" r="6.5"/><path d="M12 14h8m-4-4v8"/>
    </g>
    <g class="feed-chain-wheel" stroke-width="1.6">
      <circle cx="48" cy="14" r="6.5"/><path d="M44 14h8m-4-4v8"/>
    </g>
  </svg>`;

  const rows = Array.from({ length: 4 }, (_, row) => {
    const levels = Array.from({ length: 4 }, (_, level) => {
      const input = row * 4 + level + 1;
      return `<div class="feed-chain-tile" data-input="${input}" data-sensor="F${input}">
        ${symbol}
        <strong>Level ${level + 1}</strong><small>OPTA I${level + 4} · 4 rangées</small>
        <span class="feed-chain-state">Chain status unavailable</span>
      </div>`;
    }).join('');
    return `<section class="feed-chain-row"><h4>Row ${row + 1}</h4>
      <div class="feed-chain-levels">${levels}</div></section>`;
  }).join('');

  document.querySelector('#siloGrid').closest('.panel').insertAdjacentHTML('afterend', `
    <section class="panel" id="feedChainPanel" aria-labelledby="feedChainTitle">
      <div class="panel-head"><div><div class="eyebrow">Retours partagés</div>
      <h3 id="feedChainTitle">Feed chains</h3></div><span class="hint">OPTA I4–I7 · 4 étages × 4 rangées</span></div>
      <p id="feedChainSummary" class="feed-chain-summary">Simulation · no physical chain inputs</p>
      ${rows}
    </section>`);

  for(let i=0;i<16;i++)NAMES['F'+(i+1)]='R'+(Math.floor(i/4)+1)+' · E'+(i%4+1);
  const summary = document.querySelector('#feedChainSummary');
  const tiles = [...document.querySelectorAll('.feed-chain-tile')];
  tiles.forEach((tile,index)=>{tile.tabIndex=0;tile.setAttribute('role','button');tile.setAttribute('aria-label',NAMES['F'+(index+1)]+' · '+I18n.text('Last 12 hours'));tile.onclick=()=>SensorHistory.open('F'+(index+1));tile.onkeydown=event=>{if(['Enter',' '].includes(event.key)){event.preventDefault();tile.click();}};});
  let latest;
  let expiryTimer;
  const maxAgeMs = 20_000;

  function update() {
    clearTimeout(expiryTimer);
    const mask = latest?.feed_chains;
    const valid = OptaFeedback.feedAvailable(latest) && Number.isInteger(mask) && mask >= 0 && mask <= (latest?.feed_chains_mode === 'shared_levels' ? 65535 : 4095);
    const timestamp = Date.parse(latest?.captured_at ?? latest?.feed_chains_received_at);
    const remaining = maxAgeMs - Math.max(0, Date.now() - timestamp);
    const available = valid && state.cloud && latest.mqtt_status !== 'offline' && remaining > 0;
    summary.textContent = available ? (OptaFeedback.simulated(latest) ? 'Simulation · no physical chain inputs' : 'Chaque étage partage un signal entre les 4 rangées.') : 'Chain status unavailable';
    tiles.forEach((tile, bit) => {
      const oldBit = Math.floor(bit / 4) * 3 + bit % 4;
      const readBit = latest?.feed_chains_mode === 'shared_levels' ? bit : oldBit;
      const known = available && (latest?.feed_chains_mode === 'shared_levels' || bit % 4 < 3);
      const status = known ? ((mask & (1 << readBit)) ? 'running' : 'stopped') : 'unavailable';
      tile.dataset.state = status;
      tile.querySelector('.feed-chain-state').textContent = {
        running: OptaFeedback.simulated(latest) ? 'Simulated running' : 'Chain running', stopped: OptaFeedback.simulated(latest) ? 'Simulated stopped' : 'Chain stopped', unavailable: 'Chain status unavailable',
      }[status];
    });
    if (available) expiryTimer = setTimeout(update, remaining + 1);
  }

  const previous = window.elMajdNativeEvent;
  window.elMajdNativeEvent = (type, data) => {
    previous(type, data);
    if (type === 'telemetry') {
      try { latest = JSON.parse(data); } catch { latest = undefined; }
      update();
    } else if (type === 'device_status' && ['offline', 'Delayed', 'No telemetry'].includes(data)) {
      latest = undefined;
      update();
    } else if (type === 'cloud_connection' || type === 'cloud_error') {
      if (!state.cloud) latest = undefined;
      update();
    }
  };

  document.querySelector('#logoutButton').addEventListener('click', () => {
    latest = undefined;
    update();
  });
})();
