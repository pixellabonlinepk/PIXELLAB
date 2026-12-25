import React, { Suspense, lazy } from 'react';
import { Loader2 } from 'lucide-react';
import { getGameBySlug, GAMES_CATALOG } from '../../data/gamesData';
import { GameDetailLayout } from '../games/GameDetailLayout';
import { SlidingPuzzleWrapper } from '../games/SlidingPuzzleWrapper';
import { SudokuGame } from '../games/SudokuGame';
import { MemoryMatchGame } from '../games/MemoryMatchGame';
import { TicTacToeGame } from '../games/TicTacToeGame';
import { Game2048 } from '../games/Game2048';
import { SpotTheDifferenceGame } from '../games/SpotTheDifferenceGame';
import { WordSearchGame } from '../games/WordSearchGame';
import { JigsawPuzzleGame } from '../games/JigsawPuzzleGame';

// Lazy-load the 5 new arcade games so each loads only when opened
const StreetFighterArenaGame = lazy(() =>
  import('../games/StreetFighterArenaGame').then((m) => ({
    default: m.StreetFighterArenaGame,
  }))
);
const NeonRacingGame = lazy(() =>
  import('../games/NeonRacingGame').then((m) => ({
    default: m.NeonRacingGame,
  }))
);
const JewelMatchQuestGame = lazy(() =>
  import('../games/JewelMatchQuestGame').then((m) => ({
    default: m.JewelMatchQuestGame,
  }))
);
const CyberRunnerGame = lazy(() =>
  import('../games/CyberRunnerGame').then((m) => ({
    default: m.CyberRunnerGame,
  }))
);
const SpaceShooterGame = lazy(() =>
  import('../games/SpaceShooterGame').then((m) => ({
    default: m.SpaceShooterGame,
  }))
);

interface IndividualGamePageProps {
  gameSlug: string;
  onNavigate: (view: string, idOrSlug?: string) => void;
}

export const IndividualGamePage: React.FC<IndividualGamePageProps> = ({
  gameSlug,
  onNavigate,
}) => {
  const game = getGameBySlug(gameSlug) || GAMES_CATALOG[0];

  const renderLoadingScreen = () => (
    <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-slate-950 border border-white/10 flex flex-col items-center justify-center p-6 text-center">
      {game.thumbnail && (
        <img
          src={game.thumbnail}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-20 blur-xs"
        />
      )}
      <div className="relative z-10 flex flex-col items-center">
        <Loader2 className="w-10 h-10 text-cyan-400 animate-spin mb-3" />
        <p className="text-lg font-extrabold text-white">Loading {game.title}...</p>
        <p className="text-xs text-slate-400 mt-1">Preparing graphics and audio engine</p>
      </div>
    </div>
  );

  const renderGameComponent = () => {
    const backToGames = () => onNavigate('games');
    switch (game.slug) {
      case 'street-fighter-arena':
        return <StreetFighterArenaGame onBackToGames={backToGames} />;
      case 'neon-racing':
        return <NeonRacingGame onBackToGames={backToGames} />;
      case 'jewel-match-quest':
        return <JewelMatchQuestGame onBackToGames={backToGames} />;
      case 'cyber-runner':
        return <CyberRunnerGame onBackToGames={backToGames} />;
      case 'space-shooter':
        return <SpaceShooterGame onBackToGames={backToGames} />;
      case 'sliding-picture-puzzle':
        return (
          <SlidingPuzzleWrapper
            onBackToDirectory={() => onNavigate('games')}
            onExploreTools={() => onNavigate('all-tools')}
          />
        );
      case 'sudoku':
        return <SudokuGame />;
      case 'memory-match':
        return <MemoryMatchGame />;
      case 'tic-tac-toe':
        return <TicTacToeGame />;
      case '2048':
        return <Game2048 />;
      case 'spot-the-difference':
        return <SpotTheDifferenceGame />;
      case 'word-search':
        return <WordSearchGame />;
      case 'jigsaw-puzzle':
        return <JigsawPuzzleGame />;
      default:
        return (
          <SlidingPuzzleWrapper
            onBackToDirectory={() => onNavigate('games')}
            onExploreTools={() => onNavigate('all-tools')}
          />
        );
    }
  };

  return (
    <GameDetailLayout
      game={game}
      onBackToDirectory={() => onNavigate('games')}
      onSelectGame={(slug) => onNavigate('game', slug)}
    >
      <Suspense fallback={renderLoadingScreen()}>{renderGameComponent()}</Suspense>
    </GameDetailLayout>
  );
};
