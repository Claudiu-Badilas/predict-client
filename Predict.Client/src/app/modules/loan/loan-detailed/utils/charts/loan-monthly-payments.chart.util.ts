import type * as Highcharts from 'highcharts';
import { NumberFormatPipe } from 'src/app/shared/pipes/number-format.pipe';
import { Colors } from 'src/app/shared/styles/colors';
import { Calculator } from 'src/app/shared/utils/calculator.utils';
import { MathUtil } from 'src/app/shared/utils/math.utils';
import { ObjectUtil } from 'src/app/shared/utils/object.utils';
import type { HistoricalInstalmentPayment } from '../../models/base-loan-rate.model';
import type { SimulatedPaymentChartProjection } from './simulated-payment-projection.utils';

export namespace LoanMonthlyPaymentsChartUtils {
  export function getChart(
    instalments: HistoricalInstalmentPayment[],
    fixedPeriod: boolean,
    simulatedPayments: SimulatedPaymentChartProjection[] = [],
  ): Highcharts.Options | null {
    if (!instalments.length && !simulatedPayments.length) return null;

    const scheduledPayments = instalments.filter((r) => r.instalmentPayment);
    const earlyPayments = instalments.filter((r) => r.earlyPayment);
    const simulatedMonthlyTotals = getSimulatedMonthlyTotals(simulatedPayments);
    const hasSimulatedPayments = simulatedPayments.some(
      (payment) => payment.type !== 'estimate' && payment.amount > 0,
    );
    // When a plan is active, its estimates replace the original unpaid schedule.
    const unpaid = hasSimulatedPayments
      ? []
      : instalments.filter((r) => !r.earlyPayment && !r.instalmentPayment);
    const plottedHistoricalPayments = hasSimulatedPayments
      ? instalments.filter((r) => r.instalmentPayment || r.earlyPayment)
      : instalments;

    const groupInstalmentsByDate = (
      instalments: HistoricalInstalmentPayment[],
    ) =>
      ObjectUtil.groupBy(instalments, (t) =>
        t.paymentDate.toLocaleString('en-US', {
          month: 'short',
          year: 'numeric',
        }),
      );

    const groupedscheduledPaymentsByMonth =
      groupInstalmentsByDate(scheduledPayments);
    const groupedEarlyPaymentsByMonth = groupInstalmentsByDate(earlyPayments);
    const groupedUnpaidByMonth = groupInstalmentsByDate(unpaid);

    const allDates = [
      ...plottedHistoricalPayments.map((r) => r.paymentDate),
      ...simulatedPayments.map((payment) => payment.paymentDate),
    ];

    const categories = fixedPeriod
      ? getMonthsForFixedPeriod(
          allDates,
          5,
          hasSimulatedPayments
            ? simulatedPayments.at(-1)?.paymentDate
            : undefined,
        )
      : getAvailableMonths(allDates);

    const paidMonths = new Set([
      ...Object.keys(groupedscheduledPaymentsByMonth),
      ...Object.keys(groupedEarlyPaymentsByMonth),
    ]);

    const scheduledPaymentsIntrestsData = categories.map((cat) =>
      Calculator.sum(
        groupedscheduledPaymentsByMonth[cat]?.map((i) => i.interestAmount) ||
          [],
      ),
    );

    const scheduledPaymentsinsuranceCostData = categories.map((cat) =>
      Calculator.sum(
        groupedscheduledPaymentsByMonth[cat]?.map((i) => i.insuranceCost) || [],
      ),
    );

    const scheduledPaymentsPrincipalData = categories.map((cat) =>
      Calculator.sum(
        groupedscheduledPaymentsByMonth[cat]?.map((i) => i.principalAmount) ||
          [],
      ),
    );

    const earlyPaymentsData = categories.map((cat) =>
      Calculator.sum(
        groupedEarlyPaymentsByMonth[cat]?.map((i) => i.principalAmount) || [],
      ),
    );

    const unpaidPrincipalData = categories.map((cat) =>
      Calculator.sum(
        groupedUnpaidByMonth[cat]?.map((i) => i.principalAmount) || [],
      ),
    );

    const unpaidInterestData = categories.map((cat) =>
      Calculator.sum(
        groupedUnpaidByMonth[cat]?.map((i) => i.interestAmount) || [],
      ),
    );

    const unpaidInsurenceData = categories.map((cat) =>
      Calculator.sum(
        groupedUnpaidByMonth[cat]?.map((i) => i.insuranceCost) || [],
      ),
    );

    // Calculate total per category
    const totalsPerCategory = categories.map((_, index) => {
      return (
        (scheduledPaymentsPrincipalData[index] || 0) +
        (earlyPaymentsData[index] || 0) +
        (scheduledPaymentsinsuranceCostData[index] || 0) +
        (scheduledPaymentsIntrestsData[index] || 0) +
        (unpaidPrincipalData[index] || 0) +
        (unpaidInsurenceData[index] || 0) +
        (unpaidInterestData[index] || 0)
      );
    });

    const simulatedPlannedInstallmentsData = categories.map(
      (category) => simulatedMonthlyTotals[category]?.plannedInstallment ?? 0,
    );
    const simulatedPlannedPrincipalData = categories.map(
      (category) => simulatedMonthlyTotals[category]?.plannedPrincipal ?? 0,
    );
    const simulatedPlannedInterestData = categories.map(
      (category) => simulatedMonthlyTotals[category]?.plannedInterest ?? 0,
    );
    const simulatedPlannedInsuranceData = categories.map(
      (category) => simulatedMonthlyTotals[category]?.plannedInsurance ?? 0,
    );
    const simulatedExtraPaymentsData = categories.map(
      (category) => simulatedMonthlyTotals[category]?.plannedExtra ?? 0,
    );
    const estimatedPrincipalData = categories.map(
      (category) => simulatedMonthlyTotals[category]?.estimatedPrincipal ?? 0,
    );
    const estimatedInterestData = categories.map(
      (category) => simulatedMonthlyTotals[category]?.estimatedInterest ?? 0,
    );
    const estimatedInsuranceData = categories.map(
      (category) => simulatedMonthlyTotals[category]?.estimatedInsurance ?? 0,
    );
    const simulatedPaymentsData = categories.map(
      (_, index) =>
        simulatedPlannedInstallmentsData[index] +
        simulatedExtraPaymentsData[index] +
        estimatedPrincipalData[index] +
        estimatedInterestData[index] +
        estimatedInsuranceData[index],
    );
    const paymentBackgrounds = categories.flatMap((category, index) => {
      const hasPlannedPayment =
        simulatedPlannedInstallmentsData[index] > 0 ||
        simulatedExtraPaymentsData[index] > 0;
      const color =
        hasSimulatedPayments && hasPlannedPayment
          ? 'rgba(222, 100, 161, 0.14)'
          : paidMonths.has(category)
            ? 'rgba(75, 170, 245, 0.14)'
            : undefined;
      return color ? [{ from: index - 0.5, to: index + 0.5, color }] : [];
    });
    const maxTotalsPerCategory = totalsPerCategory.map((total, index) =>
      Math.max(total, simulatedPaymentsData[index] ?? 0),
    );
    const yAxisMax =
      MathUtil.calculatePercentile(maxTotalsPerCategory, 90) * 1.1;
    const xAxisLabelStep =
      categories.length > 60 ? 3 : categories.length > 36 ? 2 : 1;
    const mobileXAxisLabelStep = Math.max(
      xAxisLabelStep,
      Math.ceil(categories.length / 8),
    );

    return {
      chart: { zooming: { type: 'x' } },
      title: { text: null, align: 'left' },
      xAxis: {
        categories,
        plotBands: paymentBackgrounds,
        labels: {
          enabled: true,
          step: xAxisLabelStep,
          rotation: -45,
          style: { fontSize: '10px' },
        },
      },
      yAxis: {
        title: { text: null },
        max: yAxisMax,
        endOnTick: false,
      },
      plotOptions: {
        series: {
          inactiveOtherPoints: true,
          states: {
            inactive: { opacity: 0.25 },
            hover: { brightness: 0 },
          },
        },
        column: {
          stacking: 'normal',
          borderWidth: 0,
        },
      },
      legend: { enabled: false },
      responsive: {
        rules: [
          {
            condition: { maxWidth: 600 },
            chartOptions: {
              xAxis: {
                labels: {
                  step: mobileXAxisLabelStep,
                  rotation: -45,
                  style: { fontSize: '9px' },
                },
              },
            },
          },
        ],
      },
      tooltip: {
        shared: false,
        useHTML: true,
        formatter: function () {
          let total = 0;
          let simulatedTotal = 0;
          const category = this.category;
          const points = this.series.chart.series
            .filter((series) => series.visible)
            .flatMap((series) => {
              const point = series.points.find((point) => point.x === this.x);
              return point ? [point] : [];
            });

          const lines = points
            .filter((p) => p.y != null && p.y !== 0)
            .map((p) => {
              if (
                p.series.name.startsWith('Simulated ') ||
                p.series.name.startsWith('Estimated ')
              ) {
                simulatedTotal += p.y as number;
              } else {
                total += p.y as number;
              }
              return `
              <span style="color:${p.color}">●</span>
              ${p.series.name}: <b>${NumberFormatPipe.numberFormat(
                p.y as number,
              )}</b> RON
            `;
            });

          return `
            <b>${category}</b><br/>
            ${lines.join('<br/>')}
            <hr style="margin:4px 0"/>
            <b>Current schedule total: ${NumberFormatPipe.numberFormat(total)} RON</b>
            ${
              simulatedTotal > 0
                ? `<br/><b>Simulated total: ${NumberFormatPipe.numberFormat(
                    simulatedTotal,
                  )} RON</b>`
                : ''
            }
          `;
        },
      },
      series: [
        {
          type: 'column',
          stack: 'historical',
          name: 'Scheduled principal',
          color: Colors.GREEN_300,
          data: scheduledPaymentsPrincipalData,
          showInLegend: false,
        },
        {
          type: 'column',
          stack: 'historical',
          name: 'Early repayment',
          color: Colors.GREEN_300,
          data: earlyPaymentsData,
          showInLegend: false,
        },
        {
          type: 'column',
          stack: 'historical',
          name: 'Insurance',
          color: Colors.YELLOW_400,
          data: scheduledPaymentsinsuranceCostData,
          showInLegend: false,
        },
        {
          type: 'column',
          stack: 'historical',
          name: 'Scheduled interest',
          color: Colors.BS_ORANGE,
          data: scheduledPaymentsIntrestsData,
          showInLegend: false,
        },
        {
          type: 'column',
          stack: 'historical',
          name: 'Unpaid principal',
          color: Colors.GREEN_300,
          data: unpaidPrincipalData,
          showInLegend: false,
        },
        {
          type: 'column',
          stack: 'historical',
          name: 'Unpaid insurance',
          color: Colors.YELLOW_400,
          data: unpaidInsurenceData,
          showInLegend: false,
        },
        {
          type: 'column',
          stack: 'historical',
          name: 'Unpaid interest',
          color: Colors.BS_ORANGE,
          data: unpaidInterestData,
          showInLegend: false,
        },
        ...(hasSimulatedPayments
          ? [
              {
                type: 'column' as const,
                stack: 'simulation',
                name: 'Simulated principal',
                color: Colors.GREEN_300,
                data: simulatedPlannedPrincipalData,
                showInLegend: false,
              },
              {
                type: 'column' as const,
                stack: 'simulation',
                name: 'Simulated extra payment',
                color: Colors.GREEN_300,
                data: simulatedExtraPaymentsData,
                showInLegend: false,
              },
              {
                type: 'column' as const,
                stack: 'simulation',
                name: 'Simulated insurance',
                color: Colors.YELLOW_400,
                data: simulatedPlannedInsuranceData,
                showInLegend: false,
              },
              {
                type: 'column' as const,
                stack: 'simulation',
                name: 'Simulated interest',
                color: Colors.BS_ORANGE,
                data: simulatedPlannedInterestData,
                showInLegend: false,
              },
              {
                type: 'column' as const,
                stack: 'simulation',
                name: 'Estimated principal',
                color: Colors.GREEN_300,
                data: estimatedPrincipalData,
                showInLegend: false,
              },
              {
                type: 'column' as const,
                stack: 'simulation',
                name: 'Estimated insurance',
                color: Colors.YELLOW_400,
                data: estimatedInsuranceData,
                showInLegend: false,
              },
              {
                type: 'column' as const,
                stack: 'simulation',
                name: 'Estimated interest',
                color: Colors.BS_ORANGE,
                data: estimatedInterestData,
                showInLegend: false,
              },
            ]
          : []),
      ],
    };
  }

