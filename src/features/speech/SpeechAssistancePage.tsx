import { useEffect, useState } from 'react';
import {
  Check,
  Edit3,
  Plus,
  RotateCcw,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';
import {
  getAvailableVoices,
  inspectHindiVoiceSupport,
  speakAloud,
  stopSpeaking,
  subscribeToVoicesChanged,
} from '../../services/speechService';
import type {
  HindiVoiceDiagnostics,
  SavedSpeechPhrase,
  SpeechBoardCategory,
  SpokenLanguage,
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
  { id: 'sp-4', category: 'Food & Water', text: 'Mujhe paani chahiye, please.' },
  { id: 'sp-5', category: 'Food & Water', text: 'I am hungry.' },
  { id: 'sp-6', category: 'Food & Water', text: 'No more food, thank you.' },
  { id: 'sp-7', category: 'Medical Assistance', text: 'Meri tabiyat theek nahi lag rahi hai.' },
  { id: 'sp-8', category: 'Medical Assistance', text: 'I need a doctor.' },
  { id: 'sp-9', category: 'Medical Assistance', text: 'I am in pain and need medicine.' },
  { id: 'sp-10', category: 'Emotions', text: 'I am feeling comfortable and calm.' },
  { id: 'sp-11', category: 'Emotions', text: 'I am tired and need to rest.' },
  { id: 'sp-12', category: 'Emotions', text: 'I am happy to talk with you.' },
  { id: 'sp-13', category: 'Emergency', text: 'Emergency! Please call someone immediately.' },
  { id: 'sp-14', category: 'Emergency', text: 'Please call an ambulance right now.' },
  { id: 'sp-15', category: 'Emergency', text: 'Please help me contact my family.' },
  { id: 'sp-16', category: 'Everyday Conversation', text: 'Namaste! Dhanyavaad mere saath dhairy rakhne ke liye.' },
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
  const [composerText, setComposerText] = useState('');
  const [lastSpoken, setLastSpoken] = useState('');
  const [activeCategory, setActiveCategory] = useState<SpeechBoardCategory>('Basic Needs');
  const [customPhrases, setCustomPhrases] = useState<SavedSpeechPhrase[]>(loadCustomPhrases);

  const [newPhraseText, setNewPhraseText] = useState('');
  const [newPhraseCat, setNewPhraseCat] = useState<SpeechBoardCategory>('Basic Needs');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [hindiDiag, setHindiDiag] = useState<HindiVoiceDiagnostics>(() =>
    inspectHindiVoiceSupport()
  );

  useEffect(() => {
    const loadVoices = () => {
      setVoices(getAvailableVoices());
      setHindiDiag(inspectHindiVoiceSupport());
    };
    loadVoices();
    return subscribeToVoicesChanged(loadVoices);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(CUSTOM_PHRASES_KEY, JSON.stringify(customPhrases));
    } catch {
      // Ignore storage quota errors
    }
  }, [customPhrases]);

  useEffect(() => {
    return () => stopSpeaking();
  }, []);

  const speakNow = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setLastSpoken(clean);
    speakAloud(clean, {
      lang: settings.speechLanguage,
      rate: settings.speechRate,
      volume: settings.speechVolume,
      voiceURI: settings.voiceURI,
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
        <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#FF4D9D]">
          Speech Assistance · Natural Indian Hindi & English TTS
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#F7F4F7]">
          Type or Tap to Speak Naturally
        </h1>
      </div>

      {(settings.speechLanguage === 'hindi' || settings.speechLanguage === 'hinglish') &&
        !hindiDiag.hasHindiVoice && (
          <div
            role="status"
            className="rounded-xl border border-[#D946EF]/35 bg-[#D946EF]/10 px-4 py-3 text-xs leading-relaxed text-[#F7F4F7]"
          >
            <strong className="text-[#D946EF]">Voice notice:</strong> {hindiDiag.statusMessage}
          </div>
        )}

      <div className="grid grid-cols-1 lg:grid-cols-[1.4fr_0.9fr] gap-5 items-start">
        {/* Left: Large Text-to-Speech Composer + Visual Quick Board */}
        <section className="space-y-5">
          <div className="liquid-surface rounded-2xl p-5 space-y-4">
            <label
              htmlFor="speech-composer"
              className="block font-display text-base font-bold text-[#F7F4F7]"
            >
              What would you like to say?
            </label>
            <textarea
              id="speech-composer"
              rows={3}
              value={composerText}
              onChange={(e) => setComposerText(e.target.value)}
              placeholder="Type your sentence in English, Hindi, or Hinglish and tap Speak Aloud..."
              className="w-full rounded-xl border border-[#F7F4F7]/15 bg-[#201D24] p-4 text-lg font-medium text-[#F7F4F7] placeholder:text-[#A6A1AA]/70 focus:border-[#FF2D75] focus:outline-none"
            />

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => speakNow(composerText)}
                disabled={!composerText.trim()}
                className="btn-3d btn-3d-primary min-h-[52px] px-6 py-3 text-base disabled:opacity-45"
              >
                <Volume2 className="h-5 w-5" />
                <span>Speak Aloud</span>
              </button>

              <button
                type="button"
                onClick={() => speakNow(lastSpoken || composerText)}
                disabled={!lastSpoken && !composerText.trim()}
                className="btn-3d btn-3d-surface min-h-[52px] px-4 py-3 text-sm disabled:opacity-40"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Repeat</span>
              </button>

              <button
                type="button"
                onClick={() => stopSpeaking()}
                className="btn-3d btn-3d-surface min-h-[52px] px-4 py-3 text-sm"
              >
                <Square className="h-4 w-4" />
                <span>Stop</span>
              </button>
            </div>
          </div>

          {/* Visual 6-Category Quick Communication Board */}
          <div className="liquid-surface rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#F7F4F7]">
              Quick Communication Board
            </h2>

            <div
              role="tablist"
              aria-label="Communication phrase categories"
              className="flex flex-wrap gap-2"
            >
              {CATEGORIES.map((cat) => {
                const active = activeCategory === cat;
                const isEmergency = cat === 'Emergency';
                return (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveCategory(cat)}
                    className={`btn-3d !min-h-[42px] px-3.5 py-2 text-xs sm:text-sm ${
                      active
                        ? isEmergency
                          ? 'btn-3d-primary'
                          : 'btn-3d-secondary'
                        : 'btn-3d-surface'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {visiblePhrases.map((phrase) => {
                const isEditing = editingId === phrase.id;
                const isEmergency = phrase.category === 'Emergency';
                return (
                  <div
                    key={phrase.id}
                    className={`rounded-xl border p-2.5 ${
                      isEmergency
                        ? 'border-[#FF2D75]/45 bg-[#FF2D75]/10'
                        : 'border-[#F7F4F7]/10 bg-[#201D24]'
                    }`}
                  >
                    {isEditing ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          className="h-10 flex-1 rounded-lg border border-[#F7F4F7]/20 bg-[#151419] px-3 text-sm text-[#F7F4F7]"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(phrase.id)}
                          aria-label="Save edited phrase"
                          className="btn-3d btn-3d-primary !min-h-[40px] h-10 w-10 p-0"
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
                            speakNow(phrase.text);
                          }}
                          className="flex flex-1 min-h-[52px] items-center gap-3 rounded-lg px-2.5 py-1.5 text-left font-display text-sm sm:text-base font-bold text-[#F7F4F7] hover:bg-[#F7F4F7]/5 transition-colors"
                        >
                          <Volume2
                            className={`h-5 w-5 shrink-0 ${
                              isEmergency ? 'text-[#FF4D9D]' : 'text-[#D946EF]'
                            }`}
                            aria-hidden="true"
                          />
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
                              className="p-2 text-[#A6A1AA] hover:text-[#F7F4F7]"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCustom(phrase.id)}
                              aria-label={`Delete phrase ${phrase.text}`}
                              className="p-2 text-[#A6A1AA] hover:text-[#FF4D9D]"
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

        {/* Right: Save Custom Phrases + Voice Customization */}
        <aside className="space-y-4">
          <div className="liquid-surface rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-lg font-bold text-[#F7F4F7]">
              Save a Custom Phrase
            </h2>
            <p className="text-xs text-[#A6A1AA]">
              Saved phrases persist locally on your device so you can tap them anytime, even offline.
            </p>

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
                  placeholder="e.g., Mujhe peanuts se allergy hai."
                  className="h-11 w-full rounded-xl border border-[#F7F4F7]/15 bg-[#201D24] px-3.5 text-sm text-[#F7F4F7] placeholder:text-[#A6A1AA]/70 focus:border-[#FF2D75] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="custom-phrase-cat" className="block text-xs font-semibold text-[#A6A1AA] mb-1">
                  Category
                </label>
                <select
                  id="custom-phrase-cat"
                  value={newPhraseCat}
                  onChange={(e) => setNewPhraseCat(e.target.value as SpeechBoardCategory)}
                  className="h-11 w-full rounded-xl border border-[#F7F4F7]/15 bg-[#201D24] px-3 text-sm text-[#F7F4F7]"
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
                className="btn-3d btn-3d-primary w-full text-sm disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
                <span>Add to Quick Board</span>
              </button>
            </div>
          </div>

          <div className="liquid-surface rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#F7F4F7]">
              Voice Customization
            </h2>

            <div>
              <p className="text-xs font-semibold text-[#A6A1AA] mb-1.5">Speech Language</p>
              <div className="grid grid-cols-3 gap-1.5">
                {(['hinglish', 'hindi', 'english'] as SpokenLanguage[]).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => updateSettings({ speechLanguage: lang })}
                    aria-pressed={settings.speechLanguage === lang}
                    className={`rounded-lg py-2 text-xs font-bold capitalize transition-colors ${
                      settings.speechLanguage === lang
                        ? 'bg-[#FF2D75] text-[#F7F4F7]'
                        : 'border border-[#F7F4F7]/12 bg-[#201D24] text-[#A6A1AA] hover:text-[#F7F4F7]'
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>
            </div>

            {voices.length > 0 && (
              <div>
                <label htmlFor="speech-voice-select" className="block text-xs font-semibold text-[#A6A1AA] mb-1">
                  System Voice
                </label>
                <select
                  id="speech-voice-select"
                  value={settings.voiceURI}
                  onChange={(e) => updateSettings({ voiceURI: e.target.value })}
                  className="w-full rounded-xl border border-[#F7F4F7]/15 bg-[#201D24] px-3 py-2 text-xs text-[#F7F4F7]"
                >
                  <option value="">Automatic Indian Hindi / English Match</option>
                  {voices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <div className="flex justify-between text-xs font-semibold text-[#F7F4F7] mb-1">
                <label htmlFor="speech-speed">Speech Speed</label>
                <span className="font-mono text-[#A6A1AA]">{settings.speechRate.toFixed(1)}x</span>
              </div>
              <input
                id="speech-speed"
                type="range"
                min={0.6}
                max={1.6}
                step={0.1}
                value={settings.speechRate}
                onChange={(e) => updateSettings({ speechRate: Number(e.target.value) })}
                className="w-full accent-[#FF2D75]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold text-[#F7F4F7] mb-1">
                <label htmlFor="speech-vol">Speech Volume</label>
                <span className="font-mono text-[#A6A1AA]">{Math.round(settings.speechVolume * 100)}%</span>
              </div>
              <input
                id="speech-vol"
                type="range"
                min={0.2}
                max={1}
                step={0.1}
                value={settings.speechVolume}
                onChange={(e) => updateSettings({ speechVolume: Number(e.target.value) })}
                className="w-full accent-[#D946EF]"
              />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
