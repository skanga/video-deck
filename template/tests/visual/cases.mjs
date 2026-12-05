// Fixed frames deliberately catch timing drift as well as layout changes.
export const cases = [
  {name:'cover',composition:'Example',frame:0},
  {name:'chart',composition:'Example-numbers',frame:170},
  {name:'handoff-before',composition:'Example',frame:339},
  {name:'handoff-start',composition:'Example',frame:340},
  {name:'handoff-middle',composition:'Example',frame:355},
  {name:'handoff-end',composition:'Example',frame:370},
  {name:'handoff-lift',composition:'Gallery',frame:415},
  // Tighter budgets for redactions: these must not vanish during the zoom.
  {name:'redaction-start',composition:'Gallery-screenshot',frame:0,maxDifferentRatio:0.0001},
  {name:'redaction-zoom',composition:'Gallery-screenshot',frame:65,maxDifferentRatio:0.0001},
  {name:'redaction-end',composition:'Gallery-screenshot',frame:110,maxDifferentRatio:0.0001},
];
