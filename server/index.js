import express from 'express'
import { createServer } from 'http'
import { Server } from 'socket.io'
import cors from 'cors'
import { readFileSync, existsSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
import dotenv from 'dotenv'

dotenv.config()

const __dirname = dirname(fileURLToPath(import.meta.url))

const allWords = JSON.parse(readFileSync(join(__dirname, '../src/data/words.json'), 'utf-8'))

const PORT = process.env.PORT || 3001
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173'

const app = express()
app.use(cors({ origin: FRONTEND_URL }))
app.use(express.json())

const distPath = join(__dirname, '../dist')
if (existsSync(distPath)) {
  app.use(express.static(distPath))
}

const server = createServer(app)
const io = new Server(server, {
  cors: {
    origin: FRONTEND_URL,
    methods: ["GET", "POST"]
  }
})

const rooms = new Map()

function shuffleArray(array) {
  const shuffled = [...array]
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
  }
  return shuffled
}

function pick5Words(usedWords) {
  const available = allWords.filter(w => !usedWords.includes(w))
  if (available.length < 5) return shuffleArray(allWords).slice(0, 5)
  return shuffleArray(available).slice(0, 5)
}

function normalizeString(str) {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

io.on('connection', (socket) => {

  socket.on('join-room', ({ roomId, pseudo }) => {
    socket.join(roomId)

    if (!rooms.has(roomId)) {
      rooms.set(roomId, {
        players: [],
        messages: [],
        creator: socket.id,
        scores: {},
        gameStarted: false,
        currentGiver: null,
        currentRound: 0,
        totalRounds: 10,
        words: [],
        chosenWord: null,
        clues: [],
        usedWords: [],
        phase: 'waiting',
        guessResult: null
      })
    }

    const room = rooms.get(roomId)
    const existingPlayer = room.players.find(p => p.id === socket.id)

    if (!existingPlayer && room.players.length < 2) {
      room.players.push({ id: socket.id, pseudo })
      room.scores[socket.id] = room.scores[socket.id] || 0
    }

    io.to(roomId).emit('players-update', room.players)
    socket.emit('room-info', { isCreator: room.creator === socket.id })
    socket.emit('chat-history', room.messages)

    if (room.gameStarted) {
      socket.emit('game-started', {
        currentRound: room.currentRound,
        totalRounds: room.totalRounds,
        scores: room.scores
      })

      if (room.phase === 'choosing' && room.currentGiver === socket.id) {
        socket.emit('round-choose', { words: room.words })
      } else if (room.phase === 'choosing') {
        socket.emit('round-wait-giver')
      } else if (room.phase === 'giving-clues' && room.currentGiver === socket.id) {
        socket.emit('round-give-clues', { chosenWord: room.chosenWord })
      } else if (room.phase === 'giving-clues') {
        socket.emit('round-wait-clues')
      } else if (room.phase === 'guessing' && room.currentGiver !== socket.id) {
        socket.emit('round-guess', { clues: room.clues })
      } else if (room.phase === 'guessing') {
        socket.emit('round-wait-guess', { clues: room.clues })
      } else if (room.phase === 'result') {
        socket.emit('round-result', room.guessResult)
      }
    }
  })

  socket.on('start-game', ({ roomId }) => {
    const room = rooms.get(roomId)
    if (!room || room.players.length < 2) return

    room.gameStarted = true
    room.currentRound = 1
    room.scores = {}
    room.players.forEach(p => room.scores[p.id] = 0)
    room.usedWords = []
    room.currentGiver = room.players[0].id

    io.to(roomId).emit('game-started', {
      currentRound: room.currentRound,
      totalRounds: room.totalRounds,
      scores: room.scores
    })

    startNewRound(roomId)
  })

  function startNewRound(roomId) {
    const room = rooms.get(roomId)
    if (!room) return

    room.phase = 'choosing'
    room.chosenWord = null
    room.clues = []
    room.guessResult = null

    const words = pick5Words(room.usedWords)
    room.words = words

    const giver = room.currentGiver
    const guesser = room.players.find(p => p.id !== giver)?.id

    io.to(roomId).emit('new-round', {
      currentRound: room.currentRound,
      totalRounds: room.totalRounds,
      giverId: giver,
      giverPseudo: room.players.find(p => p.id === giver)?.pseudo
    })

    io.to(giver).emit('round-choose', { words })
    if (guesser) {
      io.to(guesser).emit('round-wait-giver')
    }
  }

  socket.on('choose-word', ({ roomId, word }) => {
    const room = rooms.get(roomId)
    if (!room || room.currentGiver !== socket.id || room.phase !== 'choosing') return

    room.chosenWord = word
    room.usedWords.push(word)
    room.phase = 'giving-clues'

    socket.emit('round-give-clues', { chosenWord: word })

    const guesser = room.players.find(p => p.id !== socket.id)?.id
    if (guesser) {
      io.to(guesser).emit('round-wait-clues')
    }
  })

  socket.on('submit-clues', ({ roomId, clues }) => {
    const room = rooms.get(roomId)
    if (!room || room.currentGiver !== socket.id || room.phase !== 'giving-clues') return

    room.clues = clues
    room.phase = 'guessing'

    const guesser = room.players.find(p => p.id !== socket.id)?.id
    if (guesser) {
      io.to(guesser).emit('round-guess', { clues })
    }
    socket.emit('round-wait-guess', { clues })
  })

  socket.on('submit-guess', ({ roomId, guess }) => {
    const room = rooms.get(roomId)
    if (!room || room.currentGiver === socket.id || room.phase !== 'guessing') return

    const normalizedGuess = normalizeString(guess)
    const normalizedWord = normalizeString(room.chosenWord)
    const isCorrect = normalizedGuess === normalizedWord

    if (isCorrect) {
      room.scores[socket.id] = (room.scores[socket.id] || 0) + 1
    }

    room.phase = 'result'
    room.guessResult = {
      guess,
      chosenWord: room.chosenWord,
      clues: room.clues,
      isCorrect,
      scores: room.scores,
      currentRound: room.currentRound,
      totalRounds: room.totalRounds,
      giverPseudo: room.players.find(p => p.id === room.currentGiver)?.pseudo,
      guesserPseudo: room.players.find(p => p.id !== room.currentGiver)?.pseudo
    }

    io.to(roomId).emit('round-result', room.guessResult)
  })

  socket.on('next-round', ({ roomId }) => {
    const room = rooms.get(roomId)
    if (!room) return

    if (!room.readyForNext) room.readyForNext = []
    if (!room.readyForNext.includes(socket.id)) {
      room.readyForNext.push(socket.id)
    }

    io.to(roomId).emit('ready-count', room.readyForNext.length)

    if (room.readyForNext.length === 2) {
      room.readyForNext = []
      room.currentRound++

      if (room.currentRound > room.totalRounds) {
        io.to(roomId).emit('game-ended', { scores: room.scores })
        room.gameStarted = false
        room.phase = 'waiting'
        return
      }

      const currentGiver = room.currentGiver
      room.currentGiver = room.players.find(p => p.id !== currentGiver)?.id || room.players[0].id

      startNewRound(roomId)
    }
  })

  socket.on('chat-message', ({ roomId, pseudo, message }) => {
    const room = rooms.get(roomId)
    if (room) {
      const chatMessage = {
        id: Date.now(),
        pseudo,
        message,
        timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
      }

      room.messages.push(chatMessage)
      if (room.messages.length > 50) {
        room.messages.shift()
      }

      io.to(roomId).emit('chat-message', chatMessage)
    }
  })

  socket.on('leave-room', ({ roomId }) => {
    socket.leave(roomId)
    removePlayerFromRoom(socket.id, roomId)
  })

  socket.on('disconnect', () => {
    rooms.forEach((room, roomId) => {
      removePlayerFromRoom(socket.id, roomId)
    })
  })

  function removePlayerFromRoom(playerId, roomId) {
    const room = rooms.get(roomId)
    if (room) {
      room.players = room.players.filter(p => p.id !== playerId)

      if (room.players.length === 0) {
        rooms.delete(roomId)
      } else {
        if (room.creator === playerId && room.players.length > 0) {
          room.creator = room.players[0].id
        }
        room.gameStarted = false
        room.phase = 'waiting'
        io.to(roomId).emit('players-update', room.players)
        io.to(roomId).emit('player-left')
      }
    }
  }
})

if (existsSync(distPath)) {
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api') && !req.path.startsWith('/socket.io')) {
      res.sendFile(join(distPath, 'index.html'))
    } else {
      next()
    }
  })
}

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`)
})
