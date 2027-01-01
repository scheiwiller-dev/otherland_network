import { describe, expect, it } from 'vitest';
import { LIBRARY_MAX_BYTES, LIBRARY_MESSAGES, looksLikeGlb } from './model.js';
import {
    CONVERT_BYTE_WARN,
    CONVERT_MESSAGES,
    CONVERT_TRIANGLE_WARN,
    ConvertError,
    conversionStatusText,
    conversionWarnings,
    convertFilesToGlb,
    detectSourceFormat,
    glbFileName,
} from './convert.js';

const encoder = new TextEncoder();

const MIN_OBJ = `v 0 0 0
v 1 0 0
v 0 1 0
f 1 2 3
`;

const MIN_STL = `solid tri
  facet normal 0 0 1
    outer loop
      vertex 0 0 0
      vertex 1 0 0
      vertex 0 1 0
    endloop
  endfacet
endsolid tri
`;

const MIN_PLY = `ply
format ascii 1.0
element vertex 3
property float x
property float y
property float z
element face 1
property list uchar int vertex_indices
end_header
0 0 0
1 0 0
0 1 0
3 0 1 2
`;

function record(name, text) {
    return { name, bytes: encoder.encode(text) };
}

describe('3D format detection', () => {
    it('reads convertible extensions and ignores companion files', () => {
        expect(detectSourceFormat('Chair.OBJ')).toBe('obj');
        expect(detectSourceFormat('scene.gltf')).toBe('gltf');
        expect(detectSourceFormat('mesh.fbx')).toBe('fbx');
        expect(detectSourceFormat('part.stl')).toBe('stl');
        expect(detectSourceFormat('scan.ply')).toBe('ply');
        expect(detectSourceFormat('rig.dae')).toBe('dae');
        expect(detectSourceFormat('prop.usdz')).toBe('usdz');
        expect(detectSourceFormat('Box.GLB')).toBe('glb');
        expect(detectSourceFormat('wood.mtl')).toBeNull();
        expect(detectSourceFormat('notes.txt')).toBeNull();
        expect(glbFileName('folder/Lobby Chair.obj')).toBe('Lobby Chair.glb');
        expect(conversionStatusText('obj')).toBe('Converting `.obj` to `.glb`…');
    });
});

describe('GLB pass-through and conversion', () => {
    it('passes a valid GLB through after magic-byte checks', async () => {
        const converted = await convertFilesToGlb([record('tri.obj', MIN_OBJ)]);
        const passed = await convertFilesToGlb([{ name: 'tri.glb', bytes: converted.bytes }]);
        expect(looksLikeGlb(passed.bytes)).toBe(true);
        expect(passed.bytes).toBe(converted.bytes);
        expect(passed.sourceFormat).toBe('glb');
        expect(passed.fileName).toBe('tri.glb');
        expect(passed.stats.meshCount).toBeGreaterThan(0);
        expect(passed.stats.triangleCount).toBeGreaterThan(0);
    });

    it('rejects a .glb whose bytes are not binary glTF', async () => {
        await expect(convertFilesToGlb([record('fake.glb', 'not a glb file!!')]))
            .rejects.toMatchObject({ name: 'ConvertError', message: CONVERT_MESSAGES.notGlb });
    });

    it('reads browser File objects even when Blob.bytes is a method', async () => {
        const file = new File([MIN_OBJ], 'tri.obj', { type: 'text/plain' });
        expect(typeof file.bytes).toBe('function');
        const result = await convertFilesToGlb([file]);
        expect(looksLikeGlb(result.bytes)).toBe(true);
        expect(result.sourceFormat).toBe('obj');
        expect(result.stats.triangleCount).toBe(1);
    });

    it('converts a minimal ASCII OBJ into a binary GLB', async () => {
        const statuses = [];
        const result = await convertFilesToGlb([record('tri.obj', MIN_OBJ)], {
            onStatus: (text) => statuses.push(text),
        });
        expect(looksLikeGlb(result.bytes)).toBe(true);
        expect(result.fileName).toBe('tri.glb');
        expect(result.sourceFormat).toBe('obj');
        expect(result.stats.meshCount).toBe(1);
        expect(result.stats.triangleCount).toBe(1);
        expect(result.stats.boundingBox.x).toBeGreaterThan(0);
        expect(result.warnings).toEqual([]);
        expect(statuses).toEqual(['Converting `.obj` to `.glb`…']);
    });

    it('converts a minimal ASCII STL into a binary GLB', async () => {
        const result = await convertFilesToGlb([record('tri.stl', MIN_STL)]);
        expect(looksLikeGlb(result.bytes)).toBe(true);
        expect(result.sourceFormat).toBe('stl');
        expect(result.stats.meshCount).toBe(1);
        expect(result.stats.triangleCount).toBe(1);
    });

    it('converts an embedded glTF triangle into a binary GLB', async () => {
        const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
        const payload = Buffer.from(positions.buffer).toString('base64');
        const gltf = JSON.stringify({
            asset: { version: '2.0' },
            scene: 0,
            scenes: [{ nodes: [0] }],
            nodes: [{ mesh: 0 }],
            meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
            accessors: [{
                bufferView: 0,
                componentType: 5126,
                count: 3,
                type: 'VEC3',
                max: [1, 1, 0],
                min: [0, 0, 0],
            }],
            bufferViews: [{ buffer: 0, byteLength: 36 }],
            buffers: [{ byteLength: 36, uri: `data:application/octet-stream;base64,${payload}` }],
        });
        const result = await convertFilesToGlb([record('tri.gltf', gltf)]);
        expect(looksLikeGlb(result.bytes)).toBe(true);
        expect(result.sourceFormat).toBe('gltf');
        expect(result.fileName).toBe('tri.glb');
        expect(result.stats.triangleCount).toBe(1);
    });

    it('converts a minimal ASCII PLY into a binary GLB', async () => {
        const result = await convertFilesToGlb([record('tri.ply', MIN_PLY)]);
        expect(looksLikeGlb(result.bytes)).toBe(true);
        expect(result.sourceFormat).toBe('ply');
        expect(result.stats.meshCount).toBe(1);
        expect(result.stats.triangleCount).toBe(1);
    });
});

