"""Mesmo procedimento de game.py, com contadores de carga e emulação touch."""
import os
from pathlib import Path
source=(Path(__file__).resolve().parents[1]/'game.py').read_text()
source=source.replace('def serve(route):','''sizes=[]
def serve(route):
    class Counter:
        def __init__(self,r): self.r=r;self.request=r.request
        def fulfill(self,**options):
            n=options['path'].stat().st_size if 'path' in options else len(options.get('body',b''))
            sizes.append((n,'terrarium/' in self.request.url))
            return self.r.fulfill(**options)
    route=Counter(route)''')
source=source.replace('browser.new_page(viewport=', 'browser.new_page(is_mobile=True,has_touch=True,viewport=')
source=source.replace("        summary['renderMs']", """        summary.update(requests=len(sizes),payload=sum(s[0] for s in sizes),elevation=[s[0] for s in sizes if s[1]])
        summary['renderMs']""")
# Ensaio separado. A coleta forçada altera os tempos e não deve ser
# confundida com as rodadas de renderização normal.
if os.environ.get('ATLAS_HEAP')=='1':
    source=source.replace('        print(summary,flush=True)',"""        cdp=page.context.new_cdp_session(page)
        summary['heapBeforeGC']=cdp.send('Runtime.getHeapUsage')
        cdp.send('HeapProfiler.collectGarbage')
        summary['heapAfterGC']=cdp.send('Runtime.getHeapUsage')
        summary['loaded']=page.evaluate("()=>({trees:__jdm.trees.stats.arvores,cells:__jdm.world.cells.size})")
        print(summary,flush=True)""")
exec(source)
