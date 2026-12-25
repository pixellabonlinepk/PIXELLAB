import React, { useState } from 'react';
import {
  ChevronRight,
  ArrowLeft,
  Volume2,
  VolumeX,
  HelpCircle,
  Clock,
  Sparkles,
  Gamepad2,
  Share2,
  Check,
  Play,
} from 'lucide-react';
import { GameItem, GAMES_CATALOG } from '../../data/gamesData';
import { gameAudio } from '../../utils/gameAudio';

interface GameDetailLayoutProps {
  game: GameItem;
  onBackToDirectory: () => void;
  onSelectGame: (slug: string) => void;
  children: React.ReactNode;
}

export const GameDetailLayout: React.FC<GameDetailLayoutProps> = ({
  game,
  onBackToDirectory,
  onSelectGame,
  children,
}) => {
  const [activeTab, setActiveTab] = useState<'how-to-play' | 'rules' | 'tips'>('how-to-play');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(gameAudio.getSoundEnabled());
  const [copiedLink, setCopiedLink] = useState<boolean>(false);

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    gameAudio.setSoundEnabled(next);
  };

  const handleShare = () => {
    if (typeof window !== 'undefined') {
      const url = `https://www.pixallab.online/games/${game.slug}`;
      if (navigator.clipboard) {
        navigator.clipboard.writeText(url).then(() => {
          setCopiedLink(true);
          setTimeout(() => setCopiedLink(false), 2000);
        });
      }
    }
  };

  // Prioritize related arcade games when viewing an arcade game
  const relatedGames = [
    ...GAMES_CATALOG.filter((g) => g.id !== game.id && Boolean(g.isNewArcade) === Boolean(game.isNewArcade)),
    ...GAMES_CATALOG.filter((g) => g.id !== game.id && Boolean(g.isNewArcade) !== Boolean(game.isNewArcade)),
  ].slice(0, 3);

  return (
    <div className="bg-[#090B10] text-slate-100 min-h-[calc(100vh-4rem)]">
      <div className="py-6 sm:py-9 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Top Navigation Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={onBackToDirectory}
              className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-slate-900 hover:bg-slate-800 border border-white/10 text-white transition-all flex items-center gap-2 active:scale-95 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-cyan-400" />
              <span>Back to Games</span>
            </button>

            <nav aria-label="Breadcrumb" className="hidden md:flex items-center gap-1.5 text-xs text-slate-400">
              <button
                type="button"
                onClick={onBackToDirectory}
                className="hover:text-cyan-400 transition-colors cursor-pointer"
              >
                Games
              </button>
              <ChevronRight className="w-3.5 h-3.5" />
              <span className="text-slate-200 font-semibold truncate max-w-[220px]">
                {game.title}
              </span>
            </nav>
          </div>

          {/* Utility Controls */}
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundEnabled ? 'Mute Game Audio' : 'Unmute Game Audio'}
              className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-all flex items-center gap-1.5 cursor-pointer ${
                soundEnabled
                  ? 'bg-slate-900 border-cyan-500/30 text-cyan-300 hover:bg-slate-800'
                  : 'bg-slate-900 border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              <span className="hidden sm:inline">{soundEnabled ? 'Sound On' : 'Muted'}</span>
            </button>

            <button
              type="button"
              onClick={handleShare}
              aria-label="Share Game URL"
              className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-900 border border-white/10 text-slate-200 hover:bg-slate-800 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-400">Copied</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Share</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Game Title Header */}
        <div className="mb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <div className="text-xs font-semibold text-cyan-400 mb-1.5 flex items-center gap-2 flex-wrap">
              <span>{game.category}</span>
              <span className="text-slate-600">•</span>
              <span className="text-slate-300">{game.difficulty}</span>
              <span className="text-slate-600">•</span>
              <span className="text-slate-300">{game.playerMode}</span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-black font-display text-white tracking-tight">
              {game.title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1.5 max-w-2xl leading-relaxed">
              {game.shortDescription}
            </p>
          </div>

          <div className="hidden lg:flex items-center gap-4 text-xs text-slate-400 shrink-0">
            <span className="flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-cyan-400" />
              <span>{game.estimatedMinutes}</span>
            </span>
            <span className="flex items-center gap-1.5">
              <Gamepad2 className="w-4 h-4 text-cyan-400" />
              <span>Instant Browser Play</span>
            </span>
          </div>
        </div>

        {/* Active Playable Stage */}
        <div className="mb-10 w-full">{children}</div>

        {/* Guide & Strategy Panel */}
        <div className="bg-slate-900/70 rounded-2xl p-5 sm:p-7 mb-12 border border-white/10">
          <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-5 flex-wrap gap-3">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-cyan-400" />
              <h2 className="text-base sm:text-lg font-bold text-white">
                Controls & Strategy Guide
              </h2>
            </div>

            <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-white/10">
              {(['how-to-play', 'rules', 'tips'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    activeTab === tab
                      ? 'bg-slate-800 text-white shadow-xs'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab === 'how-to-play' ? 'How to Play' : tab === 'rules' ? 'Rules' : 'Pro Tips'}
                </button>
              ))}
            </div>
          </div>

          {activeTab === 'how-to-play' && (
            <div className="space-y-3">
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed mb-4">
                {game.longDescription}
              </p>
              <ol className="space-y-2.5">
                {game.howToPlay.map((step, idx) => (
                  <li key={idx} className="flex items-start gap-3 text-xs sm:text-sm text-slate-200">
                    <span className="w-5 h-5 rounded-full bg-cyan-500/15 text-cyan-300 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span className="leading-relaxed">{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {activeTab === 'rules' && (
            <ul className="space-y-2.5">
              {game.rules.map((rule, idx) => (
                <li key={idx} className="flex items-start gap-3 text-xs sm:text-sm text-slate-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0 mt-2" />
                  <span className="leading-relaxed">{rule}</span>
                </li>
              ))}
            </ul>
          )}

          {activeTab === 'tips' && (
            <ul className="space-y-2.5">
              {game.tips.map((tip, idx) => (
                <li key={idx} className="flex items-start gap-3 text-xs sm:text-sm text-slate-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0 mt-2" />
                  <span className="leading-relaxed">{tip}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* More Games Strip */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base sm:text-lg font-bold font-display text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-cyan-400" />
              <span>More Games to Play</span>
            </h3>
            <button
              type="button"
              onClick={onBackToDirectory}
              className="text-xs font-semibold text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer"
            >
              <span>All Games</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {relatedGames.map((relGame) => (
              <div
                key={relGame.id}
                onClick={() => onSelectGame(relGame.slug)}
                className="bg-slate-900/80 border border-white/10 hover:border-cyan-400/40 rounded-2xl overflow-hidden cursor-pointer hover:-translate-y-1 transition-all group flex flex-col justify-between"
              >
                {relGame.thumbnail && (
                  <div className={`relative aspect-video bg-gradient-to-br ${relGame.color} overflow-hidden`}>
                    <img
                      src={relGame.thumbnail}
                      alt={`${relGame.title} cover artwork`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                )}
                <div className="p-4 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="text-[11px] font-semibold text-cyan-400 mb-1">
                      {relGame.category} · {relGame.difficulty}
                    </div>
                    <h4 className="text-sm font-bold text-white group-hover:text-cyan-300 transition-colors">
                      {relGame.title}
                    </h4>
                    <p className="text-xs text-slate-400 mt-1 line-clamp-2">
                      {relGame.shortDescription}
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-xs font-bold text-cyan-300">
                    <span className="flex items-center gap-1.5">
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Play Now</span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