describe('conversion warnings and errors', () => {
    it('flags large meshes, large files, and missing companion textures', () => {
        expect(conversionWarnings({
            triangleCount: CONVERT_TRIANGLE_WARN + 1,
            byteLength: CONVERT_BYTE_WARN + 1,
            missingTextures: ['wood.png'],
        })).toEqual([
            `This model is large (about ${(CONVERT_TRIANGLE_WARN + 1).toLocaleString('en-US')} triangles). Preview and placement may be slow.`,
            'The GLB is 25.0 MB. Large files can slow preview and placement.',
            'Some companion textures were not selected: wood.png.',
        ]);
    });

    it('warns when an OBJ references an MTL that was not selected', async () => {
        const obj = `mtllib wood.mtl
${MIN_OBJ}`;
        const result = await convertFilesToGlb([record('chair.obj', obj)]);
        expect(looksLikeGlb(result.bytes)).toBe(true);
        expect(result.warnings.some((warning) => warning.includes('wood.mtl'))).toBe(true);
    });

    it('converts an OBJ with a companion MTL into a binary GLB', async () => {
        const obj = `mtllib wood.mtl
usemtl Wood
${MIN_OBJ}`;
        const mtl = `newmtl Wood
Kd 0.6 0.4 0.2
`;
        const result = await convertFilesToGlb([
            record('chair.obj', obj),
            record('wood.mtl', mtl),
        ]);
        expect(looksLikeGlb(result.bytes)).toBe(true);
        expect(result.sourceFormat).toBe('obj');
        expect(result.stats.triangleCount).toBe(1);
        expect(result.warnings).toEqual([]);
    });

    it('rejects unsupported formats and oversized files with clear messages', async () => {
        await expect(convertFilesToGlb([record('notes.txt', 'hello')]))
            .rejects.toBeInstanceOf(ConvertError);
        await expect(convertFilesToGlb([record('notes.txt', 'hello')]))
            .rejects.toMatchObject({ message: CONVERT_MESSAGES.unsupported });
        await expect(convertFilesToGlb([]))
            .rejects.toMatchObject({ message: CONVERT_MESSAGES.empty });

        const huge = {
            name: 'big.obj',
            size: LIBRARY_MAX_BYTES + 1,
            bytes: encoder.encode(MIN_OBJ),
        };
        await expect(convertFilesToGlb([huge]))
            .rejects.toMatchObject({ message: LIBRARY_MESSAGES.tooLarge });
    });
});
