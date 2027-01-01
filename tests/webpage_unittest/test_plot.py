import json

import cherrypy
import pandas as pd
import pytest

from . import root, conf, db


@pytest.mark.parametrize('format, mime, signature', [
    ('png', 'image/png', b'\x89PNG'),
    ('svg', 'image/svg+xml', b'<svg'),
    ('pdf', 'application/pdf', b'%PDF'),
])
def test_image_without_chrome(root, monkeypatch, format, mime, signature):
    from choreographer.browsers import Chromium
    from odmf.plot import Line

    monkeypatch.setattr(Chromium, 'find_browser', lambda **kwargs: None)
    data = pd.Series([1, 3, 2], index=pd.date_range('2022-01-01', periods=3, freq='h'))
    monkeypatch.setattr(Line, 'load', lambda self, start, end: data)
    plot = dict(start='2022-01-01', end='2022-01-02', subplots=[dict(ylim=[0, None], lines=[
        dict(name='Rain', site=1, valuetype=1, color='#3465a4', linestyle='bar'),
        dict(name='Flow', site=1, valuetype=2, color='#cc0000'),
    ])])

    image = root.plot.image(format, json.dumps(plot))

    assert cherrypy.response.headers['Content-Type'] == mime
    assert signature in image[:500]
