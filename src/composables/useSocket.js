import { ref, shallowRef, triggerRef } from 'vue'
import { io } from 'socket.io-client'

const SERVER_URL = import.meta.env.VITE_SERVER_URL || 'http://localhost:3001'

const socket = io(SERVER_URL, {
  autoConnect: true,
  reconnection: true
})

const players = shallowRef([])
const messages = shallowRef([])
const isConnected = ref(false)
const socketId = ref(socket.id || null)
const isCreator = ref(false)
const gameStarted = ref(false)
const scores = shallowRef({})
const readyCount = ref(0)

const currentRound = ref(0)
const totalRounds = ref(10)
const giverId = ref(null)
const giverPseudo = ref(null)

const phase = ref('waiting')
const wordChoices = shallowRef([])
const chosenWord = ref(null)
const clues = shallowRef([])
const roundResult = shallowRef(null)
const gameEnded = ref(false)
const finalScores = shallowRef({})

socket.on('connect', () => {
  isConnected.value = true
  socketId.value = socket.id
})

socket.on('disconnect', () => {
  isConnected.value = false
  players.value = []
  messages.value = []
  triggerRef(players)
  triggerRef(messages)
})

socket.on('reconnect', () => {
  socketId.value = socket.id
})

socket.on('players-update', (updatedPlayers) => {
  players.value = updatedPlayers
  triggerRef(players)
})

socket.on('room-info', ({ isCreator: creator }) => {
  isCreator.value = creator
})

socket.on('chat-history', (history) => {
  messages.value = history
  triggerRef(messages)
})

socket.on('chat-message', (message) => {
  messages.value = [...messages.value, message]
  triggerRef(messages)
})

socket.on('game-started', (data) => {
  gameStarted.value = true
  gameEnded.value = false
  currentRound.value = data.currentRound
  totalRounds.value = data.totalRounds
  scores.value = data.scores
  triggerRef(scores)
})

socket.on('new-round', (data) => {
  currentRound.value = data.currentRound
  totalRounds.value = data.totalRounds
  giverId.value = data.giverId
  giverPseudo.value = data.giverPseudo
  roundResult.value = null
  readyCount.value = 0
  chosenWord.value = null
  clues.value = []
  wordChoices.value = []
  phase.value = 'waiting'
  triggerRef(clues)
  triggerRef(wordChoices)
})

socket.on('round-choose', ({ words }) => {
  phase.value = 'choosing'
  wordChoices.value = words
  triggerRef(wordChoices)
})

socket.on('round-wait-giver', () => {
  phase.value = 'wait-giver'
})

socket.on('round-give-clues', ({ chosenWord: word }) => {
  phase.value = 'giving-clues'
  chosenWord.value = word
})

socket.on('round-wait-clues', () => {
  phase.value = 'wait-clues'
})

socket.on('round-guess', ({ clues: c }) => {
  phase.value = 'guessing'
  clues.value = c
  triggerRef(clues)
})

socket.on('round-wait-guess', ({ clues: c }) => {
  phase.value = 'wait-guess'
  clues.value = c
  triggerRef(clues)
})

socket.on('round-result', (result) => {
  phase.value = 'result'
  roundResult.value = result
  scores.value = result.scores
  triggerRef(roundResult)
  triggerRef(scores)
})

socket.on('ready-count', (count) => {
  readyCount.value = count
})

socket.on('game-ended', ({ scores: s }) => {
  gameEnded.value = true
  finalScores.value = s
  scores.value = s
  gameStarted.value = false
  triggerRef(finalScores)
  triggerRef(scores)
})

socket.on('player-left', () => {
  gameStarted.value = false
  gameEnded.value = false
  phase.value = 'waiting'
})

export function useSocket() {
  const joinRoom = (roomId, pseudo) => {
    if (socket.connected) {
      socket.emit('join-room', { roomId, pseudo })
    } else {
      socket.once('connect', () => {
        socket.emit('join-room', { roomId, pseudo })
      })
    }
  }

  const leaveRoom = (roomId) => {
    socket.emit('leave-room', { roomId })
    players.value = []
    messages.value = []
    gameStarted.value = false
    gameEnded.value = false
    scores.value = {}
    phase.value = 'waiting'
    readyCount.value = 0
    triggerRef(players)
    triggerRef(messages)
  }

  const sendMessage = (roomId, pseudo, message) => {
    if (message.trim()) {
      socket.emit('chat-message', { roomId, pseudo, message: message.trim() })
    }
  }

  const startGame = (roomId) => {
    socket.emit('start-game', { roomId })
  }

  const chooseWord = (roomId, word) => {
    socket.emit('choose-word', { roomId, word })
  }

  const submitClues = (roomId, cluesList) => {
    socket.emit('submit-clues', { roomId, clues: cluesList })
  }

  const submitGuess = (roomId, guess) => {
    socket.emit('submit-guess', { roomId, guess })
  }

  const nextRound = (roomId) => {
    socket.emit('next-round', { roomId })
  }

  return {
    socket,
    socketId,
    players,
    messages,
    isConnected,
    isCreator,
    gameStarted,
    scores,
    readyCount,
    currentRound,
    totalRounds,
    giverId,
    giverPseudo,
    phase,
    wordChoices,
    chosenWord,
    clues,
    roundResult,
    gameEnded,
    finalScores,
    joinRoom,
    leaveRoom,
    sendMessage,
    startGame,
    chooseWord,
    submitClues,
    submitGuess,
    nextRound
  }
}
