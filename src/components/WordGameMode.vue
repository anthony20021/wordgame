<script setup>
import { ref, computed, watch } from 'vue'
import { useSocket } from '../composables/useSocket'

const { socketId } = useSocket()

const props = defineProps({
  pseudo: String,
  otherPlayer: Object,
  phase: String,
  wordChoices: Array,
  chosenWord: String,
  clues: Array,
  roundResult: Object,
  giverId: String,
  giverPseudo: String,
  currentRound: Number,
  totalRounds: Number,
  readyCount: Number,
  gameEnded: Boolean,
  finalScores: Object,
  scores: Object,
  players: Array
})

const emit = defineEmits(['choose-word', 'submit-clues', 'submit-guess', 'next-round'])

const clue1 = ref('')
const clue2 = ref('')
const clue3 = ref('')
const guess = ref('')
const hasSubmittedNext = ref(false)

const isGiver = computed(() => {
  return props.giverId === socketId.value
})

const sortedFinalScores = computed(() => {
  if (!props.finalScores || !props.players) return []
  return props.players
    .map(p => ({ pseudo: p.pseudo, score: props.finalScores[p.id] || 0 }))
    .sort((a, b) => b.score - a.score)
})

watch(() => props.phase, () => {
  if (props.phase === 'choosing' || props.phase === 'wait-giver') {
    clue1.value = ''
    clue2.value = ''
    clue3.value = ''
    guess.value = ''
    hasSubmittedNext.value = false
  }
})

const canSubmitClues = computed(() => {
  return clue1.value.trim() && clue2.value.trim() && clue3.value.trim()
})

const handleChooseWord = (word) => {
  emit('choose-word', word)
}

const handleSubmitClues = () => {
  if (!canSubmitClues.value) return
  emit('submit-clues', [clue1.value.trim(), clue2.value.trim(), clue3.value.trim()])
}

const handleSubmitGuess = () => {
  if (!guess.value.trim()) return
  emit('submit-guess', guess.value.trim())
}

const handleNextRound = () => {
  hasSubmittedNext.value = true
  emit('next-round')
}
</script>

