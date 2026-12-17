import { Keyboard, Terminal, X } from 'lucide-react';

interface Props {
  onRun: (cmd: string) => void;
  onClose: () => void;
}

const GROUPS: { title: string; items: [string, string][] }[] = [
  {
    title: 'Анатомия и рендеринг',
    items: [
      ['anatomy entity / masculine / feminine', 'переключить анатомическую модель'],
      ['render pixel / ascii', 'переключить движок Pixel RGB (▀▄) или ASCII'],
      ['style ascii / dense / punctuation / extended', 'стиль символьного рендеринга'],
      ['style alphanumeric / etching / custom', 'буквы-цифры, гравюра или свой набор'],
      ['color truecolor / 256 / 16 / mono / amber', 'цветовая система'],
      ['color cold / biolum / thermal / sanguine / mycelium', 'атмосферные палитры'],
      ['fill void / veil / solid', 'фон клетки ASCII'],
    ],
  },
  {
    title: 'Эмоции (11 состояний)',
    items: [
      ['emotion neutral / shock / love / rage', 'покой, шок, привязанность, ярость'],
      ['emotion fear / focus / disgust / sadness', 'страх, концентрация, отвращение, грусть со слезой'],
      ['emotion sleepy / hunt / dream', 'сонливость, охота, REM-сон'],
      ['intensity 0–100 · auto-return on/off', 'интенсивность и авто-возврат'],
    ],
  },
  {
    title: 'Взгляд и поведение',
    items: [
      ['mode follow / auto / stare / reading / scan / manual', 'режим автономного поведения'],
      ['look left / right / up / down / center', 'направить взгляд'],
      ['look 0.4 -0.2', 'точные координаты (-1..1)'],
      ['blink · blink slow · double blink', 'обычное, медленное или двойное моргание'],
      ['pupil 1.2 · light 25 · dark · bright', 'зрачок и освещённость'],
      ['speed 1.2 · smoothness 1.4 · organicity 80', 'скорость, плавность и микродвижения'],
      ['boo · poke · wake · sleep', 'реакции, пробуждение и сон'],
    ],
  },
  {
    title: 'Система и экспорт',
    items: [
      ['api · status · reset · clear', 'документация API, телеметрия, сброс'],
      ['ansi · ansi256 · text · copy · snapshot', 'экспорт .ans, .txt, буфер или PNG'],
    ],
  },
];

const SHORTCUTS: [string, string][] = [
  ['Space', 'моргнуть (вне поля ввода)'],
  ['← ↑ ↓ →', 'направить взгляд'],
  ['Tab', 'автодополнение команды в CLI'],
  ['↑ / ↓', 'история команд в CLI'],
  ['Колесо / 2×клик', 'зум / сброс зума'],
  ['Клик в центр', 'коснуться (отдёрнется)'],
  ['Esc', 'закрыть окно / консоль'],
];

export function HelpModal({ onRun, onClose }: Props) {
  return (
    <div className="fade-in fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        className="rise max-h-[86dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#232834] bg-[#0b0d12] shadow-2xl studio-scroll"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 flex items-center gap-2 border-b border-[#191d26] bg-[#0f1218]/95 px-5 py-3.5 text-[13px] font-semibold text-[#ece8e1] backdrop-blur">
          <Terminal className="h-4 w-4 text-[#d4af6a]" />
          Команды и горячие клавиши
          <button
            type="button"
            className="ml-auto rounded-lg p-1 text-[#828a98] hover:bg-[#191d26] hover:text-[#ece8e1]"
            onClick={onClose}
            aria-label="Закрыть"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 px-5 py-4">
          {GROUPS.map((g) => (
            <div key={g.title}>
              <div className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#757d8b]">
                {g.title}
              </div>
              <div className="divide-y divide-[#161a22] rounded-xl border border-[#181c24] bg-[#0e1117]">
                {g.items.map(([cmd, desc]) => (
                  <div
                    key={cmd}
                    className="grid gap-0.5 px-3 py-2 text-[11.5px] sm:grid-cols-[1.2fr_1fr] sm:gap-4"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onRun(cmd.split(' · ')[0].split(' / ')[0]);
                      }}
                      className="text-left font-mono-plain text-[11px] text-[#dbb874] hover:text-[#f4db9f]"
                    >
                      {cmd}
                    </button>
                    <span className="text-[#88909e]">{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}

          <div>
            <div className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#757d8b]">
              <Keyboard className="h-3.5 w-3.5" /> Клавиши и жесты
            </div>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {SHORTCUTS.map(([key, desc]) => (
                <div key={key} className="flex items-center justify-between rounded-xl border border-[#181c24] bg-[#0e1117] px-3 py-2 text-[11px]">
                  <span className="font-mono-plain text-[#dbb874]">{key}</span>
                  <span className="text-[#88909e]">{desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
