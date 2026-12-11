// Zero-dependency pure JS inline SVG icons (Lucide geometry, ISC License).
import { h } from './reactive.js';

const ICON_DATA = {
  "Activity": [
    [
      "path",
      {
        "d": "M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"
      }
    ]
  ],
  "AlignCenter": [
    [
      "path",
      {
        "d": "M17 12H7"
      }
    ],
    [
      "path",
      {
        "d": "M19 18H5"
      }
    ],
    [
      "path",
      {
        "d": "M21 6H3"
      }
    ]
  ],
  "AlignLeft": [
    [
      "path",
      {
        "d": "M15 12H3"
      }
    ],
    [
      "path",
      {
        "d": "M17 18H3"
      }
    ],
    [
      "path",
      {
        "d": "M21 6H3"
      }
    ]
  ],
  "AlignRight": [
    [
      "path",
      {
        "d": "M21 12H9"
      }
    ],
    [
      "path",
      {
        "d": "M21 18H7"
      }
    ],
    [
      "path",
      {
        "d": "M21 6H3"
      }
    ]
  ],
  "ArrowDown": [
    [
      "path",
      {
        "d": "M12 5v14"
      }
    ],
    [
      "path",
      {
        "d": "m19 12-7 7-7-7"
      }
    ]
  ],
  "ArrowLeftRight": [
    [
      "path",
      {
        "d": "M8 3 4 7l4 4"
      }
    ],
    [
      "path",
      {
        "d": "M4 7h16"
      }
    ],
    [
      "path",
      {
        "d": "m16 21 4-4-4-4"
      }
    ],
    [
      "path",
      {
        "d": "M20 17H4"
      }
    ]
  ],
  "ArrowUp": [
    [
      "path",
      {
        "d": "m5 12 7-7 7 7"
      }
    ],
    [
      "path",
      {
        "d": "M12 19V5"
      }
    ]
  ],
  "Binary": [
    [
      "rect",
      {
        "x": "14",
        "y": "14",
        "width": "4",
        "height": "6",
        "rx": "2"
      }
    ],
    [
      "rect",
      {
        "x": "6",
        "y": "4",
        "width": "4",
        "height": "6",
        "rx": "2"
      }
    ],
    [
      "path",
      {
        "d": "M6 20h4"
      }
    ],
    [
      "path",
      {
        "d": "M14 10h4"
      }
    ],
    [
      "path",
      {
        "d": "M6 14h2v6"
      }
    ],
    [
      "path",
      {
        "d": "M14 4h2v6"
      }
    ]
  ],
  "Camera": [
    [
      "path",
      {
        "d": "M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"
      }
    ],
    [
      "circle",
      {
        "cx": "12",
        "cy": "13",
        "r": "3"
      }
    ]
  ],
  "CameraOff": [
    [
      "line",
      {
        "x1": "2",
        "x2": "22",
        "y1": "2",
        "y2": "22"
      }
    ],
    [
      "path",
      {
        "d": "M7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16"
      }
    ],
    [
      "path",
      {
        "d": "M9.5 4h5L17 7h3a2 2 0 0 1 2 2v7.5"
      }
    ],
    [
      "path",
      {
        "d": "M14.121 15.121A3 3 0 1 1 9.88 10.88"
      }
    ]
  ],
  "Check": [
    [
      "path",
      {
        "d": "M20 6 9 17l-5-5"
      }
    ]
  ],
  "Circle": [
    [
      "circle",
      {
        "cx": "12",
        "cy": "12",
        "r": "10"
      }
    ]
  ],
  "CircleDot": [
    [
      "circle",
      {
        "cx": "12",
        "cy": "12",
        "r": "10"
      }
    ],
    [
      "circle",
      {
        "cx": "12",
        "cy": "12",
        "r": "1"
      }
    ]
  ],
  "Copy": [
    [
      "rect",
      {
        "width": "14",
        "height": "14",
        "x": "8",
        "y": "8",
        "rx": "2",
        "ry": "2"
      }
    ],
    [
      "path",
      {
        "d": "M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"
      }
    ]
  ],
  "Dices": [
    [
      "rect",
      {
        "width": "12",
        "height": "12",
        "x": "2",
        "y": "10",
        "rx": "2",
        "ry": "2"
      }
    ],
    [
      "path",
      {
        "d": "m17.92 14 3.5-3.5a2.24 2.24 0 0 0 0-3l-5-4.92a2.24 2.24 0 0 0-3 0L10 6"
      }
    ],
    [
      "path",
      {
        "d": "M6 18h.01"
      }
    ],
    [
      "path",
      {
        "d": "M10 14h.01"
      }
    ],
    [
      "path",
      {
        "d": "M15 6h.01"
      }
    ],
    [
      "path",
      {
        "d": "M18 9h.01"
      }
    ]
  ],
  "Download": [
    [
      "path",
      {
        "d": "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"
      }
    ],
    [
      "polyline",
      {
        "points": "7 10 12 15 17 10"
      }
    ],
    [
      "line",
      {
        "x1": "12",
        "x2": "12",
        "y1": "15",
        "y2": "3"
      }
    ]
  ],
  "Eraser": [
    [
      "path",
      {
        "d": "m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"
      }
    ],
    [
      "path",
      {
        "d": "M22 21H7"
      }
    ],
    [
      "path",
      {
        "d": "m5 11 9 9"
      }
    ]
  ],
  "Eye": [
    [
      "path",
      {
        "d": "M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"
      }
    ],
    [
      "circle",
      {
        "cx": "12",
        "cy": "12",
        "r": "3"
      }
    ]
  ],
  "EyeOff": [
    [
      "path",
      {
        "d": "M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"
      }
    ],
    [
      "path",
      {
        "d": "M14.084 14.158a3 3 0 0 1-4.242-4.242"
      }
    ],
    [
      "path",
      {
        "d": "M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"
      }
    ],
    [
      "path",
      {
        "d": "m2 2 20 20"
      }
    ]
  ],
  "FileCode2": [
    [
      "path",
      {
        "d": "M4 22h14a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v4"
      }
    ],
    [
      "path",
      {
        "d": "M14 2v4a2 2 0 0 0 2 2h4"
      }
    ],
    [
      "path",
      {
        "d": "m5 12-3 3 3 3"
      }
    ],
    [
      "path",
      {
        "d": "m9 18 3-3-3-3"
      }
    ]
  ],
  "FileJson": [
    [
      "path",
      {
        "d": "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"
      }
    ],
    [
      "path",
      {
        "d": "M14 2v4a2 2 0 0 0 2 2h4"
      }
    ],
    [
      "path",
      {
        "d": "M10 12a1 1 0 0 0-1 1v1a1 1 0 0 1-1 1 1 1 0 0 1 1 1v1a1 1 0 0 0 1 1"
      }
    ],
    [
      "path",
      {
        "d": "M14 18a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1 1 1 0 0 1-1-1v-1a1 1 0 0 0-1-1"
      }
    ]
  ],
  "FlipVertical2": [
    [
      "path",
      {
        "d": "m17 3-5 5-5-5h10"
      }
    ],
    [
      "path",
      {
        "d": "m17 21-5-5-5 5h10"
      }
    ],
    [
      "path",
      {
        "d": "M4 12H2"
      }
    ],
    [
      "path",
      {
        "d": "M10 12H8"
      }
    ],
    [
      "path",
      {
        "d": "M16 12h-2"
      }
    ],
    [
      "path",
      {
        "d": "M22 12h-2"
      }
    ]
  ],
  "FolderOpen": [
    [
      "path",
      {
        "d": "m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"
      }
    ]
  ],
  "Frame": [
    [
      "line",
      {
        "x1": "22",
        "x2": "2",
        "y1": "6",
        "y2": "6"
      }
    ],
    [
      "line",
      {
        "x1": "22",
        "x2": "2",
        "y1": "18",
        "y2": "18"
      }
    ],
    [
      "line",
      {
        "x1": "6",
        "x2": "6",
        "y1": "2",
        "y2": "22"
      }
    ],
    [
      "line",
      {
        "x1": "18",
        "x2": "18",
        "y1": "2",
        "y2": "22"
      }
    ]
  ],
  "Glasses": [
    [
      "circle",
      {
        "cx": "6",
        "cy": "15",
        "r": "4"
      }
    ],
    [
      "circle",
      {
        "cx": "18",
        "cy": "15",
        "r": "4"
      }
    ],
    [
      "path",
      {
        "d": "M14 15a2 2 0 0 0-2-2 2 2 0 0 0-2 2"
      }
    ],
    [
      "path",
      {
        "d": "M2.5 13 5 7c.7-1.3 1.4-2 3-2"
      }
    ],
    [
      "path",
      {
        "d": "M21.5 13 19 7c-.7-1.3-1.5-2-3-2"
      }
    ]
  ],
  "Grid3X3": [
    [
      "rect",
      {
        "width": "18",
        "height": "18",
        "x": "3",
        "y": "3",
        "rx": "2"
      }
    ],
    [
      "path",
      {
        "d": "M3 9h18"
      }
    ],
    [
      "path",
      {
        "d": "M3 15h18"
      }
    ],
    [
      "path",
      {
        "d": "M9 3v18"
      }
    ],
    [
      "path",
      {
        "d": "M15 3v18"
      }
    ]
  ],
  "Image": [
    [
      "rect",
      {
        "width": "18",
        "height": "18",
        "x": "3",
        "y": "3",
        "rx": "2",
        "ry": "2"
      }
    ],
    [
      "circle",
      {
        "cx": "9",
        "cy": "9",
        "r": "2"
      }
    ],
    [
      "path",
      {
        "d": "m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"
      }
    ]
  ],
  "ImagePlus": [
    [
      "path",
      {
        "d": "M16 5h6"
      }
    ],
    [
      "path",
      {
        "d": "M19 2v6"
      }
    ],
    [
      "path",
      {
        "d": "M21 11.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7.5"
      }
    ],
    [
      "path",
      {
        "d": "m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"
      }
    ],
    [
      "circle",
      {
        "cx": "9",
        "cy": "9",
        "r": "2"
      }
    ]
  ],
  "Info": [
    [
      "circle",
      {
        "cx": "12",
        "cy": "12",
        "r": "10"
      }
    ],
    [
      "path",
      {
        "d": "M12 16v-4"
      }
    ],
    [
      "path",
      {
        "d": "M12 8h.01"
      }
    ]
  ],
  "Layers": [
    [
      "path",
      {
        "d": "M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"
      }
    ],
    [
      "path",
      {
        "d": "M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"
      }
    ],
    [
      "path",
      {
        "d": "M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"
      }
    ]
  ],
  "LayoutGrid": [
    [
      "rect",
      {
        "width": "7",
        "height": "7",
        "x": "3",
        "y": "3",
        "rx": "1"
      }
    ],
    [
      "rect",
      {
        "width": "7",
        "height": "7",
        "x": "14",
        "y": "3",
        "rx": "1"
      }
    ],
    [
      "rect",
      {
        "width": "7",
        "height": "7",
        "x": "14",
        "y": "14",
        "rx": "1"
      }
    ],
    [
      "rect",
      {
        "width": "7",
        "height": "7",
        "x": "3",
        "y": "14",
        "rx": "1"
      }
    ]
  ],
  "Loader2": [
    [
      "path",
      {
        "d": "M21 12a9 9 0 1 1-6.219-8.56"
      }
    ]
  ],
  "Lock": [
    [
      "rect",
      {
        "width": "18",
        "height": "11",
        "x": "3",
        "y": "11",
        "rx": "2",
        "ry": "2"
      }
    ],
    [
      "path",
      {
        "d": "M7 11V7a5 5 0 0 1 10 0v4"
      }
    ]
  ],
  "Maximize2": [
    [
      "polyline",
      {
        "points": "15 3 21 3 21 9"
      }
    ],
    [
      "polyline",
      {
        "points": "9 21 3 21 3 15"
      }
    ],
    [
      "line",
      {
        "x1": "21",
        "x2": "14",
        "y1": "3",
        "y2": "10"
      }
    ],
    [
      "line",
      {
        "x1": "3",
        "x2": "10",
        "y1": "21",
        "y2": "14"
      }
    ]
  ],
  "Monitor": [
    [
      "rect",
      {
        "width": "20",
        "height": "14",
        "x": "2",
        "y": "3",
        "rx": "2"
      }
    ],
    [
      "line",
      {
        "x1": "8",
        "x2": "16",
        "y1": "21",
        "y2": "21"
      }
    ],
    [
      "line",
      {
        "x1": "12",
        "x2": "12",
        "y1": "17",
        "y2": "21"
      }
    ]
  ],
  "MousePointer2": [
    [
      "path",
      {
        "d": "M4.037 4.688a.495.495 0 0 1 .651-.651l16 6.5a.5.5 0 0 1-.063.947l-6.124 1.58a2 2 0 0 0-1.438 1.435l-1.579 6.126a.5.5 0 0 1-.947.063z"
      }
    ]
  ],
  "Palette": [
    [
      "circle",
      {
        "cx": "13.5",
        "cy": "6.5",
        "r": ".5",
        "fill": "currentColor"
      }
    ],
    [
      "circle",
      {
        "cx": "17.5",
        "cy": "10.5",
        "r": ".5",
        "fill": "currentColor"
      }
    ],
    [
      "circle",
      {
        "cx": "8.5",
        "cy": "7.5",
        "r": ".5",
        "fill": "currentColor"
      }
    ],
    [
      "circle",
      {
        "cx": "6.5",
        "cy": "12.5",
        "r": ".5",
        "fill": "currentColor"
      }
    ],
    [
      "path",
      {
        "d": "M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"
      }
    ]
  ],
  "PenTool": [
    [
      "path",
      {
        "d": "M15.707 21.293a1 1 0 0 1-1.414 0l-1.586-1.586a1 1 0 0 1 0-1.414l5.586-5.586a1 1 0 0 1 1.414 0l1.586 1.586a1 1 0 0 1 0 1.414z"
      }
    ],
    [
      "path",
      {
        "d": "m18 13-1.375-6.874a1 1 0 0 0-.746-.776L3.235 2.028a1 1 0 0 0-1.207 1.207L5.35 15.879a1 1 0 0 0 .776.746L13 18"
      }
    ],
    [
      "path",
      {
        "d": "m2.3 2.3 7.286 7.286"
      }
    ],
    [
      "circle",
      {
        "cx": "11",
        "cy": "11",
        "r": "2"
      }
    ]
  ],
  "Plus": [
    [
      "path",
      {
        "d": "M5 12h14"
      }
    ],
    [
      "path",
      {
        "d": "M12 5v14"
      }
    ]
  ],
  "Printer": [
    [
      "path",
      {
        "d": "M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"
      }
    ],
    [
      "path",
      {
        "d": "M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"
      }
    ],
    [
      "rect",
      {
        "x": "6",
        "y": "14",
        "width": "12",
        "height": "8",
        "rx": "1"
      }
    ]
  ],
  "Redo2": [
    [
      "path",
      {
        "d": "m15 14 5-5-5-5"
      }
    ],
    [
      "path",
      {
        "d": "M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13"
      }
    ]
  ],
  "Repeat": [
    [
      "path",
      {
        "d": "m17 2 4 4-4 4"
      }
    ],
    [
      "path",
      {
        "d": "M3 11v-1a4 4 0 0 1 4-4h14"
      }
    ],
    [
      "path",
      {
        "d": "m7 22-4-4 4-4"
      }
    ],
    [
      "path",
      {
        "d": "M21 13v1a4 4 0 0 1-4 4H3"
      }
    ]
  ],
  "RotateCcw": [
    [
      "path",
      {
        "d": "M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"
      }
    ],
    [
      "path",
      {
        "d": "M3 3v5h5"
      }
    ]
  ],
  "Save": [
    [
      "path",
      {
        "d": "M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"
      }
    ],
    [
      "path",
      {
        "d": "M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7"
      }
    ],
    [
      "path",
      {
        "d": "M7 3v4a1 1 0 0 0 1 1h7"
      }
    ]
  ],
  "Scan": [
    [
      "path",
      {
        "d": "M3 7V5a2 2 0 0 1 2-2h2"
      }
    ],
    [
      "path",
      {
        "d": "M17 3h2a2 2 0 0 1 2 2v2"
      }
    ],
    [
      "path",
      {
        "d": "M21 17v2a2 2 0 0 1-2 2h-2"
      }
    ],
    [
      "path",
      {
        "d": "M7 21H5a2 2 0 0 1-2-2v-2"
      }
    ]
  ],
  "ScanEye": [
    [
      "path",
      {
        "d": "M3 7V5a2 2 0 0 1 2-2h2"
      }
    ],
    [
      "path",
      {
        "d": "M17 3h2a2 2 0 0 1 2 2v2"
      }
    ],
    [
      "path",
      {
        "d": "M21 17v2a2 2 0 0 1-2 2h-2"
      }
    ],
    [
      "path",
      {
        "d": "M7 21H5a2 2 0 0 1-2-2v-2"
      }
    ],
    [
      "circle",
      {
        "cx": "12",
        "cy": "12",
        "r": "1"
      }
    ],
    [
      "path",
      {
        "d": "M18.944 12.33a1 1 0 0 0 0-.66 7.5 7.5 0 0 0-13.888 0 1 1 0 0 0 0 .66 7.5 7.5 0 0 0 13.888 0"
      }
    ]
  ],
  "Scissors": [
    [
      "circle",
      {
        "cx": "6",
        "cy": "6",
        "r": "3"
      }
    ],
    [
      "path",
      {
        "d": "M8.12 8.12 12 12"
      }
    ],
    [
      "path",
      {
        "d": "M20 4 8.12 15.88"
      }
    ],
    [
      "circle",
      {
        "cx": "6",
        "cy": "18",
        "r": "3"
      }
    ],
    [
      "path",
      {
        "d": "M14.8 14.8 20 20"
      }
    ]
  ],
  "Shapes": [
    [
      "path",
      {
        "d": "M8.3 10a.7.7 0 0 1-.626-1.079L11.4 3a.7.7 0 0 1 1.198-.043L16.3 8.9a.7.7 0 0 1-.572 1.1Z"
      }
    ],
    [
      "rect",
      {
        "x": "3",
        "y": "14",
        "width": "7",
        "height": "7",
        "rx": "1"
      }
    ],
    [
      "circle",
      {
        "cx": "17.5",
        "cy": "17.5",
        "r": "3.5"
      }
    ]
  ],
  "ShieldCheck": [
    [
      "path",
      {
        "d": "M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"
      }
    ],
    [
      "path",
      {
        "d": "m9 12 2 2 4-4"
      }
    ]
  ],
  "Sliders": [
    [
      "line",
      {
        "x1": "4",
        "x2": "4",
        "y1": "21",
        "y2": "14"
      }
    ],
    [
      "line",
      {
        "x1": "4",
        "x2": "4",
        "y1": "10",
        "y2": "3"
      }
    ],
    [
      "line",
      {
        "x1": "12",
        "x2": "12",
        "y1": "21",
        "y2": "12"
      }
    ],
    [
      "line",
      {
        "x1": "12",
        "x2": "12",
        "y1": "8",
        "y2": "3"
      }
    ],
    [
      "line",
      {
        "x1": "20",
        "x2": "20",
        "y1": "21",
        "y2": "16"
      }
    ],
    [
      "line",
      {
        "x1": "20",
        "x2": "20",
        "y1": "12",
        "y2": "3"
      }
    ],
    [
      "line",
      {
        "x1": "2",
        "x2": "6",
        "y1": "14",
        "y2": "14"
      }
    ],
    [
      "line",
      {
        "x1": "10",
        "x2": "14",
        "y1": "8",
        "y2": "8"
      }
    ],
    [
      "line",
      {
        "x1": "18",
        "x2": "22",
        "y1": "16",
        "y2": "16"
      }
    ]
  ],
  "Sparkles": [
    [
      "path",
      {
        "d": "M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"
      }
    ],
    [
      "path",
      {
        "d": "M20 3v4"
      }
    ],
    [
      "path",
      {
        "d": "M22 5h-4"
      }
    ],
    [
      "path",
      {
        "d": "M4 17v2"
      }
    ],
    [
      "path",
      {
        "d": "M5 18H3"
      }
    ]
  ],
  "SplitSquareHorizontal": [
    [
      "path",
      {
        "d": "M8 19H5c-1 0-2-1-2-2V7c0-1 1-2 2-2h3"
      }
    ],
    [
      "path",
      {
        "d": "M16 5h3c1 0 2 1 2 2v10c0 1-1 2-2 2h-3"
      }
    ],
    [
      "line",
      {
        "x1": "12",
        "x2": "12",
        "y1": "4",
        "y2": "20"
      }
    ]
  ],
  "Square": [
    [
      "rect",
      {
        "width": "18",
        "height": "18",
        "x": "3",
        "y": "3",
        "rx": "2"
      }
    ]
  ],
  "Stamp": [
    [
      "path",
      {
        "d": "M5 22h14"
      }
    ],
    [
      "path",
      {
        "d": "M19.27 13.73A2.5 2.5 0 0 0 17.5 13h-11A2.5 2.5 0 0 0 4 15.5V17a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-1.5c0-.66-.26-1.3-.73-1.77Z"
      }
    ],
    [
      "path",
      {
        "d": "M14 13V8.5C14 7 15 7 15 5a3 3 0 0 0-3-3c-1.66 0-3 1-3 3s1 2 1 3.5V13"
      }
    ]
  ],
  "SunMedium": [
    [
      "circle",
      {
        "cx": "12",
        "cy": "12",
        "r": "4"
      }
    ],
    [
      "path",
      {
        "d": "M12 3v1"
      }
    ],
    [
      "path",
      {
        "d": "M12 20v1"
      }
    ],
    [
      "path",
      {
        "d": "M3 12h1"
      }
    ],
    [
      "path",
      {
        "d": "M20 12h1"
      }
    ],
    [
      "path",
      {
        "d": "m18.364 5.636-.707.707"
      }
    ],
    [
      "path",
      {
        "d": "m6.343 17.657-.707.707"
      }
    ],
    [
      "path",
      {
        "d": "m5.636 5.636.707.707"
      }
    ],
    [
      "path",
      {
        "d": "m17.657 17.657.707.707"
      }
    ]
  ],
  "TextQuote": [
    [
      "path",
      {
        "d": "M17 6H3"
      }
    ],
    [
      "path",
      {
        "d": "M21 12H8"
      }
    ],
    [
      "path",
      {
        "d": "M21 18H8"
      }
    ],
    [
      "path",
      {
        "d": "M3 12v6"
      }
    ]
  ],
  "Trash2": [
    [
      "path",
      {
        "d": "M3 6h18"
      }
    ],
    [
      "path",
      {
        "d": "M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"
      }
    ],
    [
      "path",
      {
        "d": "M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"
      }
    ],
    [
      "line",
      {
        "x1": "10",
        "x2": "10",
        "y1": "11",
        "y2": "17"
      }
    ],
    [
      "line",
      {
        "x1": "14",
        "x2": "14",
        "y1": "11",
        "y2": "17"
      }
    ]
  ],
  "Type": [
    [
      "polyline",
      {
        "points": "4 7 4 4 20 4 20 7"
      }
    ],
    [
      "line",
      {
        "x1": "9",
        "x2": "15",
        "y1": "20",
        "y2": "20"
      }
    ],
    [
      "line",
      {
        "x1": "12",
        "x2": "12",
        "y1": "4",
        "y2": "20"
      }
    ]
  ],
  "Undo2": [
    [
      "path",
      {
        "d": "M9 14 4 9l5-5"
      }
    ],
    [
      "path",
      {
        "d": "M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11"
      }
    ]
  ],
  "Unlock": [
    [
      "rect",
      {
        "width": "18",
        "height": "11",
        "x": "3",
        "y": "11",
        "rx": "2",
        "ry": "2"
      }
    ],
    [
      "path",
      {
        "d": "M7 11V7a5 5 0 0 1 9.9-1"
      }
    ]
  ],
  "Upload": [
    [
      "path",
      {
        "d": "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"
      }
    ],
    [
      "polyline",
      {
        "points": "17 8 12 3 7 8"
      }
    ],
    [
      "line",
      {
        "x1": "12",
        "x2": "12",
        "y1": "3",
        "y2": "15"
      }
    ]
  ],
  "Wand2": [
    [
      "path",
      {
        "d": "m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72"
      }
    ],
    [
      "path",
      {
        "d": "m14 7 3 3"
      }
    ],
    [
      "path",
      {
        "d": "M5 6v4"
      }
    ],
    [
      "path",
      {
        "d": "M19 14v4"
      }
    ],
    [
      "path",
      {
        "d": "M10 2v2"
      }
    ],
    [
      "path",
      {
        "d": "M7 8H3"
      }
    ],
    [
      "path",
      {
        "d": "M21 16h-4"
      }
    ],
    [
      "path",
      {
        "d": "M11 3H9"
      }
    ]
  ],
  "Waves": [
    [
      "path",
      {
        "d": "M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"
      }
    ],
    [
      "path",
      {
        "d": "M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"
      }
    ],
    [
      "path",
      {
        "d": "M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"
      }
    ]
  ],
  "X": [
    [
      "path",
      {
        "d": "M18 6 6 18"
      }
    ],
    [
      "path",
      {
        "d": "m6 6 12 12"
      }
    ]
  ]
};