<template>
  <!-- GAME ENDED -->
  <div v-if="gameEnded" class="phase-container">
    <div class="phase-title">Partie terminée !</div>
    <div class="final-scores">
      <div
        v-for="(entry, index) in sortedFinalScores"
        :key="entry.pseudo"
        class="final-score-entry"
        :class="{ winner: index === 0 }"
      >
        <span class="rank">{{ index === 0 ? '1er' : '2e' }}</span>
        <span class="final-pseudo">{{ entry.pseudo }}</span>
        <span class="final-points">{{ entry.score }} pts</span>
      </div>
    </div>
  </div>

  <!-- CHOOSING PHASE (Giver) -->
  <div v-else-if="phase === 'choosing'" class="phase-container">
    <div class="phase-badge giver">Tu fais deviner</div>
    <div class="phase-title">Choisis un mot</div>
    <div class="phase-subtitle">Sélectionne le mot que tu veux faire deviner</div>
    <div class="word-choices">
      <button
        v-for="word in wordChoices"
        :key="word"
        class="word-choice-btn"
        @click="handleChooseWord(word)"
      >
        {{ word }}
      </button>
    </div>
  </div>

  <!-- WAIT GIVER (Guesser waits for word choice) -->
  <div v-else-if="phase === 'wait-giver'" class="phase-container">
    <div class="phase-badge guesser">Tu devines</div>
    <div class="phase-title">{{ giverPseudo }} choisit un mot...</div>
    <div class="loader-container">
      <div class="loader"></div>
    </div>
  </div>

  <!-- GIVING CLUES (Giver writes clues) -->
  <div v-else-if="phase === 'giving-clues'" class="phase-container">
    <div class="phase-badge giver">Tu fais deviner</div>
    <div class="chosen-word-display">
      <span class="label">Ton mot :</span>
      <span class="word">{{ chosenWord }}</span>
    </div>
    <div class="phase-subtitle">Donne 3 indices pour le faire deviner</div>
    <div class="clues-form">
      <input
        v-model="clue1"
        type="text"
        placeholder="Indice 1..."
        maxlength="30"
        @keyup.enter="$refs.clue2Input?.focus()"
      />
      <input
        ref="clue2Input"
        v-model="clue2"
        type="text"
        placeholder="Indice 2..."
        maxlength="30"
        @keyup.enter="$refs.clue3Input?.focus()"
      />
      <input
        ref="clue3Input"
        v-model="clue3"
        type="text"
        placeholder="Indice 3..."
        maxlength="30"
        @keyup.enter="handleSubmitClues"
      />
      <button
        class="btn-submit"
        :disabled="!canSubmitClues"
        @click="handleSubmitClues"
      >
        Envoyer les indices
      </button>
    </div>
  </div>

  <!-- WAIT CLUES (Guesser waits for clues) -->
  <div v-else-if="phase === 'wait-clues'" class="phase-container">
    <div class="phase-badge guesser">Tu devines</div>
    <div class="phase-title">{{ giverPseudo }} écrit ses indices...</div>
    <div class="loader-container">
      <div class="loader"></div>
    </div>
  </div>

  <!-- GUESSING (Guesser sees clues and guesses) -->
  <div v-else-if="phase === 'guessing'" class="phase-container">
    <div class="phase-badge guesser">Tu devines</div>
    <div class="phase-title">Devine le mot !</div>
    <div class="clues-display">
      <div class="clue-card" v-for="(clue, i) in clues" :key="i">
        <span class="clue-number">{{ i + 1 }}</span>
        <span class="clue-text">{{ clue }}</span>
      </div>
    </div>
    <div class="guess-form">
      <input
        v-model="guess"
        type="text"
        placeholder="Ta réponse..."
        maxlength="50"
        @keyup.enter="handleSubmitGuess"
        autofocus
      />
      <button
        class="btn-submit"
        :disabled="!guess.trim()"
        @click="handleSubmitGuess"
      >
        Deviner
      </button>
    </div>
  </div>

  <!-- WAIT GUESS (Giver waits for the guess) -->
  <div v-else-if="phase === 'wait-guess'" class="phase-container">
    <div class="phase-badge giver">Tu fais deviner</div>
    <div class="phase-title">{{ otherPlayer?.pseudo }} réfléchit...</div>
    <div class="clues-display sent">
      <div class="clue-card" v-for="(clue, i) in clues" :key="i">
        <span class="clue-number">{{ i + 1 }}</span>
        <span class="clue-text">{{ clue }}</span>
      </div>
    </div>
    <div class="loader-container">
      <div class="loader small"></div>
    </div>
  </div>

  <!-- RESULT -->
  <div v-else-if="phase === 'result' && roundResult" class="phase-container">
    <div class="result-container" :class="{ correct: roundResult.isCorrect, wrong: !roundResult.isCorrect }">
      <div class="result-icon">{{ roundResult.isCorrect ? '✓' : '✗' }}</div>
      <div class="result-title">
        {{ roundResult.isCorrect ? 'Bien joué !' : 'Raté !' }}
      </div>
      <div class="result-details">
        <div class="result-row">
          <span class="result-label">Le mot était :</span>
          <span class="result-word">{{ roundResult.chosenWord }}</span>
        </div>
        <div class="result-row">
          <span class="result-label">Réponse de {{ roundResult.guesserPseudo }} :</span>
          <span class="result-guess" :class="{ correct: roundResult.isCorrect }">{{ roundResult.guess }}</span>
        </div>
        <div class="result-clues">
          <span class="result-label">Indices de {{ roundResult.giverPseudo }} :</span>
          <div class="result-clue-list">
            <span v-for="(clue, i) in roundResult.clues" :key="i" class="result-clue">{{ clue }}</span>
          </div>
        </div>
      </div>

      <div v-if="roundResult.isCorrect" class="result-points">+1 point chacun !</div>

      <button
        v-if="!hasSubmittedNext"
        class="btn-next"
        @click="handleNextRound"
      >
        {{ roundResult.currentRound >= roundResult.totalRounds ? 'Voir les résultats' : 'Manche suivante' }}
      </button>
      <div v-else class="waiting-next">
        En attente de l'autre joueur... ({{ readyCount }}/2)
      </div>
    </div>
  </div>

  <!-- WAITING / DEFAULT -->
  <div v-else class="phase-container">
    <div class="phase-title">En attente...</div>
    <div class="loader-container">
      <div class="loader"></div>
    </div>
  </div>
