import { useEffect, useState } from 'react';
import {
  Check,
  Edit3,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import SpeechStatusBar, { SoundWaveIcon } from '../../components/SpeechStatusBar';
import { useSettings } from '../../context/SettingsContext';
import { useSpeechSynthesis } from '../../hooks/useSpeechSynthesis';
import {
  getUiStrings,
  normalizeAppLanguage,
  type AppUiLanguage,
} from '../../i18n/translations';
import type {
  SavedSpeechPhrase,
  SpeechBoardCategory,
} from '../../types/platform';

const CUSTOM_PHRASES_KEY = 'accessibility_copilot_speech_phrases_v1';

const CATEGORIES: SpeechBoardCategory[] = [
  'Basic Needs',
  'Food & Water',
  'Medical Assistance',
  'Emotions',
  'Emergency',
  'Everyday Conversation',
];

const DEFAULT_PHRASES: SavedSpeechPhrase[] = [
  { id: 'sp-1', category: 'Basic Needs', text: 'I need help, please.' },
  { id: 'sp-2', category: 'Basic Needs', text: 'Kripya ek minute rukiye, main type kar raha hoon.' },
  { id: 'sp-3', category: 'Basic Needs', text: 'Where is the washroom?' },
  { id: 'sp-4', category: 'Food & Water', text: 'मुझे पानी चाहिए, कृपया।' },
  { id: 'sp-5', category: 'Food & Water', text: 'I am hungry.' },
  { id: 'sp-6', category: 'Food & Water', text: 'No more food, thank you.' },
  { id: 'sp-7', category: 'Medical Assistance', text: 'मेरी तबीयत ठीक नहीं लग रही है।' },
  { id: 'sp-8', category: 'Medical Assistance', text: 'I need a doctor.' },
  { id: 'sp-9', category: 'Medical Assistance', text: 'I am in pain and need medicine.' },
  { id: 'sp-10', category: 'Emotions', text: 'I am feeling comfortable and calm.' },
  { id: 'sp-11', category: 'Emotions', text: 'I am tired and need to rest.' },
  { id: 'sp-12', category: 'Emotions', text: 'I am happy to talk with you.' },
  { id: 'sp-13', category: 'Emergency', text: 'Emergency! Please call someone immediately.' },
  { id: 'sp-14', category: 'Emergency', text: 'Please call an ambulance right now.' },
  { id: 'sp-15', category: 'Emergency', text: 'Please help me contact my family.' },
  { id: 'sp-16', category: 'Everyday Conversation', text: 'नमस्ते! मेरे साथ धैर्य रखने के लिए धन्यवाद।' },
  { id: 'sp-17', category: 'Everyday Conversation', text: 'Yes, I understand.' },
  { id: 'sp-18', category: 'Everyday Conversation', text: 'Could you please repeat that?' },
];

function loadCustomPhrases(): SavedSpeechPhrase[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_PHRASES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function SpeechAssistancePage() {
  const { settings, updateSettings } = useSettings();
  const speech = useSpeechSynthesis();
  const t = getUiStrings(settings.appLanguage);

  const [composerText, setComposerText] = useState('');
  const [lastSpoken, setLastSpoken] = useState('');
  const [activeCategory, setActiveCategory] = useState<SpeechBoardCategory>('Basic Needs');
  const [customPhrases, setCustomPhrases] = useState<SavedSpeechPhrase[]>(loadCustomPhrases);

  const [newPhraseText, setNewPhraseText] = useState('');
  const [newPhraseCat, setNewPhraseCat] = useState<SpeechBoardCategory>('Basic Needs');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');

  useEffect(() => {
    try {
      window.localStorage.setItem(CUSTOM_PHRASES_KEY, JSON.stringify(customPhrases));
    } catch {
      // Ignore storage quota errors
    }
  }, [customPhrases]);

  const speakNow = (text: string, id: string = 'speech-composer') => {
    const clean = text.trim();
    if (!clean) return;
    setLastSpoken(clean);
    void speech.speak(clean, {
      language: settings.speechLanguage,
      id,
    });
  };

  const handleAddCustomPhrase = () => {
    const clean = newPhraseText.trim();
    if (!clean) return;
    const item: SavedSpeechPhrase = {
      id: `custom-${Date.now()}`,
      text: clean,
      category: newPhraseCat,
      isCustom: true,
    };
    setCustomPhrases((prev) => [item, ...prev]);
    setActiveCategory(newPhraseCat);
    setNewPhraseText('');
  };

  const handleSaveEdit = (id: string) => {
    const clean = editingText.trim();
    if (!clean) return;
    setCustomPhrases((prev) =>
      prev.map((item) => (item.id === id ? { ...item, text: clean } : item))
    );
    setEditingId(null);
    setEditingText('');
  };

  const handleDeleteCustom = (id: string) => {
    setCustomPhrases((prev) => prev.filter((item) => item.id !== id));
  };

  const visiblePhrases = [
    ...customPhrases.filter((p) => p.category === activeCategory),
    ...DEFAULT_PHRASES.filter((p) => p.category === activeCategory),
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#24262B]">
          {t.speech.title}
        </h1>
        <p className="mt-1 text-sm text-[#777D87]">
          {t.speech.subtitle}
        </p>
      </div>

      {/* Live Speech Status Bar */}
      <SpeechStatusBar fallbackText={composerText || lastSpoken} />

      <div className="grid grid-cols-1 lg:grid-cols-[1.4fr_0.9fr] gap-6 items-start">
        {/* Left: Composer + Quick Board */}
        <section className="space-y-6">
          <div className="surface-card rounded-2xl p-6 space-y-4">
            <label
              htmlFor="speech-composer"
              className="block font-display text-base font-bold text-[#24262B]"
            >
              {t.speech.composerLabel}
            </label>
            <textarea
              id="speech-composer"
              rows={3}
              value={composerText}
              onChange={(e) => setComposerText(e.target.value)}
              placeholder={t.speech.composerPlaceholder}
              className="w-full rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] p-4 text-lg font-medium text-[#24262B] placeholder:text-[#777D87] focus:border-[#24B32B] focus:bg-white focus:outline-none transition-colors"
            />

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => speakNow(composerText, 'speech-composer')}
                disabled={!composerText.trim()}
                data-testid="speech-speak-btn"
                className="btn-ac btn-ac-primary min-h-[48px] px-6 text-base"
              >
                <Volume2 className="h-5 w-5" />
                <span>{t.speech.speakAloud}</span>
              </button>

              {speech.isSpeaking && (
                <button
                  type="button"
                  onClick={speech.pause}
                  className="btn-ac btn-ac-secondary min-h-[48px] px-4 text-sm"
                >
                  <Pause className="h-4 w-4" />
                  <span>{t.common.pause}</span>
                </button>
              )}

              {speech.isPaused && (
                <button
                  type="button"
                  onClick={speech.resume}
                  className="btn-ac btn-ac-primary min-h-[48px] px-4 text-sm"
                >
                  <Play className="h-4 w-4" />
                  <span>{t.common.resume}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => speakNow(lastSpoken || composerText, 'speech-repeat')}
                disabled={!lastSpoken && !composerText.trim()}
                className="btn-ac btn-ac-surface min-h-[48px] px-4 text-sm"
              >
                <RotateCcw className="h-4 w-4 text-[#24B32B]" />
                <span>{t.speech.repeat}</span>
              </button>

              <button
                type="button"
                onClick={speech.stop}
                disabled={!speech.isSpeaking && !speech.isPaused && !speech.isLoadingAudio}
                className="btn-ac btn-ac-surface min-h-[48px] px-4 text-sm"
              >
                <Square className="h-4 w-4" />
                <span>{t.common.stop}</span>
              </button>
            </div>
          </div>

          {/* Visual 6-Category Quick Communication Board */}
          <div className="surface-card rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#24262B]">
              {t.speech.quickBoardTitle}
            </h2>

            <div
              role="tablist"
              aria-label="Communication phrase categories"
              className="flex flex-wrap gap-2"
            >
              {CATEGORIES.map((cat) => {
                const active = activeCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveCategory(cat)}
                    className={`btn-ac btn-ac-sm px-3.5 text-xs sm:text-sm ${
                      active ? 'btn-ac-primary' : 'btn-ac-surface'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {visiblePhrases.map((phrase) => {
                const isEditing = editingId === phrase.id;
                const isEmergency = phrase.category === 'Emergency';
                const isThisSpeaking = speech.activeId === `phrase-${phrase.id}` && speech.isSpeaking;
                return (
                  <div
                    key={phrase.id}
                    className={`rounded-xl border p-2 transition-colors ${
                      isThisSpeaking
                        ? 'border-[#24B32B] bg-[#E8F6E8]'
                        : isEmergency
                          ? 'border-red-200 bg-red-50/70 hover:border-red-300'
                          : 'border-[#E2E8EC] bg-[#F2F8FC] hover:border-[#24B32B] hover:bg-white'
                    }`}
                  >
                    {isEditing ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          className="h-10 flex-1 rounded-lg border border-[#E2E8EC] bg-white px-3 text-sm text-[#24262B] focus:border-[#24B32B] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(phrase.id)}
                          aria-label="Save edited phrase"
                          className="btn-ac btn-ac-primary !min-h-[40px] h-10 w-10 p-0"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setComposerText(phrase.text);
                            speakNow(phrase.text, `phrase-${phrase.id}`);
                          }}
                          className="flex flex-1 min-h-[48px] items-center gap-3 rounded-lg px-2.5 py-1.5 text-left font-display text-sm sm:text-base font-semibold text-[#24262B]"
                        >
                          {isThisSpeaking ? (
                            <SoundWaveIcon active />
                          ) : (
                            <Volume2
                              className={`h-5 w-5 shrink-0 ${
                                isEmergency ? 'text-red-600' : 'text-[#24B32B]'
                              }`}
                              aria-hidden="true"
                            />
                          )}
                          <span>{phrase.text}</span>
                        </button>

                        {phrase.isCustom && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(phrase.id);
                                setEditingText(phrase.text);
                              }}
                              aria-label={`Edit phrase ${phrase.text}`}
                              className="p-2 text-[#777D87] hover:text-[#24262B]"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCustom(phrase.id)}
                              aria-label={`Delete phrase ${phrase.text}`}
                              className="p-2 text-[#777D87] hover:text-red-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Right: Save Custom Phrases + Dark Charcoal Voice Panel */}
        <aside className="space-y-5">
          <div className="surface-card rounded-2xl p-6 space-y-3.5">
            <h2 className="font-display text-lg font-bold text-[#24262B]">
              {t.speech.saveCustomTitle}
            </h2>

            <div className="space-y-2.5">
              <div>
                <label htmlFor="custom-phrase-text" className="sr-only">
                  Custom phrase sentence
                </label>
                <input
                  id="custom-phrase-text"
                  type="text"
                  value={newPhraseText}
                  onChange={(e) => setNewPhraseText(e.target.value)}
                  placeholder="e.g., मुझे पानी चाहिए।"
                  className="h-11 w-full rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] px-3.5 text-sm text-[#24262B] placeholder:text-[#777D87] focus:border-[#24B32B] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="custom-phrase-cat" className="block text-xs font-semibold text-[#777D87] mb-1">
                  {t.speech.categoryLabel}
                </label>
                <select
                  id="custom-phrase-cat"
                  value={newPhraseCat}
                  onChange={(e) => setNewPhraseCat(e.target.value as SpeechBoardCategory)}
                  className="h-11 w-full rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] px-3 text-sm text-[#24262B] focus:border-[#24B32B] focus:outline-none"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={handleAddCustomPhrase}
                disabled={!newPhraseText.trim()}
                className="btn-ac btn-ac-primary w-full text-sm"
              >
                <Plus className="h-4 w-4" />
                <span>{t.speech.addToBoard}</span>
              </button>
            </div>
          </div>

          <div className="surface-charcoal rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-white">
              {t.speech.voiceSettingsTitle}
            </h2>

            <div>
              <p className="text-xs font-semibold text-white/75 mb-1.5">{t.speech.speechLanguageLabel}</p>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { code: 'hinglish' as AppUiLanguage, label: t.settings.hinglishOption },
                    { code: 'hindi' as AppUiLanguage, label: 'हिन्दी' },
                    { code: 'english' as AppUiLanguage, label: t.settings.englishOption },
                  ]
                ).map((lang) => (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => updateSettings({ speechLanguage: lang.code })}
                    aria-pressed={normalizeAppLanguage(settings.speechLanguage) === lang.code}
                    className={`rounded-xl py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      normalizeAppLanguage(settings.speechLanguage) === lang.code
                        ? 'bg-[#24B32B] text-white'
                        : 'bg-[#383B43] text-white/80 hover:text-white'
                    }`}
                  >
                    {lang.label}
                  </button>
                ))}
              </div>
            </div>

            {speech.voices.length > 0 && (
              <div>
                <label htmlFor="speech-voice-select" className="block text-xs font-semibold text-white/75 mb-1">
                  System Voice
                </label>
                <select
                  id="speech-voice-select"
                  value={settings.voiceURI}
                  onChange={(e) => speech.setVoice(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#383B43] px-3 py-2 text-xs text-white focus:border-[#24B32B] focus:outline-none"
                >
                  <option value="">Automatic Best Indian Hindi / English</option>
                  {speech.voices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <div className="flex justify-between text-xs font-semibold text-white mb-1">
                <label htmlFor="speech-speed">Speech Speed</label>
                <span className="font-mono text-[#7CE582]">{settings.speechRate.toFixed(1)}x</span>
              </div>
              <input
                id="speech-speed"
                type="range"
                min={0.6}
                max={1.6}
                step={0.1}
                value={settings.speechRate}
                onChange={(e) => speech.setRate(Number(e.target.value))}
                className="w-full accent-[#24B32B]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold text-white mb-1">
                <label htmlFor="speech-vol">Speech Volume</label>
                <span className="font-mono text-[#7CE582]">{Math.round(settings.speechVolume * 100)}%</span>
              </div>
              <input
                id="speech-vol"
                type="range"
                min={0.2}
                max={1}
                step={0.1}
                value={settings.speechVolume}
                onChange={(e) => updateSettings({ speechVolume: Number(e.target.value) })}
                className="w-full accent-[#24B32B]"
              />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
