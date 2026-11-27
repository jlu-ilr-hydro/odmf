import datetime

import pandas as pd
import pytz

from odmf.plot.plot import Plot
from odmf.plot.draw_plotly import _make_figure


def make_plot(start, end):
    return Plot(
        start=start,
        end=end,
        subplots=[
            dict(lines=[dict(
                valuetype=1,
                site=1,
                name='test line',
                color='blue',
            )]),
        ],
    )


def prepare_timeseries(timeseries, record):
    timeseries.timezone = 'Europe/Berlin'
    timeseries.access = 0
    timeseries.start = datetime.datetime(2021, 5, 9)
    timeseries.end = datetime.datetime(2021, 5, 11)
    timeseries.session().commit()
    return record


def test_plot_load_uses_dataset_timezone_with_naive_plot_bounds(timeseries, record):
    timezone = pytz.timezone('Europe/Berlin')
    prepare_timeseries(timeseries, record)
    plot = make_plot(
        datetime.datetime(2021, 5, 10),
        datetime.datetime(2021, 5, 10, 2),
    )

    line = plot.subplots[0].lines[0]
    data = line.load(*plot.get_time_span())

    assert data.index.equals(pd.DatetimeIndex([
        timezone.localize(datetime.datetime(2021, 5, 10)),
    ]))
    assert data.iloc[0] == record.value


def test_plot_accepts_aware_bounds_and_converts_series_to_plot_timezone(timeseries, record):
    timezone = pytz.timezone('Europe/Berlin')
    prepare_timeseries(timeseries, record)
    plot = make_plot(
        pytz.UTC.localize(datetime.datetime(2021, 5, 9, 22)),
        pytz.UTC.localize(datetime.datetime(2021, 5, 10, 2)),
    )

    line = plot.subplots[0].lines[0]
    data = line.load(*plot.get_time_span())
    figure = _make_figure(plot)

    assert all(str(id.tz) == 'Europe/Berlin' for id in data.index)
    assert data.index[0] == timezone.localize(datetime.datetime(2021, 5, 10))
    assert data.iloc[0] == record.value
    assert len(figure.data) == 1
    assert figure.data[0].y.tolist() == [record.value]
    assert pd.Timestamp(figure.data[0].x[0]) == timezone.localize(
        datetime.datetime(2021, 5, 10)
    )


def test_plot_extracts_series_across_autumn_time_shift(timeseries, record):
    timezone = pytz.timezone('Europe/Berlin')
    prepare_timeseries(timeseries, record)
    record.time = datetime.datetime(2021, 10, 31, 2, 30)
    timeseries.start = datetime.datetime(2021, 10, 30)
    timeseries.end = datetime.datetime(2021, 11, 1)
    timeseries.session().commit()
    plot = make_plot(
        pytz.UTC.localize(datetime.datetime(2021, 10, 31, 1)),
        pytz.UTC.localize(datetime.datetime(2021, 10, 31, 2)),
    )

    line = plot.subplots[0].lines[0]
    data = line.load(*plot.get_time_span())
    figure = _make_figure(plot)
    expected = timezone.localize(record.time, is_dst=False)

    assert data.index[0] == expected
    assert data.iloc[0] == record.value
    assert pd.Timestamp(figure.data[0].x[0]) == expected


def test_plot_with_no_matching_datasets_returns_empty_line(timeseries):
    plot = make_plot(
        datetime.datetime(2035, 1, 1),
        datetime.datetime(2035, 1, 2),
    )
    line = plot.subplots[0].lines[0]

    data = line.load(*plot.get_time_span())
    figure = _make_figure(plot)

    assert data.empty
    assert not isinstance(data.index, pd.DatetimeIndex)
    assert len(figure.data) == 1
    assert len(figure.data[0].x) == 0


def test_empty_line_name_is_generated_dynamically_and_not_serialized(monkeypatch):
    plot = make_plot(datetime.datetime(2021, 5, 10), datetime.datetime(2021, 5, 11))
    line = plot.subplots[0].lines[0]
    line.name = ''
    generated_names = iter(('first generated name', 'updated generated name'))
    monkeypatch.setattr(line, 'generate_name', lambda: next(generated_names))

    assert line.display_name == 'first generated name'
    assert line.__jdict__()['name'] == ''
    assert line.display_name == 'updated generated name'


def test_explicit_line_name_is_used_for_display_and_serialization():
    plot = make_plot(datetime.datetime(2021, 5, 10), datetime.datetime(2021, 5, 11))
    line = plot.subplots[0].lines[0]

    assert line.display_name == 'test line'
    assert line.__jdict__()['name'] == 'test line'
