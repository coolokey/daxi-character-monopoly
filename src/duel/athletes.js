// Articulated vector poses preserving each hero's hair, palette, eyewear, and ribbon without unrelated handheld props.
function head(hero) {
  const hair = hero.hair || '#533827';
  const light = hero.highlight || hair;
  const style = hero.style || '';
  const hasPonytail = /pony|cascade|curly/.test(style);
  const hasDoubleBun = style === 'doublebun';
  const hasTopknot = style === 'topknot';
  const isSpiky = /spiky/.test(style);

  return `<g class="athlete-head">
    ${hasPonytail ? `<path d="M13 28Q-34 10 -15 76Q-2 54 20 52" fill="${hair}" stroke="#263449" stroke-width="3.2"/>
      <path d="M9 28Q-18 22 -8 49" fill="none" stroke="${light}" stroke-width="4" stroke-linecap="round"/>
      <path d="M12 24Q21 20 22 33L10 35Z" fill="${hero.color}" stroke="#263449" stroke-width="2.5"/>` : ''}
    ${hasDoubleBun ? `<circle cx="14" cy="14" r="14" fill="${hair}" stroke="#263449" stroke-width="3"/><circle cx="52" cy="12" r="13" fill="${hair}" stroke="#263449" stroke-width="3"/>` : ''}
    ${style==='cascade'?`<path d="M57 14Q96 0 91 70Q65 58 57 14" fill="${hair}" stroke="#263449" stroke-width="3"/><circle cx="64" cy="21" r="6" fill="${hero.accent}"/>`:''}
    ${hero.accessory==='sprout'?'<path d="M32 7Q1 -9 9 -12Q30 -15 32 7Q38 -14 56 -8Q53 6 32 7" fill="#70c569" stroke="#245443" stroke-width="2"/>':''}
    ${hero.accessory==='telescope'?'<path d="M22 5L27 14L38 15L30 23L31 33L22 27L12 32L14 21L7 14L17 14Z" fill="#ffe28a"/>':''}
    ${hero.accessory==='magnifier'?`<path d="M1 31Q1 -7 43 1L76 21L64 28Z" fill="${hero.color}" stroke="#263449" stroke-width="3"/>`:''}
    ${hasTopknot ? `<ellipse cx="32" cy="-2" rx="13" ry="11" fill="${hair}" stroke="#263449" stroke-width="3"/>` : ''}
    <ellipse cx="36" cy="33" rx="31" ry="31" fill="${hair}" stroke="#263449" stroke-width="3"/>
    <path d="M9 36Q7 76 39 78Q69 72 66 35" fill="#ffdab5" stroke="#995b42" stroke-width="2.2"/>
    <path d="M5 42Q-2 3 35 1Q76 0 68 45L52 21L44 37L32 23L20 40L15 29Z" fill="${hair}" stroke="#263449" stroke-width="2.2"/>
    ${isSpiky ? `<path d="M18 11L27 -4L38 11L51 -2L56 15" fill="${hair}" stroke="#263449" stroke-width="2.6" stroke-linejoin="round"/>` : ''}
    <path d="M14 21Q31 6 50 14" stroke="${light}" stroke-width="5.5" fill="none" stroke-linecap="round"/>
    <ellipse cx="30" cy="49" rx="5.2" ry="7.8" fill="#fff"/><ellipse cx="31" cy="49.5" rx="4.2" ry="6.6" fill="${hero.eyes || '#403337'}"/>
    <ellipse cx="53" cy="46" rx="5.2" ry="7.8" fill="#fff"/><ellipse cx="53.5" cy="46.5" rx="4.2" ry="6.6" fill="${hero.eyes || '#403337'}"/>
    <circle cx="32" cy="46.5" r="2" fill="#fff"/><circle cx="54" cy="43.5" r="2" fill="#fff"/>
    <path d="M23 36L36 41M47 36L59 31" stroke="#263449" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M32 63Q44 65 52 59Q53 67 42 68Q33 68 32 63Z" fill="#fff" stroke="#813d39" stroke-width="2"/>
    ${hero.accessory === 'glasses' || hero.accessory === 'goggles' ? '<path d="M20 42H39V55H20ZM44 39H63V52H44ZM39 46H44" stroke="#273d52" fill="rgba(210,245,255,0.28)" stroke-width="3"/>' : ''}
    ${hero.accessory === 'visor' ? '<path d="M19 37Q41 31 65 39L61 48Q41 44 21 46Z" fill="#182c45" stroke="#1f587c" stroke-width="2.5"/>' : ''}
  </g>`;
}

