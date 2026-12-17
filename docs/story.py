"""Run python3 docs/story.py from the repository root and open the printed local URL."""
import json
import re
import shutil
import subprocess
import tempfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).parent
ROADS = ('north', 'west', 'south', 'east')


def model(rule, gaps):
    """Each gap is the minimum number of ticks between arrivals on one road."""
    if rule not in ('right', 'fixed', 'fair') or not isinstance(gaps, list) or len(gaps) != 4:
        raise ValueError('Choose a rule and four traffic streams.')
    if any(type(n) is not int or not 1 <= n <= 20 for n in gaps):
        raise ValueError('Use gaps from 1 to 20 ticks.')
    declarations = []
    for i, (name, gap) in enumerate(zip(ROADS, gaps)):
        extra = '' if rule == 'right' else ', north_south_go'
        declarations.append(f'  {name:<5} : road({i}, queue, arrives, {gap}{extra});')

    priority = ''
    if rule == 'right':
        road = """MODULE road(i, queue, arrives, N)

VAR
  cooldown : 0..N;

DEFINE
  right := (i + 1) mod 4;
  blocked := queue[right] + arrives[right] > 0;"""
    else:
        road = """MODULE road(i, queue, arrives, N, north_south_go)

VAR
  cooldown : 0..N;

DEFINE
  blocked := (i mod 2 = 0) != north_south_go;"""
        if rule == 'fixed':
            priority = '  north_south_go := north.has_car | south.has_car;\n\n'
        else:
            declarations.extend(['', '  north_south_turn : boolean;', '', 'ASSIGN',
                                 '  init(north_south_turn) := TRUE;',
                                 '  next(north_south_turn) := !north_south_turn;'])
            priority = """  north_south_has_car := north.has_car | south.has_car;
  west_east_has_car := west.has_car | east.has_car;
  north_south_go := north_south_has_car & (!west_east_has_car | north_south_turn);

"""

    variables = '\n'.join(declarations)
    return f"""MODULE main

IVAR
  arrives : array 0..3 of {{0, 1}};

VAR
  queue : array 0..3 of 0..3;
{variables}

DEFINE
{priority}  some_road_has_car := north.has_car | west.has_car | south.has_car | east.has_car;
  some_road_crosses := north.crosses | west.crosses | south.crosses | east.crosses;

-- отсутствие дедлока
LTLSPEC G (some_road_has_car -> F some_road_crosses);

-- отсутствие бесконечного откладывания
LTLSPEC G (north.has_car -> F north.crosses);
LTLSPEC G (west.has_car -> F west.crosses);
LTLSPEC G (south.has_car -> F south.crosses);
LTLSPEC G (east.has_car -> F east.crosses);

{road}
  has_car := queue[i] + arrives[i] > 0;
  crosses := has_car & !blocked;

ASSIGN
  init(queue[i]) := 0;
  init(cooldown) := 0;

TRANS next(queue[i]) = case
  crosses : queue[i] - 1 + arrives[i];
  queue[i] = 3 : 3;
  TRUE : queue[i] + arrives[i];
esac;

TRANS next(cooldown) = case
  arrives[i] = 1 : N - 1;
  cooldown > 0 : cooldown - 1;
  TRUE : 0;
esac;

TRANS cooldown > 0 -> arrives[i] = 0;
"""


def verify(source):
    binary = shutil.which('nuXmv')
    if not binary:
        raise ValueError('nuXmv is missing from PATH.')
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / 'crossroad.smv'
        path.write_text(source)
        result = subprocess.run([binary, str(path)], cwd=folder, text=True,
                                stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=30)
    return result.stdout


def results(output):
    # nuXmv may reorder properties. Match by expression, not position.
    checks = {}
    chunks = re.split(r'^-- specification\s+(.+?)\s+is (true|false)\s*$', output, flags=re.M)
    for formula, verdict, body in zip(chunks[1::3], chunks[2::3], chunks[3::3]):
        key = 'deadlock' if 'some_road_crosses' in formula else next(r for r in ROADS if r+'.crosses' in formula)
        checks[key] = None if verdict == 'true' else body.strip()
    if len(checks) != 5:
        raise ValueError('nuXmv did not return five verdicts. '+output[-300:])
    return checks


def comparison(run):
    template = (ROOT.parent / 'starvation-counterexample.smv').read_text()
    if template.count('south_capacity := 1;') != 1:
        raise ValueError('Expected south_capacity := 1 in the comparison model.')
    sources = [template, template.replace('south_capacity := 1;', 'south_capacity := 2;')]
    response = {'sources': sources}
    if run:
        checks = {}
        for capacity, source in enumerate(sources, 1):
            output = verify(source)
            verdict = re.search(r'^-- specification .*north\.crosses.* is (true|false)\s*$', output, re.M)
            if not verdict:
                raise ValueError('Missing North verdict. ' + output[-300:])
            checks[str(capacity)] = None if verdict[1] == 'true' else output[verdict.end():].strip()
        response['checks'] = checks
    return response


class Handler(BaseHTTPRequestHandler):
    def send(self, data, mime='application/json', status=200):
        body = data if isinstance(data, bytes) else json.dumps(data).encode()
        self.send_response(status)
        self.send_header('Content-Type', mime+'; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        files = {'/': ('index.html', 'text/html'), '/story.js': ('story.js', 'text/javascript'),
                 '/story.css': ('story.css', 'text/css'), '/crossroad.html': ('crossroad.html','text/html')}
        if self.path not in files:
            return self.send_error(404)
        name, mime = files[self.path]
        self.send((ROOT/name).read_bytes(), mime)

    def do_POST(self):
        origin = f'http://127.0.0.1:{self.server.server_port}'
        if (self.path not in ('/model','/verify') or self.headers.get('Origin') != origin
                or self.headers.get_content_type() != 'application/json'):
            return self.send_error(403)
        try:
            length = int(self.headers['Content-Length'])
            if not 0 < length < 1024:
                raise ValueError('Invalid request size.')
            data = json.loads(self.rfile.read(length))
            run = self.path == '/verify'
            if data['rule'] == 'counterexample':
                response = comparison(run)
            else:
                source = model(data['rule'], data['gaps'])
                response = {'source': source}
                if run:
                    response['checks'] = results(verify(source))
            self.send(response)
        except subprocess.TimeoutExpired:
            self.send({'error':'Verification timed out after 30 seconds.'}, status=408)
        except (KeyError, TypeError, ValueError, OSError) as exc:
            self.send({'error':str(exc)}, status=400)


if __name__ == '__main__':
    import sys
    server = ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1]) if len(sys.argv)>1 else 8765), Handler)
    print(f'http://127.0.0.1:{server.server_port}', flush=True)
    server.serve_forever()