</template>

<style scoped>
.phase-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1.5rem;
  padding: 1rem;
}

.phase-badge {
  padding: 0.4rem 1rem;
  border-radius: 20px;
  font-size: 0.85rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 1px;
}

.phase-badge.giver {
  background: rgba(233, 69, 96, 0.2);
  border: 1px solid rgba(233, 69, 96, 0.4);
  color: #e94560;
}

.phase-badge.guesser {
  background: rgba(0, 217, 255, 0.2);
  border: 1px solid rgba(0, 217, 255, 0.4);
  color: #00d9ff;
}

.phase-title {
  font-size: 1.5rem;
  font-weight: 700;
  color: white;
  text-align: center;
}

.phase-subtitle {
  color: rgba(255, 255, 255, 0.6);
  font-size: 0.95rem;
  text-align: center;
}

.word-choices {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  justify-content: center;
  max-width: 500px;
}

.word-choice-btn {
  padding: 1rem 1.5rem;
  font-size: 1.1rem;
  font-weight: 600;
  border: 2px solid rgba(255, 255, 255, 0.2);
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.05);
  color: white;
  cursor: pointer;
  transition: all 0.3s ease;
  font-family: inherit;
  text-transform: capitalize;
}

.word-choice-btn:hover {
  border-color: #e94560;
  background: rgba(233, 69, 96, 0.15);
  transform: translateY(-3px);
  box-shadow: 0 8px 25px rgba(233, 69, 96, 0.3);
}

.chosen-word-display {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.3rem;
}

.chosen-word-display .label {
  color: rgba(255, 255, 255, 0.5);
  font-size: 0.85rem;
}

.chosen-word-display .word {
  font-size: 2rem;
  font-weight: 800;
  background: linear-gradient(135deg, #e94560, #ff6b35);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  text-transform: capitalize;
}

.clues-form {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  width: 100%;
  max-width: 400px;
}

.clues-form input {
  padding: 0.9rem 1.2rem;
  font-size: 1rem;
  border: 2px solid rgba(255, 255, 255, 0.15);
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.08);
  color: white;
  outline: none;
  transition: all 0.3s ease;
  font-family: inherit;
}

.clues-form input::placeholder {
  color: rgba(255, 255, 255, 0.4);
}

.clues-form input:focus {
  border-color: #e94560;
  background: rgba(255, 255, 255, 0.12);
  box-shadow: 0 0 15px rgba(233, 69, 96, 0.2);
}

.clues-display {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  width: 100%;
  max-width: 400px;
}

.clues-display.sent {
  opacity: 0.7;
}

.clue-card {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1rem 1.25rem;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.15);
  border-radius: 12px;
  animation: slideIn 0.3s ease;
}

@keyframes slideIn {
  from { opacity: 0; transform: translateX(-20px); }
  to { opacity: 1; transform: translateX(0); }
}

.clue-card:nth-child(2) { animation-delay: 0.1s; }
.clue-card:nth-child(3) { animation-delay: 0.2s; }

.clue-number {
  width: 30px;
  height: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: linear-gradient(135deg, #00d9ff, #a855f7);
  color: white;
  font-weight: 700;
  font-size: 0.85rem;
  flex-shrink: 0;
}

.clue-text {
  color: white;
  font-size: 1.1rem;
  font-weight: 500;
}

.guess-form {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  width: 100%;
  max-width: 400px;
}

.guess-form input {
  padding: 1rem 1.25rem;
  font-size: 1.15rem;
  border: 2px solid rgba(0, 217, 255, 0.3);
  border-radius: 12px;
  background: rgba(0, 217, 255, 0.08);
  color: white;
  outline: none;
  transition: all 0.3s ease;
  font-family: inherit;
  text-align: center;
}

.guess-form input::placeholder {
  color: rgba(255, 255, 255, 0.4);
}

.guess-form input:focus {
  border-color: #00d9ff;
  box-shadow: 0 0 20px rgba(0, 217, 255, 0.25);
}

.btn-submit {
  padding: 1rem 2rem;
  font-size: 1rem;
  font-weight: 600;
  border: none;
  border-radius: 12px;
  background: linear-gradient(135deg, #e94560 0%, #ff6b35 100%);
  color: white;
  cursor: pointer;
  transition: all 0.3s ease;
  font-family: inherit;
}

.btn-submit:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 8px 25px rgba(233, 69, 96, 0.4);
}

.btn-submit:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.result-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1.25rem;
  padding: 2rem;
  border-radius: 20px;
  width: 100%;
  max-width: 450px;
  animation: fadeInScale 0.4s ease;
}

