/** SVG path data for every icon. Static trusted strings, not user input. */
export const ICONS = {
 search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
 back:'<path d="M15 5l-7 7 7 7"/>',
 close:'<path d="M6 6l12 12M18 6L6 18"/>',
 layers:'<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>',
 locate:'<circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
 dir:'<path d="M12 2.5l9.5 9.5-9.5 9.5L2.5 12z" fill="currentColor" stroke="none"/><path d="M9 15.5v-3.5h6M13 9.5l2.5 2.5-2.5 2.5" stroke="var(--brand)"/>',
 moto:'<circle cx="5.5" cy="16.5" r="3"/><circle cx="18.5" cy="16.5" r="3"/><path d="M5.5 16.5l4-6h5l4 6M14.5 10.5L13 6h3"/>',
 car:'<path d="M4 16v-4l2-5h12l2 5v4z"/><circle cx="7.5" cy="16.5" r="1.5"/><circle cx="16.5" cy="16.5" r="1.5"/>',
 tuk:'<path d="M4 15V7h9l4 5h3v3z"/><circle cx="6.5" cy="16.5" r="1.8"/><circle cx="17" cy="16.5" r="1.8"/>',
 walk:'<circle cx="13" cy="4.5" r="1.8"/><path d="M10 21l2-7 3 3v4M8 12l3-4 3 1 2 3M12 14l-1-6"/>',
 swap:'<path d="M7 4v16M7 4L4 7M7 4l3 3M17 20V4M17 20l-3-3M17 20l3-3"/>',
 star:'<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
 share:'<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/>',
 nav:'<path d="M12 2l7 19-7-4-7 4z" fill="currentColor"/>',
 shelter:'<path d="M3 11l9-7 9 7M5 10v10h14V10"/>',
 fuel:'<path d="M5 21V5a2 2 0 012-2h6a2 2 0 012 2v16M4 21h12M7 8h6M15 9h2a2 2 0 012 2v6a1.5 1.5 0 003 0V8l-3-3"/>',
 market:'<path d="M4 9h16l-1-5H5zM5 9v11h14V9M9 20v-6h6v6"/>',
 mall:'<path d="M6 7h12l1 14H5zM9 7a3 3 0 016 0"/>',
 drop:'<path d="M12 3s6 7 6 11a6 6 0 01-12 0c0-4 6-11 6-11z"/>',
 pin:'<path d="M12 21s7-6 7-12a7 7 0 00-14 0c0 6 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>',
 cloud:'<path d="M7 18a4 4 0 01-.5-8 6 6 0 0111.5 2 3 3 0 01-.5 6z"/><path d="M8 21l1-2M12 21l1-2M16 21l1-2"/>',
 cube:'<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5"/>',
 up:'<path d="M12 20V5M6 10l6-6 6 6"/>',
 right:'<path d="M6 20v-8a4 4 0 014-4h8M14 4l4 4-4 4"/>',
 left:'<path d="M18 20v-8a4 4 0 00-4-4H6M10 4L6 8l4 4"/>',
 slleft:'<path d="M15 20v-7L8 6M8 12V6h6"/>',
 flag:'<path d="M5 21V4M5 4h12l-2 4 2 4H5"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 bell:'<path d="M6 16V11a6 6 0 0112 0v5l2 2H4zM10 21h4"/>',
 home:'<path d="M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z"/>',
 download:'<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
 moon:'<path d="M20.5 14.3A8.5 8.5 0 019.7 3.5a8.5 8.5 0 1010.8 10.8z"/>',
} as const;

export type IconName = keyof typeof ICONS;

/** An icon as an SVG string, for DOM markers that are built outside React. */
export const iconSvg = (name: IconName, extra = ''): string =>
  `<svg class="i" viewBox="0 0 24 24" ${extra} aria-hidden="true">${ICONS[name]}</svg>`;

/** The compass needle; rotated by the map controller through #cmpS. */
export const COMPASS_SVG =
  '<svg class="i" viewBox="0 0 24 24" id="cmpS" style="stroke:none;width:26px;height:26px"><path d="M12 2.5l3.6 9.5H8.4z" fill="#EA4335"/><path d="M12 21.5L8.4 12h7.2z" fill="currentColor" opacity=".45"/></svg>';
