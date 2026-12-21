/**
 * Shared MeshStandardMaterial palette for Starter Kit blocks.
 * Colors stay deterministic so repeated GLB exports hash the same.
 */
import * as THREE from 'three';

export const STARTER_COLORS = {
    oak: 0xc4a574,
    walnut: 0x6b4a32,
    plaster: 0xe6ddd0,
    stone: 0x9aa0a6,
    slate: 0x5c6570,
    clay: 0xb56a4c,
    moss: 0x4f7a4a,
    leaf: 0x3f8f4a,
    soil: 0x5a4030,
    linen: 0xd9cfc0,
    ink: 0x2c333a,
    brass: 0xc4a15a,
    glass: 0xa8d4e6,
    glow: 0xffe2a8,
    canvas: 0xf4efe6,
    rug: 0x8b3a3a,
    water: 0x3d6f8a,
};

export function starterMaterial({
    color = STARTER_COLORS.plaster,
    roughness = 0.72,
    metalness = 0.04,
    transparent = false,
    opacity = 1,
    emissive = 0x000000,
    emissiveIntensity = 0,
    side = THREE.FrontSide,
    name = '',
} = {}) {
    const material = new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness,
        transparent,
        opacity,
        emissive,
        emissiveIntensity,
        side,
    });
    if (name) material.name = name;
    return material;
}

export const STARTER_MATERIALS = {
    floor: () => starterMaterial({ color: STARTER_COLORS.oak, roughness: 0.68, name: 'floor' }),
    slab: () => starterMaterial({ color: STARTER_COLORS.stone, roughness: 0.82, name: 'slab' }),
    wall: () => starterMaterial({ color: STARTER_COLORS.plaster, roughness: 0.78, name: 'wall' }),
    trim: () => starterMaterial({ color: STARTER_COLORS.walnut, roughness: 0.6, name: 'trim' }),
    wood: () => starterMaterial({ color: STARTER_COLORS.oak, roughness: 0.64, name: 'wood' }),
    darkWood: () => starterMaterial({ color: STARTER_COLORS.walnut, roughness: 0.58, name: 'dark-wood' }),
    metal: () => starterMaterial({ color: STARTER_COLORS.slate, roughness: 0.38, metalness: 0.55, name: 'metal' }),
    brass: () => starterMaterial({ color: STARTER_COLORS.brass, roughness: 0.34, metalness: 0.62, name: 'brass' }),
    fabric: () => starterMaterial({ color: STARTER_COLORS.linen, roughness: 0.9, name: 'fabric' }),
    sofa: () => starterMaterial({ color: 0x4d6270, roughness: 0.86, name: 'sofa' }),
    glass: () => starterMaterial({
        color: STARTER_COLORS.glass,
        roughness: 0.08,
        metalness: 0.12,
        transparent: true,
        opacity: 0.32,
        side: THREE.DoubleSide,
        name: 'glass',
    }),
    glow: () => starterMaterial({
        color: STARTER_COLORS.glow,
        roughness: 0.35,
        emissive: STARTER_COLORS.glow,
        emissiveIntensity: 0.85,
        name: 'glow',
    }),
    canvas: () => starterMaterial({ color: STARTER_COLORS.canvas, roughness: 0.88, name: 'canvas' }),
    rug: () => starterMaterial({ color: STARTER_COLORS.rug, roughness: 0.94, name: 'rug' }),
    clay: () => starterMaterial({ color: STARTER_COLORS.clay, roughness: 0.8, name: 'clay' }),
    leaf: () => starterMaterial({ color: STARTER_COLORS.leaf, roughness: 0.84, name: 'leaf' }),
    moss: () => starterMaterial({ color: STARTER_COLORS.moss, roughness: 0.88, name: 'moss' }),
    bark: () => starterMaterial({ color: STARTER_COLORS.soil, roughness: 0.9, name: 'bark' }),
    stone: () => starterMaterial({ color: STARTER_COLORS.stone, roughness: 0.86, name: 'stone' }),
    roof: () => starterMaterial({ color: 0x7a4338, roughness: 0.7, name: 'roof' }),
    plastic: () => starterMaterial({ color: 0xd8c27a, roughness: 0.55, name: 'crate' }),
};
