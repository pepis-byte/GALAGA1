// js/audio.js
import * as THREE from 'three';
import { ASSETS } from './config.js';
import { camera } from './world.js';

export const audioListener = new THREE.AudioListener();

const audioBuffers = {};
let ambientSound = null;
let jumpSound = null;
let hitSound = null;
let portalPassSound = null;
let audioUnlocked = false;

export async function loadGameAudio() {
    if (!camera.children.includes(audioListener)) {
        camera.add(audioListener);
    }

    const loader = new THREE.AudioLoader();
    const entries = Object.entries(ASSETS.sounds || {});

    await Promise.all(
        entries.map(async ([key, url]) => {
            if (!url) return;
            try {
                audioBuffers[key] = await loader.loadAsync(url);
            } catch (err) {
                console.warn(`No se pudo cargar el audio "${key}" (${url}):`, err);
            }
        })
    );

    if (audioBuffers.ambient) {
        ambientSound = new THREE.Audio(audioListener);
        ambientSound.setBuffer(audioBuffers.ambient);
        ambientSound.setLoop(true);
        ambientSound.setVolume(0.5);
    }

    if (audioBuffers.jump) {
        jumpSound = new THREE.Audio(audioListener);
        jumpSound.setBuffer(audioBuffers.jump);
        jumpSound.setLoop(false);
        jumpSound.setVolume(0.75);
    }

    if (audioBuffers.hit) {
        hitSound = new THREE.Audio(audioListener);
        hitSound.setBuffer(audioBuffers.hit);
        hitSound.setLoop(false);
        hitSound.setVolume(0.9);
    }

    if (audioBuffers.portalPass) {
        portalPassSound = new THREE.Audio(audioListener);
        portalPassSound.setBuffer(audioBuffers.portalPass);
        portalPassSound.setLoop(false);
        portalPassSound.setVolume(0.85);
    }
}

export function unlockAndStartAmbient() {
    const ctx = audioListener.context;
    if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
    }

    if (ambientSound && ambientSound.buffer && !ambientSound.isPlaying) {
        try {
            ambientSound.play();
            audioUnlocked = true;
        } catch {
            // El navegador esperará a la siguiente interacción del usuario
        }
    } else if (ambientSound?.isPlaying) {
        audioUnlocked = true;
    }
}

export function playJumpSound() {
    unlockAndStartAmbient();
    if (!jumpSound || !jumpSound.buffer) return;
    if (jumpSound.isPlaying) jumpSound.stop();
    jumpSound.play();
}

export function playHitSound() {
    unlockAndStartAmbient();
    if (!hitSound || !hitSound.buffer) return;
    if (hitSound.isPlaying) hitSound.stop();
    hitSound.play();
}

export function playPortalPassSound() {
    unlockAndStartAmbient();
    if (!portalPassSound || !portalPassSound.buffer) return;
    if (portalPassSound.isPlaying) portalPassSound.stop();
    portalPassSound.play();
}

/**
 * Crea un emisor 3D espacializado para el portal de salida
 */
export function createPortalIdleSound(parentObject) {
    if (!audioBuffers.portalIdle) return null;

    const sound = new THREE.PositionalAudio(audioListener);
    sound.setBuffer(audioBuffers.portalIdle);
    sound.setRefDistance(3.5);
    sound.setMaxDistance(28);
    sound.setRolloffFactor(1.4);
    sound.setLoop(true);
    sound.setVolume(0.85);
    parentObject.add(sound);

    if (audioUnlocked || audioListener.context?.state === 'running') {
        try {
            sound.play();
        } catch {}
    }
    return sound;
}

/**
 * Crea un emisor 3D espacializado por enemigo:
 * - Tipo 1 (Araña / rat3) -> rat3.mp3
 * - Tipo 2 (Rata) -> rat1.mp3 / rat2.mp3
 */
export function createEnemySound(type, parentObject) {
    let buffer = null;
    if (type === 1) {
        buffer = audioBuffers.rat3 || audioBuffers.rat1 || audioBuffers.rat2;
    } else {
        const ratKey = Math.random() < 0.5 ? 'rat2' : 'rat1';
        buffer = audioBuffers[ratKey] || audioBuffers.rat2 || audioBuffers.rat1;
    }
    if (!buffer) return null;

    const sound = new THREE.PositionalAudio(audioListener);
    sound.setBuffer(buffer);
    sound.setRefDistance(2.8);
    sound.setMaxDistance(30);
    sound.setRolloffFactor(1.35);
    sound.setLoop(false);
    sound.setVolume(0.9);
    parentObject.add(sound);
    return sound;
}