function makeIcon(name) {
  const nodes = ICON_DATA[name];
  return function Icon({ size = 16, strokeWidth = 2, className = '', style, ...rest } = {}) {
    return h(
      'svg',
      {
        xmlns: 'http://www.w3.org/2000/svg',
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        className: className ? `shrink-0 ${className}` : 'shrink-0',
        style,
        'aria-hidden': 'true',
        ...rest,
      },
      ...nodes.map(([tag, attrs]) => h(tag, attrs))
    );
  };
}

export const Activity = makeIcon("Activity");
export const AlignCenter = makeIcon("AlignCenter");
export const AlignLeft = makeIcon("AlignLeft");
export const AlignRight = makeIcon("AlignRight");
export const ArrowDown = makeIcon("ArrowDown");
export const ArrowLeftRight = makeIcon("ArrowLeftRight");
export const ArrowUp = makeIcon("ArrowUp");
export const Binary = makeIcon("Binary");
export const Camera = makeIcon("Camera");
export const CameraOff = makeIcon("CameraOff");
export const Check = makeIcon("Check");
export const Circle = makeIcon("Circle");
export const CircleDot = makeIcon("CircleDot");
export const Copy = makeIcon("Copy");
export const Dices = makeIcon("Dices");
export const Download = makeIcon("Download");
export const Eraser = makeIcon("Eraser");
export const Eye = makeIcon("Eye");
export const EyeOff = makeIcon("EyeOff");
export const FileCode2 = makeIcon("FileCode2");
export const FileJson = makeIcon("FileJson");
export const FlipVertical2 = makeIcon("FlipVertical2");
export const FolderOpen = makeIcon("FolderOpen");
export const Frame = makeIcon("Frame");
export const Glasses = makeIcon("Glasses");
export const Grid3X3 = makeIcon("Grid3X3");
export const Image = makeIcon("Image");
export const ImagePlus = makeIcon("ImagePlus");
export const Info = makeIcon("Info");
export const Layers = makeIcon("Layers");
export const LayoutGrid = makeIcon("LayoutGrid");
export const Loader2 = makeIcon("Loader2");
export const Lock = makeIcon("Lock");
export const Maximize2 = makeIcon("Maximize2");
export const Monitor = makeIcon("Monitor");
export const MousePointer2 = makeIcon("MousePointer2");
export const Palette = makeIcon("Palette");
export const PenTool = makeIcon("PenTool");
export const Plus = makeIcon("Plus");
export const Printer = makeIcon("Printer");
export const Redo2 = makeIcon("Redo2");
export const Repeat = makeIcon("Repeat");
export const RotateCcw = makeIcon("RotateCcw");
export const Save = makeIcon("Save");
export const Scan = makeIcon("Scan");
export const ScanEye = makeIcon("ScanEye");
export const Scissors = makeIcon("Scissors");
export const Shapes = makeIcon("Shapes");
export const ShieldCheck = makeIcon("ShieldCheck");
export const Sliders = makeIcon("Sliders");
export const Sparkles = makeIcon("Sparkles");
export const SplitSquareHorizontal = makeIcon("SplitSquareHorizontal");
export const Square = makeIcon("Square");
export const Stamp = makeIcon("Stamp");
export const SunMedium = makeIcon("SunMedium");
export const TextQuote = makeIcon("TextQuote");
export const Trash2 = makeIcon("Trash2");
export const Type = makeIcon("Type");
export const Undo2 = makeIcon("Undo2");
export const Unlock = makeIcon("Unlock");
export const Upload = makeIcon("Upload");
export const Wand2 = makeIcon("Wand2");
export const Waves = makeIcon("Waves");
export const X = makeIcon("X");
