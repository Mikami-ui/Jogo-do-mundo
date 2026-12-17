// Downloads dos tiles (relevo, fotos de satélite, mapa).
// download com vigia: na internet do celular a conexão às vezes para de mandar dados sem dar erro. O pedido ficava
// pendurado para sempre ocupando uma das poucas vagas do agendador; com todas presas, nada mais carregava (chão liso de
// uma cor só até o horizonte, ou só o planeta lá embaixo). Agora, 12 s sem chegar nenhum dado, desiste e tenta de novo.
// Download lento mas andando (3G) não é cortado: o relógio recomeça a cada pedaço que chega.
const STALL_MS = 12000;
export const netFail = (msg, permanent) => Object.assign(new Error(msg), { permanent }); // permanente = o servidor não tem esse tile
const fail = netFail;
// range: só um pedaço do arquivo (HTTP Range, ex. 'bytes=-1048576'); servidor que manda o arquivo inteiro (200) é
// recusado antes de baixar, e a resposta traz o Content-Range (tamanho total do arquivo)
export async function fetchBytes(url, stallMs = STALL_MS, range = null) {
  const ac = new AbortController();
  let timer = 0;
  const arm = () => { clearTimeout(timer); timer = setTimeout(() => ac.abort(), stallMs); };
  arm();
  try {
    const r = await fetch(url, range ? { mode: 'cors', signal: ac.signal, headers: { Range: range } } : { mode: 'cors', signal: ac.signal });
    if (!r.ok) throw fail('HTTP ' + r.status, r.status === 404 || r.status === 400 || r.status === 410);
    if (range && r.status !== 206) { ac.abort(); throw fail('sem Range', true); }
    const type = r.headers.get('content-type') || '', cr = range ? r.headers.get('content-range') : null;
    if (!r.body || !r.body.getReader) { const b = new Uint8Array(await r.arrayBuffer()); return { bytes: b, type, range: cr }; }
    const rd = r.body.getReader(), parts = [];
    let n = 0;
    for (;;) {
      arm();
      const { done, value } = await rd.read();
      if (done) break;
      parts.push(value); n += value.length;
    }
    const bytes = parts.length === 1 ? parts[0] : new Uint8Array(n);
    if (parts.length !== 1) { let o = 0; for (const q of parts) { bytes.set(q, o); o += q.length; } }
    return { bytes, type, range: cr };
  } catch (er) {
    if (er.permanent !== undefined) throw er;
    throw fail(String(er && er.message), false); // rede caiu, travou ou o servidor recusou agora: tenta de novo depois
  } finally { clearTimeout(timer); }
}
