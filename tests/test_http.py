"""Ways to call the GraphQL endpoint, and its headers"""
import json

QUERY = '{ viewer { userAuthenticated } }'
ANSWER = {'data': {'viewer': {'userAuthenticated': False}}}


def test_requests(app):
    client = app.test_client()
    responses = [
        client.get('/graphql', query_string={'query': QUERY}),
        client.post('/graphql', data={'query': QUERY}),
        client.post('/graphql', data=QUERY,
                    content_type='application/graphql'),
        client.post('/graphql', data=json.dumps(
            {'query': QUERY, 'variables': None, 'operationName': None}),
            content_type='application/json; charset=utf-8'),
    ]
    for response in responses:
        assert response.status_code == 200
        assert response.mimetype == 'application/json'
        assert json.loads(response.data) == ANSWER


def test_bad_requests(app):
    client = app.test_client()
    for response in (
            client.get('/graphql'),
            client.post('/graphql', data='not json',
                        content_type='application/json'),
            client.post('/graphql', data='[]',
                        content_type='application/json'),
            client.get('/graphql', query_string={
                'query': 'mutation { logoutUser(input: {}) '
                         '{ userAuthenticated } }'})):
        assert response.status_code in (400, 405)
        assert json.loads(response.data)['errors']


def test_graphiql(app):
    response = app.test_client().get(
        '/graphql', headers={'Accept': 'text/html'})
    assert response.status_code == 200
    assert response.mimetype == 'text/html'
    assert b'graphiql' in response.data.lower()


def test_cors(app):
    def headers(origin):
        response = app.test_client().get(
            '/graphql', query_string={'query': QUERY},
            headers={'Origin': origin})
        return (response.headers.get('Access-Control-Allow-Origin'),
                response.headers.get('Access-Control-Allow-Credentials'))
    assert headers('http://localhost:3000') == \
        ('http://localhost:3000', 'true')
    assert headers('http://elsewhere.example.com')[0] is None


def test_session_cookie(app):
    response = app.test_client().post('/graphql', data={
        'query': 'mutation { logoutUser(input: {}) { userAuthenticated } }'})
    assert json.loads(response.data)['data'] == {
        'logoutUser': {'userAuthenticated': False}}
