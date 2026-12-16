import { Keyboard, Terminal, X } from 'lucide-react';

interface Props {
  onRun: (cmd: string) => void;
  onClose: () => void;
}

const GROUPS: { title: string; items: [string, string][] }[] = [
  {
    title: 'эмоции и состояния',
    items: [
      ['emotion shock / love / rage / fear', 'переключить эмоцию (14 состояний)'],
      ['emotion suspicion / awe / hunt / disgust', 'W-зрачок каракатицы, 6 лепестков, кинжал, перекос'],
      ['emotion curiosity / focus / sadness / sleepy', 'любопытство, точечный фокус, грусть, сонливость'],
      ['emotion neutral · sleep · wake', 'покой, REM-сон под веками или пробуждение'],
      ['intensity 0–100 · auto-return on/off', 'интенсивность эмоций и авто-возврат к покою'],
    ],
  },
  {
    title: 'символы и цвет (независимо)',
    items: [
      ['style ascii / dense / symbolic / geometric', 'классический, плотный, спецсимволы, геометрия'],
      ['style hybrid / etching / genome / signal', 'смешанный, гравюра, геном ACGT, сигнал HEX'],
      ['color truecolor / 256 / 16 / mono / amber', '24-bit, xterm-256, ANSI-16, монохром, янтарь'],
      ['color cold / biolum / thermal / sanguine / mycelium', 'холодная, биолюм., термо, сангвина, мицелий'],
      ['fill void / veil / solid', 'чистый ASCII без фона, тонкая вуаль, плотный ANSI'],
      ['iris ochre / cephalopod / crimson / albino…', 'пигмент радужки (8 вариантов)'],
      ['body abyssal / chitin / opal / obsidian…', 'ткань и мантия организма (6 вариантов)'],
    ],
  },
  {
    title: 'взгляд, поведение и динамика',
    items: [
      ['mode follow / auto / stare / reading / scan / manual', 'режим автономного поведения'],
      ['look left / right / up / down / center', 'посмотреть в сторону или на вас'],
      ['look 0.4 -0.2', 'точные координаты взгляда (-1..1)'],
      ['blink · blink slow · double blink · membrane', 'моргание или полупрозрачное третье веко'],
      ['pupil 1.3 · light 15 · dark · bright', 'масштаб зрачка и освещённость'],
      ['speed 1.5 · organicity 90 · blinkrate 0.5', 'скорость, органичность и частота морганий'],
      ['boo · poke · filaments · spores', 'вспугнуть, ткнуть, переключить нити или споры'],
    ],
  },
  {
    title: 'экспорт и диалог',
    items: [
      ['studio · api · status · reset · clear', 'студия режимов, API, телеметрия, сброс'],
      ['python · ansi · ansi256 · text · copy · snapshot', 'скачать eye.py, .ans, .txt, PNG или в буфер'],
      ['привет · кто ты · моргни · читай · спи', 'русские команды и живые реакции'],
    ],
  },
];

const SHORTCUTS: [string, string][] = [
  ['Space', 'моргнуть (вне поля ввода)'],
  ['M', 'мигательная плёнка'],
  ['← ↑ ↓ →', 'направить взгляд'],
  ['Tab', 'автодополнение команды'],
  ['↑ / ↓ в строке', 'история команд'],
  ['Колесо / 2×клик', 'приблизить / сбросить зум'],
  ['Клик в зрачок', 'ткнуть (отдёрнется)'],
  ['Esc', 'закрыть панель'],
];

export function HelpModal({ onRun, onClose }: Props) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/72 p-4" onClick={onClose}>
      <div
        className="rise max-h-[86dvh] w-full max-w-2xl overflow-y-auto border border-[#2a2f38] bg-[#0b0c0f] shadow-2xl term-scroll"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 flex items-center gap-2 border-b border-[#1d2026] bg-[#101217] px-4 py-3 text-[12px] text-[#e4dfd6]">
          <Terminal className="h-4 w-4 text-[#d1aa68]" />
          man uncanny-eye — команды и управление
          <button className="ml-auto text-[#8a9099] hover:text-[#e4dfd6]" onClick={onClose} aria-label="Закрыть">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-4 py-4">
          <p className="text-[11.5px] leading-relaxed text-[#9aa0a8]">
            Нажмите на любую строку ниже, чтобы выполнить её сразу. Организм не просто переключает
            параметры — зрачок, мигательная плёнка, реснички, цветовые приливы и ритм взгляда
            перестраиваются плавно и органично.
          </p>

          {GROUPS.map((g) => (
            <div key={g.title}>
              <div className="mb-1.5 text-[9.5px] font-semibold uppercase tracking-[0.18em] text-[#7c828b]">
                {g.title}
              </div>
              <div className="border-t border-[#1c2026]">
                {g.items.map(([cmd, desc]) => (
                  <div
                    key={cmd}
                    className="grid gap-0.5 border-b border-[#181b21] py-1.5 text-[11.5px] sm:grid-cols-[1.2fr_1fr] sm:gap-4"
                  >
                    <button
                      onClick={() => {
                        onClose();
                        onRun(cmd.split(' · ')[0].split(' / ')[0]);
                      }}
                      className="text-left text-[#d6b272] hover:text-[#f2d69f]"
                    >
                      {cmd}
                    </button>
                    <span className="text-[#888e97]">{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}

          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-[9.5px] font-semibold uppercase tracking-[0.18em] text-[#7c828b]">
              <Keyboard className="h-3 w-3" /> клавиши и мышь
            </div>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {SHORTCUTS.map(([key, desc]) => (
                <div key={key} className="flex items-center justify-between border border-[#1a1d23] bg-[#0f1116] px-2.5 py-1.5 text-[11px]">
                  <span className="text-[#d6b272]">{key}</span>
                  <span className="text-[#888e97]">{desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
