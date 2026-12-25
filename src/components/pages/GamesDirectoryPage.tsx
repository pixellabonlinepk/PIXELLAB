import React, { useState, useMemo } from 'react';
import {
  Gamepad2,
  Sparkles,
  Search,
  Play,
  Brain,
  ChevronRight,
  Puzzle,
  Grid3X3,
  X as XIcon,
  Layers,
  Eye,
  Compass,
  Swords,
  Gauge,
  Gem,
  Zap,
  Rocket,
} from 'lucide-react';
import { GAMES_CATALOG, GameItem } from '../../data/gamesData';

interface GamesDirectoryPageProps {
  onSelectGame: (slug: string) => void;
  onExploreTools: () => void;
}

export const GamesDirectoryPage: React.FC<GamesDirectoryPageProps> = ({
  onSelectGame,
}) => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [spotlightSlug, setSpotlightSlug] = useState<string>('street-fighter-arena');

  const arcadeGames = useMemo(
    () => GAMES_CATALOG.filter((g) => g.isNewArcade),
    []
  );
  const classicGames = useMemo(
    () => GAMES_CATALOG.filter((g) => !g.isNewArcade),
    []
  );

  const spotlightGame: GameItem =
    arcadeGames.find((g) => g.slug === spotlightSlug) || arcadeGames[0];

  const CATEGORIES: { id: string; label: string }[] = [
    { id: 'all', label: 'All Games' },
    { id: 'Arcade & Action', label: 'Arcade & Action' },
    { id: 'Visual & Puzzle', label: 'Visual & Puzzle' },
    { id: 'Logic & Numbers', label: 'Logic & Numbers' },
    { id: 'Classic Casual', label: 'Classic Casual' },
    { id: 'Word & Memory', label: 'Word & Memory' },
  ];

  const filteredArcade = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return arcadeGames.filter((game) => {
      const catOk = selectedCategory === 'all' || game.category === selectedCategory;
      const searchOk =
        !q ||
        game.title.toLowerCase().includes(q) ||
        game.tagline.toLowerCase().includes(q) ||
        game.shortDescription.toLowerCase().includes(q);
      return catOk && searchOk;
    });
  }, [arcadeGames, searchQuery, selectedCategory]);

  const filteredClassic = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return classicGames.filter((game) => {
      const catOk = selectedCategory === 'all' || game.category === selectedCategory;
      const searchOk =
        !q ||
        game.title.toLowerCase().includes(q) ||
        game.tagline.toLowerCase().includes(q) ||
        game.shortDescription.toLowerCase().includes(q);
      return catOk && searchOk;
    });
  }, [classicGames, searchQuery, selectedCategory]);

  const renderCardIcon = (iconName: string) => {
    switch (iconName) {
      case 'Swords':
        return <Swords className="w-5 h-5" />;
      case 'Gauge':
        return <Gauge className="w-5 h-5" />;
      case 'Gem':
        return <Gem className="w-5 h-5" />;
      case 'Zap':
        return <Zap className="w-5 h-5" />;
      case 'Rocket':
        return <Rocket className="w-5 h-5" />;
      case 'Puzzle':
        return <Puzzle className="w-5 h-5" />;
      case 'Grid3X3':
        return <Grid3X3 className="w-5 h-5" />;
      case 'Sparkles':
        return <Sparkles className="w-5 h-5" />;
      case 'X':
        return <XIcon className="w-5 h-5" />;
      case 'Layers':
        return <Layers className="w-5 h-5" />;
      case 'Eye':
        return <Eye className="w-5 h-5" />;
      case 'Search':
        return <Search className="w-5 h-5" />;
      case 'Compass':
        return <Compass className="w-5 h-5" />;
      default:
        return <Gamepad2 className="w-5 h-5" />;
    }
  };

  return (
    <div className="bg-[#090B10] text-slate-100 min-h-[calc(100vh-4rem)]">
      <div className="py-8 sm:py-12 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Featured Dark Gaming Hero Spotlight */}
        <section className="relative rounded-3xl overflow-hidden border border-white/10 bg-slate-900 mb-10 shadow-2xl">
          <div className={`relative min-h-[340px] sm:min-h-[400px] bg-gradient-to-br ${spotlightGame.color}`}>
            {spotlightGame.thumbnail && (
              <img
                src={spotlightGame.thumbnail}
                alt={`${spotlightGame.title} featured artwork`}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-300"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-[#090B10] via-[#090B10]/80 to-[#090B10]/20" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#090B10] via-transparent to-transparent" />

            <div className="relative z-10 p-6 sm:p-10 lg:p-12 flex flex-col justify-end min-h-[340px] sm:min-h-[400px] max-w-2xl">
              <div className="text-xs font-bold uppercase tracking-wider text-cyan-400 mb-2 flex items-center gap-2">
                <Gamepad2 className="w-4 h-4" />
                <span>PIXAL LAB Arcade</span>
              </div>

              <h1 className="text-3xl sm:text-5xl font-black font-display text-white tracking-tight leading-[1.08] mb-3">
                {spotlightGame.title}
              </h1>

              <p className="text-sm sm:text-base text-slate-300 leading-relaxed mb-6 max-w-xl">
                {spotlightGame.shortDescription}
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onSelectGame(spotlightGame.slug)}
                  className="px-7 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 text-sm font-extrabold flex items-center gap-2 shadow-lg shadow-cyan-500/25 active:scale-95 transition-all cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Play Now</span>
                </button>
                <span className="text-xs text-slate-300">
                  {spotlightGame.difficulty} · {spotlightGame.playerMode} · {spotlightGame.estimatedMinutes}
                </span>
              </div>
            </div>
          </div>

          {/* Interactive 5-Game Switcher Bar */}
          <div className="bg-slate-950/95 border-t border-white/10 p-2.5 sm:p-3 grid grid-cols-2 sm:grid-cols-5 gap-2">
            {arcadeGames.map((game) => {
              const active = game.slug === spotlightGame.slug;
              return (
                <button
                  key={game.id}
                  type="button"
                  onClick={() => setSpotlightSlug(game.slug)}
                  className={`flex items-center gap-2.5 p-2 rounded-xl text-left border transition-all cursor-pointer ${
                    active
                      ? 'bg-slate-800 border-cyan-400/60 text-white'
                      : 'bg-slate-900/60 border-transparent text-slate-400 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  <div className={`w-9 h-9 rounded-lg bg-gradient-to-tr ${game.color} text-white flex items-center justify-center shrink-0`}>
                    {renderCardIcon(game.icon)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{game.title}</div>
                    <div className="text-[10px] text-slate-400 truncate">{game.badge}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Search & Filter Toolbar */}
        <div className="bg-slate-900/80 border border-white/10 p-3.5 sm:p-4 rounded-2xl mb-10 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search arcade & puzzle games..."
              className="w-full pl-10 pr-14 py-2.5 rounded-xl text-xs sm:text-sm bg-slate-950 border border-white/10 text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                  selectedCategory === cat.id
                    ? 'bg-cyan-500 text-slate-950 font-bold'
                    : 'bg-slate-950/70 text-slate-300 hover:bg-slate-800 border border-white/10'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* 5 Featured Arcade Games */}
        {filteredArcade.length > 0 && (
          <section className="mb-14">
            <div className="flex items-end justify-between mb-6 gap-4">
              <div>
                <h2 className="text-2xl sm:text-3xl font-black font-display text-white tracking-tight">
                  Featured Arcade Games
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-1">
                  Instant browser play on desktop and mobile. No downloads or sign-in required.
                </p>
              </div>
              <span className="hidden sm:inline text-xs font-mono text-slate-400 tabular-nums">
                {filteredArcade.length} titles
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredArcade.map((game) => (
                <article
                  key={game.id}
                  onClick={() => onSelectGame(game.slug)}
                  className="bg-slate-900/90 border border-white/10 hover:border-cyan-400/50 rounded-2xl overflow-hidden cursor-pointer hover:-translate-y-1 transition-all duration-200 group flex flex-col justify-between shadow-lg hover:shadow-cyan-500/10"
                >
                  <div>
                    <div className={`relative aspect-video bg-gradient-to-br ${game.color} overflow-hidden`}>
                      {game.thumbnail && (
                        <img
                          src={game.thumbnail}
                          alt={`${game.title} game cover`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-transparent to-transparent" />
                    </div>

                    <div className="p-5">
                      <div className="text-[11px] font-semibold text-cyan-400 mb-1.5 flex items-center justify-between">
                        <span>{game.badge || game.category}</span>
                        <span className="text-slate-400">{game.playerMode}</span>
                      </div>

                      <h3 className="text-lg font-extrabold font-display text-white group-hover:text-cyan-300 transition-colors mb-1.5">
                        {game.title}
                      </h3>

                      <p className="text-xs sm:text-sm text-slate-400 leading-relaxed line-clamp-2">
                        {game.shortDescription}
                      </p>
                    </div>
                  </div>

                  <div className="px-5 pb-5 pt-2 flex items-center justify-between gap-3">
                    <span className="text-[11px] text-slate-400 font-mono">
                      {game.difficulty} · {game.estimatedMinutes}
                    </span>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectGame(game.slug);
                      }}
                      className="px-4 py-2 rounded-xl text-xs font-extrabold text-slate-950 bg-gradient-to-r from-cyan-400 to-blue-500 hover:from-cyan-300 hover:to-blue-400 flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Play Now</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Preserved Classic Puzzle & Brain Games */}
        {filteredClassic.length > 0 && (
          <section className="mb-14">
            <div className="flex items-end justify-between mb-6 gap-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold font-display text-white tracking-tight flex items-center gap-2">
                  <Brain className="w-5 h-5 text-indigo-400" />
                  <span>Classic Puzzle & Brain Games</span>
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-1">
                  Strategy, memory, number logic, and visual puzzle favorites.
                </p>
              </div>
              <span className="hidden sm:inline text-xs font-mono text-slate-400 tabular-nums">
                {filteredClassic.length} titles
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {filteredClassic.map((game) => (
                <article
                  key={game.id}
                  onClick={() => onSelectGame(game.slug)}
                  className="bg-slate-900/75 border border-white/10 hover:border-indigo-400/50 rounded-2xl p-5 cursor-pointer hover:-translate-y-1 transition-all duration-200 flex flex-col justify-between group"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="text-[11px] font-semibold text-indigo-300">
                        {game.category}
                      </span>
                      <span className="text-[11px] text-slate-500">{game.difficulty}</span>
                    </div>

                    <div
                      className={`w-11 h-11 rounded-xl bg-gradient-to-tr ${game.color} text-white flex items-center justify-center mb-4 shadow-md group-hover:scale-105 transition-transform`}
                    >
                      {renderCardIcon(game.icon)}
                    </div>

                    <h3 className="text-base font-bold font-display text-white group-hover:text-indigo-300 transition-colors mb-1.5">
                      {game.title}
                    </h3>
                    <p className="text-xs text-slate-400 leading-relaxed line-clamp-3 mb-4">
                      {game.shortDescription}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectGame(game.slug);
                    }}
                    className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Play Now</span>
                    <ChevronRight className="w-3.5 h-3.5 opacity-80" />
                  </button>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Empty Search State */}
        {filteredArcade.length === 0 && filteredClassic.length === 0 && (
          <div className="text-center py-14 bg-slate-900/70 rounded-3xl border border-white/10 max-w-lg mx-auto px-6">
            <Search className="w-8 h-8 text-slate-500 mx-auto mb-3" />
            <h3 className="text-lg font-bold text-white mb-1">No games found</h3>
            <p className="text-xs text-slate-400 mb-4">
              Try clearing your search term or selecting another category.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('all');
              }}
              className="px-5 py-2.5 rounded-xl text-xs font-bold bg-cyan-500 text-slate-950 hover:bg-cyan-400 cursor-pointer"
            >
              Show All Games
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
