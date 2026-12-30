import L from 'leaflet';

export default L.divIcon({
  className: 'pin',
  iconSize: [40, 48],
  iconAnchor: [20, 48],
  tooltipAnchor: [0, -44],
  html: `<svg width="40" height="48" viewBox="0 0 40 48">
    <path d="M20 47C8 33 2 27 2 19a18 18 0 0 1 36 0c0 8-6 14-18 28z" fill="#0b4a3b" stroke="#c9a24a" stroke-width="2"/>
    <path d="M11 29V20c0-4 6-5 9-11 3 6 9 7 9 11v9h-6v-4a3 3 0 0 0-6 0v4z" fill="#fff"/>
  </svg>`,
});