export function tugAthlete(hero) {
  const jersey = hero.color || '#f47935';
  const trim = hero.accent || '#fff4df';
  return `<svg class="tug-athlete-svg" viewBox="0 -16 220 236" aria-hidden="true">
    <ellipse cx="102" cy="209" rx="82" ry="8" fill="#17352255"/>
    <g class="athlete-stance">
      <path d="M79 148L50 174L31 199L58 202L89 182L107 159M103 153L133 175L152 201L181 201L152 160L123 137" stroke="#2f3b57" stroke-width="18" fill="none" stroke-linejoin="round" stroke-linecap="round"/>
      <path d="M27 196L60 196L70 211L20 211Z M147 197L178 196L195 210L145 212Z" fill="#fff" stroke="${jersey}" stroke-width="5" stroke-linejoin="round"/>
      <path d="M52 84L82 77L125 129L112 162L73 155L47 116Z" fill="${jersey}" stroke="#203348" stroke-width="4" stroke-linejoin="round"/>
      <path d="M68 91L95 127L83 145L60 112Z" fill="${trim}" opacity="0.9"/>
      <path d="M62 104Q98 117 158 116M81 88Q117 100 168 112" fill="none" stroke="#9b5f44" stroke-width="17" stroke-linecap="round"/>
      <path d="M62 102Q98 115 158 114M81 86Q117 98 168 110" fill="none" stroke="#ffdab5" stroke-width="12" stroke-linecap="round"/>
      <rect x="132" y="102" width="12" height="17" rx="4" fill="${jersey}" stroke="#203348" stroke-width="2.8"/>
      <g transform="translate(22 5) rotate(-14 36 60)">${head(hero)}</g>
      <g class="athlete-grip">
        <path d="M148 118L182 114" stroke="#ad793d" stroke-width="9" stroke-linecap="round"/>
        <rect x="148" y="102" width="17" height="22" rx="7" fill="#ffd8b4" stroke="#203348" stroke-width="3.2"/>
        <rect x="163" y="100" width="17" height="22" rx="7" fill="#ffd8b4" stroke="#203348" stroke-width="3.2"/>
        <path d="M154 106V120M169 104V118" stroke="#c8825a" stroke-width="2.2" stroke-linecap="round"/>
      </g>
    </g>
  </svg>`;
}

export function cockpitTank(hero) {
  return `<svg viewBox="0 0 240 170" aria-hidden="true"><ellipse cx="120" cy="160" rx="105" ry="8" fill="#061c3655"/><g class="tank-running-gear"><rect x="19" y="116" width="199" height="42" rx="22" fill="#162f46" stroke="#0c2032" stroke-width="5"/>${[43, 78, 113, 148, 183].map(x => `<circle cx="${x}" cy="137" r="13" fill="#adc9c5" stroke="#314d60" stroke-width="6"/>`).join('')}</g><path d="M34 116L50 92H186L212 117Z" fill="${hero.color}" stroke="#fff1bc" stroke-width="4"/><ellipse cx="121" cy="64" rx="37" ry="13" fill="#193747" stroke="#ffe4a3" stroke-width="4"/><g class="tank-seated-pilot" transform="translate(100 7) scale(.56)">${head(hero)}<path d="M9 82Q35 69 62 81L69 117H6Z" fill="${hero.color}" stroke="#2e485b" stroke-width="4"/><path d="M10 90L22 110L37 101M60 89L47 109L39 102" fill="none" stroke="#ffdab5" stroke-width="10" stroke-linecap="round"/><path d="M34 114V94" stroke="#263e46" stroke-width="6"/><circle cx="34" cy="93" r="7" fill="#e66c39"/></g><path d="M79 92V70Q120 59 161 72V94" fill="${hero.color}" stroke="#ffecb8" stroke-width="4"/><path class="tank-barrel" d="M151 75L223 46L230 62L158 92Z" fill="#fff0ad" stroke="#183b5d" stroke-width="5"/><path d="M57 105H178" stroke="#fff8" stroke-width="6"/><path d="M94 78L132 75" stroke="#fff9" stroke-width="5"/><circle cx="65" cy="110" r="6" fill="#fffcc9"/></svg>`;
}
