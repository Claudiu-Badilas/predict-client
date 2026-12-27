import { color, SeriesOptionsType } from 'highcharts';
import { NumberFormatPipe } from 'src/app/shared/pipes/number-format.pipe';
import { Colors } from 'src/app/shared/styles/colors';
import { Calculator } from 'src/app/shared/utils/calculator.utils';
import { MathUtil } from 'src/app/shared/utils/math.utils';
import type { LoanSimulatorInstalment } from '../../../loan-simulator/models/loan-simulator.model';
import { HistoricalInstalmentPayment } from '../../models/base-loan-rate.model';

export namespace InterestProgressChartBarUtils {
  export function getChart(
    rates: HistoricalInstalmentPayment[],
    compareToRates: HistoricalInstalmentPayment[],
    simulatedPayments: LoanSimulatorInstalment[] = [],
    includeSimulation = simulatedPayments.length > 0,
  ): Highcharts.Options | null {
    if (!rates.length) return null;

    const paidRates = rates.filter(
      (r) => r.instalmentPayment || r.earlyPayment,
    );
    const unpaidRates = rates.filter(
      (r) => !r.instalmentPayment && !r.earlyPayment,
    );

    const paidPrincipal = Calculator.sum(
      paidRates.map((r) => r.principalAmount),
    );
    const unpaidPrincipal = Calculator.sum(
      unpaidRates.map((r) => r.principalAmount),
    );

    const paidInterestRates = rates.filter((r) => r.instalmentPayment);
    const paidInterest = Calculator.sum(
      paidInterestRates.map((r) => r.interestAmount),
    );

    const paidInsurance = Calculator.sum(
      paidInterestRates.map((r) => r.insuranceCost),
    );

    const savedInterestRates = rates.filter((r) => r.earlyPayment);
    const savedInterest = Calculator.sum(
      savedInterestRates.map((r) => r.interestAmount),
    );

    const unpaidInterest = Calculator.sum(
      unpaidRates.map((r) => r.interestAmount),
    );

    const selectedSimulationPayments = simulatedPayments.filter(
      (payment) => payment.instalmentPayment || payment.earlyPayment,
    );
    const simulatedInstalmentPayments = selectedSimulationPayments.filter(
      (payment) => payment.instalmentPayment,
    );
    const simulatedEarlyPayments = selectedSimulationPayments.filter(
      (payment) => payment.earlyPayment,
    );
    const simulatedPrincipal =
      Calculator.sum(
        selectedSimulationPayments.map(
          (payment) => payment.principalAmount ?? 0,
        ),
      ) ?? 0;
    const simulatedInstalmentInterest =
      Calculator.sum(
        simulatedInstalmentPayments.map(
          (payment) => payment.interestAmount ?? 0,
        ),
      ) ?? 0;
    const simulatedEarlyInterest =
      Calculator.sum(
        simulatedEarlyPayments.map((payment) => payment.interestAmount ?? 0),
      ) ?? 0;
    const simulatedInsurance =
      Calculator.sum(
        simulatedInstalmentPayments.map(
          (payment) => payment.insuranceCost ?? 0,
        ),
      ) ?? 0;
    const hasSimulationData = selectedSimulationPayments.length > 0;

    const comparePaidRates =
      compareToRates?.filter((r) => r.instalmentPayment || r.earlyPayment) ||
      [];
    const compareUnpaidRates =
      compareToRates?.filter((r) => !r.instalmentPayment && !r.earlyPayment) ||
      [];

    const comparePaidPrincipal = Calculator.sum(
      comparePaidRates.map((r) => r.principalAmount),
    );
    const compareUnpaidPrincipal = Calculator.sum(
      compareUnpaidRates.map((r) => r.principalAmount),
    );

    const comparePaidInterestRates =
      compareToRates?.filter((r) => r.instalmentPayment) || [];
    const comparePaidInterest = Calculator.sum(
      comparePaidInterestRates.map((r) => r.interestAmount),
    );

    const comparePaidInsurance = Calculator.sum(
      comparePaidInterestRates.map((r) => r.insuranceCost),
    );

    const compareSavedInterestRates =
      compareToRates?.filter((r) => r.earlyPayment) || [];
    const compareSavedInterest = Calculator.sum(
      compareSavedInterestRates.map((r) => r.interestAmount),
    );

    const compareUnpaidInterest = Calculator.sum(
      compareUnpaidRates.map((r) => r.interestAmount),
    );

    const isMobile = window.innerWidth < 768;

    const categories = [
      {
        id: 'paidPrincipal',
        label: !isMobile ? 'Principal Platit' : 'PP',
        color: Colors.TEAL_400,
      },
      {
        id: 'unpaidPrincipal',
        label: !isMobile ? 'Principal Neplatit' : 'PN',
        color: Colors.BS_DANGER,
      },
      {
        id: 'paidInterest',
        label: !isMobile ? 'Dobanda Platita' : 'DP',
        color: Colors.BLUE_400,
      },
      {
        id: 'paidInsurance',
        label: !isMobile ? 'Asig. Platita' : 'Asig.',
        color: Colors.YELLOW_400,
      },
      {
        id: 'savedInterest',
        label: !isMobile ? 'Economii' : 'E',
        color: Colors.GREEN_400,
      },
      {
        id: 'unpaidInterest',
        label: !isMobile ? 'Dobanda Neplatita' : 'DN',
        color: Colors.BS_ORANGE,
      },
    ];

    const valuesMap = {
      paidPrincipal,
      unpaidPrincipal,
      paidInterest,
      paidInsurance,
      savedInterest,
      unpaidInterest,
    };

    const compareValuesMap = {
      paidPrincipal: comparePaidPrincipal,
      unpaidPrincipal: compareUnpaidPrincipal,
      paidInterest: comparePaidInterest,
      paidInsurance: comparePaidInsurance,
      savedInterest: compareSavedInterest,
      unpaidInterest: compareUnpaidInterest,
    };

    const simulatedValuesMap = {
      paidPrincipal: (paidPrincipal ?? 0) + simulatedPrincipal,
      unpaidPrincipal: Math.max(0, (unpaidPrincipal ?? 0) - simulatedPrincipal),
      paidInterest: (paidInterest ?? 0) + simulatedInstalmentInterest,
      paidInsurance: (paidInsurance ?? 0) + simulatedInsurance,
      savedInterest: (savedInterest ?? 0) + simulatedEarlyInterest,
      unpaidInterest: Math.max(
        0,
        (unpaidInterest ?? 0) -
          simulatedInstalmentInterest -
          simulatedEarlyInterest,
      ),
    };

    const hasCompareData =
      !includeSimulation && compareToRates && compareToRates.length > 0;
    const mainData = categories
      .map((cat) => ({
        ...cat,
        value: valuesMap[cat.id as keyof typeof valuesMap] || 0,
        simulatedValue:
          simulatedValuesMap[cat.id as keyof typeof simulatedValuesMap],
        compareValue: hasCompareData
          ? compareValuesMap[cat.id as keyof typeof compareValuesMap] || 0
          : undefined,
      }))
      .sort((a, b) => b.value - a.value);

    const barChartData = mainData.map((d) => ({
      name: d.label,
      nameShort: d.label,
      y: MathUtil.round(d.value),
      amount: MathUtil.round(d.value),
      amountCompact: NumberFormatPipe.numberFormat(d.value),
      color: d.color,
      compareAmount:
        d.compareValue !== undefined
          ? MathUtil.round(d.compareValue)
          : undefined,
      compareAmountCompact:
        d.compareValue !== undefined
          ? NumberFormatPipe.numberFormat(d.compareValue)
          : undefined,
      simulatedAmount: MathUtil.round(d.simulatedValue),
      simulatedAmountCompact: NumberFormatPipe.numberFormat(d.simulatedValue),
    }));

    // Keep each category's hue while giving projected bars a lighter fill.
    const projectedColor = (categoryColor: string) =>
      color(categoryColor).brighten(0.3).get();

    const simulationData = barChartData.map((d) => ({
      ...d,
      y: d.simulatedAmount,
      color: projectedColor(d.color),
      amount: d.simulatedAmount,
      amountCompact: d.simulatedAmountCompact,
    }));

    const compareData = barChartData.map((d) => ({
      ...d,
      y: d.compareAmount || 0,
      color: projectedColor(d.color),
      amountCompact:
        d.compareAmount !== undefined && d.compareAmount > 0
          ? NumberFormatPipe.numberFormat(d.compareAmount)
          : '0',
    }));

    const allValues = [
      ...barChartData.map((d) => d.y),
      ...(hasCompareData ? compareData.map((d) => d.y) : []),
      ...(includeSimulation && hasSimulationData
        ? simulationData.map((d) => d.y)
        : []),
    ];
    const maxY = Math.max(...allValues, 1);

    return {
      chart: {
        type: 'bar',
        spacing: isMobile ? [12, 12, 12, 8] : [20, 24, 20, 16],
        height: Math.max(
          isMobile ? 340 : 250,
          barChartData.length * (isMobile ? 48 : 30) + (isMobile ? 80 : 60),
        ),
      },
      title: { text: null, align: 'left' },
      legend: { enabled: false },
      tooltip: { enabled: false },
      xAxis: {
        type: 'category',
        categories: barChartData.map((d) => d.name),
        title: { text: null },
        labels: {
          style: {
            fontSize: isMobile ? '8px' : '9px',
            fontWeight: 'normal',
          },
        },
      },
      yAxis: {
        title: { text: null },
        labels: {
          enabled: true,
          formatter: function (this: any) {
            return NumberFormatPipe.numberFormat(this.value);
          },
          style: { fontSize: '7px' },
        },
        min: 0,
        max: maxY * 1.2,
        gridLineWidth: 0.5,
      },
      plotOptions: {
        series: {
          enableMouseTracking: false,
          states: {
            hover: { enabled: false },
            inactive: { opacity: 1 },
          },
        },
        bar: {
          borderRadius: 3,
          groupPadding: isMobile ? 0.08 : 0,
          pointPadding: isMobile ? 0.02 : 0,
          dataLabels: {
            enabled: true,
            format: '{point.amountCompact}',
            style: {
              fontSize: isMobile ? '8px' : '10px',
              fontWeight: 'bold',
              color: 'var(--theme-text-primary)',
              textOutline: 'none',
            },
            position: 'right',
            overflow: 'allow',
            crop: false,
          },
        },
      },
      series: [
        ...(includeSimulation
          ? [
              {
                type: 'bar',
                name: 'Simulare',
                data: simulationData.map((d) => ({
                  ...d,
                  y: hasSimulationData ? d.y : 0,
                  color: d.color,
                  amount: hasSimulationData ? d.y : 0,
                  amountCompact: hasSimulationData ? d.amountCompact : '0',
                })),
                colorByPoint: true,
                colors: simulationData.map((d) => d.color),
                pointWidth: 8,
                grouping: true,
                zIndex: 1,
                borderWidth: 0,
                showInLegend: false,
                dataLabels: {
                  enabled: true,
                  format: '{point.amountCompact}',
                },
              } as SeriesOptionsType,
            ]
          : []),
        {
          type: 'bar',
          name: 'Principal',
          data: barChartData.map((d) => ({ ...d, color: d.color })),
          colorByPoint: true,
          colors: barChartData.map((d) => d.color),
          showInLegend: false,
          pointWidth: 14,
          grouping: true,
          zIndex: 2,
          borderWidth: 0,
          dataLabels: { enabled: true, format: '{point.amountCompact}' },
        } as SeriesOptionsType,
        ...(!includeSimulation && hasCompareData
          ? [
              {
                type: 'bar',
                name: 'Comparatie',
                data: compareData.map((d) => ({
                  ...d,
                  y: d.y,
                  color: d.color,
                  amount: d.y,
                  amountCompact: NumberFormatPipe.numberFormat(d.y),
                })),
                colorByPoint: true,
                colors: compareData.map((d) => d.color),
                pointWidth: 8,
                grouping: true,
                zIndex: 1,
                borderWidth: 0,
                showInLegend: false,
                dataLabels: { enabled: true, format: '{point.amountCompact}' },
              } as SeriesOptionsType,
            ]
          : []),
      ],
    };
  }
}