  function getSimulatedMonthlyTotals(
    payments: SimulatedPaymentChartProjection[],
  ): Record<
    string,
    {
      plannedInstallment: number;
      plannedPrincipal: number;
      plannedInterest: number;
      plannedInsurance: number;
      plannedExtra: number;
      estimatedPrincipal: number;
      estimatedInterest: number;
      estimatedInsurance: number;
    }
  > {
    const totals: Record<
      string,
      {
        plannedInstallment: number;
        plannedPrincipal: number;
        plannedInterest: number;
        plannedInsurance: number;
        plannedExtra: number;
        estimatedPrincipal: number;
        estimatedInterest: number;
        estimatedInsurance: number;
      }
    > = {};

    payments.forEach((payment) => {
      const month = payment.paymentDate.toLocaleString('en-US', {
        month: 'short',
        year: 'numeric',
      });
      const monthTotal = (totals[month] ??= {
        plannedInstallment: 0,
        plannedPrincipal: 0,
        plannedInterest: 0,
        plannedInsurance: 0,
        plannedExtra: 0,
        estimatedPrincipal: 0,
        estimatedInterest: 0,
        estimatedInsurance: 0,
      });
      switch (payment.type) {
        case 'planned-installment':
          monthTotal.plannedInstallment += payment.amount;
          monthTotal.plannedPrincipal += payment.principalAmount;
          monthTotal.plannedInterest += payment.interestAmount;
          monthTotal.plannedInsurance += payment.insuranceAmount;
          break;
        case 'planned-extra':
          monthTotal.plannedExtra += payment.amount;
          break;
        case 'estimate':
          monthTotal.estimatedPrincipal += payment.principalAmount;
          monthTotal.estimatedInterest += payment.interestAmount;
          monthTotal.estimatedInsurance += payment.insuranceAmount;
          break;
      }
    });

    return totals;
  }

