import pytest

from clinviro import sierra_client
from clinviro.sierra_client import SierraClient, SierraError


class Response:

    def __init__(self, status, body):
        self.status_code = status
        self.ok = status < 400
        self.body = body

    def json(self):
        if self.body is None:
            raise ValueError('not JSON')
        return self.body


@pytest.fixture
def client(monkeypatch):
    client = SierraClient('http://sierra.example.com')
    client.sent = []
    client.answers = []

    def post(url, json, **kwargs):
        assert url == 'http://sierra.example.com'
        client.sent.append(json)
        return client.answers.pop(0)
    monkeypatch.setattr(sierra_client.requests, 'post', post)
    return client


@pytest.mark.parametrize('status, body, message', [
    (200, {'errors': [{'message': 'one'}, {}]},
     'one\n - Unknown server error'),
    (502, None, r'unavailable \(HTTP 502\)'),
    (200, None, r'unavailable \(HTTP 200\)'),
    (200, {'data': None}, r'unavailable \(HTTP 200\)'),
])
def test_failures(client, status, body, message):
    client.answers.append(Response(status, body))
    with pytest.raises(SierraError, match=message):
        client.execute('{ viewer { x } }')


def test_sequences_are_sent_in_batches(client):
    sequences = [{'header': str(i), 'sequence': 'A'} for i in range(45)]
    client.answers.extend(
        Response(200, {'data': {'viewer': {'sequenceAnalysis': part}}})
        for part in (sequences[:20], sequences[20:40], sequences[40:]))
    assert client.sequence_analysis(sequences, 'x') == sequences
    assert [len(one['variables']['sequences']) for one in client.sent] == \
        [20, 20, 5]


def test_no_sequences(client):
    assert client.sequence_analysis([], 'x') == []
    assert client.sent == []


def test_current_version(client):
    version = {'text': 'HIVDB_10.2'}
    client.answers.append(Response(
        200, {'data': {'viewer': {'currentVersion': version}}}))
    assert client.current_version() == version
