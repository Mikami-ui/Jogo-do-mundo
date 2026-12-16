import sys, json, numpy as np, matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from sp_stats import load, hibrido, off
from lib import shade
NOMES = {'cantareira': 'Serra da Cantareira', 'jaragua': 'Pico do Jaraguá', 'sul-parelheiros': 'Parelheiros', 'serra-mar': 'Serra do Mar (SP)', 'marte': 'Campo de Marte'}
for n in sys.argv[1:]:
    D = load(n); L = D['L']; H = hibrido(D); mt = D['mt'] - off; an = D['an'] - off; hy = H - off
    fig = plt.figure(figsize=(14, 7.6)); fig.suptitle(f'{NOMES.get(n, n)} — chão medido a laser (Prefeitura de SP, 2017) × relevo do jogo', fontsize=13)
    for i, (t, X) in enumerate((('Laser (chão de verdade)', L), ('Atual (Copernicus/Mapterhorn)', mt), ('ANADEM puro', an), ('Misto (prévia)', hy))):
        ax = fig.add_subplot(2, 4, i + 1); Xf = np.where(np.isfinite(X), X, np.nanmean(X)); ax.imshow(shade(Xf, 30), cmap='gray'); ax.set_title(t, fontsize=10); ax.axis('off')
        r = L.shape[0] // 2; ax.axhline(r, color='r', lw=0.8)
    ax = fig.add_subplot(2, 1, 2); r = L.shape[0] // 2; x = np.arange(L.shape[1]) * 30
    mata = (D['c'][r] == 10)
    for j in range(len(x)):
        if mata[j]: ax.axvspan(x[j] - 15, x[j] + 15, color='#dcefd8', lw=0)
    ax.plot(x, L[r], 'k', lw=2.2, label='laser (chão)'); ax.plot(x, mt[r], color='#d9534f', lw=1.4, label='atual')
    ax.plot(x, an[r], color='#5b8ff9', lw=1.2, ls='--', label='ANADEM'); ax.plot(x, hy[r], color='#2a9d55', lw=1.6, label='misto (prévia)')
    ok = np.isfinite(L[r]); e = lambda X: np.sqrt(np.nanmean((X[r][ok] - L[r][ok]) ** 2))
    ax.set_title(f'Perfil oeste→leste pela linha vermelha (verde-claro = mata no WorldCover).  Erro médio no perfil: atual {e(mt):.1f} m · ANADEM {e(an):.1f} m · misto {e(hy):.1f} m', fontsize=10)
    ax.set_xlabel('distância (m)'); ax.set_ylabel('altitude (m)'); ax.legend(loc='best', fontsize=9); ax.grid(alpha=0.3)
    fig.tight_layout(); fig.savefig(f'../entrega/anadem-laser-{n}.png', dpi=80); plt.close(fig); print(n)
