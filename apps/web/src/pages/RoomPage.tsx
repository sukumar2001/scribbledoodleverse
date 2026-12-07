import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type {
  ChatMessageDTO,
  DrawingStroke,
  EmojiReactionDTO,
  PublicRoomSnapshot,
} from '@doodleverse/shared';
import {
  clearRoomSession,
  getRoomSession,
  getSocket,
} from '@/services/socket';
import { LobbyView } from '@/components/game/LobbyView';
import { GameArena } from '@/components/game/GameArena';
import { ErrorState, Spinner } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { soundEngine } from '@/utils/sound';

export function RoomPage() {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [room, setRoom] = useState<PublicRoomSnapshot | null>(null);
  const [myPlayerId, setMyPlayerId] = useState<string>('');
  const [wordChoices, setWordChoices] = useState<string[]>([]);
  const [drawerWord, setDrawerWord] = useState<string | null>(null);
  const [initialStrokes, setInitialStrokes] = useState<DrawingStroke[]>([]);
  const [initialCanRedo, setInitialCanRedo] = useState(false);
  const [messages, setMessages] = useState<ChatMessageDTO[]>([]);
  const [reactions, setReactions] = useState<EmojiReactionDTO[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(true);

  const prevStatusRef = useRef<string | null>(null);
  const socket = getSocket();

  useEffect(() => {
    const session = getRoomSession(code);
    if (!session) {
      navigate(`/join/${encodeURIComponent(code)}`, { replace: true });
      return;
    }

    let active = true;

    const performJoin = () => {
      setConnecting(true);
      socket.emit(
        'room:join',
        { roomCode: session.roomCode, playerToken: session.playerToken },
        (res) => {
          if (!active) return;
          setConnecting(false);
          if (!res.ok || !res.data) {
            setError(res.error ?? 'Could not connect to room');
            return;
          }
          setError(null);
          setRoom(res.data.room);
          setMyPlayerId(res.data.playerId);
          setInitialStrokes(res.data.canvas.strokes);
          setInitialCanRedo(res.data.canvas.canRedo);
        },
      );
    };

    if (socket.connected) {
      performJoin();
    }

    const onConnect = () => performJoin();
    const onRoomState = (next: PublicRoomSnapshot) => {
      setRoom(next);
      if (next.status !== 'DRAWING') {
        setDrawerWord(null);
      }
      if (next.status !== 'WORD_SELECTION') {
        setWordChoices([]);
      }
      if (prevStatusRef.current !== next.status) {
        if (next.status === 'ROUND_RESULTS') soundEngine.playRoundEnd();
        if (next.status === 'FINAL_RESULTS') soundEngine.playWinner();
        prevStatusRef.current = next.status;
      }
    };
    const onPlayerJoined = () => soundEngine.playJoin();
    const onWordChoices = (payload: { choices: string[] }) => setWordChoices(payload.choices);
    const onDrawerWord = (payload: { word: string }) => setDrawerWord(payload.word);
    const onChatMessage = (msg: ChatMessageDTO) => {
      if (msg.type === 'CORRECT_GUESS') {
        soundEngine.playCorrectGuess();
      }
      setMessages((prev) => [...prev.slice(-120), msg]);
    };
    const onReaction = (reaction: EmojiReactionDTO) => {
      setReactions((prev) => [...prev.slice(-6), reaction]);
      window.setTimeout(() => {
        setReactions((prev) => prev.filter((r) => r.id !== reaction.id));
      }, 2400);
    };
    const onClosed = (payload: { reason: string }) => {
      clearRoomSession(code);
      toast(payload.reason, 'info');
      navigate('/');
    };
    const onKicked = (payload: { reason: string }) => {
      clearRoomSession(code);
      toast(payload.reason, 'error');
      navigate('/');
    };

    socket.on('connect', onConnect);
    socket.on('room:state', onRoomState);
    socket.on('room:playerJoined', onPlayerJoined);
    socket.on('game:wordChoices', onWordChoices);
    socket.on('game:drawerWord', onDrawerWord);
    socket.on('chat:message', onChatMessage);
    socket.on('reaction:receive', onReaction);
    socket.on('room:closed', onClosed);
    socket.on('room:kicked', onKicked);

    return () => {
      active = false;
      socket.off('connect', onConnect);
      socket.off('room:state', onRoomState);
      socket.off('room:playerJoined', onPlayerJoined);
      socket.off('game:wordChoices', onWordChoices);
      socket.off('game:drawerWord', onDrawerWord);
      socket.off('chat:message', onChatMessage);
      socket.off('reaction:receive', onReaction);
      socket.off('room:closed', onClosed);
      socket.off('room:kicked', onKicked);
    };
  }, [code, navigate, socket, toast]);

  const handleLeave = () => {
    socket.emit('room:leave', () => {
      clearRoomSession(code);
      navigate('/');
    });
  };

  if (connecting && !room) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16">
        <Spinner label={`Connecting to room #${code.toUpperCase()}...`} />
      </div>
    );
  }

  if (error || !room) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <ErrorState
          message={error ?? 'Room session unavailable'}
          onRetry={() => navigate(`/join/${encodeURIComponent(code)}`)}
        />
      </div>
    );
  }

  if (room.status === 'WAITING_FOR_PLAYERS' || room.status === 'LOBBY') {
    return (
      <LobbyView
        room={room}
        myPlayerId={myPlayerId}
        socket={socket}
        onLeave={handleLeave}
      />
    );
  }

  return (
    <GameArena
      room={room}
      myPlayerId={myPlayerId}
      socket={socket}
      wordChoices={wordChoices}
      drawerWord={drawerWord}
      initialStrokes={initialStrokes}
      initialCanRedo={initialCanRedo}
      messages={messages}
      reactions={reactions}
      onLeave={handleLeave}
    />
  );
}
