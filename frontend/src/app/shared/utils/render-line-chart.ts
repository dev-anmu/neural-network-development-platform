import embed from 'vega-embed';
import {XY} from '../../core/interfaces/interfaces';
import {
  DEFAULT_PLOT_HEIGHT,
  getResponsivePlotWidth,
  plotSeriesColors,
} from './chart-theme';

export interface LineChartRenderOptions {
  xLabel: string;
  yLabel: string;
  width?: number;
  seriesColors?: string[];
}

/** Line chart without in-plot legend (custom legend is shown in the card header). */
export async function renderLineChart(
  container: HTMLElement,
  values: XY[][],
  series: string[],
  options: LineChartRenderOptions,
): Promise<void> {
  if (values.length === 0 || series.length === 0 || values[0].length === 0) {
    return;
  }

  const seriesColors = options.seriesColors ?? plotSeriesColors(values.length);
  const numValues = values[0].length;

  const vlChartValues: Record<string, number | string>[] = [];
  for (let valueIdx = 0; valueIdx < numValues; valueIdx++) {
    const row: Record<string, number | string> = {
      x: values[0][valueIdx]?.x ?? valueIdx,
    };
    series.forEach((seriesName, seriesIdx) => {
      row[seriesName] = values[seriesIdx][valueIdx].y;
      row[`${seriesName}-name`] = seriesName;
    });
    vlChartValues.push(row);
  }

  const lineLayers = series.map((seriesName) => ({
    mark: {type: 'line' as const, clip: true},
    encoding: {
      y: {
        field: seriesName,
        type: 'quantitative' as const,
        title: options.yLabel,
        scale: {zero: false},
      },
      color: {
        field: `${seriesName}-name`,
        type: 'nominal' as const,
        legend: null,
        scale: {
          range: seriesColors,
        },
      },
    },
  }));

  const spec = {
    width: options.width ?? getResponsivePlotWidth(container),
    height: DEFAULT_PLOT_HEIGHT,
    padding: 0,
    autosize: {
      type: 'fit' as const,
      contains: 'padding' as const,
      resize: true,
    },
    config: {
      axis: {
        labelFontSize: 11,
        titleFontSize: 11,
      },
      text: {fontSize: 11},
      legend: {disable: true},
    },
    data: {values: vlChartValues},
    encoding: {
      x: {
        field: 'x',
        type: 'quantitative' as const,
        title: options.xLabel,
      },
      tooltip: [
        {field: 'x', type: 'quantitative' as const},
        ...series.map((seriesName) => ({
          field: seriesName,
          type: 'quantitative' as const,
        })),
      ],
    },
    layer: [
      ...lineLayers,
      {
        mark: 'rule' as const,
        params: [{
          name: 'hover',
          select: {
            type: 'point' as const,
            on: 'pointerover',
            nearest: true,
            clear: 'pointerout',
            fields: ['x'],
          },
        }],
        encoding: {
          color: {
            condition: {param: 'hover', empty: false, value: 'grey'},
            value: 'transparent',
          },
        },
      },
    ],
  };

  await embed(container, spec, {
    actions: false,
    mode: 'vega-lite',
    defaultStyle: false,
  });
}