@keyframes fadeInScale {
  from { opacity: 0; transform: scale(0.9); }
  to { opacity: 1; transform: scale(1); }
}

.result-container.correct {
  background: rgba(74, 222, 128, 0.1);
  border: 2px solid rgba(74, 222, 128, 0.3);
}

.result-container.wrong {
  background: rgba(239, 68, 68, 0.1);
  border: 2px solid rgba(239, 68, 68, 0.3);
}

.result-icon {
  width: 60px;
  height: 60px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  font-size: 1.8rem;
  font-weight: 800;
}

.result-container.correct .result-icon {
  background: rgba(74, 222, 128, 0.2);
  color: #4ade80;
}

.result-container.wrong .result-icon {
  background: rgba(239, 68, 68, 0.2);
  color: #ef4444;
}

.result-title {
  font-size: 1.6rem;
  font-weight: 700;
  color: white;
}

.result-details {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  width: 100%;
}

.result-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.5rem 0;
}

.result-label {
  color: rgba(255, 255, 255, 0.6);
  font-size: 0.9rem;
}

.result-word {
  font-weight: 700;
  font-size: 1.1rem;
  color: #a855f7;
  text-transform: capitalize;
}

.result-guess {
  font-weight: 600;
  font-size: 1rem;
  color: #ef4444;
  text-transform: capitalize;
}

.result-guess.correct {
  color: #4ade80;
}

.result-clues {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding-top: 0.5rem;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
}

.result-clue-list {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.result-clue {
  padding: 0.3rem 0.75rem;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 8px;
  color: rgba(255, 255, 255, 0.8);
  font-size: 0.9rem;
}

.result-points {
  font-size: 1.1rem;
  font-weight: 600;
  color: #4ade80;
}

.btn-next {
  padding: 1rem 2rem;
  font-size: 1rem;
  font-weight: 600;
  border: none;
  border-radius: 12px;
  background: linear-gradient(135deg, #a855f7, #00d9ff);
  color: white;
  cursor: pointer;
  transition: all 0.3s ease;
  font-family: inherit;
  width: 100%;
}

.btn-next:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 25px rgba(168, 85, 247, 0.4);
}

.waiting-next {
  color: rgba(255, 255, 255, 0.5);
  font-size: 0.9rem;
}

.loader-container {
  display: flex;
  justify-content: center;
  padding: 1rem;
}

.loader {
  width: 50px;
  height: 50px;
  border: 3px solid rgba(255, 255, 255, 0.1);
  border-top-color: #00d9ff;
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

.loader.small {
  width: 30px;
  height: 30px;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.final-scores {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  width: 100%;
  max-width: 350px;
}

.final-score-entry {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1.25rem 1.5rem;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.05);
  border: 2px solid rgba(255, 255, 255, 0.1);
}

.final-score-entry.winner {
  background: rgba(74, 222, 128, 0.1);
  border-color: rgba(74, 222, 128, 0.3);
}

.rank {
  font-size: 1.2rem;
  font-weight: 800;
  color: #a855f7;
  min-width: 40px;
}

.final-score-entry.winner .rank {
  color: #4ade80;
}

.final-pseudo {
  flex: 1;
  color: white;
  font-weight: 600;
  font-size: 1.1rem;
}

.final-points {
  font-weight: 700;
  font-size: 1.1rem;
  color: #00d9ff;
}
</style>
