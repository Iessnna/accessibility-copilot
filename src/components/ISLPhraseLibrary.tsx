import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownAZ,
  CheckCircle2,
  Clock,
  Flame,
  Play,
  Search,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import {
  getEmergencyISLPhrases,
  ISL_CATEGORIES,
  ISL_PHRASE_LIBRARY,
  searchISLPhrases,
  type ISLPhraseCategoryId,
  type ISLPhraseEntry,
  type ISLPhraseSortMode,
} from '../sign/islPhraseLibrary';
import { useSpeechSynthesis } from '../hooks/useSpeechSynthesis';
import { useSettings } from '../context/SettingsContext';
import type { SignLanguageCode } from '../types/communication';

const FAVORITES_KEY = 'ac_isl_favorites_v1';
const RECENT_KEY = 'ac_isl_recent_v1';
const USAGE_KEY = 'ac_isl_usage_v1';

type ActiveTab =
  | 'all'
  | 'emergency'
  | 'favorites'
  | 'recent'
  | 'frequent'
  | ISLPhraseCategoryId;

interface ISLPhraseLibraryProps {
  signLanguage: SignLanguageCode;
  activePhraseId?: string | null;
  onSelectPhrase: (phrase: ISLPhraseEntry) => void;
  compact?: boolean;
  title?: string;
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function ISLPhraseLibrary({
  signLanguage,
  activePhraseId,
  onSelectPhrase,
  compact = false,
  title,
}: ISLPhraseLibraryProps) {
  const { settings } = useSettings();
  const speech = useSpeechSynthesis();
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<ActiveTab>('all');
  const [sortMode, setSortMode] = useState<ISLPhraseSortMode>('default');
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() =>
    loadJson<string[]>(FAVORITES_KEY, ['hello', 'thank-you', 'i-need-help', 'water'])
  );
  const [recentIds, setRecentIds] = useState<string[]>(() =>
    loadJson<string[]>(RECENT_KEY, [])
  );
  const [usageCounts, setUsageCounts] = useState<Record<string, number>>(() =>
    loadJson<Record<string, number>>(USAGE_KEY, {})
  );

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(favoriteIds));
    } catch {
      // Ignore storage quota issues
    }
  }, [favoriteIds]);

  useEffect(() => {
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(recentIds));
    } catch {
      // Ignore storage quota issues
    }
  }, [recentIds]);

  useEffect(() => {
    try {
      localStorage.setItem(USAGE_KEY, JSON.stringify(usageCounts));
    } catch {
      // Ignore storage quota issues
    }
  }, [usageCounts]);

  const emergencyPhrases = useMemo(() => getEmergencyISLPhrases().slice(0, 6), []);

  const filteredPhrases = useMemo(
    () =>
      searchISLPhrases(ISL_PHRASE_LIBRARY, {
        query,
        category: activeTab,
        sortMode,
        favoriteIds,
        recentIds,
        usageCounts,
      }),
    [query, activeTab, sortMode, favoriteIds, recentIds, usageCounts]
  );

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const handleTriggerPhrase = (phrase: ISLPhraseEntry) => {
    setRecentIds((prev) => [phrase.id, ...prev.filter((id) => id !== phrase.id)].slice(0, 20));
    setUsageCounts((prev) => ({
      ...prev,
      [phrase.id]: (prev[phrase.id] ?? 0) + 1,
    }));
    onSelectPhrase(phrase);
  };

  const handleSpeakPhrase = (e: React.MouseEvent, phrase: ISLPhraseEntry) => {
    e.stopPropagation();
    const spokenText =
      settings.speechLanguage === 'hindi'
        ? phrase.hindi
        : settings.speechLanguage === 'hinglish'
          ? phrase.hinglish
          : phrase.english;
    void speech.speak(spokenText, {
      language: settings.speechLanguage,
      id: `isl-phrase-${phrase.id}`,
    });
  };

  const handleToggleFavorite = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setFavoriteIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [id, ...prev]
    );
  };

  const displayedPhrases = compact && !query && activeTab === 'all'
    ? filteredPhrases.slice(0, 24)
    : filteredPhrases;

  return (
    <section
      aria-label={`Verified ${signLanguage} Starter Phrases Library`}
      className="surface-card rounded-2xl p-5 sm:p-6 space-y-5"
      data-testid="isl-phrase-library"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#24262B]">
            {title || `ISL Quick Talk · ${signLanguage} Phrases`}
          </h2>
          <p className="mt-0.5 text-xs text-[#777D87]">
            {ISL_PHRASE_LIBRARY.length} verified everyday signs · Tap any card to sign or speak aloud
          </p>
        </div>

        <button
          type="button"
          onClick={() => setSortMode((prev) => (prev === 'alpha' ? 'default' : 'alpha'))}
          aria-pressed={sortMode === 'alpha'}
          className={`btn-ac btn-ac-sm px-3.5 text-xs whitespace-nowrap ${
            sortMode === 'alpha' ? 'btn-ac-primary' : 'btn-ac-surface'
          }`}
        >
          <ArrowDownAZ className="h-4 w-4" />
          <span>{sortMode === 'alpha' ? 'A–Z Active' : 'Sort A–Z'}</span>
        </button>
      </div>

      {/* Emergency Quick-Access Strip */}
      <div className="rounded-xl border border-red-200 bg-red-50/70 p-3.5">
        <div className="mb-2.5 flex items-center gap-2 text-xs font-bold text-red-700">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>Emergency Quick Access</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {emergencyPhrases.map((phrase) => (
            <button
              key={phrase.id}
              type="button"
              onClick={() => handleTriggerPhrase(phrase)}
              className={`btn-ac btn-ac-sm px-3.5 text-xs whitespace-nowrap ${
                activePhraseId === phrase.id ? 'btn-ac-primary' : 'btn-ac-surface'
              }`}
            >
              <Play className="h-3.5 w-3.5 text-[#24B32B]" />
              <span>{phrase.english}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Live Search Input */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#777D87]" />
        <label htmlFor="isl-phrase-search" className="sr-only">
          Search verified sign phrases in English, Hindi, or Hinglish
        </label>
        <input
          id="isl-phrase-search"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search phrases in English, हिन्दी, or Hinglish (e.g. water, paani, doctor)..."
          className="h-11 w-full rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] pl-11 pr-10 text-sm text-[#24262B] placeholder:text-[#777D87] focus:border-[#24B32B] focus:bg-white focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#777D87] hover:text-[#24262B]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Smart Collection Tabs & Category Filters */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Quick collections">
          {(
            [
              { id: 'all', label: `All (${ISL_PHRASE_LIBRARY.length})` },
              { id: 'favorites', label: `Favorites (${favoriteIds.length})`, icon: Star },
              { id: 'recent', label: `Recent (${recentIds.length})`, icon: Clock },
              { id: 'frequent', label: 'Frequent', icon: Flame },
              { id: 'emergency', label: 'Emergency', icon: AlertTriangle },
            ] as const
          ).map((tab) => {
            const isActive = activeTab === tab.id;
            const Icon = 'icon' in tab ? tab.icon : null;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#24B32B] text-white'
                    : 'border border-[#E2E8EC] bg-[#F2F8FC] text-[#24262B] hover:border-[#24B32B] hover:text-[#168C24]'
                }`}
              >
                {Icon && <Icon className="h-3.5 w-3.5" />}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Phrase categories">
          {ISL_CATEGORIES.map((cat) => {
            const isActive = activeTab === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => setActiveTab(cat.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#E8F6E8] text-[#168C24] border border-[#24B32B]'
                    : 'bg-transparent text-[#777D87] hover:bg-[#F2F8FC] hover:text-[#24262B]'
                }`}
              >
                {compact ? cat.shortLabel : cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Phrase Cards Grid */}
      {displayedPhrases.length === 0 ? (
        <div className="rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] px-4 py-10 text-center">
          <p className="text-sm font-semibold text-[#24262B]">No matching phrases found.</p>
          <p className="mt-1 text-xs text-[#777D87]">
            Try another keyword or type any custom sentence above.
          </p>
        </div>
      ) : (
        <div
          className={`grid gap-3 ${
            compact
              ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 max-h-[380px] overflow-y-auto pr-1'
              : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
          }`}
        >
          {displayedPhrases.map((phrase) => {
            const isSelected = activePhraseId === phrase.id;
            const isFav = favoriteSet.has(phrase.id);
            const glosses = phrase.glossIdsByLang[signLanguage];

            return (
              <div
                key={phrase.id}
                role="button"
                tabIndex={0}
                onClick={() => handleTriggerPhrase(phrase)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleTriggerPhrase(phrase);
                  }
                }}
                aria-label={`Sign ${phrase.english} (${phrase.hindi}) on 3D avatar`}
                className={`group flex flex-col justify-between rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-[#24B32B] bg-[#E8F6E8]'
                    : 'border-[#E2E8EC] bg-white hover:border-[#24B32B]/60 hover:bg-[#F2F8FC]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#24262B] leading-snug">
                      {phrase.english}
                    </p>
                    <p className="mt-0.5 text-xs text-[#777D87] truncate">
                      {phrase.hindi} · {phrase.hinglish}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => handleSpeakPhrase(e, phrase)}
                      aria-label={`Speak "${phrase.english}" aloud`}
                      className="rounded-lg p-1.5 text-[#168C24] hover:bg-[#E8F6E8] transition-colors"
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleToggleFavorite(e, phrase.id)}
                      aria-label={isFav ? `Remove ${phrase.english} from favorites` : `Save ${phrase.english} to favorites`}
                      aria-pressed={isFav}
                      className={`rounded-lg p-1.5 transition-colors ${
                        isFav
                          ? 'text-[#24B32B]'
                          : 'text-[#777D87]/50 hover:text-[#24262B]'
                      }`}
                    >
                      <Star className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-[#777D87] truncate">
                    {glosses.join(' · ')}
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-[#168C24]">
                    {phrase.verified && <CheckCircle2 className="h-3.5 w-3.5 text-[#24B32B]" />}
                    <span>Sign</span>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {compact && !query && activeTab === 'all' && filteredPhrases.length > 24 && (
        <p className="text-center text-xs text-[#777D87]">
          Showing 24 of {filteredPhrases.length} verified phrases. Choose a category or search above to browse all.
        </p>
      )}
    </section>
  );
}
