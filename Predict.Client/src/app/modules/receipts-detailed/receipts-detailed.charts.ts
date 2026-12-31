import type Highcharts from 'highcharts';
import { NumberFormatPipe } from '../../shared/pipes/number-format.pipe';

export interface ReceiptBreakdown {
  name: string;
  amount: number;
  count: number;
}

export function productChartOptions(
  products: ReceiptBreakdown[],
): Highcharts.Options {
  const top = products.slice(0, 10);
  return {
    chart: {
      type: 'bar',
      height: Math.max(220, top.length * 38 + 55),
      animation: false,
      spacing: [12, 16, 8, 4],
    },
    title: { text: '' },
    legend: { enabled: false },
    tooltip: { enabled: false },
    xAxis: { categories: top.map((item) => item.name), title: { text: null } },
    yAxis: { min: 0, title: { text: null } },
    series: [
      {
        type: 'bar',
        name: 'Product spend',
        color: '#238a83',
        data: top.map((item) => item.amount),
        dataLabels: {
          enabled: true,
          formatter: function () {
            return NumberFormatPipe.numberFormat(this.y, '—');
          },
        },
      },
    ],
  };
}
