"""A local stand-in for the Sierra GraphQL server.

It replays recorded answers from data/sierra/. With the environment variable
SIERRA_RECORD set to the URL of a real Sierra, a query without a recording is
forwarded there once and its answer is stored.
"""
import hashlib
import json
import os
import re
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.request import Request, urlopen

DATA_DIR = os.path.join(os.path.dirname(__file__), 'data', 'sierra')


def cache_key(payload):
    query = re.sub(r'[\s,]+', ' ', payload['query']).strip()
    query = re.sub(r' ?([{}()\[\]:]) ?', r'\1', query)
    # clients may name the operation differently or not at all
    query = re.sub(r'^query \w*', 'query', query)
    blob = json.dumps([query, payload.get('variables') or {}], sort_keys=True)
    return hashlib.sha256(blob.encode('utf-8')).hexdigest()[:20]


class Handler(BaseHTTPRequestHandler):

    def do_POST(self):
        size = int(self.headers['Content-Length'])
        payload = json.loads(self.rfile.read(size))
        self.server.requests.append(payload)
        failure = self.server.failure
        if failure:
            return self.reply(*failure)
        path = os.path.join(DATA_DIR, cache_key(payload) + '.json')
        if not os.path.exists(path):
            upstream = os.environ.get('SIERRA_RECORD')
            if not upstream:
                return self.reply(500, b'{"errors": [{"message": '
                                       b'"no recording for this query"}]}')
            request = Request(
                upstream, json.dumps(payload).encode('utf-8'),
                {'Content-Type': 'application/json'})
            with urlopen(request, timeout=120) as response:
                answer = json.loads(response.read())
            if 'IntrospectionQuery' in payload['query']:
                return self.reply(200, json.dumps(answer).encode('utf-8'))
            with open(path, 'w') as fp:
                json.dump(answer, fp, indent=1)
                fp.write('\n')
        with open(path, 'rb') as fp:
            self.reply(200, fp.read())

    def reply(self, status, body):
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


def start():
    server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
    server.requests = []
    server.failure = None
    threading.Thread(target=server.serve_forever, daemon=True).start()
    server.url = 'http://127.0.0.1:{}/graphql'.format(server.server_port)
    return server
