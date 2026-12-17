import origMasc from '../assets/refs/orig_second_masculine.png';
import origFem from '../assets/refs/orig_3d_feminine.png';
import origEnt from '../assets/refs/orig_best_entity.png';
import v3dMascN from '../assets/refs/3dv4_masculine_neutral.png';
import v3dMascR from '../assets/refs/3dv4_masculine_rage.png';
import v3dFemN from '../assets/refs/3dv4_feminine_neutral.png';
import v3dFemH from '../assets/refs/3dv4_feminine_strongly-in-love.png';
import v3dEntN from '../assets/refs/3dv4_entity_neutral.png';
import v3dEntR from '../assets/refs/3dv4_entity_rage.png';

export const REF_IMAGES = {
  origMasc,
  origFem,
  origEnt,
  v3dMascN,
  v3dMascR,
  v3dFemN,
  v3dFemH,
  v3dEntN,
  v3dEntR,
};

export function VisualRefStrip() {
  const originals = [
    { src: origMasc, title: 'second-best-eye (TS)', sub: 'Канон Masculine · 1px стык снизу' },
    { src: origFem, title: '3d-best-eye (TS)', sub: 'Канон Feminine · Anime-Real' },
    { src: origEnt, title: 'best-eye (TS)', sub: 'Канон Entity · 30 складок' },
  ];
  const v3d = [
    { src: v3dMascN, title: '3d-v4 · Masculine Neutral', sub: '260×200 (clamp cols ≤ 260)' },
    { src: v3dMascR, title: '3d-v4 · Masculine Rage', sub: 'Вертикальная щель' },
    { src: v3dFemN, title: '3d-v4 · Feminine Neutral', sub: '260×200' },
    { src: v3dFemH, title: '3d-v4 · Strongly in Love', sub: 'Неоновый пересвет снизу' },
    { src: v3dEntN, title: '3d-v4 · Entity Neutral', sub: '321.6 µs/kpx' },
    { src: v3dEntR, title: '3d-v4 · Entity Rage', sub: 'Сырой .wasm (516 KB)' },
  ];

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#d8b87c]/90">
            Эталонные оригиналы TypeScript (legacy / cfa1788)
          </h4>
          <span className="text-[10.5px] text-white/40">из docs/refs/ репозитория</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {originals.map((item) => (
            <div
              key={item.title}
              className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#090b10]"
            >
              <div className="aspect-[16/10] bg-[#060709] flex items-center justify-center overflow-hidden">
                <img src={item.src} alt={item.title} className="w-full h-full object-contain" />
              </div>
              <div className="px-2.5 py-2 border-t border-white/[0.06]">
                <div className="text-[11px] font-medium text-[#ece8e1]/90">{item.title}</div>
                <div className="text-[10px] text-white/45">{item.sub}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-[11px] font-medium uppercase tracking-[0.14em] text-rose-300/90">
            7-я версия: 3d-best-eye-v4-2nd-try (сборка сломана · рендер из raw WASM)
          </h4>
          <span className="text-[10.5px] text-rose-200/60">нет src/wasm/pkg/eye_wasm</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {v3d.map((item) => (
            <div
              key={item.title}
              className="overflow-hidden rounded-xl border border-rose-400/15 bg-[#090b10]"
            >
              <div className="aspect-[16/10] bg-[#060709] flex items-center justify-center overflow-hidden">
                <img src={item.src} alt={item.title} className="w-full h-full object-contain" />
              </div>
              <div className="px-2.5 py-1.5 border-t border-white/[0.06]">
                <div className="text-[10.5px] font-medium text-[#ece8e1]/85">{item.title}</div>
                <div className="text-[9.5px] text-white/42">{item.sub}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