  function getAvailableMonths(dates: Date[]): string[] {
    if (!dates.length) return [];

    const sortedDates = [...new Set(dates)].sort(
      (d1, d2) => d1.getTime() - d2.getTime(),
    );

    const firstDate = sortedDates[0];
    const lastDate = sortedDates.at(-1);
    const result: string[] = [];

    let current = new Date(Math.min(firstDate.getTime(), lastDate.getTime()));
    const last = new Date(Math.max(firstDate.getTime(), lastDate.getTime()));

    current.setDate(1);
    last.setDate(1);

    while (current <= last) {
      result.push(
        current.toLocaleString('en-US', {
          month: 'short',
          year: 'numeric',
        }),
      );

      current = new Date(current.getFullYear(), current.getMonth() + 1, 1);
    }

    return result;
  }

  function getMonthsForFixedPeriod(
    dates: Date[],
    years: number,
    latestDate?: Date,
  ): string[] {
    if (!dates.length) return [];

    const sortedDates = [...dates].sort(
      (d1, d2) => d1.getTime() - d2.getTime(),
    );

    const firstDate = new Date(sortedDates[0]);
    const result: string[] = [];

    const current = new Date(firstDate.getFullYear(), firstDate.getMonth(), 1);

    const fixedPeriodEnd = new Date(
      firstDate.getFullYear() + years,
      firstDate.getMonth(),
      1,
    );
    const end = latestDate
      ? new Date(
          Math.min(
            fixedPeriodEnd.getTime(),
            new Date(
              latestDate.getFullYear(),
              latestDate.getMonth(),
              1,
            ).getTime(),
          ),
        )
      : fixedPeriodEnd;

    while (current <= end) {
      result.push(
        current.toLocaleString('en-US', {
          month: 'short',
          year: 'numeric',
        }),
      );

      current.setMonth(current.getMonth() + 1);
    }

    return result;
  }
}
