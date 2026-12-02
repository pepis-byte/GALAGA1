// js/ui.js
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { dom, state } from './state.js';

export function setStatus(message) {
    dom.status.textContent = message;
}

export function updateLevelHUD(level, totalLevels) {
    dom.levelTitle.textContent = `NIVEL ${level.id}/${totalLevels} — ${level.name.split(": ")[1] || level.name}`;
    const remainingSwitches = state.switches.filter(sw => !sw.activated).length;
    if (remainingSwitches > 0) {
        dom.levelObjective.textContent = `Objetivo: Activa los interruptores restantes (${remainingSwitches}) y ve a la salida.`;
    } else {
        dom.levelObjective.textContent = `Objetivo: ${level.objective}`;
    }
}

export function updateHealthBar() {
    const percentage = (state.health / CONFIG.MAX_HEALTH) * 100;
    dom.healthFill.style.width = `${percentage}%`;
    dom.healthLabel.textContent = `VIDA: ${state.health} / ${CONFIG.MAX_HEALTH}%`;
}

export function updateHUD() {
    dom.enemyCount.textContent = state.enemies.filter(enemy => !enemy.repelled).length;

    const minutes = Math.floor(state.gameElapsed / 60);
    const seconds = Math.floor(state.gameElapsed % 60);
    dom.gameTime.textContent =
        `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function showGameOver() {
    dom.gameOver.style.display = "flex";
    setStatus("Partida finalizada.");
}

export function showVictory() {
    const minutes = Math.floor(state.gameElapsed / 60);
    const seconds = Math.floor(state.gameElapsed % 60);
    const formattedTime = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
    dom.victoryStats.textContent = `Tiempo total: ${formattedTime} | Vida restante: ${Math.round(state.health)}%`;
    dom.victoryScreen.style.display = "flex";
    setStatus("¡Has escapado de todos los niveles!");
}

export function createHealthController(onDefeat) {
    return function changeHealth(amount) {
        if (state.gameOver || state.victory) return;
        state.health = THREE.MathUtils.clamp(state.health + amount, 0, CONFIG.MAX_HEALTH);
        updateHealthBar();
        if (state.health <= 0) {
            onDefeat();
        }
    };
}