export interface ScatterMarker {
  symbol: string;
  path: string;
  points?: [number, number][];
  custom?: boolean;
}

function polygon(
  symbol: string,
  points: [number, number][],
  custom = false,
): ScatterMarker {
  return {
    symbol,
    points,
    custom,
    path: `${points.map(([x, y], index) => `${index ? 'L' : 'M'} ${x} ${y}`).join(' ')} Z`,
  };
}

function regularPolygon(sides: number, innerRadius = 1): [number, number][] {
  const count = innerRadius === 1 ? sides : sides * 2;
  return Array.from({ length: count }, (_, index) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / count;
    const radius = index % 2 && innerRadius !== 1 ? 5 * innerRadius : 5;
    return [
      Math.round((5 + radius * Math.cos(angle)) * 100) / 100,
      Math.round((5 + radius * Math.sin(angle)) * 100) / 100,
    ];
  });
}

export const SCATTER_MARKERS: ScatterMarker[] = [
  { symbol: 'circle', path: 'M 5 0 A 5 5 0 1 1 5 10 A 5 5 0 1 1 5 0 Z' },
  polygon('square', [
    [0, 0],
    [10, 0],
    [10, 10],
    [0, 10],
  ]),
  polygon('diamond', [
    [5, 0],
    [10, 5],
    [5, 10],
    [0, 5],
  ]),
  polygon('triangle', [
    [5, 0],
    [10, 10],
    [0, 10],
  ]),
  polygon('triangle-down', [
    [0, 0],
    [10, 0],
    [5, 10],
  ]),
  polygon('scatter-hexagon', regularPolygon(6), true),
  polygon('scatter-pentagon', regularPolygon(5), true),
  polygon('scatter-star', regularPolygon(5, 0.45), true),
  polygon('scatter-octagon', regularPolygon(8), true),
  polygon(
    'scatter-cross',
    [
      [3, 0],
      [7, 0],
      [7, 3],
      [10, 3],
      [10, 7],
      [7, 7],
      [7, 10],
      [3, 10],
      [3, 7],
      [0, 7],
      [0, 3],
      [3, 3],
    ],
    true,
  ),
  polygon(
    'scatter-x',
    [
      [2, 0],
      [5, 3],
      [8, 0],
      [10, 2],
      [7, 5],
      [10, 8],
      [8, 10],
      [5, 7],
      [2, 10],
      [0, 8],
      [3, 5],
      [0, 2],
    ],
    true,
  ),
];
