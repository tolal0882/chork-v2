export const en = {search:'Search Phnom Penh',whereTo:'Where to?',chooseDestination:'Choose a destination',chips:['Shelters','Petrol','Markets','Flood alerts'],
  rainSoon:'Heavy rain in 18 min',rainNow:(t: number)=>`Raining · forecast for +${t*15} min`,rainSub:'Storm cell moving east from Sen Sok',
  leave:'Leave',now:'Now',alerts:'Flood alerts near you',shelters:'Covered shelters nearby',
  dir:'Directions',start:'Start',save:'Save',saved:'Saved',share:'Share',copied:'Name copied',alertMe:'Alert me',alertOn:'Alert on',
  yourLoc:'Your location',best:'Best route · Plov Chrok',avoids:(n: number)=>n?`Avoids ${n} flooded street${n==1?'':'s'}`:'Stays on high ground',fastest:'Fastest',fastSub:(n: number)=>n?`Crosses ${n} flood zone${n==1?'':'s'}`:'No flooding expected',altRoute:'Alternative · Balanced',altSub:'Alternate corridor',calculating:'Predicting 3 optimal routes…',
  min:'min',water:'Max water',safe:'Dry',watch:'Watch',avoid:'Flooded',recents:'Recent',results:'Results',none:'No places match',
  layers:'Map layers',lFlood:'Flood risk',lFloodSub:'Live water depth + storm forecast',lRadar:'Rain radar',lPlaces:'Landmarks',lShelters:'Shelters',l3d:'3D buildings',lTraffic:'Predicted traffic',lTrafficShort:'Traffic',lTrafficSub:'Road demand + storm forecast',recenter:'Re-center',north:'Reset north and 3D tilt',exit:'Exit',arr:'arrival',then:'Then',collapse:'Collapse panel',expand:'Expand panel',
  themeToLight:'Switch to light mode',themeToDark:'Switch to dark mode',mapTheme:'Map theme',mapStyle:'Map style',styleMonsoon:'Monsoon',styleOsm:'OSM',styleOsmFull:'OpenStreetMap',liquidGlass:'Liquid glass',glassOn:'On',glassOff:'Off',
  open:'Open 24h',type:{M:'Mall · covered parking',P:'Petrol station · canopy',K:'Market · covered arcade',p:'Place',s:'Flood hotspot'},
  forecast:'Water depth forecast (cm)',nearRisk:'Nearby streets',demo:'Demo · simulated forecasts and places',install:'Install Chrok on this phone',
  arrived:'You have arrived',modes:['Motorbike','Car','Tuk-tuk','Walk'],away:'from you',home:'Home · Toul Kork',
  steps:['Head north on St. 289','Turn right onto Russian Blvd','Keep left past Phsar Thmei','Turn right onto Norodom Blvd','Arrive at'],m:'m',km:'km',
  rerouted:'Flooding ahead · staying on dry route',storm:'Storm forecast',stormNow:'Raining now · flooding still rising',mapUnavailable:'Map unavailable',profile:'Profile',demoSession:'Demo session',demoAccess:'Demo access',logout:'Log out'};

export type Copy = typeof en;
