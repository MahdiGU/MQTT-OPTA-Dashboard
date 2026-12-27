/* Physical feedback is independent of relay commands. Missing fields stay unknown. */
(() => {
  const maskBit = (mask, bit, max) => Number.isInteger(mask) && mask >= 0 && mask <= max
    ? (mask >> bit) & 1 : null;
  const api = {
    fan: (p, index) => maskBit(p?.fan_feedback, ['field-io-v2','field-io-v3','field-io-v4'].includes(p?.io_profile) ? index : Math.min(index, 6), 255),
    fanTerminal: (p, index) => (!p?.io_profile || p.io_profile==='field-io-v4' ? [2,7,4,1,7,5,6,3] : ['field-io-v2','field-io-v3'].includes(p.io_profile) ? [2,7,7,5,1,4,6,3] : [1,2,3,4,5,6,7,7])[index],
    fanShared: p => !p?.io_profile || p.io_profile==='field-io-v4' ? 'V2/V5' : ['field-io-v2','field-io-v3'].includes(p.io_profile) ? 'V2/V3' : 'V7/V8',
    pad: (p, index) => maskBit(p?.cooling_pads, index, 3),
    cisternSignal: (p, index) => p?.cistern_input_mode==='low_is_full' && (index<3||['field-io-v3','field-io-v4'].includes(p?.io_profile)) ? maskBit(p?.cistern_feedback,index,p?.io_profile==='field-io-v2'?7:15) : null,
    feedAvailable: p => ['simulation','shared_levels'].includes(p?.feed_chains_mode),
    simulated: p => p?.feed_chains_mode === 'simulation',
    needsFirmwareUpdate: p => {
      const version=String(p?.firmware||'').match(/^(\d+)\.(\d+)\./);
      return !!version&&(Number(version[1])<4||(Number(version[1])===4&&Number(version[2])<2));
    },
  };
  window.OptaFeedback = api;
  I18n.add({
    'Left cooling pad': 'Pad cooling gauche', 'Right cooling pad': 'Pad cooling droit',
    'Expansion I1–I7 · V7/V8 shared': 'Extension I1–I7 · V7/V8 commun',
    'Expansion I8 left · I9 right': 'Extension I8 gauche · I9 droit',
    'Fan running feedback': 'Retour de marche du ventilateur',
    'V7/V8 share expansion I7; their individual states cannot be distinguished.': 'V7/V8 partagent I7 de l’extension ; leurs états individuels ne peuvent pas être distingués.',
    'Independent expansion feedback: left I8, right I9.': 'Retours indépendants de l’extension : gauche I8, droit I9.',
    'Simulation · no physical chain inputs': 'Simulation · aucune entrée physique de chaîne',
    'Feed chains: simulation only': 'Chaînes d’aliment : simulation uniquement',
    'Simulated running': 'Marche simulée', 'Simulated stopped': 'Arrêt simulé',
    'Stopped': 'À l’arrêt', 'Running confirmed': 'Marche confirmée',
  });
})();
