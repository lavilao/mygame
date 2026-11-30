import { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from './game/audio/soundEngine';
import { GameEngine } from './game/engine/GameEngine';
import { loadLegacy, resetLegacy } from './game/systems/legacy';
import {
  ActivePanelType,
  CharacterAppearance,
  HUDSnapshot,
  LegacyData,
  ProfessionId,
  ScreenState,
  WorldRuntimeState,
} from './game/types';
import { TitleScreen } from './components/TitleScreen';
import { CharacterCreatorModal } from './components/CharacterCreatorModal';
import { GameHUD } from './components/GameHUD';
import { InteractionPanels } from './components/InteractionPanels';
import { JournalAndMapModal } from './components/JournalAndMapModal';
import { TaskBoardAndCalendarModal } from './components/TaskBoardAndCalendarModal';
import {
  LegacyViewerModal,
  PauseModal,
  RunSummaryModal,
} from './components/PauseAndSummaryModal';

export default function App() {
  const [screen, setScreen] = useState<ScreenState>('TITLE_MENU');
  const [legacy, setLegacy] = useState<LegacyData>(() => loadLegacy());
  const [showLegacyViewer, setShowLegacyViewer] = useState(false);

  const [hud, setHud] = useState<HUDSnapshot | null>(null);
  const [activePanel, setActivePanel] = useState<ActivePanelType>(null);
  const [panelContextId, setPanelContextId] = useState<string | undefined>(undefined);
  const [muted, setMuted] = useState(false);
  const [runEndWorld, setRunEndWorld] = useState<WorldRuntimeState | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  if (!engineRef.current) {
    engineRef.current = new GameEngine({
      onHudUpdate: (snap) => setHud(snap),
      onOpenPanel: (panel, ctxId) => {
        engineRef.current?.setPaused(true);
        setPanelContextId(ctxId);
        setActivePanel(panel);
      },
      onRunEnded: (world, nextLegacy) => {
        setLegacy(nextLegacy);
        setRunEndWorld({ ...world });
        setActivePanel(null);
        setScreen('RUN_SUMMARY');
      },
    });
  }

  const engine = engineRef.current;

  const closeActivePanel = useCallback(() => {
    setActivePanel(null);
    setPanelContextId(undefined);
    engine.setPaused(false);
  }, [engine]);

  // Attach Canvas & Start Loop when entering active game screens
  useEffect(() => {
    if (screen !== 'PLAYING' && screen !== 'PAUSED' && screen !== 'RUN_SUMMARY') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    engine.attachCanvas(canvas);
    engine.startLoop();

    const onResize = () => engine.resizeCanvas();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      engine.stopLoop();
    };
  }, [screen, engine]);

  // Keyboard & Window Blur Listeners
  useEffect(() => {
    if (screen !== 'PLAYING' && screen !== 'PAUSED') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (activePanel) {
          closeActivePanel();
        } else if (screen === 'PLAYING') {
          engine.setPaused(true);
          setScreen('PAUSED');
        } else if (screen === 'PAUSED') {
          engine.setPaused(false);
          setScreen('PLAYING');
        }
        return;
      }

      if (activePanel || screen !== 'PLAYING') return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
      }
      engine.handleKeyDown(e.key);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      engine.handleKeyUp(e.key);
    };

    const onBlur = () => {
      engine.clearHeldKeys();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [screen, activePanel, closeActivePanel, engine]);

  const handleStartNewLife = (profId: ProfessionId, appearance: CharacterAppearance) => {
    setActivePanel(null);
    setRunEndWorld(null);
    engine.startNewRun(profId, appearance);
    setScreen('PLAYING');
  };

  const handleContinueSaved = () => {
    if (engine.loadSavedRun()) {
      setActivePanel(null);
      setRunEndWorld(null);
      setScreen('PLAYING');
    }
  };

  return (
    <div className="w-full h-full relative bg-[#0e1116] overflow-hidden">
      {screen === 'TITLE_MENU' && (
        <>
          <TitleScreen
            hasSavedRun={engine.hasSavedRun()}
            legacy={legacy}
            onStartNew={() => setScreen('CHARACTER_SELECT')}
            onContinue={handleContinueSaved}
            onOpenLegacyModal={() => setShowLegacyViewer(true)}
          />
          {showLegacyViewer && (
            <LegacyViewerModal
              legacy={legacy}
              onClose={() => setShowLegacyViewer(false)}
              onResetLegacy={() => {
                setLegacy(resetLegacy());
                setShowLegacyViewer(false);
              }}
            />
          )}
        </>
      )}

      {screen === 'CHARACTER_SELECT' && (
        <CharacterCreatorModal
          legacy={legacy}
          onBack={() => setScreen('TITLE_MENU')}
          onConfirm={handleStartNewLife}
        />
      )}

      {(screen === 'PLAYING' || screen === 'PAUSED' || screen === 'RUN_SUMMARY') && (
        <div className="relative w-full h-full">
          <canvas
            ref={canvasRef}
            onClick={(e) => {
              if (screen === 'PLAYING' && !activePanel) {
                engine.handleCanvasClick(e.clientX, e.clientY);
              }
            }}
            className="w-full h-full block cursor-crosshair"
          />

          {hud && (
            <GameHUD
              hud={hud}
              muted={muted}
              onToggleMute={() => setMuted(soundEngine.toggleMute())}
              onToggleAscii={() => engine.handleKeyDown('v')}
              onOpenJournal={() => {
                engine.setPaused(true);
                setActivePanel('JOURNAL_MAP');
              }}
              onOpenTaskBoard={() => {
                engine.setPaused(true);
                setActivePanel('TASK_BOARD');
              }}
              onOpenSquad={() => {
                engine.setPaused(true);
                setActivePanel('SOLDIER_SQUAD');
              }}
              onPause={() => {
                engine.setPaused(true);
                setScreen('PAUSED');
              }}
              onUseSkill={() => engine.activateCheatSkill()}
              onDash={() => engine.performDash()}
              onRest={() => engine.restField()}
              onUseConsumable={(id) => engine.equipItem(id)}
            />
          )}

          {activePanel === 'JOURNAL_MAP' && hud && (
            <JournalAndMapModal
              hud={hud}
              engine={engine}
              onClose={closeActivePanel}
            />
          )}

          {activePanel === 'TASK_BOARD' && hud && (
            <TaskBoardAndCalendarModal
              hud={hud}
              engine={engine}
              onClose={closeActivePanel}
            />
          )}

          {activePanel && activePanel !== 'JOURNAL_MAP' && activePanel !== 'TASK_BOARD' && (
            <InteractionPanels
              panel={activePanel}
              contextId={panelContextId}
              engine={engine}
              onClose={closeActivePanel}
            />
          )}

          {screen === 'PAUSED' && (
            <PauseModal
              onResume={() => {
                engine.setPaused(false);
                setScreen('PLAYING');
              }}
              onSave={() => {
                engine.saveActiveRun();
                engine.pushToast('Game saved locally.', 'good');
                engine.setPaused(false);
                setScreen('PLAYING');
              }}
              onQuitToTitle={() => {
                engine.saveActiveRun();
                setLegacy(loadLegacy());
                setActivePanel(null);
                setScreen('TITLE_MENU');
              }}
            />
          )}

          {screen === 'RUN_SUMMARY' && runEndWorld && (
            <RunSummaryModal
              world={runEndWorld}
              legacy={legacy}
              onNextProfession={() => setScreen('CHARACTER_SELECT')}
              onTitleScreen={() => setScreen('TITLE_MENU')}
            />
          )}
        </div>
      )}
    </div>
  );
}
